use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode, header},
};
use serde::Deserialize;

use crate::{
    auth::{
        AuthContext, AuthPayload, build_payload, clear_session_cookie, load_organizations,
        new_session_token, read_session_token, session_cookie, session_expiry, verify_password,
    },
    error::AppError,
    models::clean_text,
    state::AppState,
};

#[derive(Debug, Deserialize)]
pub struct LoginInput {
    #[serde(default)]
    email: String,
    #[serde(default)]
    password: String,
}

pub async fn login(
    State(state): State<AppState>,
    Json(input): Json<LoginInput>,
) -> Result<([(header::HeaderName, String); 1], Json<AuthPayload>), AppError> {
    let email = input.email.trim().to_ascii_lowercase();
    if email.is_empty() || input.password.is_empty() {
        return Err(AppError::unauthorized("Enter your email and password"));
    }

    let client = state.pool.get().await?;
    let row = client
        .query_opt(
            "SELECT id, password_hash FROM users WHERE lower(email) = lower($1)",
            &[&email],
        )
        .await?
        .ok_or_else(|| AppError::unauthorized("Incorrect email or password"))?;

    let user_id: i64 = row.get("id");
    let password_hash: String = row.get("password_hash");
    if !verify_password(&input.password, &password_hash) {
        return Err(AppError::unauthorized("Incorrect email or password"));
    }

    let organizations = load_organizations(&state.pool, user_id).await?;
    let Some(first_org) = organizations.first() else {
        return Err(AppError::unauthorized(
            "This account has no organization yet",
        ));
    };

    let token = new_session_token();
    client
        .execute("DELETE FROM sessions WHERE expires_at <= now()", &[])
        .await?;
    client
        .execute(
            "INSERT INTO sessions (token, user_id, org_id, expires_at) VALUES ($1, $2, $3, $4)",
            &[&token, &user_id, &first_org.id, &session_expiry()],
        )
        .await?;

    tracing::info!("user {user_id} signed in");
    let payload = build_payload(&state.pool, user_id, Some(first_org.id)).await?;
    Ok(([(header::SET_COOKIE, session_cookie(&token))], Json(payload)))
}

pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<(StatusCode, [(header::HeaderName, String); 1]), AppError> {
    if let Some(token) = read_session_token(&headers) {
        let client = state.pool.get().await?;
        client
            .execute("DELETE FROM sessions WHERE token = $1", &[&token])
            .await?;
    }
    Ok((
        StatusCode::NO_CONTENT,
        [(header::SET_COOKIE, clear_session_cookie())],
    ))
}

pub async fn me(
    State(state): State<AppState>,
    auth: AuthContext,
) -> Result<Json<AuthPayload>, AppError> {
    let payload = build_payload(&state.pool, auth.user.id, Some(auth.org_id)).await?;
    Ok(Json(payload))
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
        return Err(AppError::forbidden("You don't have access to that organization"));
    }
    client
        .execute(
            "UPDATE sessions SET org_id = $1 WHERE token = $2",
            &[&input.org_id, &auth.token],
        )
        .await?;
    let payload = build_payload(&state.pool, auth.user.id, Some(input.org_id)).await?;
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
            "UPDATE sessions SET org_id = $1 WHERE token = $2",
            &[&org_id, &auth.token],
        )
        .await?;
    tracing::info!("user {} created organization {org_id}", auth.user.id);
    let payload = build_payload(&state.pool, auth.user.id, Some(org_id)).await?;
    Ok((StatusCode::CREATED, Json(payload)))
}
