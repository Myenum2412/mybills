use chrono::{DateTime, Utc};
use deadpool_postgres::Pool;

use crate::config::Config;

#[derive(Clone)]
pub struct AppState {
    pub pool: Pool,
    pub started_at: DateTime<Utc>,
    pub config: Config,
}
