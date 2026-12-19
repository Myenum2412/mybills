mod auth;
mod config;
mod db;
mod error;
mod handlers;
mod models;
mod state;

use std::net::SocketAddr;
use std::time::Duration;

use axum::{
    Router,
    http::{HeaderValue, Method, header},
    routing::{get, patch, post},
};
use chrono::Utc;
use tower_http::cors::{Any, CorsLayer};

use crate::config::Config;
use crate::state::AppState;

#[tokio::main]
async fn main() -> Result<(), db::BoxError> {
    dotenvy::dotenv().ok();

    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "mybills_api=info,tower_http=info,axum=info".into()),
        )
        .init();

    let config = Config::from_env();

    let pool = db::create_pool(&config.database_url)?;
    db::migrate(&pool).await?;
    if config.seed_demo {
        let inserted = db::seed_if_empty(&pool).await?;
        if inserted > 0 {
            tracing::info!("seeded {inserted} demo bills");
        }
        let upgraded = db::upgrade_legacy_seed_bills(&pool).await?;
        if upgraded > 0 {
            tracing::info!("upgraded legacy seed bills with {upgraded} Indian business invoices");
        }
        let team_inserted = db::seed_demo_team(&pool).await?;
        if team_inserted > 0 {
            tracing::info!("seeded {team_inserted} demo team members");
        }
    }

    let state = AppState {
        pool,
        started_at: Utc::now(),
        config: config.clone(),
    };

    let api = Router::new()
        .route("/health", get(handlers::health))
        .route("/auth/config", get(handlers::auth::config))
        .route("/auth/register", post(handlers::auth::register))
        .route("/auth/login", post(handlers::auth::login))
        .route("/auth/refresh", post(handlers::auth::refresh))
        .route("/auth/logout", post(handlers::auth::logout))
        .route("/auth/me", get(handlers::auth::me))
        .route("/auth/forgot-password", post(handlers::auth::forgot_password))
        .route("/auth/reset-password", post(handlers::auth::reset_password))
        .route("/auth/verify-email", post(handlers::auth::verify_email))
        .route(
            "/auth/resend-verification",
            post(handlers::auth::resend_verification),
        )
        .route("/auth/otp/request", post(handlers::auth::otp_request))
        .route("/auth/otp/verify", post(handlers::auth::otp_verify))
        .route("/auth/2fa/verify", post(handlers::auth::two_factor_verify))
        .route("/auth/2fa/toggle", post(handlers::auth::two_factor_toggle))
        .route(
            "/auth/google/complete",
            post(handlers::auth::google_complete),
        )
        .route("/auth/switch-org", post(handlers::auth::switch_org))
        .route("/orgs", post(handlers::auth::create_org))
        .route(
            "/roles",
            get(handlers::users::list_roles).post(handlers::users::create_role),
        )
        .route(
            "/users",
            get(handlers::users::list_users).post(handlers::users::create_user),
        )
        .route(
            "/users/{id}",
            patch(handlers::users::update_user).delete(handlers::users::delete_user),
        )
        .route(
            "/bills",
            get(handlers::bills::list_bills).post(handlers::bills::create_bill),
        )
        .route(
            "/bills/{id}",
            get(handlers::bills::get_bill)
                .patch(handlers::bills::update_bill)
                .delete(handlers::bills::delete_bill),
        )
        .route("/bills/{id}/pay", patch(handlers::bills::update_bill))
        .route("/summary", get(handlers::summary::get_summary));

    let app = Router::new()
        .nest("/api", api)
        .layer(cors_layer(&config.cors_origins))
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    let listener = tokio::net::TcpListener::bind(addr).await?;

    tracing::info!(
        "mybills-api listening on http://localhost:{} (db: {})",
        config.port,
        config.safe_database_url()
    );

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    Ok(())
}

fn cors_layer(origins: &[String]) -> CorsLayer {
    let base = CorsLayer::new()
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION])
        .max_age(Duration::from_secs(3600));

    if origins.iter().any(|origin| origin == "*") {
        // `Access-Control-Allow-Origin: *` can't be combined with credentials;
        // session cookies are first-party through the Next.js /api rewrite.
        return base.allow_origin(Any);
    }

    let parsed: Vec<HeaderValue> = origins
        .iter()
        .filter_map(|origin| HeaderValue::from_str(origin).ok())
        .collect();

    if parsed.is_empty() {
        base
    } else {
        base.allow_origin(parsed).allow_credentials(true)
    }
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };

    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut signal) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            signal.recv().await;
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("shutdown signal received, stopping");
}
