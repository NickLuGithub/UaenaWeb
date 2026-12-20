#!/bin/sh
set -eu
umask 077
temporary=$(mktemp /backups/.uaena.XXXXXX)
file="/backups/uaena-$(date -u +%Y%m%dT%H%M%SZ)-${temporary##*.}.dump"
trap 'rm -f "$temporary"' EXIT
pg_dump -h db -U uaena -d uaena -Fc -f "$temporary"
mv "$temporary" "$file"
echo "$file"
