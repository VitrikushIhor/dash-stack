#!/bin/sh
# Creates the social_chat database and its user, and closes the core database to that user.
# Safe to run again: it also works on a volume that already has data, where the init scripts
# of the postgres image do not run. Connects as the administrator of the server.
set -eu

: "${POSTGRES_USER:?}" "${POSTGRES_PASSWORD:?}" "${SOCIAL_CHAT_DB_PASSWORD:?}"

export CORE_DB="${POSTGRES_DB:-$POSTGRES_USER}"
export PGUSER="$POSTGRES_USER" PGPASSWORD="$POSTGRES_PASSWORD" PGDATABASE="$CORE_DB"

psql --no-psqlrc --quiet --set ON_ERROR_STOP=1 <<'SQL'
\getenv core_db CORE_DB
\getenv password SOCIAL_CHAT_DB_PASSWORD

SELECT 'CREATE ROLE social_chat'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'social_chat') \gexec
ALTER ROLE social_chat WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'password';

SELECT 'CREATE DATABASE social_chat OWNER social_chat'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'social_chat') \gexec

-- PostgreSQL lets every user connect to every database by default.
REVOKE CONNECT, TEMPORARY ON DATABASE :"core_db" FROM PUBLIC;
REVOKE CONNECT, TEMPORARY ON DATABASE social_chat FROM PUBLIC;
SQL

echo "Database social_chat is ready."
