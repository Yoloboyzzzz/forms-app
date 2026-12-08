#!/usr/bin/env bash
# Runs the migrations and the RLS tests on a throwaway Postgres in Docker. Nothing touches a Supabase project.
set -euo pipefail
cd "$(dirname "$0")/.."

name=forms-rls-test
docker rm -f "$name" >/dev/null 2>&1 || true
docker run -d --name "$name" -e POSTGRES_PASSWORD=local-only postgres:17-alpine >/dev/null
trap 'docker rm -f "$name" >/dev/null' EXIT

# TCP only answers once the real server runs (the init server listens on the socket alone).
until docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 1; done

export PGPASSWORD=local-only

cat tests/stubs.sql migrations/*.sql | docker exec -i -e PGPASSWORD="$PGPASSWORD" "$name" psql -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1 -q >/dev/null
docker exec -i -e PGPASSWORD="$PGPASSWORD" "$name" psql -h 127.0.0.1 -U postgres < tests/rls.test.sql 2>&1 | sed 's/^NOTICE:  //'
echo "All database tests passed."
