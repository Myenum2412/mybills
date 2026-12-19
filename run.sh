#!/usr/bin/env bash
# MyBills — single-file launcher: pgrust (Docker) + Rust API + Next.js frontend.
# Usage: ./run.sh [--dev] [--rebuild] [--no-db] [--no-logs]

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

# ----------------------------------------------------------------- options

MODE="prod"
START_DB=1
REBUILD=0
FOLLOW_LOGS=1

usage() {
  cat <<'EOF'
Usage: ./run.sh [options]

Starts everything MyBills needs with one command:
  1. pgrust database in Docker        (localhost:55432)
  2. Rust API                         (localhost:8080)
  3. Next.js frontend                 (localhost:3000)

Options:
  --dev        Run Next.js in dev mode instead of the production build
  --rebuild    Force a fresh frontend production build
  --no-db      Skip starting pgrust (reuse an already-running database)
  --no-logs    Don't stream API/web logs in this terminal
  -h, --help   Show this help

Environment overrides:
  PORT         Rust API port (default 8080)
  NEXT_PORT    Frontend port (default 3000)
  DB_PORT      Host port for pgrust (default 55432)
  DATABASE_URL Postgres connection string (default postgres://postgres:secret@127.0.0.1:55432/mybills)
  SEED_DEMO    Seed demo bills when empty (default true)
  CORS_ORIGIN  Allowed browser origins (default http://localhost:3000)

Logs: .run/backend.log, .run/frontend.log, .run/frontend-build.log
Press Ctrl+C to stop the API and web server. The pgrust container stays up
(its data persists in the Docker volume); stop it with: docker compose stop db
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --dev) MODE="dev" ;;
    --rebuild) REBUILD=1 ;;
    --no-db) START_DB=0 ;;
    --no-logs) FOLLOW_LOGS=0 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; echo >&2; usage >&2; exit 1 ;;
  esac
  shift
done

if [ -t 1 ]; then
  C_GREEN=$'\033[1;32m'; C_RED=$'\033[1;31m'; C_DIM=$'\033[2m'; C_RESET=$'\033[0m'
else
  C_GREEN=""; C_RED=""; C_DIM=""; C_RESET=""
fi

say() { printf '%s▸%s %s\n' "$C_GREEN" "$C_RESET" "$*"; }
note() { printf '%s  %s%s\n' "$C_DIM" "$*" "$C_RESET"; }
die() { printf '%s✗%s %s\n' "$C_RED" "$C_RESET" "$*" >&2; exit 1; }

# ------------------------------------------------------------ environment

