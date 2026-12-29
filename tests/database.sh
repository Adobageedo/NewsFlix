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
# The image's initialization server accepts Unix sockets before the final TCP server starts.
is_ready=false
for attempt in {1..30}; do
 if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then is_ready=true; break; fi
 sleep 1
done
if [[ "$is_ready" != "true" ]]; then
 docker logs --tail 40 "$container"
 echo 'PostgreSQL did not become ready over TCP.' >&2
 exit 1
fi
docker exec "$container" psql -U postgres -v ON_ERROR_STOP=1 -c "DO \$\$ BEGIN IF NOT EXISTS(select 1 from pg_roles where rolname='anon') THEN CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; END IF; END \$\$;"
docker exec "$container" psql -U postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS prisme_test;'
docker exec "$container" psql -U postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE prisme_test;'
docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < tests/supabase-stubs.sql
for migration in supabase/migrations/*.sql; do
 docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < "$migration"
done
docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < tests/database.sql

docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < tests/admin-database.sql
docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < tests/source-database.sql

docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < tests/admin-operations.sql
docker exec -i "$container" psql -U postgres -d prisme_test -v ON_ERROR_STOP=1 < tests/vote-links.sql
