#!/usr/bin/env bash
set -eu
umask 077
export PATH="$PWD/node_modules/@embedded-postgres/linux-x64/native/bin:$PATH"
mkdir -p .local
if ! test -f .env; then
printf "APP_KEY=%s\nAPP_ORIGIN=http://127.0.0.1:3415\nDATABASE_URL=postgresql://fieldwork:%s@127.0.0.1:55435/postgres\nLOCAL_PREVIEW=1\n" "$(openssl rand -hex 32)" "$(openssl rand -hex 20)" > .env
fi
grep -q "^PREVIEW_KEY=" .env || printf "PREVIEW_KEY=%s\n" "$(openssl rand -hex 20)" >> .env
if ! test -f .local/pg/PG_VERSION; then
initdb -U fieldwork -D .local/pg --auth=scram-sha-256 --pwfile=<(sed -n 's|DATABASE_URL=postgresql://[^:]*:\(.*\)@127.*|\1|p' .env) --encoding=UTF8 --locale=C
fi
if ! pg_ctl -D .local/pg status >/dev/null; then
pg_ctl -D .local/pg -l "$PWD/.local/postgres.log" -o "-p 55435 -h 127.0.0.1 -k $PWD/.local" start
fi
