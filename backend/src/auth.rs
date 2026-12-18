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

use crate::{error::AppError, state::AppState};

pub const SESSION_COOKIE: &str = "mybills_session";
pub const SESSION_DAYS: i64 = 30;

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

pub fn read_session_token(headers: &HeaderMap) -> Option<String> {
    for value in headers.get_all(header::COOKIE) {
        let Ok(text) = value.to_str() else { continue };
        for part in text.split(';') {
            let part = part.trim();
            if let Some(token) = part.strip_prefix("mybills_session=") {
                let token = token.trim();
                if !token.is_empty() {
                    return Some(token.to_string());
                }
            }
        }
    }
    None
}

pub fn session_cookie(token: &str) -> String {
    format!(
        "{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={}",
        SESSION_DAYS * 24 * 60 * 60
    )
}

pub fn clear_session_cookie() -> String {
    format!("{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0")
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthUser {
    pub id: i64,
    pub name: String,
    pub email: String,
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
pub struct AuthPayload {
    pub user: AuthUser,
    pub organizations: Vec<Organization>,
    pub active_org_id: i64,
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

/// Full auth payload for `/api/auth/me` and friends. Falls back to the
/// first organization if `active_org_id` is missing or no longer a membership.
pub async fn build_payload(
    pool: &Pool,
    user_id: i64,
    active_org_id: Option<i64>,
) -> Result<AuthPayload, AppError> {
    let client = pool.get().await?;
    let row = client
        .query_opt(
            "SELECT id, name, email FROM users WHERE id = $1",
            &[&user_id],
        )
        .await?
        .ok_or_else(|| AppError::unauthorized("Your session is no longer valid"))?;
    let user = AuthUser {
        id: row.get("id"),
        name: row.get("name"),
        email: row.get("email"),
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

    Ok(AuthPayload {
        user,
        organizations,
        active_org_id: active,
    })
}

/// Authenticated request context, extracted from the session cookie.
#[derive(Debug, Clone)]
pub struct AuthContext {
    pub token: String,
    pub user: AuthUser,
    /// Active organization for this session.
    pub org_id: i64,
    /// The user's role in the active organization (`owner` | `admin` | `member`).
    pub role: String,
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
                "SELECT s.user_id, s.org_id, s.expires_at, u.name, u.email \
                 FROM sessions s JOIN users u ON u.id = s.user_id \
                 WHERE s.token = $1",
                &[&token],
            )
            .await?
            .ok_or_else(|| AppError::unauthorized("Your session has expired, please sign in again"))?;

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

        Ok(Self {
            token,
            user,
            org_id,
            role,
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

pub fn session_expiry() -> DateTime<Utc> {
    Utc::now() + Duration::days(SESSION_DAYS)
}
