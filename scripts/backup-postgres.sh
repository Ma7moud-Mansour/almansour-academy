#!/usr/bin/env bash
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL is required}"
BACKUP_DIR="${BACKUP_DIR:-/home/almansour/backups/postgres}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
case "$BACKUP_DIR" in "/"|"/home"|"/home/almansour") echo "Refusing unsafe BACKUP_DIR: $BACKUP_DIR" >&2; exit 1;; esac
mkdir -p -- "$BACKUP_DIR"
chmod 700 -- "$BACKUP_DIR"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="$BACKUP_DIR/almansour-$stamp.dump"
pg_dump --format=custom --no-owner --no-acl --file="$target" "$DATABASE_URL"
pg_restore --list "$target" >/dev/null
chmod 600 -- "$target"
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'almansour-*.dump' -mtime "+$BACKUP_RETENTION_DAYS" -delete
echo "Backup created: $target"
