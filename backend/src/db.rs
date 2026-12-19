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

const LEGACY_SEED_VENDORS: &[&str] = &[
    "Parkview Residences",
    "City Power",
    "City Water",
    "FiberNet",
    "Netflix",
    "Spotify",
    "SafeDrive Insurance",
    "FreshMart",
    "IronWorks Gym",
    "Telco One",
    "Osteria Roma",
    "DriveBox",
    "Northside Clinic",
    "SkyHigh Air",
    "StreamCo",
];

async fn insert_seed_bills(
    client: &deadpool_postgres::Client,
    org_id: i64,
) -> Result<usize, BoxError> {
    let today = Utc::now().date_naive();
    let bills = seed_bills();
    let count = bills.len();

    for bill in bills {
        let due_date = today + Duration::days(bill.due_in_days);
        let paid_at = if bill.paid {
            due_date
                .and_hms_opt(10, 0, 0)
                .map(|naive| naive.and_utc())
        } else {
            None
        };
        let created_date = (due_date - Duration::days(7))
            .and_hms_opt(9, 0, 0)
            .map(|naive| naive.and_utc())
            .unwrap_or_else(Utc::now);
        client
            .execute(
                "INSERT INTO bills (org_id, title, vendor, amount, category, due_date, paid_at, notes, created_at, updated_at) \
                 VALUES ($1, $2, $3, $4::float8::numeric(12, 2), $5, $6, $7, $8, $9, $9)",
                &[
                    &org_id,
                    &bill.title,
                    &bill.vendor,
                    &bill.amount,
                    &bill.category,
                    &due_date,
                    &paid_at,
                    &bill.notes,
                    &created_date,
                ],
            )
            .await?;
    }

    Ok(count)
}

/// Demo data relative to today so `/invoices` and dashboards always have
/// realistic Indian business invoices to show. Only inserted when the bills table is empty.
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

    insert_seed_bills(&client, org_id).await
}

/// Replaces legacy US personal-finance seed rows (Parkview Residences, Netflix, etc.)
/// in the default organization with the Indian business default invoices while leaving
/// any user-created invoices untouched. Safe and idempotent on every startup.
pub async fn upgrade_legacy_seed_bills(pool: &Pool) -> Result<usize, BoxError> {
    let client = pool.get().await?;
    let Some(org_row) = client
        .query_opt("SELECT id FROM organizations ORDER BY id ASC LIMIT 1", &[])
        .await?
    else {
        return Ok(0);
    };
    let org_id: i64 = org_row.get("id");

    let legacy_count: i64 = client
        .query_one(
            "SELECT COUNT(*)::bigint AS count FROM bills \
             WHERE org_id = $1 AND vendor = ANY($2)",
            &[&org_id, &LEGACY_SEED_VENDORS],
        )
        .await?
        .get("count");

    if legacy_count == 0 {
        return Ok(0);
    }

    client
        .execute(
            "DELETE FROM bills WHERE org_id = $1 AND vendor = ANY($2)",
            &[&org_id, &LEGACY_SEED_VENDORS],
        )
        .await?;

    insert_seed_bills(&client, org_id).await
}

/// Ensures the default organization has demo teammates across configured roles
/// (`general_admin`, `admin`, `manager`, `staff`, `member`). Safe to run on every
/// startup: skips any email that already exists.
pub async fn seed_demo_team(pool: &Pool) -> Result<usize, BoxError> {
    let client = pool.get().await?;
    let Some(org_row) = client
        .query_opt("SELECT id FROM organizations ORDER BY id ASC LIMIT 1", &[])
        .await?
    else {
        return Ok(0);
    };
    let org_id: i64 = org_row.get("id");

    let teammates: &[(&str, &str, &str, &str)] = &[
        ("ananya@mybills.app", "Ananya Rao", "+91 98401 11223", "general_admin"),
        ("vikram@mybills.app", "Vikram Menon", "+91 98401 22334", "admin"),
        ("priya@mybills.app", "Priya Nair", "+91 98401 33445", "manager"),
        ("arjun@mybills.app", "Arjun Verma", "+91 98401 44556", "staff"),
        ("meera@mybills.app", "Meera Iyer", "+91 98401 55667", "member"),
    ];

    let mut inserted = 0usize;
    let password_hash = crate::auth::hash_password(crate::auth::DEMO_PASSWORD)?;

    for (email, name, phone, role) in teammates {
        let existing = client
            .query_opt(
                "SELECT id FROM users WHERE lower(email) = lower($1)",
                &[email],
            )
            .await?;
        if existing.is_some() {
            continue;
        }
        let user_id: i64 = client
            .query_one(
                "INSERT INTO users (email, name, phone, password_hash, email_verified) \
                 VALUES ($1, $2, $3, $4, true) RETURNING id",
                &[email, name, phone, &password_hash],
            )
            .await?
            .get("id");
        client
            .execute(
                "INSERT INTO memberships (user_id, org_id, role) VALUES ($1, $2, $3) \
                 ON CONFLICT (user_id, org_id) DO NOTHING",
                &[&user_id, &org_id, role],
            )
            .await?;
        inserted += 1;
    }

    Ok(inserted)
}

