use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode, header},
    response::AppendHeaders,
};
use chrono::{DateTime, Duration, Utc};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::{
    auth::{
        AuthContext, AuthPayload, MAX_TOKEN_ATTEMPTS, build_payload, clear_refresh_cookie,
        clear_session_cookie, hash_password, issue_session, load_organizations, load_roles,
        new_otp_code, new_session_token, normalize_email, normalize_phone, read_refresh_token,
        read_session_token, read_user_agent, refresh_cookie, session_cookie, session_expiry,
        validate_password, verify_password,
    },
    error::AppError,
    models::clean_text,
    state::AppState,
};

const EMAIL_VERIFY_MINUTES: i64 = 30;
const PASSWORD_RESET_MINUTES: i64 = 30;
const OTP_MINUTES: i64 = 5;

async fn create_code_challenge(
    pool: &deadpool_postgres::Pool,
    user_id: i64,
    purpose: &str,
    target: &str,
    ttl_minutes: i64,
) -> Result<(i64, String, DateTime<Utc>), AppError> {
    let code = new_otp_code();
    let code_hash = hash_password(&code)?;
    let expires_at = Utc::now() + Duration::minutes(ttl_minutes);
    let client = pool.get().await?;
    // Invalidate earlier unconsumed codes for the same user+purpose.
    client
        .execute(
            "UPDATE auth_tokens SET consumed_at = now() \
             WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL",
            &[&user_id, &purpose],
        )
        .await?;
    let id: i64 = client
        .query_one(
            "INSERT INTO auth_tokens (user_id, purpose, token_hash, target, expires_at) \
             VALUES ($1, $2, $3, $4, $5) RETURNING id",
            &[&user_id, &purpose, &code_hash, &target, &expires_at],
        )
        .await?
        .get("id");
    Ok((id, code, expires_at))
}

async fn create_url_token(
    pool: &deadpool_postgres::Pool,
    user_id: i64,
    purpose: &str,
    target: &str,
    ttl_minutes: i64,
) -> Result<(String, DateTime<Utc>), AppError> {
    let token = new_session_token();
    let expires_at = Utc::now() + Duration::minutes(ttl_minutes);
    let client = pool.get().await?;
    let _id: i64 = client
        .query_one(
            "INSERT INTO auth_tokens (user_id, purpose, token_hash, target, expires_at) \
             VALUES ($1, $2, $3, $4, $5) RETURNING id",
            &[&user_id, &purpose, &token, &target, &expires_at],
        )
        .await?
        .get("id");
    Ok((token, expires_at))
}

async fn verify_code_challenge(
    pool: &deadpool_postgres::Pool,
    challenge_id: i64,
    purpose: &str,
    code: &str,
) -> Result<i64, AppError> {
    let trimmed = code.trim();
    if trimmed.len() != 6 || !trimmed.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::validation("code", "Enter the 6-digit code"));
    }

    let client = pool.get().await?;
    let row = client
        .query_opt(
            "SELECT user_id, token_hash, expires_at, attempts, consumed_at \
             FROM auth_tokens WHERE id = $1 AND purpose = $2",
            &[&challenge_id, &purpose],
        )
        .await?
        .ok_or_else(|| AppError::unauthorized("Verification code not found or expired"))?;

    let consumed_at: Option<DateTime<Utc>> = row.get("consumed_at");
    if consumed_at.is_some() {
        return Err(AppError::unauthorized(
            "This code has already been used. Request a new one.",
        ));
    }

    let expires_at: DateTime<Utc> = row.get("expires_at");
    if expires_at <= Utc::now() {
        let _ = client
            .execute(
                "UPDATE auth_tokens SET consumed_at = now() WHERE id = $1",
                &[&challenge_id],
            )
            .await;
        return Err(AppError::unauthorized(
            "This code has expired. Request a new one.",
        ));
    }

    let attempts: i32 = row.get("attempts");
    if attempts >= MAX_TOKEN_ATTEMPTS {
        let _ = client
            .execute(
                "UPDATE auth_tokens SET consumed_at = now() WHERE id = $1",
                &[&challenge_id],
            )
            .await;
        return Err(AppError::unauthorized(
            "Too many incorrect attempts. Request a new code.",
        ));
    }

    let token_hash: String = row.get("token_hash");
    if !verify_password(trimmed, &token_hash) {
        let next_attempts = attempts + 1;
        client
            .execute(
                "UPDATE auth_tokens SET attempts = $1 WHERE id = $2",
                &[&next_attempts, &challenge_id],
            )
            .await?;
        let remaining = (MAX_TOKEN_ATTEMPTS - next_attempts).max(0);
        return Err(AppError::unauthorized(if remaining == 0 {
            "Incorrect code. Too many attempts — please request a new one.".to_string()
        } else {
            format!("Incorrect code. {remaining} attempt(s) remaining.")
        }));
    }

    let user_id: i64 = row.get("user_id");
    client
        .execute(
            "UPDATE auth_tokens SET consumed_at = now() WHERE id = $1",
            &[&challenge_id],
        )
        .await?;
    Ok(user_id)
}

