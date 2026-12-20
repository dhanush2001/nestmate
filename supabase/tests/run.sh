#!/usr/bin/env bash
# Runs the migration + security tests against a throwaway local Postgres.
# Usage: PGURL=postgres://postgres@localhost:5432/postgres supabase/tests/run.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
PGURL="${PGURL:-postgres://postgres@localhost:5432/postgres}"
DB="nestmate_test_$$"
psql "$PGURL" -qc "create database $DB" >/dev/null
trap 'psql "$PGURL" -qc "drop database if exists $DB" >/dev/null' EXIT
URL="${PGURL%/*}/$DB"
psql "$URL" -q -v ON_ERROR_STOP=1 -f "$DIR/supabase_stub.sql"
for f in "$DIR"/../migrations/*.sql; do psql "$URL" -q -v ON_ERROR_STOP=1 -f "$f"; done
psql "$URL" -q -v ON_ERROR_STOP=1 -f "$DIR/rls_test.sql"

# Sample data (seed.sql) on a fresh database
SEED_DB="${DB}_seed"
psql "$PGURL" -qc "create database $SEED_DB" >/dev/null
trap 'psql "$PGURL" -qc "drop database if exists $DB" >/dev/null; psql "$PGURL" -qc "drop database if exists $SEED_DB" >/dev/null' EXIT
SURL="${PGURL%/*}/$SEED_DB"
psql "$SURL" -q -v ON_ERROR_STOP=1 -f "$DIR/supabase_stub.sql"
for f in "$DIR"/../migrations/*.sql; do psql "$SURL" -q -v ON_ERROR_STOP=1 -f "$f"; done
psql "$SURL" -q -v ON_ERROR_STOP=1 -f "$DIR/../seed.sql"
psql "$SURL" -q -v ON_ERROR_STOP=1 -f "$DIR/seed_test.sql"
