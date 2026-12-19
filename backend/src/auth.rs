use argon2::{
    Argon2, PasswordHash, PasswordHasher, PasswordVerifier,
    password_hash::{
        SaltString,
        rand_core::{OsRng, RngCore},
    },
};
use axum::{
    extract::FromRequestParts,
    http::{HeaderMap, header, request::Parts},
};
use chrono::{DateTime, Duration, Utc};
use deadpool_postgres::Pool;
use serde::Serialize;

use crate::{config::Config, error::AppError, state::AppState};

pub const SESSION_COOKIE: &str = "mybills_session";
pub const REFRESH_COOKIE: &str = "mybills_refresh";
pub const SESSION_DAYS_REMEMBER: i64 = 30;
pub const SESSION_HOURS_SHORT: i64 = 24;
pub const REFRESH_DAYS_REMEMBER: i64 = 30;
pub const REFRESH_DAYS_SHORT: i64 = 7;
pub const MAX_TOKEN_ATTEMPTS: i32 = 5;

pub const DEMO_EMAIL: &str = "demo@mybills.app";
pub const DEMO_PASSWORD: &str = "mybills123";
pub const DEMO_NAME: &str = "Demo User";
pub const DEFAULT_ORG_NAME: &str = "MyBills HQ";

pub fn hash_password(password: &str) -> Result<String, AppError> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|err| AppError::Internal(format!("password hashing failed: {err}")))
}

pub fn verify_password(password: &str, hash: &str) -> bool {
    PasswordHash::new(hash)
        .map(|parsed| {
            Argon2::default()
                .verify_password(password.as_bytes(), &parsed)
                .is_ok()
        })
        .unwrap_or(false)
}

pub fn new_session_token() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

pub fn new_otp_code() -> String {
    let mut bytes = [0u8; 4];
    OsRng.fill_bytes(&mut bytes);
    let num = u32::from_be_bytes(bytes) % 1_000_000;
    format!("{num:06}")
}

fn read_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    let prefix = format!("{name}=");
    for value in headers.get_all(header::COOKIE) {
        let Ok(text) = value.to_str() else { continue };
        for part in text.split(';') {
            let part = part.trim();
            if let Some(token) = part.strip_prefix(&prefix) {
                let token = token.trim();
                if !token.is_empty() {
                    return Some(token.to_string());
                }
            }
        }
    }
    None
}

pub fn read_session_token(headers: &HeaderMap) -> Option<String> {
    read_cookie(headers, SESSION_COOKIE)
}

pub fn read_refresh_token(headers: &HeaderMap) -> Option<String> {
    read_cookie(headers, REFRESH_COOKIE)
}

pub fn read_user_agent(headers: &HeaderMap) -> String {
    headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.chars().take(240).collect())
        .unwrap_or_default()
}

pub fn session_cookie(token: &str, remember_me: bool, secure: bool) -> String {
    let secure_attr = if secure { "; Secure" } else { "" };
    if remember_me {
        let max_age = SESSION_DAYS_REMEMBER * 24 * 60 * 60;
        format!("{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax{secure_attr}; Max-Age={max_age}")
    } else {
        // Session cookie (expires when browser closes; server enforces 24h TTL).
        format!("{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax{secure_attr}")
    }
}

pub fn refresh_cookie(token: &str, remember_me: bool, secure: bool) -> String {
    let secure_attr = if secure { "; Secure" } else { "" };
    let max_age = if remember_me {
        REFRESH_DAYS_REMEMBER * 24 * 60 * 60
    } else {
        REFRESH_DAYS_SHORT * 24 * 60 * 60
    };
    format!(
        "{REFRESH_COOKIE}={token}; Path=/api/auth; HttpOnly; SameSite=Lax{secure_attr}; Max-Age={max_age}"
    )
}

pub fn clear_session_cookie(secure: bool) -> String {
    let secure_attr = if secure { "; Secure" } else { "" };
    format!("{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax{secure_attr}; Max-Age=0")
}

pub fn clear_refresh_cookie(secure: bool) -> String {
    let secure_attr = if secure { "; Secure" } else { "" };
    format!("{REFRESH_COOKIE}=; Path=/api/auth; HttpOnly; SameSite=Lax{secure_attr}; Max-Age=0")
}

