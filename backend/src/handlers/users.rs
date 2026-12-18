use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::{
    auth::{AuthContext, hash_password, normalize_email, validate_password},
    error::AppError,
    models::clean_text,
    state::AppState,
};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Member {
    pub id: i64,
    pub name: String,
    pub email: String,
    pub role: String,
    pub joined_at: DateTime<Utc>,
    pub is_self: bool,
}

fn can_manage(role: &str) -> bool {
    matches!(role, "owner" | "admin")
}

fn require_manager(role: &str) -> Result<(), AppError> {
    if can_manage(role) {
        Ok(())
    } else {
        Err(AppError::forbidden(
            "Only organization owners and admins can manage users",
        ))
    }
}

/// Role assignable through the API. `owner` is only granted when an
/// organization is created and can't be assigned or removed via user edits.
fn assignable_role(input: &str) -> Result<String, AppError> {
    match input.trim().to_ascii_lowercase().as_str() {
        "" | "member" => Ok("member".to_string()),
        "admin" => Ok("admin".to_string()),
        "owner" => Err(AppError::validation(
            "role",
            "The owner role is reserved for the organization's creator",
        )),
        _ => Err(AppError::validation(
            "role",
            "Role must be admin or member",
        )),
    }
}

async fn fetch_member(
    state: &AppState,
    org_id: i64,
    user_id: i64,
    self_id: i64,
) -> Result<Option<Member>, AppError> {
    let client = state.pool.get().await?;
    let row = client
        .query_opt(
            "SELECT u.id, u.name, u.email, m.role, m.created_at AS joined_at \
             FROM memberships m JOIN users u ON u.id = m.user_id \
             WHERE m.org_id = $1 AND m.user_id = $2",
            &[&org_id, &user_id],
        )
        .await?;
    Ok(row.map(|row| {
        let id: i64 = row.get("id");
        Member {
            id,
            name: row.get("name"),
            email: row.get("email"),
            role: row.get("role"),
            joined_at: row.get("joined_at"),
            is_self: id == self_id,
        }
    }))
}

pub async fn list_users(
    State(state): State<AppState>,
    auth: AuthContext,
) -> Result<Json<serde_json::Value>, AppError> {
    let client = state.pool.get().await?;
    let rows = client
        .query(
            "SELECT u.id, u.name, u.email, m.role, m.created_at AS joined_at \
             FROM memberships m JOIN users u ON u.id = m.user_id \
             WHERE m.org_id = $1 \
             ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, lower(u.name) ASC, u.id ASC",
            &[&auth.org_id],
        )
        .await?;

    let users: Vec<Member> = rows
        .iter()
        .map(|row| {
            let id: i64 = row.get("id");
            Member {
                id,
                name: row.get("name"),
                email: row.get("email"),
                role: row.get("role"),
                joined_at: row.get("joined_at"),
                is_self: id == auth.user.id,
            }
        })
        .collect();

    Ok(Json(serde_json::json!({ "users": users })))
}

#[derive(Debug, Deserialize)]
pub struct CreateUserInput {
    #[serde(default)]
    name: String,
    #[serde(default)]
    email: String,
    #[serde(default)]
    password: String,
    #[serde(default)]
    role: String,
}

pub async fn create_user(
    State(state): State<AppState>,
    auth: AuthContext,
    Json(input): Json<CreateUserInput>,
) -> Result<(StatusCode, Json<Member>), AppError> {
    require_manager(&auth.role)?;
    let name = clean_text("name", "Name", &input.name, 100, true)?;
    let email = normalize_email("email", &input.email)?;
    validate_password("password", &input.password)?;
    let role = assignable_role(&input.role)?;

    let client = state.pool.get().await?;
    let existing = client
        .query_opt(
            "SELECT id FROM users WHERE lower(email) = lower($1)",
            &[&email],
        )
        .await?;
    if existing.is_some() {
        return Err(AppError::conflict(
            "A user with this email already exists",
        ));
    }

    let password_hash = hash_password(&input.password)?;
    let user_id: i64 = client
        .query_one(
            "INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id",
            &[&email, &name, &password_hash],
        )
        .await?
        .get("id");
    let joined_at: DateTime<Utc> = client
        .query_one(
            "INSERT INTO memberships (user_id, org_id, role) VALUES ($1, $2, $3) RETURNING created_at",
            &[&user_id, &auth.org_id, &role],
        )
        .await?
        .get("created_at");

    tracing::info!(
        "user {} created user {user_id} in organization {}",
        auth.user.id,
        auth.org_id
    );

    Ok((
        StatusCode::CREATED,
        Json(Member {
            id: user_id,
            name,
            email,
            role,
            joined_at,
            is_self: false,
        }),
    ))
}

