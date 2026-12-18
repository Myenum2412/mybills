# MyBills

A personal bill tracker: **Next.js 16** frontend, **Rust (axum)** API, and **pgrust** as the database.

[pgrust](https://github.com/malisper/pgrust) is a Postgres-compatible database rewritten in Rust. It speaks the Postgres wire protocol, so the backend connects to it with the standard Rust `tokio-postgres` driver — no special adapter needed.

## Features

- **Dashboard** — monthly totals, outstanding balance, paid amount, overdue bills, 6-month spending trend chart (paid vs. unpaid), category breakdown, upcoming bills with one-click "Mark paid", and payment progress.
- **Bills** — create, edit, delete, mark paid/unpaid, search, filter by status/category, sort by due date, amount, newest, or title.
- **Login & sessions** — `/login` is the default landing screen for signed-out visitors (shadcn/ui `login-02` block, themed to match). Sign in with the seeded demo account; sessions are HttpOnly cookies with hashed passwords. Signed-in visitors are sent to `/dashboard`.
- **Organizations** — the sidebar organization menu switches the active organization and creates new ones. Bills, summaries, and members are scoped to the active organization, so switching refreshes every page.
- **Users** — owners and admins manage members on `/users`: add teammates with a temporary password, edit names, change roles, reset passwords, and remove access. Members have read-only access to user management; the owner role is protected.
- **App shell** — shadcn/ui `sidebar-07` layout with MyBills branding, Dashboard/Bills/Users navigation, organization switcher, pgrust status, user menu, collapsible desktop rail, and mobile sheet.
- **Rust API** — cookie auth, role checks, validation with field-level errors, derived bill status (`paid` / `overdue` / `pending`), aggregate summary endpoint, CORS with credentials, connection pooling.
- **pgrust database** — auto-migrates on startup, backfills older bills into the default organization, seeds the default org/owner, and seeds 33 demo bills when the bills table is empty.

## Project structure

```
mybills/
├── run.sh                    # one-command launcher (pgrust + API + web)
├── docker-compose.yml        # pgrust v0.4-beta database on localhost:55432
├── backend/                  # Rust API (axum + tokio-postgres + deadpool)
│   ├── src/
│   │   ├── main.rs           # router, CORS, server setup
│   │   ├── config.rs         # environment configuration
│   │   ├── db.rs             # pool, schema migration, default org + demo seed
│   │   ├── auth.rs           # password hashing, sessions, org payloads, extractor
│   │   ├── error.rs          # JSON error responses
│   │   ├── models.rs         # Bill types + validation
│   │   ├── state.rs
│   │   └── handlers/
│   │       ├── auth.rs       # login/logout/me, switch org, create org
│   │       ├── bills.rs      # org-scoped bills CRUD
│   │       ├── summary.rs    # org-scoped dashboard aggregates
│   │       └── users.rs      # org membership management
│   ├── Cargo.toml
│   └── .env.example
└── frontend/                 # Next.js 16 (App Router, TypeScript)
    ├── next.config.ts        # /api/* rewrite -> BACKEND_URL
    ├── components.json       # shadcn/ui config (radix-nova style)
    ├── postcss.config.mjs    # Tailwind CSS v4 PostCSS plugin
    ├── src/
    │   ├── app/
    │   │   ├── page.tsx      # entry redirect (/login or /dashboard)
    │   │   ├── dashboard/page.tsx
    │   │   ├── bills/page.tsx
    │   │   ├── users/page.tsx  # org member management
    │   │   ├── login/page.tsx  # shadcn login-02 screen
    │   │   ├── layout.tsx
    │   │   └── globals.css   # Tailwind + shadcn tokens + MyBills styles
    │   ├── components/       # AuthProvider, AppShell, app-sidebar, org-menu, UserDialog, ui/ (shadcn)…
    │   └── lib/              # API client, types, formatters
    └── .env.example
```

## Quick start — one command

Prerequisites: Docker, Rust (1.85+), Node.js 20+.

```bash
./run.sh
```

That's it. `run.sh` checks prerequisites, starts pgrust in Docker and waits until it accepts queries, builds and starts the Rust API, builds and starts the Next.js frontend, waits for all three, then prints the URLs and streams the logs:

| Service | URL |
| --- | --- |
| App | http://localhost:3000 (lands on `/login` when signed out) |
| Login page | http://localhost:3000/login |
| API health | http://localhost:8080/api/health |
| pgrust | `127.0.0.1:55432` (db `mybills`, user `postgres`, password `secret`) |

**Demo account:** `demo@mybills.app` / `mybills123` (owner of the default `MyBills HQ` organization). The login form also has a **Use demo** button that fills these in. New users created from the Users page sign in with the email and temporary password set by an owner or admin.

Press `Ctrl+C` to stop the API and web server. The pgrust container stays up (data persists in the Docker volume); stop it with `docker compose stop db`.

| Option | What it does |
| --- | --- |
| `--dev` | Run Next.js in dev mode instead of a production build |
| `--rebuild` | Force a fresh frontend production build |
| `--no-db` | Reuse an already-running database instead of starting Docker |
| `--no-logs` | Don't stream API/web logs in the terminal |
| `-h`, `--help` | Show usage |

Environment overrides: `PORT` (API, default 8080), `NEXT_PORT` (web, default 3000), `DB_PORT` (pgrust, default 55432), `DATABASE_URL`, `SEED_DEMO`, `CORS_ORIGIN`. Logs are written to `.run/backend.log` and `.run/frontend.log`. The first run on a fresh clone installs npm dependencies and builds the Rust and Next.js apps, so it takes a minute or two; later runs start in a few seconds.

## Manual start (step by step)

### 1. Start pgrust

```bash
docker compose up -d db
```

This runs `malisper/pgrust:v0.4-beta` on port **55432** (so it won't clash with a local Postgres on 5432), with database `mybills`, user `postgres`, password `secret`. Data persists in the `pgrust-data` volume.

### 2. Start the Rust API

```bash
cd backend
cp .env.example .env
cargo run
```

The API listens on **http://localhost:8080**. On boot it creates/migrates the tables, ensures a default organization and owner account exist, assigns any legacy bills to that organization, and seeds demo bills if the bills table is empty. Check it:

```bash
curl http://localhost:8080/api/health
# {"status":"ok","database":"pgrust","version":"PostgreSQL 18.6 (pgrust 0.4-beta, ...)", ...}
```

### 3. Start the Next.js frontend

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open **http://localhost:3000** — signed-out visitors land on **/login**; after signing in you arrive at **/dashboard**. The browser talks only to Next.js; `/api/*` is rewritten to the Rust API (`BACKEND_URL`, default `http://localhost:8080`), so the session cookie is first-party. Protected routes redirect to `/login` when the session is missing or expires.

For a production build:

```bash
cd frontend && npm run build && npm start
cd backend && cargo run --release
```

## Configuration

### Backend (`backend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | `postgres://postgres:secret@localhost:55432/mybills` | pgrust connection string |
| `PORT` | `8080` | API listen port |
| `CORS_ORIGIN` | `http://localhost:3000` | Comma-separated allowed origins, or `*` |
| `SEED_DEMO` | `true` | Insert demo bills when the table is empty |

### Frontend (`frontend/.env.local`)

| Variable | Default | Description |
| --- | --- | --- |
| `BACKEND_URL` | `http://localhost:8080` | Rust API target for Next.js `/api/*` rewrites |

## API

`GET /api/health` and `POST /api/auth/login` are public. Every other route requires the `mybills_session` cookie (set by login, `HttpOnly`, 30 days) and returns `401` when it is missing or expired. Bill and summary routes operate on the session's active organization.

### Auth, organizations, and users

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/auth/login` | `{ "email", "password" }` → `{ user, organizations, activeOrgId }` and sets the session cookie |
| `POST` | `/api/auth/logout` | Ends the session and clears the cookie (`204`) |
| `GET` | `/api/auth/me` | Current user, organizations they belong to, and active organization |
| `POST` | `/api/auth/switch-org` | `{ "orgId" }` switches active organization (must be a member) and returns the updated payload |
| `POST` | `/api/orgs` | `{ "name" }` creates an organization owned by the caller and switches to it |
| `GET` | `/api/users` | Members of the active organization: `{ users: [...] }` |
| `POST` | `/api/users` | Add a member (`owner`/`admin` only): `{ name, email, password, role }`, role `admin` or `member` |
| `PATCH` | `/api/users/{id}` | Update name, role, and/or password (`owner`/`admin` only) |
| `DELETE` | `/api/users/{id}` | Remove a member from the active organization (`owner`/`admin` only) |

Role rules: the owner is the organization's creator and its `owner` role cannot be changed or removed; admins cannot edit or remove the owner, and `owner` is never an assignable role. Nobody can change their own role or remove themselves. Removing a user's last membership deletes the account and invalidates its sessions. `GET /api/users` is readable by any member (the UI hides management controls for members).

### Bills and summary

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | API + database status and version |
| `GET` | `/api/bills` | List bills in the active org. Query: `status` (`all`/`unpaid`/`paid`/`overdue`), `category`, `q`, `month` (`YYYY-MM`), `sort` (`dueDate`/`amount`/`createdAt`/`title`), `order` (`asc`/`desc`) |
| `POST` | `/api/bills` | Create a bill in the active org |
| `GET` | `/api/bills/{id}` | Get one bill (`404` if it belongs to another org) |
| `PATCH` | `/api/bills/{id}` | Update fields and/or `{ "paid": true \| false }` |
| `DELETE` | `/api/bills/{id}` | Delete a bill (`204`) |
| `GET` | `/api/summary?month=YYYY-MM` | Dashboard totals, category breakdown, 6-month trend, upcoming bills for the active org |

Bill shape (camelCase JSON):

```json
{
  "id": 2,
  "title": "Electricity",
  "vendor": "City Power",
  "amount": 132.4,
  "category": "Utilities",
  "dueDate": "2026-12-20",
  "paidAt": null,
  "notes": "",
  "status": "pending",
  "daysUntilDue": 2
}
```

`status` is derived: `paid` when `paidAt` is set, otherwise `overdue` when the due date is before today, otherwise `pending`. Validation errors return `{"error": "...", "field": "amount"}` with status `422`; other errors use `401` (signed out), `403` (not allowed), `404` (not found / other organization), and `409` (duplicate email).

## Database schema

```sql
CREATE TABLE organizations (
  id         BIGSERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id            BIGSERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE memberships (
  user_id    BIGINT NOT NULL,
  org_id     BIGINT NOT NULL,
  role       TEXT NOT NULL DEFAULT 'member',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, org_id)
);

CREATE TABLE sessions (
  token      TEXT PRIMARY KEY,
  user_id    BIGINT NOT NULL,
  org_id     BIGINT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE bills (
  id         BIGSERIAL PRIMARY KEY,
  org_id     BIGINT,
  title      TEXT NOT NULL,
  vendor     TEXT NOT NULL DEFAULT '',
  amount     NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  category   TEXT NOT NULL DEFAULT 'Other',
  due_date   DATE NOT NULL,
  paid_at    TIMESTAMPTZ,
  notes      TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Bills created before organizations existed get `org_id` backfilled on startup (they join the first organization). The amounts are stored as `NUMERIC(12,2)` in pgrust and cast to `float8` on read. SQL features used against pgrust: `RETURNING`, `ILIKE`, `FILTER (WHERE ...)`, `COALESCE`, `GROUP BY`, casts (`::float8`, `::numeric`), and `timestamptz`. Relations are kept in application code rather than SQL foreign keys for pgrust compatibility. Passwords are hashed with Argon2; session tokens are 256-bit random values stored in the `sessions` table and sent in an `HttpOnly` cookie.

### Resetting the data

```bash
docker compose down -v && docker compose up -d db   # wipes the pgrust volume
```

Then restart the backend to migrate and re-seed. A fresh database always gets the default organization and demo owner (`demo@mybills.app` / `mybills123`); `SEED_DEMO=false` skips the 33 demo bills (useful for an empty account after signing in).

## Notes

- pgrust is licensed AGPL-3.0; it runs here as a separate database server (Docker image `malisper/pgrust:v0.4-beta`).
- The frontend is responsive down to 390px wide and respects `prefers-reduced-motion`.
- `npm run lint` (ESLint) and `cargo build` both pass cleanly.
