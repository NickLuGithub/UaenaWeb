#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ -e .env ]; then
  echo '已存在 .env，請使用現有設定。'
  exit 0
fi
umask 077
db_password=$(openssl rand -hex 24)
admin_password=$(openssl rand -hex 16)
temporary=$(mktemp .env.local.XXXXXX)
trap 'rm -f "$temporary"' EXIT
sed -e "s/^POSTGRES_PASSWORD=$/POSTGRES_PASSWORD=$db_password/" \
    -e "s/^ADMIN_PASSWORD=$/ADMIN_PASSWORD=$admin_password/" .env.example > "$temporary"
ln "$temporary" .env
echo '已建立 .env。請在本機查看 ADMIN_EMAIL 與 ADMIN_PASSWORD。'