#[derive(Debug, Deserialize)]
pub struct UpdateUserInput {
    name: Option<String>,
    role: Option<String>,
    password: Option<String>,
}

pub async fn update_user(
    State(state): State<AppState>,
    auth: AuthContext,
    Path(user_id): Path<i64>,
    Json(input): Json<UpdateUserInput>,
) -> Result<Json<Member>, AppError> {
    require_manager(&auth.role)?;

    let current = fetch_member(&state, auth.org_id, user_id, auth.user.id)
        .await?
        .ok_or_else(|| AppError::not_found("User not found in this organization"))?;

    if current.role == "owner" && current.id != auth.user.id {
        return Err(AppError::forbidden(
            "Only the owner can change the owner account",
        ));
    }

    let client = state.pool.get().await?;

    if let Some(raw_name) = input.name.as_deref() {
        let name = clean_text("name", "Name", raw_name, 100, true)?;
        if name != current.name {
            client
                .execute(
                    "UPDATE users SET name = $1, updated_at = now() WHERE id = $2",
                    &[&name, &user_id],
                )
                .await?;
        }
    }

    if let Some(raw_role) = input.role.as_deref() {
        let new_role = assignable_role(raw_role)?;
        if new_role != current.role {
            if current.role == "owner" {
                return Err(AppError::validation(
                    "role",
                    "The organization owner's role can't be changed",
                ));
            }
            if current.id == auth.user.id {
                return Err(AppError::validation(
                    "role",
                    "You can't change your own role",
                ));
            }
            client
                .execute(
                    "UPDATE memberships SET role = $1 WHERE user_id = $2 AND org_id = $3",
                    &[&new_role, &user_id, &auth.org_id],
                )
                .await?;
        }
    }

    if let Some(raw_password) = input.password.as_deref() {
        if !raw_password.is_empty() {
            validate_password("password", raw_password)?;
            let password_hash = hash_password(raw_password)?;
            client
                .execute(
                    "UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2",
                    &[&password_hash, &user_id],
                )
                .await?;
        }
    }

    let updated = fetch_member(&state, auth.org_id, user_id, auth.user.id)
        .await?
        .ok_or_else(|| AppError::not_found("User not found in this organization"))?;
    Ok(Json(updated))
}

pub async fn delete_user(
    State(state): State<AppState>,
    auth: AuthContext,
    Path(user_id): Path<i64>,
) -> Result<StatusCode, AppError> {
    require_manager(&auth.role)?;

    let target = fetch_member(&state, auth.org_id, user_id, auth.user.id)
        .await?
        .ok_or_else(|| AppError::not_found("User not found in this organization"))?;

    if target.role == "owner" {
        return Err(AppError::validation(
            "user",
            "The organization owner can't be removed",
        ));
    }
    if target.id == auth.user.id {
        return Err(AppError::validation(
            "user",
            "You can't remove yourself from the organization",
        ));
    }

    let client = state.pool.get().await?;
    client
        .execute(
            "DELETE FROM memberships WHERE user_id = $1 AND org_id = $2",
            &[&user_id, &auth.org_id],
        )
        .await?;

    // If the person no longer belongs to any organization, remove the account
    // and its sessions entirely; otherwise they keep their other workspaces.
    let remaining: i64 = client
        .query_one(
            "SELECT COUNT(*)::bigint AS count FROM memberships WHERE user_id = $1",
            &[&user_id],
        )
        .await?
        .get("count");
    if remaining == 0 {
        client
            .execute("DELETE FROM sessions WHERE user_id = $1", &[&user_id])
            .await?;
        client
            .execute("DELETE FROM users WHERE id = $1", &[&user_id])
            .await?;
    }

    Ok(StatusCode::NO_CONTENT)
}