if [ -f "$ROOT/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/.env"
  set +a
fi

export DB_PORT="${DB_PORT:-55432}"
export PORT="${PORT:-8080}"
export NEXT_PORT="${NEXT_PORT:-3000}"
export DATABASE_URL="${DATABASE_URL:-postgres://postgres:secret@127.0.0.1:${DB_PORT}/mybills}"
export CORS_ORIGIN="${CORS_ORIGIN:-http://localhost:${NEXT_PORT},http://127.0.0.1:${NEXT_PORT}}"
export SEED_DEMO="${SEED_DEMO:-true}"
export BACKEND_URL="${BACKEND_URL:-http://127.0.0.1:${PORT}}"

LOG_DIR="$ROOT/.run"
mkdir -p "$LOG_DIR"

# ---------------------------------------------------------------- helpers

port_open() {
  (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

wait_for_http() { # url, seconds
  local url="$1" limit="${2:-60}" i=0
  while [ "$i" -lt "$limit" ]; do
    if curl -fsS -o /dev/null "$url" 2>/dev/null; then return 0; fi
    sleep 1
    i=$((i + 1))
  done
  return 1
}

USE_SETSID=0
if command -v setsid >/dev/null 2>&1; then USE_SETSID=1; fi

BACK_PID=""
FRONT_PID=""
TAIL_PID=""

stop_proc() {
  local pid="${1:-}"
  [ -n "$pid" ] || return 0
  if [ "$USE_SETSID" = 1 ]; then kill -- "-$pid" 2>/dev/null || true; fi
  kill "$pid" 2>/dev/null || true
}

cleanup() {
  trap - EXIT
  stop_proc "$TAIL_PID"
  stop_proc "$FRONT_PID"
  stop_proc "$BACK_PID"
  wait 2>/dev/null || true
  printf '\n%s▸%s Stopped the API and web server. pgrust is still up — stop it with: docker compose stop db\n' \
    "$C_GREEN" "$C_RESET"
}
trap cleanup EXIT
trap 'exit 0' INT TERM

# Launch "$@" in its own process group (so the whole tree can be stopped)
# with output appended to a log file. Sets the global LAST_PID.
launch() { # logfile, workdir, command...
  local log="$1" dir="$2"
  shift 2
  if [ "$USE_SETSID" = 1 ]; then
    (cd "$dir" && exec setsid "$@") >"$log" 2>&1 &
  else
    (cd "$dir" && exec "$@") >"$log" 2>&1 &
  fi
  LAST_PID=$!
}

# ------------------------------------------------------------ prereqs

command -v docker >/dev/null 2>&1 || die "Docker is required (to run pgrust). Install Docker and try again."
command -v cargo >/dev/null 2>&1 || die "Rust/cargo is required. Install it from https://rustup.rs and try again."
command -v npm >/dev/null 2>&1 || die "Node.js/npm is required. Install Node 20+ and try again."
command -v curl >/dev/null 2>&1 || die "curl is required."

# ------------------------------------------------------------ 1. pgrust

if [ "$START_DB" = 1 ]; then
  if port_open "$DB_PORT"; then
    say "pgrust already reachable on 127.0.0.1:${DB_PORT} — reusing it."
  else
    docker info >/dev/null 2>&1 || die "Docker daemon isn't running. Start Docker and try again."
    say "Starting pgrust (malisper/pgrust:v0.4-beta) on port ${DB_PORT}…"

    if docker compose version >/dev/null 2>&1; then
      docker compose up -d db >/dev/null || die "docker compose up -d db failed."
    else
      # Fallback for installs without the compose plugin.
      if docker ps -a --format '{{.Names}}' | grep -qx 'mybills-pgrust'; then
        docker start mybills-pgrust >/dev/null || die "Could not start the mybills-pgrust container."
      else
        docker run -d --name mybills-pgrust \
          -e POSTGRES_USER=postgres \
          -e POSTGRES_PASSWORD=secret \
          -e POSTGRES_DB=mybills \
          -p "${DB_PORT}:5432" \
          -v mybills_pgrust-data:/var/lib/postgresql/data \
          malisper/pgrust:v0.4-beta >/dev/null || die "Could not start the pgrust container."
      fi
    fi

    # The TCP port opens before pgrust is ready to accept queries, so wait
    # for pg_isready to succeed inside the container.
    i=0
    while [ "$i" -lt 120 ]; do
      if docker exec mybills-pgrust pg_isready -U postgres -d mybills >/dev/null 2>&1; then break; fi
      sleep 1
      i=$((i + 1))
    done
    if ! docker exec mybills-pgrust pg_isready -U postgres -d mybills >/dev/null 2>&1; then
      echo "--- pgrust logs ---" >&2
      docker logs --tail 25 mybills-pgrust >&2 || true
      die "pgrust did not become ready on port ${DB_PORT}."
    fi
    if ! port_open "$DB_PORT"; then
      die "pgrust is running, but port ${DB_PORT} is not reachable on the host."
    fi
    say "pgrust is ready on 127.0.0.1:${DB_PORT}."
  fi
else
  port_open "$DB_PORT" || die "--no-db was passed but nothing is listening on port ${DB_PORT}."
  say "Using the existing database on 127.0.0.1:${DB_PORT}."
fi

# Check the app ports before doing any build work.
if port_open "$PORT"; then
  die "Port ${PORT} is already in use. Stop that process or run: PORT=<other port> ./run.sh"
fi
if port_open "$NEXT_PORT"; then
  die "Port ${NEXT_PORT} is already in use. Stop that process or run: NEXT_PORT=<other port> ./run.sh"
fi

# ------------------------------------------------------------ 2. backend

say "Building Rust API…"
if ! (cd "$ROOT/backend" && cargo build --quiet); then
  die "Rust build failed (see errors above)."
fi

say "Starting Rust API on http://localhost:${PORT}…"
launch "$LOG_DIR/backend.log" "$ROOT/backend" ./target/debug/mybills-api
BACK_PID=$LAST_PID

if ! wait_for_http "http://127.0.0.1:${PORT}/api/health" 45; then
  echo "--- backend log ---" >&2
  tail -n 30 "$LOG_DIR/backend.log" >&2 || true
  die "Rust API failed to start."
fi

# ------------------------------------------------------------ 3. frontend

if [ ! -d "$ROOT/frontend/node_modules" ]; then
  say "Installing frontend dependencies (first run only)…"
  (cd "$ROOT/frontend" && npm install --no-audit --no-fund) >"$LOG_DIR/frontend-install.log" 2>&1 || {
    tail -n 30 "$LOG_DIR/frontend-install.log" >&2 || true
    die "npm install failed."
  }
fi

if [ "$MODE" = "dev" ]; then
  say "Starting Next.js dev server on http://localhost:${NEXT_PORT}…"
  launch "$LOG_DIR/frontend.log" "$ROOT/frontend" npm run dev -- -p "$NEXT_PORT"
else
  NEED_BUILD=0
  if [ "$REBUILD" = 1 ] || [ ! -f "$ROOT/frontend/.next/BUILD_ID" ]; then
    NEED_BUILD=1
  elif [ -n "$(cd "$ROOT/frontend" && find src public next.config.ts postcss.config.mjs components.json package.json -newer .next/BUILD_ID -print -quit 2>/dev/null)" ]; then
    NEED_BUILD=1
  fi

  if [ "$NEED_BUILD" = 1 ]; then
    say "Building Next.js frontend…"
    if ! (cd "$ROOT/frontend" && npm run build) >"$LOG_DIR/frontend-build.log" 2>&1; then
      echo "--- frontend build log ---" >&2
      tail -n 30 "$LOG_DIR/frontend-build.log" >&2 || true
      die "Frontend build failed."
    fi
  else
    note "Frontend build is up to date."
  fi

  say "Starting Next.js on http://localhost:${NEXT_PORT}…"
  launch "$LOG_DIR/frontend.log" "$ROOT/frontend" npm start -- -p "$NEXT_PORT"
fi
FRONT_PID=$LAST_PID

if ! wait_for_http "http://127.0.0.1:${NEXT_PORT}/" 60; then
  echo "--- frontend log ---" >&2
  tail -n 30 "$LOG_DIR/frontend.log" >&2 || true
  die "Next.js failed to start."
fi

# ------------------------------------------------------------ ready

printf '\n%s━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━%s\n' "$C_GREEN" "$C_RESET"
printf '  %sMyBills is running%s\n\n' "$C_GREEN" "$C_RESET"
printf '  App        http://localhost:%s\n' "$NEXT_PORT"
printf '  API        http://localhost:%s/api/health\n' "$PORT"
printf '  Database   pgrust @ 127.0.0.1:%s (db: mybills)\n' "$DB_PORT"
printf '  Logs       .run/backend.log · .run/frontend.log\n'
printf '  Stop       Ctrl+C (pgrust container stays up)\n'
printf '%s━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━%s\n\n' "$C_GREEN" "$C_RESET"

if [ "$FOLLOW_LOGS" = 1 ]; then
  tail -n 0 -f "$LOG_DIR/backend.log" "$LOG_DIR/frontend.log" 2>/dev/null &
  TAIL_PID=$!
fi

# Keep running until Ctrl+C, or until one of the services dies.
while :; do
  if ! kill -0 "$BACK_PID" 2>/dev/null; then
    echo "Rust API exited unexpectedly:" >&2
    tail -n 30 "$LOG_DIR/backend.log" >&2 || true
    exit 1
  fi
  if ! kill -0 "$FRONT_PID" 2>/dev/null; then
    echo "Next.js exited unexpectedly:" >&2
    tail -n 30 "$LOG_DIR/frontend.log" >&2 || true
    exit 1
  fi
  sleep 1
done
