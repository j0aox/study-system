#!/usr/bin/env bash
# PostgreSQL temporário isolado; requer PostgreSQL 15+.
set -euo pipefail
cd "$(dirname "$0")/.."
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}"
D=$(mktemp -d)
PORT=${PGPORT:-55432}
if [ "$(id -u)" = 0 ]; then
  DBUSER=postgres
  chown postgres "$D"
  run() { su postgres -c "$*"; }
else
  DBUSER="$(id -un)"
  run() { bash -c "$*"; }
fi
run "$BIN/initdb -D $D/db -U $DBUSER >/dev/null"
run "$BIN/pg_ctl -D $D/db -o '-p $PORT -k $D' -l $D/log -w start >/dev/null"
cleanup() {
  run "$BIN/pg_ctl -D $D/db -w stop >/dev/null"
  rm -rf "$D"
}
trap cleanup EXIT
for f in tests/stub.sql migrations/*.sql tests/test.sql; do
  psql -q -h "$D" -p "$PORT" -U "$DBUSER" -v ON_ERROR_STOP=1 -d postgres -f "$f" >/dev/null || {
    echo "falhou em $f"
    exit 1
  }
done
echo "TESTES DE BANCO: OK"