pub fn session_expiry(remember_me: bool) -> DateTime<Utc> {
    if remember_me {
        Utc::now() + Duration::days(SESSION_DAYS_REMEMBER)
    } else {
        Utc::now() + Duration::hours(SESSION_HOURS_SHORT)
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthUser {
    pub id: i64,
    pub name: String,
    pub email: String,
    pub phone: String,
    pub email_verified: bool,
    pub two_factor_enabled: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Organization {
    pub id: i64,
    pub name: String,
    pub role: String,
    pub member_count: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RoleInfo {
    pub slug: String,
    pub label: String,
    pub description: String,
    pub can_manage_users: bool,
    pub can_manage_roles: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Permissions {
    pub can_manage_users: bool,
    pub can_manage_roles: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthPayload {
    pub user: AuthUser,
    pub organizations: Vec<Organization>,
    pub active_org_id: i64,
    pub permissions: Permissions,
    pub roles: Vec<RoleInfo>,
    pub session_expires_at: Option<DateTime<Utc>>,
}

pub async fn load_roles(pool: &Pool) -> Result<Vec<RoleInfo>, AppError> {
    let client = pool.get().await?;
    let rows = client
        .query(
            "SELECT slug, label, description, can_manage_users, can_manage_roles \
             FROM roles ORDER BY sort_order ASC, label ASC",
            &[],
        )
        .await?;

    Ok(rows
        .iter()
        .map(|row| RoleInfo {
            slug: row.get("slug"),
            label: row.get("label"),
            description: row.get("description"),
            can_manage_users: row.get("can_manage_users"),
            can_manage_roles: row.get("can_manage_roles"),
        })
        .collect())
}

pub async fn role_permissions(pool: &Pool, role_slug: &str) -> Result<Permissions, AppError> {
    if role_slug == "owner" {
        return Ok(Permissions {
            can_manage_users: true,
            can_manage_roles: true,
        });
    }
    let client = pool.get().await?;
    let row = client
        .query_opt(
            "SELECT can_manage_users, can_manage_roles FROM roles WHERE slug = $1",
            &[&role_slug],
        )
        .await?;
    match row {
        Some(r) => Ok(Permissions {
            can_manage_users: r.get("can_manage_users"),
            can_manage_roles: r.get("can_manage_roles"),
        }),
        None => Ok(Permissions {
            can_manage_users: role_slug == "admin" || role_slug == "general_admin",
            can_manage_roles: role_slug == "general_admin",
        }),
    }
}

pub async fn load_organizations(
    pool: &Pool,
    user_id: i64,
) -> Result<Vec<Organization>, AppError> {
    let client = pool.get().await?;
    let rows = client
        .query(
            "SELECT o.id, o.name, m.role, \
                    (SELECT COUNT(*)::bigint FROM memberships mm WHERE mm.org_id = o.id) AS member_count \
             FROM memberships m JOIN organizations o ON o.id = m.org_id \
             WHERE m.user_id = $1 \
             ORDER BY o.id ASC",
            &[&user_id],
        )
        .await?;

    Ok(rows
        .iter()
        .map(|row| Organization {
            id: row.get("id"),
            name: row.get("name"),
            role: row.get("role"),
            member_count: row.get("member_count"),
        })
        .collect())
}

/// Full auth payload for `/api/auth/me` and auth completion endpoints.
pub async fn build_payload(
    pool: &Pool,
    user_id: i64,
    active_org_id: Option<i64>,
    session_expires_at: Option<DateTime<Utc>>,
) -> Result<AuthPayload, AppError> {
    let client = pool.get().await?;
    let row = client
        .query_opt(
            "SELECT id, name, email, phone, email_verified, two_factor_enabled FROM users WHERE id = $1",
            &[&user_id],
        )
        .await?
        .ok_or_else(|| AppError::unauthorized("Your session is no longer valid"))?;
    let user = AuthUser {
        id: row.get("id"),
        name: row.get("name"),
        email: row.get("email"),
        phone: row.get("phone"),
        email_verified: row.get("email_verified"),
        two_factor_enabled: row.get("two_factor_enabled"),
    };
    let organizations = load_organizations(pool, user_id).await?;
    let Some(first) = organizations.first() else {
        return Err(AppError::unauthorized(
            "This account has no organization yet",
        ));
    };
    let active = active_org_id
        .filter(|id| organizations.iter().any(|org| org.id == *id))
        .unwrap_or(first.id);
    let active_role = organizations
        .iter()
        .find(|org| org.id == active)
        .map(|org| org.role.as_str())
        .unwrap_or("member");
    let permissions = role_permissions(pool, active_role).await?;
    let roles = load_roles(pool).await?;

    Ok(AuthPayload {
        user,
        organizations,
        active_org_id: active,
        permissions,
        roles,
        session_expires_at,
    })
}

pub async fn issue_session(
    pool: &Pool,
    config: &Config,
    user_id: i64,
    org_id: i64,
    remember_me: bool,
    user_agent: &str,
) -> Result<([(header::HeaderName, String); 2], AuthPayload), AppError> {
    let token = new_session_token();
    let refresh_token = new_session_token();
    let expires_at = session_expiry(remember_me);
    let client = pool.get().await?;
    client
        .execute("DELETE FROM sessions WHERE expires_at <= now()", &[])
        .await?;
    client
        .execute(
            "INSERT INTO sessions (token, refresh_token, user_id, org_id, remember_me, user_agent, expires_at, last_seen_at) \
             VALUES ($1, $2, $3, $4, $5, $6, $7, now())",
            &[
                &token,
                &refresh_token,
                &user_id,
                &org_id,
                &remember_me,
                &user_agent,
                &expires_at,
            ],
        )
        .await?;
    let payload = build_payload(pool, user_id, Some(org_id), Some(expires_at)).await?;
    let cookies = [
        (
            header::SET_COOKIE,
            session_cookie(&token, remember_me, config.secure_cookies),
        ),
        (
            header::SET_COOKIE,
            refresh_cookie(&refresh_token, remember_me, config.secure_cookies),
        ),
    ];
    Ok((cookies, payload))
}

/// Authenticated request context, extracted from the session cookie.
#[derive(Debug, Clone)]
pub struct AuthContext {
    pub token: String,
    pub user: AuthUser,
    /// Active organization for this session.
    pub org_id: i64,
    /// The user's role in the active organization.
    pub role: String,
    pub permissions: Permissions,
    pub expires_at: DateTime<Utc>,
}

impl FromRequestParts<AppState> for AuthContext {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let token = read_session_token(&parts.headers)
            .ok_or_else(|| AppError::unauthorized("Sign in to continue"))?;

        let client = state.pool.get().await?;
        let row = client
            .query_opt(
                "SELECT s.user_id, s.org_id, s.expires_at, u.name, u.email, u.phone, u.email_verified, u.two_factor_enabled \
                 FROM sessions s JOIN users u ON u.id = s.user_id \
                 WHERE s.token = $1",
                &[&token],
            )
            .await?
            .ok_or_else(|| {
                AppError::unauthorized("Your session has expired, please sign in again")
            })?;

        let expires_at: DateTime<Utc> = row.get("expires_at");
        if expires_at <= Utc::now() {
            let _ = client
                .execute("DELETE FROM sessions WHERE token = $1", &[&token])
                .await;
            return Err(AppError::unauthorized(
                "Your session has expired, please sign in again",
            ));
        }

        let user = AuthUser {
            id: row.get("user_id"),
            name: row.get("name"),
            email: row.get("email"),
            phone: row.get("phone"),
            email_verified: row.get("email_verified"),
            two_factor_enabled: row.get("two_factor_enabled"),
        };
        let organizations = load_organizations(&state.pool, user.id).await?;
        let Some(first) = organizations.first() else {
            return Err(AppError::unauthorized(
                "This account has no organization yet",
            ));
        };

        let mut org_id: i64 = row.get("org_id");
        if !organizations.iter().any(|org| org.id == org_id) {
            org_id = first.id;
            client
                .execute(
                    "UPDATE sessions SET org_id = $1 WHERE token = $2",
                    &[&org_id, &token],
                )
                .await?;
        }
        let role = organizations
            .iter()
            .find(|org| org.id == org_id)
            .map(|org| org.role.clone())
            .unwrap_or_else(|| "member".to_string());
        let permissions = role_permissions(&state.pool, &role).await?;

        Ok(Self {
            token,
            user,
            org_id,
            role,
            permissions,
            expires_at,
        })
    }
}

pub fn normalize_email(field: &'static str, value: &str) -> Result<String, AppError> {
    let email = value.trim().to_ascii_lowercase();
    let valid = (5..=254).contains(&email.len())
        && !email.contains(char::is_whitespace)
        && match email.split_once('@') {
            Some((local, domain)) => {
                !local.is_empty()
                    && domain.contains('.')
                    && !domain.starts_with('.')
                    && !domain.ends_with('.')
                    && !domain.contains('@')
            }
            None => false,
        };
    if !valid {
        return Err(AppError::validation(field, "Enter a valid email address"));
    }
    Ok(email)
}

pub fn normalize_phone(
    field: &'static str,
    value: &str,
    required: bool,
) -> Result<String, AppError> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        if required {
            return Err(AppError::validation(field, "Enter your phone number"));
        }
        return Ok(String::new());
    }
    let digits: String = trimmed.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() < 10 || digits.len() > 15 {
        return Err(AppError::validation(
            field,
            "Enter a valid phone number (10–15 digits)",
        ));
    }
    Ok(trimmed.to_string())
}

pub fn validate_password(field: &'static str, value: &str) -> Result<(), AppError> {
    let len = value.chars().count();
    if len < 8 {
        return Err(AppError::validation(
            field,
            "Password must be at least 8 characters",
        ));
    }
    if len > 128 {
        return Err(AppError::validation(
            field,
            "Password must be at most 128 characters",
        ));
    }
    Ok(())
}

pub fn validate_slug(field: &'static str, value: &str) -> Result<String, AppError> {
    let slug = value
        .trim()
        .to_ascii_lowercase()
        .replace([' ', '-'], "_");
    let ok = !slug.is_empty()
        && slug.len() <= 40
        && slug
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_');
    if !ok {
        return Err(AppError::validation(
            field,
            "Role key must use letters, numbers, or underscores (max 40 chars)",
        ));
    }
    Ok(slug)
}
