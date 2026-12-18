pub mod auth;
pub mod bills;
pub mod summary;
pub mod users;

use axum::{Json, extract::State};
use chrono::Utc;
use serde_json::{Value, json};

use crate::error::AppError;
use crate::state::AppState;

pub async fn health(State(state): State<AppState>) -> Result<Json<Value>, AppError> {
    let client = state.pool.get().await?;
    let row = client.query_one("SELECT version() AS version", &[]).await?;
    let version: String = row.get("version");
    let database = if version.to_ascii_lowercase().contains("pgrust") {
        "pgrust"
    } else {
        "postgresql"
    };

    Ok(Json(json!({
        "status": "ok",
        "database": database,
        "version": version,
        "uptimeSeconds": (Utc::now() - state.started_at).num_seconds(),
        "time": Utc::now(),
    })))
}
