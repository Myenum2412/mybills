use chrono::{Duration, Utc};
use deadpool_postgres::{Manager, ManagerConfig, Pool, RecyclingMethod};
use tokio_postgres::{Config as PgConfig, NoTls};

pub type BoxError = Box<dyn std::error::Error + Send + Sync>;

pub fn create_pool(database_url: &str) -> Result<Pool, BoxError> {
    let pg_config: PgConfig = database_url.parse()?;
    let manager = Manager::from_config(
        pg_config,
        NoTls,
        ManagerConfig {
            recycling_method: RecyclingMethod::Fast,
        },
    );
    let pool = Pool::builder(manager).max_size(16).build()?;
    Ok(pool)
}

pub async fn migrate(pool: &Pool) -> Result<(), BoxError> {
    let client = pool.get().await?;
    client
        .batch_execute(
            r#"
            CREATE TABLE IF NOT EXISTS organizations (
                id BIGSERIAL PRIMARY KEY,
                name TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE TABLE IF NOT EXISTS users (
                id BIGSERIAL PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE TABLE IF NOT EXISTS memberships (
                user_id BIGINT NOT NULL,
                org_id BIGINT NOT NULL,
                role TEXT NOT NULL DEFAULT 'member',
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                PRIMARY KEY (user_id, org_id)
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id BIGINT NOT NULL,
                org_id BIGINT NOT NULL,
                expires_at TIMESTAMPTZ NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE TABLE IF NOT EXISTS bills (
                id BIGSERIAL PRIMARY KEY,
                org_id BIGINT,
                title TEXT NOT NULL,
                vendor TEXT NOT NULL DEFAULT '',
                amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
                category TEXT NOT NULL DEFAULT 'Other',
                due_date DATE NOT NULL,
                paid_at TIMESTAMPTZ,
                notes TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            ALTER TABLE bills ADD COLUMN IF NOT EXISTS org_id BIGINT;

            ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
            ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN NOT NULL DEFAULT false;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT;

            ALTER TABLE sessions ADD COLUMN IF NOT EXISTS refresh_token TEXT;
            ALTER TABLE sessions ADD COLUMN IF NOT EXISTS remember_me BOOLEAN NOT NULL DEFAULT true;
            ALTER TABLE sessions ADD COLUMN IF NOT EXISTS user_agent TEXT NOT NULL DEFAULT '';
            ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now();

            CREATE TABLE IF NOT EXISTS auth_tokens (
                id BIGSERIAL PRIMARY KEY,
                user_id BIGINT NOT NULL,
                purpose TEXT NOT NULL,
                token_hash TEXT NOT NULL,
                target TEXT NOT NULL DEFAULT '',
                expires_at TIMESTAMPTZ NOT NULL,
                attempts INT NOT NULL DEFAULT 0,
                consumed_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE TABLE IF NOT EXISTS roles (
                slug TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                can_manage_users BOOLEAN NOT NULL DEFAULT false,
                can_manage_roles BOOLEAN NOT NULL DEFAULT false,
                sort_order INT NOT NULL DEFAULT 100,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );

            CREATE INDEX IF NOT EXISTS bills_org_id_idx ON bills (org_id);
            CREATE INDEX IF NOT EXISTS bills_due_date_idx ON bills (due_date);
            CREATE INDEX IF NOT EXISTS bills_paid_at_idx ON bills (paid_at);
            CREATE INDEX IF NOT EXISTS memberships_org_id_idx ON memberships (org_id);
            CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);
            CREATE INDEX IF NOT EXISTS sessions_refresh_token_idx ON sessions (refresh_token);
            CREATE INDEX IF NOT EXISTS auth_tokens_user_purpose_idx ON auth_tokens (user_id, purpose);
            CREATE INDEX IF NOT EXISTS users_google_sub_idx ON users (google_sub);
            "#,
        )
        .await?;

    seed_default_roles(&client).await?;

    let org_id = ensure_default_org(&client).await?;
    // Ensure the seeded demo user can sign in cleanly without email gate friction.
    client
        .execute(
            "UPDATE users SET email_verified = true WHERE lower(email) = lower($1)",
            &[&crate::auth::DEMO_EMAIL],
        )
        .await?;
    // Bills created before organizations existed belong to the default org.
    client
        .execute(
            "UPDATE bills SET org_id = $1 WHERE org_id IS NULL",
            &[&org_id],
        )
        .await?;
    Ok(())
}

async fn seed_default_roles(client: &deadpool_postgres::Client) -> Result<(), BoxError> {
    let defaults: &[(&str, &str, &str, bool, bool, i32)] = &[
        (
            "owner",
            "Owner",
            "Full organization ownership and security control.",
            true,
            true,
            0,
        ),
        (
            "general_admin",
            "General Admin",
            "Broad administrative access across users, roles, and workspaces.",
            true,
            true,
            10,
        ),
        (
            "admin",
            "Admin",
            "Manage team members, invoices, quotations, and settings.",
            true,
            false,
            20,
        ),
        (
            "manager",
            "Manager",
            "Oversee operations, customers, quotations, and reports.",
            false,
            false,
            30,
        ),
        (
            "staff",
            "Staff",
            "Day-to-day billing, stock, and petty cash entry access.",
            false,
            false,
            40,
        ),
        (
            "member",
            "Member",
            "Standard workspace access to view and update bills.",
            false,
            false,
            50,
        ),
    ];

    for (slug, label, description, manage_users, manage_roles, sort_order) in defaults {
        client
            .execute(
                "INSERT INTO roles (slug, label, description, can_manage_users, can_manage_roles, sort_order) \
                 VALUES ($1, $2, $3, $4, $5, $6) \
                 ON CONFLICT (slug) DO NOTHING",
                &[slug, label, description, manage_users, manage_roles, sort_order],
            )
            .await?;
    }
    Ok(())
}

/// Makes sure there is at least one organization and one account to sign in
/// with. Existing databases keep their data: old bills are assigned to the
/// first organization and the oldest user becomes its owner if it has none.
async fn ensure_default_org(
    client: &deadpool_postgres::Client,
) -> Result<i64, BoxError> {
    let existing = client
        .query_opt("SELECT id FROM organizations ORDER BY id ASC LIMIT 1", &[])
        .await?;
    let org_id: i64 = match existing {
        Some(row) => row.get("id"),
        None => client
            .query_one(
                "INSERT INTO organizations (name) VALUES ($1) RETURNING id",
                &[&crate::auth::DEFAULT_ORG_NAME],
            )
            .await?
            .get("id"),
    };

    let user_count: i64 = client
        .query_one("SELECT COUNT(*)::bigint AS count FROM users", &[])
        .await?
        .get("count");

    if user_count == 0 {
        let hash = crate::auth::hash_password(crate::auth::DEMO_PASSWORD)?;
        let user_id: i64 = client
            .query_one(
                "INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id",
                &[
                    &crate::auth::DEMO_EMAIL,
                    &crate::auth::DEMO_NAME,
                    &hash,
                ],
            )
            .await?
            .get("id");
        client
            .execute(
                "INSERT INTO memberships (user_id, org_id, role) VALUES ($1, $2, 'owner')",
                &[&user_id, &org_id],
            )
            .await?;
    } else {
        let member_count: i64 = client
            .query_one(
                "SELECT COUNT(*)::bigint AS count FROM memberships WHERE org_id = $1",
                &[&org_id],
            )
            .await?
            .get("count");
        if member_count == 0 {
            let first_user_id: i64 = client
                .query_one("SELECT id FROM users ORDER BY id ASC LIMIT 1", &[])
                .await?
                .get("id");
            client
                .execute(
                    "INSERT INTO memberships (user_id, org_id, role) VALUES ($1, $2, 'owner')",
                    &[&first_user_id, &org_id],
                )
                .await?;
        }
    }

    Ok(org_id)
}

struct SeedBill {
    title: &'static str,
    vendor: &'static str,
    amount: f64,
    category: &'static str,
    due_in_days: i64,
    notes: &'static str,
    paid: bool,
}

/// Demo data relative to today so the dashboard always has something to show.
/// Only inserted when the bills table is empty.
pub async fn seed_if_empty(pool: &Pool) -> Result<usize, BoxError> {
    let client = pool.get().await?;
    let count: i64 = client
        .query_one("SELECT COUNT(*)::bigint AS count FROM bills", &[])
        .await?
        .get("count");
    if count > 0 {
        return Ok(0);
    }

    let org_id: i64 = client
        .query_one("SELECT id FROM organizations ORDER BY id ASC LIMIT 1", &[])
        .await?
        .get("id");

    let today = Utc::now().date_naive();
    let bills = seed_bills();

    for bill in bills {
        let due_date = today + Duration::days(bill.due_in_days);
        let paid_at = if bill.paid {
            due_date
                .and_hms_opt(10, 0, 0)
                .map(|naive| naive.and_utc())
        } else {
            None
        };
        client
            .execute(
                "INSERT INTO bills (org_id, title, vendor, amount, category, due_date, paid_at, notes) \
                 VALUES ($1, $2, $3, $4::float8::numeric(12, 2), $5, $6, $7, $8)",
                &[
                    &org_id,
                    &bill.title,
                    &bill.vendor,
                    &bill.amount,
                    &bill.category,
                    &due_date,
                    &paid_at,
                    &bill.notes,
                ],
            )
            .await?;
    }

    // Make the demo data look settled rather than all created "just now".
    client
        .execute(
            "UPDATE bills SET created_at = due_date - INTERVAL '7 days', updated_at = due_date - INTERVAL '7 days'",
            &[],
        )
        .await?;

    Ok(seed_bills().len())
}

fn seed_bills() -> Vec<SeedBill> {
    vec![
        // Current cycle
        SeedBill { title: "Rent", vendor: "Parkview Residences", amount: 1850.00, category: "Housing", due_in_days: -17, notes: "Monthly apartment rent", paid: true },
        SeedBill { title: "Electricity", vendor: "City Power", amount: 132.40, category: "Utilities", due_in_days: 2, notes: "", paid: false },
        SeedBill { title: "Internet", vendor: "FiberNet", amount: 59.99, category: "Utilities", due_in_days: -3, notes: "Fiber 500 Mbps plan", paid: false },
        SeedBill { title: "Netflix", vendor: "Netflix", amount: 15.49, category: "Subscriptions", due_in_days: 5, notes: "", paid: false },
        SeedBill { title: "Spotify Family", vendor: "Spotify", amount: 16.99, category: "Subscriptions", due_in_days: -10, notes: "", paid: true },
        SeedBill { title: "Car Insurance", vendor: "SafeDrive Insurance", amount: 142.00, category: "Insurance", due_in_days: 11, notes: "Comprehensive cover", paid: false },
        SeedBill { title: "Grocery Run", vendor: "FreshMart", amount: 86.25, category: "Food", due_in_days: -6, notes: "", paid: true },
        SeedBill { title: "Gym Membership", vendor: "IronWorks Gym", amount: 45.00, category: "Health", due_in_days: 8, notes: "", paid: false },
        SeedBill { title: "Mobile Plan", vendor: "Telco One", amount: 38.00, category: "Utilities", due_in_days: -12, notes: "40 GB + unlimited calls", paid: true },
        // Previous month
        SeedBill { title: "Rent", vendor: "Parkview Residences", amount: 1850.00, category: "Housing", due_in_days: -47, notes: "", paid: true },
        SeedBill { title: "Water Bill", vendor: "City Water", amount: 41.30, category: "Utilities", due_in_days: -22, notes: "", paid: false },
        SeedBill { title: "Electricity", vendor: "City Power", amount: 118.70, category: "Utilities", due_in_days: -45, notes: "", paid: true },
        SeedBill { title: "Groceries", vendor: "FreshMart", amount: 310.40, category: "Food", due_in_days: -40, notes: "", paid: true },
        SeedBill { title: "Dining Out", vendor: "Osteria Roma", amount: 96.00, category: "Food", due_in_days: -33, notes: "", paid: true },
        SeedBill { title: "Cloud Storage", vendor: "DriveBox", amount: 9.99, category: "Subscriptions", due_in_days: -35, notes: "2 TB plan", paid: true },
        // Two months ago
        SeedBill { title: "Rent", vendor: "Parkview Residences", amount: 1850.00, category: "Housing", due_in_days: -77, notes: "", paid: true },
        SeedBill { title: "Car Insurance", vendor: "SafeDrive Insurance", amount: 142.00, category: "Insurance", due_in_days: -75, notes: "", paid: true },
        SeedBill { title: "Doctor Visit", vendor: "Northside Clinic", amount: 120.00, category: "Health", due_in_days: -65, notes: "", paid: true },
        SeedBill { title: "Internet", vendor: "FiberNet", amount: 59.99, category: "Utilities", due_in_days: -70, notes: "", paid: true },
        // Three months ago
        SeedBill { title: "Rent", vendor: "Parkview Residences", amount: 1850.00, category: "Housing", due_in_days: -107, notes: "", paid: true },
        SeedBill { title: "Flight Tickets", vendor: "SkyHigh Air", amount: 420.00, category: "Transport", due_in_days: -100, notes: "", paid: true },
        SeedBill { title: "Home Insurance", vendor: "SafeDrive Insurance", amount: 185.50, category: "Insurance", due_in_days: -95, notes: "", paid: true },
        SeedBill { title: "Groceries", vendor: "FreshMart", amount: 290.75, category: "Food", due_in_days: -90, notes: "", paid: true },
        // Four months ago
        SeedBill { title: "Rent", vendor: "Parkview Residences", amount: 1850.00, category: "Housing", due_in_days: -138, notes: "", paid: true },
        SeedBill { title: "Electricity", vendor: "City Power", amount: 141.20, category: "Utilities", due_in_days: -130, notes: "", paid: true },
        SeedBill { title: "Spotify Family", vendor: "Spotify", amount: 16.99, category: "Subscriptions", due_in_days: -120, notes: "", paid: true },
        SeedBill { title: "Groceries", vendor: "FreshMart", amount: 280.60, category: "Food", due_in_days: -115, notes: "", paid: true },
        // Five months ago
        SeedBill { title: "Rent", vendor: "Parkview Residences", amount: 1850.00, category: "Housing", due_in_days: -168, notes: "", paid: true },
        SeedBill { title: "Car Insurance", vendor: "SafeDrive Insurance", amount: 142.00, category: "Insurance", due_in_days: -160, notes: "", paid: true },
        SeedBill { title: "Internet", vendor: "FiberNet", amount: 59.99, category: "Utilities", due_in_days: -155, notes: "", paid: true },
        SeedBill { title: "Groceries", vendor: "FreshMart", amount: 265.30, category: "Food", due_in_days: -145, notes: "", paid: true },
        // Next cycle (upcoming)
        SeedBill { title: "Rent", vendor: "Parkview Residences", amount: 1850.00, category: "Housing", due_in_days: 14, notes: "", paid: false },
        SeedBill { title: "Streaming Bundle", vendor: "StreamCo", amount: 24.99, category: "Subscriptions", due_in_days: 20, notes: "", paid: false },
    ]
}
