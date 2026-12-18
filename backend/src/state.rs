use chrono::{DateTime, Utc};
use deadpool_postgres::Pool;

#[derive(Clone)]
pub struct AppState {
    pub pool: Pool,
    pub started_at: DateTime<Utc>,
}
