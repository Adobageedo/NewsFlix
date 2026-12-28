#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Dedicated disposable test database only; never use a hosted project.
container=prisme-db
if ! docker inspect "$container" >/dev/null 2>&1; then
 docker run --name "$container" -e POSTGRES_PASSWORD=prisme-local-only -p 127.0.0.1:54322:5432 -d postgres:17-alpine
elif [[ "$(docker inspect -f '{{.State.Running}}' "$container")" != "true" ]]; then
 docker start "$container" >/dev/null
fi
for attempt in {1..30}; do if docker exec "$container" pg_isready -U postgres >/dev/null 2>&1; then break; fi; sleep 1; done
docker exec "$container" psql -U postgres -v ON_ERROR_STOP=1 -c "DO \$\$ BEGIN IF NOT EXISTS(select 1 from pg_roles where rolname='anon') THEN CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; END IF; END \$\$;"
docker exec "$container" psql -U postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS prisme_test;'
docker exec "$container" psql -U postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE prisme_test;'
docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < tests/supabase-stubs.sql
for migration in supabase/migrations/*.sql; do
 docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < "$migration"
done
docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < tests/database.sql

docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < tests/admin-database.sql
