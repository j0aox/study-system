#!/usr/bin/env bash
# Sobe um Postgres temporário, aplica as migrações e roda os testes. Requer binários do Postgres 15+.
set -euo pipefail
cd "$(dirname "$0")/.."
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}"
D=$(mktemp -d); PORT=${PGPORT:-55432}
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi }
[ "$(id -u)" = 0 ] && chown postgres "$D"
run "$BIN/initdb -D $D/db -U postgres >/dev/null"
run "$BIN/pg_ctl -D $D/db -o '-p $PORT -k $D' -l $D/log -w start >/dev/null"
trap 'run "$BIN/pg_ctl -D $D/db -w stop >/dev/null"; rm -rf "$D"' EXIT
for f in tests/stub.sql migrations/*.sql tests/test.sql; do
  psql -q -h "$D" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -d postgres -f "$f" >/dev/null || { echo "falhou em $f"; exit 1; }
done
echo "TESTES DE BANCO: OK"