async fn verify_latest_code_for_user(
    pool: &deadpool_postgres::Pool,
    user_id: i64,
    purpose: &str,
    code: &str,
) -> Result<i64, AppError> {
    let client = pool.get().await?;
    let row = client
        .query_opt(
            "SELECT id FROM auth_tokens \
             WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL \
             ORDER BY created_at DESC LIMIT 1",
            &[&user_id, &purpose],
        )
        .await?
        .ok_or_else(|| AppError::unauthorized("No active code found. Request a new one."))?;
    let challenge_id: i64 = row.get("id");
    verify_code_challenge(pool, challenge_id, purpose, code).await
}

fn mask_email(email: &str) -> String {
    let Some((local, domain)) = email.split_once('@') else {
        return email.to_string();
    };
    let head: String = local.chars().take(2).collect();
    format!("{head}***@{domain}")
}

fn mask_phone(phone: &str) -> String {
    let digits: String = phone.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() <= 4 {
        return phone.to_string();
    }
    let tail = &digits[digits.len() - 4..];
    format!("••••••{tail}")
}

pub async fn config(State(state): State<AppState>) -> Result<Json<Value>, AppError> {
    let roles = load_roles(&state.pool).await?;
    Ok(Json(json!({
        "googleEnabled": state.config.google_client_id.is_some(),
        "googleClientId": state.config.google_client_id,
        "devDelivery": state.config.dev_auth_delivery,
        "roles": roles,
    })))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegisterInput {
    #[serde(default)]
    name: String,
    #[serde(default)]
    email: String,
    #[serde(default)]
    phone: String,
    #[serde(default)]
    password: String,
    #[serde(default)]
    confirm_password: String,
    #[serde(default)]
    org_name: String,
}

pub async fn register(
    State(state): State<AppState>,
    Json(input): Json<RegisterInput>,
) -> Result<(StatusCode, Json<Value>), AppError> {
    let name = clean_text("name", "Full name", &input.name, 100, true)?;
    let email = normalize_email("email", &input.email)?;
    let phone = normalize_phone("phone", &input.phone, false)?;
    validate_password("password", &input.password)?;
    if !input.confirm_password.is_empty() && input.confirm_password != input.password {
        return Err(AppError::validation(
            "confirmPassword",
            "Passwords do not match",
        ));
    }
    let org_raw = clean_text("orgName", "Organization name", &input.org_name, 80, false)?;
    let org_name = if org_raw.is_empty() {
        format!("{name}'s Workspace")
    } else {
        org_raw
    };

    let client = state.pool.get().await?;
    let existing = client
        .query_opt(
            "SELECT id FROM users WHERE lower(email) = lower($1)",
            &[&email],
        )
        .await?;
    if existing.is_some() {
        return Err(AppError::conflict(
            "An account with this email already exists",
        ));
    }

    let password_hash = hash_password(&input.password)?;
    let user_id: i64 = client
        .query_one(
            "INSERT INTO users (email, name, phone, password_hash, email_verified) \
             VALUES ($1, $2, $3, $4, false) RETURNING id",
            &[&email, &name, &phone, &password_hash],
        )
        .await?
        .get("id");
    let org_id: i64 = client
        .query_one(
            "INSERT INTO organizations (name) VALUES ($1) RETURNING id",
            &[&org_name],
        )
        .await?
        .get("id");
    client
        .execute(
            "INSERT INTO memberships (user_id, org_id, role) VALUES ($1, $2, 'owner')",
            &[&user_id, &org_id],
        )
        .await?;

    let (challenge_id, code, expires_at) =
        create_code_challenge(&state.pool, user_id, "email_verify", &email, EMAIL_VERIFY_MINUTES)
            .await?;
    let (token, _) =
        create_url_token(&state.pool, user_id, "email_verify_link", &email, EMAIL_VERIFY_MINUTES)
            .await?;

    tracing::info!(
        "registered user {user_id} ({email}) — email verify challenge {challenge_id}"
    );
    if state.config.dev_auth_delivery {
        tracing::info!("[DEV AUTH] Email verification code for {email}: {code}");
    }

    let mut body = json!({
        "requiresVerification": true,
        "email": email,
        "challengeId": challenge_id,
        "expiresAt": expires_at,
        "message": "Account created. Enter the 6-digit verification code to verify your email.",
    });
    if state.config.dev_auth_delivery {
        body["devCode"] = json!(code);
        body["devToken"] = json!(token);
    }
    Ok((StatusCode::CREATED, Json(body)))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginInput {
    #[serde(default)]
    email: String,
    #[serde(default)]
    password: String,
    #[serde(default = "default_true")]
    remember_me: bool,
}

fn default_true() -> bool {
    true
}

pub async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<LoginInput>,
) -> Result<(StatusCode, AppendHeaders<[(header::HeaderName, String); 2]>, Json<Value>), AppError> {
    let email = input.email.trim().to_ascii_lowercase();
    if email.is_empty() || input.password.is_empty() {
        return Err(AppError::unauthorized("Enter your email and password"));
    }

    let client = state.pool.get().await?;
    let row = client
        .query_opt(
            "SELECT id, password_hash, email_verified, two_factor_enabled \
             FROM users WHERE lower(email) = lower($1)",
            &[&email],
        )
        .await?
        .ok_or_else(|| AppError::unauthorized("Incorrect email or password"))?;

    let user_id: i64 = row.get("id");
    let password_hash: String = row.get("password_hash");
    let email_verified: bool = row.get("email_verified");
    let two_factor_enabled: bool = row.get("two_factor_enabled");

    if !verify_password(&input.password, &password_hash) {
        return Err(AppError::unauthorized("Incorrect email or password"));
    }

    let organizations = load_organizations(&state.pool, user_id).await?;
    let Some(first_org) = organizations.first() else {
        return Err(AppError::unauthorized(
            "This account has no organization yet",
        ));
    };

    if !email_verified {
        let (challenge_id, code, expires_at) =
            create_code_challenge(&state.pool, user_id, "email_verify", &email, EMAIL_VERIFY_MINUTES)
                .await?;
        let (token, _) = create_url_token(
            &state.pool,
            user_id,
            "email_verify_link",
            &email,
            EMAIL_VERIFY_MINUTES,
        )
        .await?;
        if state.config.dev_auth_delivery {
            tracing::info!("[DEV AUTH] Email verification code for {email}: {code}");
        }
        let mut body = json!({
            "requiresVerification": true,
            "email": email,
            "challengeId": challenge_id,
            "expiresAt": expires_at,
            "message": "Please verify your email before signing in.",
        });
        if state.config.dev_auth_delivery {
            body["devCode"] = json!(code);
            body["devToken"] = json!(token);
        }
        let clear = [
            (
                header::SET_COOKIE,
                clear_session_cookie(state.config.secure_cookies),
            ),
            (
                header::SET_COOKIE,
                clear_refresh_cookie(state.config.secure_cookies),
            ),
        ];
        return Ok((StatusCode::OK, AppendHeaders(clear), Json(body)));
    }

    if two_factor_enabled {
        let (challenge_id, code, expires_at) =
            create_code_challenge(&state.pool, user_id, "two_factor", &email, OTP_MINUTES).await?;
        if state.config.dev_auth_delivery {
            tracing::info!("[DEV AUTH] 2FA code for {email}: {code}");
        }
        let mut body = json!({
            "requiresTwoFactor": true,
            "challengeId": challenge_id,
            "destination": mask_email(&email),
            "rememberMe": input.remember_me,
            "expiresAt": expires_at,
            "message": "Enter the 6-digit verification code to finish signing in.",
        });
        if state.config.dev_auth_delivery {
            body["devCode"] = json!(code);
        }
        let clear = [
            (
                header::SET_COOKIE,
                clear_session_cookie(state.config.secure_cookies),
            ),
            (
                header::SET_COOKIE,
                clear_refresh_cookie(state.config.secure_cookies),
            ),
        ];
        return Ok((StatusCode::OK, AppendHeaders(clear), Json(body)));
    }

    let user_agent = read_user_agent(&headers);
    let (cookies, payload) = issue_session(
        &state.pool,
        &state.config,
        user_id,
        first_org.id,
        input.remember_me,
        &user_agent,
    )
    .await?;

    tracing::info!("user {user_id} signed in (remember_me={})", input.remember_me);
    Ok((StatusCode::OK, AppendHeaders(cookies), Json(json!(payload))))
}

pub async fn refresh(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<(AppendHeaders<[(header::HeaderName, String); 2]>, Json<AuthPayload>), AppError> {
    let refresh_token = read_refresh_token(&headers)
        .ok_or_else(|| AppError::unauthorized("Session expired. Please sign in again."))?;

    let client = state.pool.get().await?;
    let row = client
        .query_opt(
            "SELECT token, user_id, org_id, remember_me, expires_at \
             FROM sessions WHERE refresh_token = $1",
            &[&refresh_token],
        )
        .await?
        .ok_or_else(|| AppError::unauthorized("Refresh token is invalid or expired"))?;

    let old_token: String = row.get("token");
    let user_id: i64 = row.get("user_id");
    let org_id: i64 = row.get("org_id");
    let remember_me: bool = row.get("remember_me");
    let expires_at: DateTime<Utc> = row.get("expires_at");

    if expires_at <= Utc::now() {
        let _ = client
            .execute("DELETE FROM sessions WHERE token = $1", &[&old_token])
            .await;
        return Err(AppError::unauthorized(
            "Session expired. Please sign in again.",
        ));
    }

    // Rotate both access session token and refresh token.
    let next_token = new_session_token();
    let next_refresh = new_session_token();
    let next_expiry = session_expiry(remember_me);
    client
        .execute(
            "UPDATE sessions SET token = $1, refresh_token = $2, expires_at = $3, last_seen_at = now() \
             WHERE token = $4",
            &[&next_token, &next_refresh, &next_expiry, &old_token],
        )
        .await?;

    let payload = build_payload(&state.pool, user_id, Some(org_id), Some(next_expiry)).await?;
    let cookies = [
        (
            header::SET_COOKIE,
            session_cookie(&next_token, remember_me, state.config.secure_cookies),
        ),
        (
            header::SET_COOKIE,
            refresh_cookie(&next_refresh, remember_me, state.config.secure_cookies),
        ),
    ];
    Ok((AppendHeaders(cookies), Json(payload)))
}

pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<(StatusCode, AppendHeaders<[(header::HeaderName, String); 2]>), AppError> {
    let client = state.pool.get().await?;
    if let Some(token) = read_session_token(&headers) {
        client
            .execute("DELETE FROM sessions WHERE token = $1", &[&token])
            .await?;
    }
    if let Some(refresh_token) = read_refresh_token(&headers) {
        client
            .execute(
                "DELETE FROM sessions WHERE refresh_token = $1",
                &[&refresh_token],
            )
            .await?;
    }
    Ok((
        StatusCode::NO_CONTENT,
        AppendHeaders([
            (
                header::SET_COOKIE,
                clear_session_cookie(state.config.secure_cookies),
            ),
            (
                header::SET_COOKIE,
                clear_refresh_cookie(state.config.secure_cookies),
            ),
        ]),
    ))
}

pub async fn me(
    State(state): State<AppState>,
    auth: AuthContext,
) -> Result<Json<AuthPayload>, AppError> {
    let payload =
        build_payload(&state.pool, auth.user.id, Some(auth.org_id), Some(auth.expires_at)).await?;
    Ok(Json(payload))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ForgotPasswordInput {
    #[serde(default)]
    email: String,
}

pub async fn forgot_password(
    State(state): State<AppState>,
    Json(input): Json<ForgotPasswordInput>,
) -> Result<Json<Value>, AppError> {
    let email = normalize_email("email", &input.email)?;
    let client = state.pool.get().await?;
    let row = client
        .query_opt("SELECT id FROM users WHERE lower(email) = lower($1)", &[&email])
        .await?;

    let mut body = json!({
        "ok": true,
        "email": email,
        "message": "If an account exists for that email, a password reset code has been issued.",
    });

    if let Some(r) = row {
        let user_id: i64 = r.get("id");
        let (challenge_id, code, expires_at) =
            create_code_challenge(&state.pool, user_id, "password_reset", &email, PASSWORD_RESET_MINUTES)
                .await?;
        let (token, _) =
            create_url_token(&state.pool, user_id, "password_reset_link", &email, PASSWORD_RESET_MINUTES)
                .await?;
        if state.config.dev_auth_delivery {
            tracing::info!("[DEV AUTH] Password reset code for {email}: {code} (token: {token})");
            body["devCode"] = json!(code);
            body["devToken"] = json!(token);
            body["challengeId"] = json!(challenge_id);
            body["expiresAt"] = json!(expires_at);
        }
    }

    Ok(Json(body))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResetPasswordInput {
    #[serde(default)]
    token: String,
    #[serde(default)]
    email: String,
    #[serde(default)]
    code: String,
    #[serde(default)]
    new_password: String,
    #[serde(default)]
    confirm_password: String,
}

pub async fn reset_password(
    State(state): State<AppState>,
    Json(input): Json<ResetPasswordInput>,
) -> Result<Json<Value>, AppError> {
    validate_password("newPassword", &input.new_password)?;
    if !input.confirm_password.is_empty() && input.confirm_password != input.new_password {
        return Err(AppError::validation(
            "confirmPassword",
            "Passwords do not match",
        ));
    }

    let client = state.pool.get().await?;
    let user_id: i64 = if !input.token.trim().is_empty() {
        let token = input.token.trim();
        let row = client
            .query_opt(
                "SELECT id, user_id, expires_at, consumed_at \
                 FROM auth_tokens WHERE token_hash = $1 AND purpose = 'password_reset_link'",
                &[&token],
            )
            .await?
            .ok_or_else(|| AppError::unauthorized("Reset link is invalid or expired"))?;
        let consumed: Option<DateTime<Utc>> = row.get("consumed_at");
        let expires_at: DateTime<Utc> = row.get("expires_at");
        if consumed.is_some() || expires_at <= Utc::now() {
            return Err(AppError::unauthorized("Reset link is invalid or expired"));
        }
        let id: i64 = row.get("id");
        let uid: i64 = row.get("user_id");
        client
            .execute("UPDATE auth_tokens SET consumed_at = now() WHERE id = $1", &[&id])
            .await?;
        uid
    } else {
        let email = normalize_email("email", &input.email)?;
        let row = client
            .query_opt("SELECT id FROM users WHERE lower(email) = lower($1)", &[&email])
            .await?
            .ok_or_else(|| AppError::unauthorized("Invalid email or reset code"))?;
        let uid: i64 = row.get("id");
        verify_latest_code_for_user(&state.pool, uid, "password_reset", &input.code).await?
    };

    let password_hash = hash_password(&input.new_password)?;
    client
        .execute(
            "UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2",
            &[&password_hash, &user_id],
        )
        .await?;
    // Revoke all active sessions after password reset.
    client
        .execute("DELETE FROM sessions WHERE user_id = $1", &[&user_id])
        .await?;
    client
        .execute(
            "UPDATE auth_tokens SET consumed_at = now() \
             WHERE user_id = $1 AND purpose IN ('password_reset', 'password_reset_link') AND consumed_at IS NULL",
            &[&user_id],
        )
        .await?;

    Ok(Json(json!({
        "ok": true,
        "message": "Your password has been reset. You can now sign in with your new password.",
    })))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyEmailInput {
    #[serde(default)]
    token: String,
    #[serde(default)]
    email: String,
    #[serde(default)]
    code: String,
}

pub async fn verify_email(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<VerifyEmailInput>,
) -> Result<(AppendHeaders<[(header::HeaderName, String); 2]>, Json<AuthPayload>), AppError> {
    let client = state.pool.get().await?;
    let user_id: i64 = if !input.token.trim().is_empty() {
        let token = input.token.trim();
        let row = client
            .query_opt(
                "SELECT id, user_id, expires_at, consumed_at \
                 FROM auth_tokens WHERE token_hash = $1 AND purpose = 'email_verify_link'",
                &[&token],
            )
            .await?
            .ok_or_else(|| AppError::unauthorized("Verification link is invalid or expired"))?;
        let consumed: Option<DateTime<Utc>> = row.get("consumed_at");
        let expires_at: DateTime<Utc> = row.get("expires_at");
        if consumed.is_some() || expires_at <= Utc::now() {
            return Err(AppError::unauthorized(
                "Verification link is invalid or expired",
            ));
        }
        let id: i64 = row.get("id");
        let uid: i64 = row.get("user_id");
        client
            .execute("UPDATE auth_tokens SET consumed_at = now() WHERE id = $1", &[&id])
            .await?;
        uid
    } else {
        let email = normalize_email("email", &input.email)?;
        let row = client
            .query_opt("SELECT id FROM users WHERE lower(email) = lower($1)", &[&email])
            .await?
            .ok_or_else(|| AppError::unauthorized("Account not found for this email"))?;
        let uid: i64 = row.get("id");
        verify_latest_code_for_user(&state.pool, uid, "email_verify", &input.code).await?
    };

    client
        .execute(
            "UPDATE users SET email_verified = true, updated_at = now() WHERE id = $1",
            &[&user_id],
        )
        .await?;

    let organizations = load_organizations(&state.pool, user_id).await?;
    let Some(first_org) = organizations.first() else {
        return Err(AppError::unauthorized(
            "This account has no organization yet",
        ));
    };

    let user_agent = read_user_agent(&headers);
    let (cookies, payload) =
        issue_session(&state.pool, &state.config, user_id, first_org.id, true, &user_agent).await?;
    Ok((AppendHeaders(cookies), Json(payload)))
}

#[derive(Debug, Deserialize)]
pub struct ResendVerificationInput {
    #[serde(default)]
    email: String,
}

pub async fn resend_verification(
    State(state): State<AppState>,
    Json(input): Json<ResendVerificationInput>,
) -> Result<Json<Value>, AppError> {
    let email = normalize_email("email", &input.email)?;
    let client = state.pool.get().await?;
    let row = client
        .query_opt(
            "SELECT id, email_verified FROM users WHERE lower(email) = lower($1)",
            &[&email],
        )
        .await?;

    let mut body = json!({
        "ok": true,
        "email": email,
        "message": "If this account is unverified, a fresh code has been sent.",
    });

    if let Some(r) = row {
        let verified: bool = r.get("email_verified");
        if !verified {
            let user_id: i64 = r.get("id");
            let (challenge_id, code, expires_at) =
                create_code_challenge(&state.pool, user_id, "email_verify", &email, EMAIL_VERIFY_MINUTES)
                    .await?;
            let (token, _) = create_url_token(
                &state.pool,
                user_id,
                "email_verify_link",
                &email,
                EMAIL_VERIFY_MINUTES,
            )
            .await?;
            if state.config.dev_auth_delivery {
                tracing::info!("[DEV AUTH] Resent email verification code for {email}: {code}");
                body["devCode"] = json!(code);
                body["devToken"] = json!(token);
                body["challengeId"] = json!(challenge_id);
                body["expiresAt"] = json!(expires_at);
            }
        }
    }

    Ok(Json(body))
}

#[derive(Debug, Deserialize)]
pub struct OtpRequestInput {
    #[serde(default)]
    identifier: String,
}

pub async fn otp_request(
    State(state): State<AppState>,
    Json(input): Json<OtpRequestInput>,
) -> Result<Json<Value>, AppError> {
    let identifier = input.identifier.trim();
    if identifier.is_empty() {
        return Err(AppError::validation(
            "identifier",
            "Enter your email address or phone number",
        ));
    }

    let client = state.pool.get().await?;
    let (row, is_email) = if identifier.contains('@') {
        let email = normalize_email("identifier", identifier)?;
        (
            client
                .query_opt(
                    "SELECT id, email, phone FROM users WHERE lower(email) = lower($1)",
                    &[&email],
                )
                .await?,
            true,
        )
    } else {
        let phone = normalize_phone("identifier", identifier, true)?;
        let digits: String = phone.chars().filter(|c| c.is_ascii_digit()).collect();
        let rows = client
            .query("SELECT id, email, phone FROM users WHERE phone <> ''", &[])
            .await?;
        let matched = rows.into_iter().find(|r| {
            let p: String = r.get("phone");
            let d: String = p.chars().filter(|c| c.is_ascii_digit()).collect();
            !d.is_empty() && (d == digits || d.ends_with(&digits) || digits.ends_with(&d))
        });
        (matched, false)
    };

    let Some(user_row) = row else {
        return Err(AppError::not_found(
            "No account found matching that email or phone number",
        ));
    };

    let user_id: i64 = user_row.get("id");
    let target: String = if is_email {
        user_row.get("email")
    } else {
        user_row.get("phone")
    };
    let destination = if is_email {
        mask_email(&target)
    } else {
        mask_phone(&target)
    };

    let (challenge_id, code, expires_at) =
        create_code_challenge(&state.pool, user_id, "otp_verify", &target, OTP_MINUTES).await?;
    if state.config.dev_auth_delivery {
        tracing::info!("[DEV AUTH] OTP code for {target}: {code}");
    }

    let mut body = json!({
        "ok": true,
        "challengeId": challenge_id,
        "destination": destination,
        "expiresAt": expires_at,
        "message": format!("A 6-digit OTP has been issued to {destination}."),
    });
    if state.config.dev_auth_delivery {
        body["devCode"] = json!(code);
    }
    Ok(Json(body))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OtpVerifyInput {
    #[serde(default)]
    challenge_id: i64,
    #[serde(default)]
    code: String,
    #[serde(default = "default_true")]
    remember_me: bool,
}

pub async fn otp_verify(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<OtpVerifyInput>,
) -> Result<(AppendHeaders<[(header::HeaderName, String); 2]>, Json<AuthPayload>), AppError> {
    let user_id =
        verify_code_challenge(&state.pool, input.challenge_id, "otp_verify", &input.code).await?;

    let client = state.pool.get().await?;
    client
        .execute(
            "UPDATE users SET email_verified = true, updated_at = now() WHERE id = $1",
            &[&user_id],
        )
        .await?;

    let organizations = load_organizations(&state.pool, user_id).await?;
    let Some(first_org) = organizations.first() else {
        return Err(AppError::unauthorized(
            "This account has no organization yet",
        ));
    };
    let user_agent = read_user_agent(&headers);
    let (cookies, payload) = issue_session(
        &state.pool,
        &state.config,
        user_id,
        first_org.id,
        input.remember_me,
        &user_agent,
    )
    .await?;
    Ok((AppendHeaders(cookies), Json(payload)))
}

pub async fn two_factor_verify(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<OtpVerifyInput>,
) -> Result<(AppendHeaders<[(header::HeaderName, String); 2]>, Json<AuthPayload>), AppError> {
    let user_id =
        verify_code_challenge(&state.pool, input.challenge_id, "two_factor", &input.code).await?;

    let organizations = load_organizations(&state.pool, user_id).await?;
    let Some(first_org) = organizations.first() else {
        return Err(AppError::unauthorized(
            "This account has no organization yet",
        ));
    };
    let user_agent = read_user_agent(&headers);
    let (cookies, payload) = issue_session(
        &state.pool,
        &state.config,
        user_id,
        first_org.id,
        input.remember_me,
        &user_agent,
    )
    .await?;
    Ok((AppendHeaders(cookies), Json(payload)))
}

#[derive(Debug, Deserialize)]
pub struct ToggleTwoFactorInput {
    enabled: bool,
}

pub async fn two_factor_toggle(
    State(state): State<AppState>,
    auth: AuthContext,
    Json(input): Json<ToggleTwoFactorInput>,
) -> Result<Json<AuthPayload>, AppError> {
    let client = state.pool.get().await?;
    client
        .execute(
            "UPDATE users SET two_factor_enabled = $1, updated_at = now() WHERE id = $2",
            &[&input.enabled, &auth.user.id],
        )
        .await?;
    let payload =
        build_payload(&state.pool, auth.user.id, Some(auth.org_id), Some(auth.expires_at)).await?;
    Ok(Json(payload))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleCompleteInput {
    #[serde(default)]
    email: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    sub: String,
    #[serde(default = "default_true")]
    remember_me: bool,
}

/// Internal completion endpoint called by the Next.js `/api/auth/google` route
/// AFTER verifying the Google ID token with Google's `tokeninfo` endpoint.
pub async fn google_complete(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(input): Json<GoogleCompleteInput>,
) -> Result<(AppendHeaders<[(header::HeaderName, String); 2]>, Json<AuthPayload>), AppError> {
    let provided_secret = headers
        .get("x-internal-auth")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if provided_secret != state.config.internal_auth_secret {
        return Err(AppError::forbidden("Unauthorized internal auth request"));
    }

    let email = normalize_email("email", &input.email)?;
    if input.sub.trim().is_empty() {
        return Err(AppError::validation("sub", "Missing Google account ID"));
    }
    let name = if input.name.trim().is_empty() {
        email.split('@').next().unwrap_or("User").to_string()
    } else {
        clean_text("name", "Name", &input.name, 100, true)?
    };

    let client = state.pool.get().await?;
    let existing = client
        .query_opt(
            "SELECT id FROM users WHERE google_sub = $1 OR lower(email) = lower($2) LIMIT 1",
            &[&input.sub, &email],
        )
        .await?;

    let user_id: i64 = match existing {
        Some(row) => {
            let id: i64 = row.get("id");
            client
                .execute(
                    "UPDATE users SET google_sub = $1, email_verified = true, updated_at = now() WHERE id = $2",
                    &[&input.sub, &id],
                )
                .await?;
            id
        }
        None => {
            // Create a passwordless random hash so password login stays locked until reset.
            let random_secret = new_session_token();
            let password_hash = hash_password(&random_secret)?;
            let uid: i64 = client
                .query_one(
                    "INSERT INTO users (email, name, password_hash, email_verified, google_sub) \
                     VALUES ($1, $2, $3, true, $4) RETURNING id",
                    &[&email, &name, &password_hash, &input.sub],
                )
                .await?
                .get("id");
            let org_name = format!("{name}'s Workspace");
            let org_id: i64 = client
                .query_one(
                    "INSERT INTO organizations (name) VALUES ($1) RETURNING id",
                    &[&org_name],
                )
                .await?
                .get("id");
            client
                .execute(
                    "INSERT INTO memberships (user_id, org_id, role) VALUES ($1, $2, 'owner')",
                    &[&uid, &org_id],
                )
                .await?;
            uid
        }
    };

    let organizations = load_organizations(&state.pool, user_id).await?;
    let Some(first_org) = organizations.first() else {
        return Err(AppError::unauthorized(
            "This account has no organization yet",
        ));
    };
    let user_agent = read_user_agent(&headers);
    let (cookies, payload) = issue_session(
        &state.pool,
        &state.config,
        user_id,
        first_org.id,
        input.remember_me,
        &user_agent,
    )
    .await?;
    Ok((AppendHeaders(cookies), Json(payload)))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SwitchOrgInput {
    #[serde(default)]
    org_id: i64,
}

pub async fn switch_org(
    State(state): State<AppState>,
    auth: AuthContext,
    Json(input): Json<SwitchOrgInput>,
) -> Result<Json<AuthPayload>, AppError> {
    let client = state.pool.get().await?;
    let member = client
        .query_opt(
            "SELECT 1 FROM memberships WHERE user_id = $1 AND org_id = $2",
            &[&auth.user.id, &input.org_id],
        )
        .await?;
    if member.is_none() {
        return Err(AppError::forbidden(
            "You don't have access to that organization",
        ));
    }
    client
        .execute(
            "UPDATE sessions SET org_id = $1, last_seen_at = now() WHERE token = $2",
            &[&input.org_id, &auth.token],
        )
        .await?;
    let payload =
        build_payload(&state.pool, auth.user.id, Some(input.org_id), Some(auth.expires_at)).await?;
    Ok(Json(payload))
}

#[derive(Debug, Deserialize)]
pub struct CreateOrgInput {
    #[serde(default)]
    name: String,
}

pub async fn create_org(
    State(state): State<AppState>,
    auth: AuthContext,
    Json(input): Json<CreateOrgInput>,
) -> Result<(StatusCode, Json<AuthPayload>), AppError> {
    let name = clean_text("name", "Organization name", &input.name, 80, true)?;
    let client = state.pool.get().await?;
    let org_id: i64 = client
        .query_one(
            "INSERT INTO organizations (name) VALUES ($1) RETURNING id",
            &[&name],
        )
        .await?
        .get("id");
    client
        .execute(
            "INSERT INTO memberships (user_id, org_id, role) VALUES ($1, $2, 'owner')",
            &[&auth.user.id, &org_id],
        )
        .await?;
    client
        .execute(
            "UPDATE sessions SET org_id = $1, last_seen_at = now() WHERE token = $2",
            &[&org_id, &auth.token],
        )
        .await?;
    tracing::info!("user {} created organization {org_id}", auth.user.id);
    let payload =
        build_payload(&state.pool, auth.user.id, Some(org_id), Some(auth.expires_at)).await?;
    Ok((StatusCode::CREATED, Json(payload)))
}