fn seed_bills() -> Vec<SeedBill> {
    vec![
        // Current cycle (mix of paid, pending, and overdue)
        SeedBill { title: "Office & Warehouse Rent", vendor: "Guindy Business Park", amount: 45000.00, category: "Housing", due_in_days: -16, notes: "Monthly lease for Chennai unit · GST invoice attached", paid: true },
        SeedBill { title: "Commercial Electricity Bill", vendor: "TANGEDCO Electricity Board", amount: 18450.00, category: "Utilities", due_in_days: 3, notes: "HT connection billing cycle", paid: false },
        SeedBill { title: "Business Fiber Broadband", vendor: "Airtel Business Fiber", amount: 3499.00, category: "Utilities", due_in_days: -5, notes: "300 Mbps static IP plan", paid: false },
        SeedBill { title: "Copper Piping Supply — Lot A", vendor: "Apex Commercial Towers", amount: 68500.00, category: "Other", due_in_days: -2, notes: "Soft copper coil 1/2\" + insulation sleeves", paid: false },
        SeedBill { title: "Annual Maintenance Contract Q4", vendor: "Greenleaf Hospitality Pvt Ltd", amount: 32000.00, category: "Other", due_in_days: -10, notes: "Preventive maintenance & gas top-up", paid: true },
        SeedBill { title: "Cloud Accounting Subscription", vendor: "Zoho Books", amount: 2499.00, category: "Subscriptions", due_in_days: 6, notes: "Professional plan annual renewal", paid: false },
        SeedBill { title: "Commercial Vehicle Insurance", vendor: "ICICI Lombard Insurance", amount: 14800.00, category: "Insurance", due_in_days: 11, notes: "Service van comprehensive cover", paid: false },
        SeedBill { title: "Express Courier & Freight", vendor: "BlueDart Express", amount: 4250.00, category: "Transport", due_in_days: -8, notes: "Spare parts dispatch to Kochi & Pune", paid: true },
        SeedBill { title: "Staff Pantry & Refreshments", vendor: "Sree Annapoorna Supplies", amount: 5600.00, category: "Food", due_in_days: -12, notes: "Monthly tea, coffee, and snacks", paid: true },
        // Previous month
        SeedBill { title: "Office & Warehouse Rent", vendor: "Guindy Business Park", amount: 45000.00, category: "Housing", due_in_days: -46, notes: "Monthly lease payment", paid: true },
        SeedBill { title: "2.0 TR Outdoor Unit Supply", vendor: "Surya Precision Engineering", amount: 92000.00, category: "Other", due_in_days: -41, notes: "2 units supplied with mounting brackets", paid: true },
        SeedBill { title: "Commercial Electricity Bill", vendor: "TANGEDCO Electricity Board", amount: 16200.00, category: "Utilities", due_in_days: -38, notes: "", paid: true },
        SeedBill { title: "Business Fiber Broadband", vendor: "Airtel Business Fiber", amount: 3499.00, category: "Utilities", due_in_days: -35, notes: "300 Mbps static IP plan", paid: true },
        SeedBill { title: "Installation & Commissioning", vendor: "Coastal Care Diagnostics", amount: 28500.00, category: "Other", due_in_days: -32, notes: "Weekend diagnostic center installation", paid: true },
        SeedBill { title: "Anchor Bolts & Fasteners", vendor: "Metro Fasteners", amount: 6400.00, category: "Other", due_in_days: -29, notes: "Hardware stock replenishment", paid: true },
        // Two months ago
        SeedBill { title: "Office & Warehouse Rent", vendor: "Guindy Business Park", amount: 45000.00, category: "Housing", due_in_days: -76, notes: "", paid: true },
        SeedBill { title: "Multi-Site Servicing Invoice", vendor: "Metro Retail Ventures", amount: 54000.00, category: "Other", due_in_days: -70, notes: "3 showroom units serviced", paid: true },
        SeedBill { title: "Equipment Health Checkup", vendor: "Coastal Care Diagnostics", amount: 12000.00, category: "Health", due_in_days: -66, notes: "Annual filter sanitization", paid: true },
        SeedBill { title: "Commercial Electricity Bill", vendor: "TANGEDCO Electricity Board", amount: 17150.00, category: "Utilities", due_in_days: -63, notes: "", paid: true },
        // Three months ago
        SeedBill { title: "Office & Warehouse Rent", vendor: "Guindy Business Park", amount: 45000.00, category: "Housing", due_in_days: -106, notes: "", paid: true },
        SeedBill { title: "Cold Storage Duct Insulation", vendor: "Deccan Warehouse Logistics", amount: 78000.00, category: "Other", due_in_days: -100, notes: "Hyderabad warehouse phase 1", paid: true },
        SeedBill { title: "Transit & Delivery Fleet Fuel", vendor: "IndianOil Fleet Card", amount: 18900.00, category: "Transport", due_in_days: -96, notes: "Diesel refills across 2 service vans", paid: true },
        SeedBill { title: "Business Liability Insurance", vendor: "ICICI Lombard Insurance", amount: 22500.00, category: "Insurance", due_in_days: -92, notes: "Site work liability policy", paid: true },
        // Four months ago
        SeedBill { title: "Office & Warehouse Rent", vendor: "Guindy Business Park", amount: 45000.00, category: "Housing", due_in_days: -137, notes: "", paid: true },
        SeedBill { title: "Control Cable & Drain Piping", vendor: "Apex Commercial Towers", amount: 36800.00, category: "Other", due_in_days: -130, notes: "4-core shielded cable + uPVC pipe", paid: true },
        SeedBill { title: "Commercial Electricity Bill", vendor: "TANGEDCO Electricity Board", amount: 15800.00, category: "Utilities", due_in_days: -125, notes: "", paid: true },
        SeedBill { title: "Team Safety Training Workshop", vendor: "National Safety Council", amount: 9500.00, category: "Education", due_in_days: -119, notes: "Annual technician certification", paid: true },
        // Five months ago
        SeedBill { title: "Office & Warehouse Rent", vendor: "Guindy Business Park", amount: 45000.00, category: "Housing", due_in_days: -167, notes: "", paid: true },
        SeedBill { title: "R32 Refrigerant Cylinder Stock", vendor: "Greenleaf Hospitality Pvt Ltd", amount: 40800.00, category: "Other", due_in_days: -160, notes: "8 cylinders supplied", paid: true },
        SeedBill { title: "Business Fiber Broadband", vendor: "Airtel Business Fiber", amount: 3499.00, category: "Utilities", due_in_days: -155, notes: "", paid: true },
        SeedBill { title: "Annual GST Filing Software", vendor: "Zoho Books", amount: 6999.00, category: "Subscriptions", due_in_days: -148, notes: "Compliance add-on renewal", paid: true },
        // Next cycle (upcoming)
        SeedBill { title: "Office & Warehouse Rent", vendor: "Guindy Business Park", amount: 45000.00, category: "Housing", due_in_days: 14, notes: "Next month lease payment", paid: false },
        SeedBill { title: "Preventive AMC — Phase 2", vendor: "Deccan Warehouse Logistics", amount: 26500.00, category: "Other", due_in_days: 20, notes: "Scheduled warehouse maintenance", paid: false },
    ]
}
