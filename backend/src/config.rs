use std::env;

#[derive(Clone, Debug)]
pub struct Config {
    pub database_url: String,
    pub port: u16,
    pub cors_origins: Vec<String>,
    pub seed_demo: bool,
    pub google_client_id: Option<String>,
    pub dev_auth_delivery: bool,
    pub internal_auth_secret: String,
    pub secure_cookies: bool,
}

impl Config {
    pub fn from_env() -> Self {
        let database_url = env::var("DATABASE_URL").unwrap_or_else(|_| {
            "postgres://postgres:secret@localhost:55432/mybills".to_string()
        });

        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(8080);

        let cors_origins = env::var("CORS_ORIGIN")
            .unwrap_or_else(|_| "http://localhost:3000,http://127.0.0.1:3000".to_string())
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();

        let seed_demo = env::var("SEED_DEMO")
            .map(|v| !matches!(v.to_ascii_lowercase().as_str(), "false" | "0" | "no"))
            .unwrap_or(true);

        let google_client_id = env::var("GOOGLE_CLIENT_ID")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let is_prod = env::var("APP_ENV")
            .or_else(|_| env::var("RUST_ENV"))
            .map(|v| v.eq_ignore_ascii_case("production"))
            .unwrap_or(false);

        let has_smtp = env::var("SMTP_HOST")
            .ok()
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);

        let dev_auth_delivery = env::var("DEV_AUTH_DELIVERY")
            .map(|v| !matches!(v.to_ascii_lowercase().as_str(), "false" | "0" | "no"))
            .unwrap_or(!is_prod && !has_smtp);

        let internal_auth_secret = env::var("INTERNAL_AUTH_SECRET")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "mybills-local-internal-secret".to_string());

        let secure_cookies = env::var("SECURE_COOKIES")
            .map(|v| matches!(v.to_ascii_lowercase().as_str(), "true" | "1" | "yes"))
            .unwrap_or(is_prod);

        Self {
            database_url,
            port,
            cors_origins,
            seed_demo,
            google_client_id,
            dev_auth_delivery,
            internal_auth_secret,
            secure_cookies,
        }
    }

    /// Database URL with the password redacted, safe to log.
    pub fn safe_database_url(&self) -> String {
        let Some((scheme, rest)) = self.database_url.split_once("://") else {
            return self.database_url.clone();
        };
        let Some((userinfo, host)) = rest.rsplit_once('@') else {
            return self.database_url.clone();
        };
        let user = userinfo.split(':').next().unwrap_or("");
        format!("{scheme}://{user}:***@{host}")
    }
}
