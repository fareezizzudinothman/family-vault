#!/usr/bin/env bash
# Creates .env from .env.example with random local passwords. Never overwrites.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -e .env ]]; then
  echo ".env already exists; leaving it unchanged."
  exit 0
fi

umask 077
sed -e "s/^DB_PASSWORD=$/DB_PASSWORD=$(openssl rand -hex 24)/" \
    -e "s/^DB_OWNER_PASSWORD=$/DB_OWNER_PASSWORD=$(openssl rand -hex 24)/" \
    .env.example > .env
echo "Created .env with generated local passwords."
