#!/bin/sh
# Deploy the Worker from this Mac.
#   scripts/deploy.sh             the live Worker ryanlpeterman-dev (wrangler.jsonc)
#   scripts/deploy.sh preview     ryanlpeterman-dev-preview on workers.dev only
#                                 (wrangler.preview.jsonc)
# Each runs the build and the tests first. The Cloudflare token and account id
# are read from ~/.config/secrets/cloudflare at run time, passed to this one
# wrangler command through its environment and never printed.
set -eu
cd "$(dirname "$0")/.."

TARGET="${1:-production}"
SECRETS="$HOME/.config/secrets/cloudflare"
TOKEN_FILE="$SECRETS/links-api-token"
ACCOUNT_FILE="$SECRETS/account-id"

case "$TARGET" in
  production) CONFIG=wrangler.jsonc ;;
  preview) CONFIG=wrangler.preview.jsonc ;;
  *) echo "usage: scripts/deploy.sh [preview]" >&2; exit 2 ;;
esac

for f in "$TOKEN_FILE" "$ACCOUNT_FILE"; do
  if [ ! -s "$f" ]; then
    echo "deploy: $f is missing or empty (see ~/.config/secrets/REGISTRY.md)" >&2
    exit 1
  fi
done
if ! command -v wrangler >/dev/null 2>&1; then
  echo "deploy: wrangler is not installed (npm install -g wrangler)" >&2
  exit 1
fi

# The preview must never reach the zone: no routes, no custom domains, no D1.
if [ "$TARGET" = preview ]; then
  if grep -Eq '"(route|routes|custom_domain|d1_databases)"' "$CONFIG"; then
    echo "deploy: $CONFIG names a route, a custom domain or D1; refusing to deploy the preview" >&2
    exit 1
  fi
fi

npm run -s build
npm test

# A column the Worker writes and the log lacks would lose every row without a
# word (worker/log.js never throws), so the live log is asked first.
if [ "$TARGET" = production ]; then
  CLOUDFLARE_API_TOKEN="$(cat "$TOKEN_FILE")" CLOUDFLARE_ACCOUNT_ID="$(cat "$ACCOUNT_FILE")" \
    wrangler d1 execute links --remote --json --command "SELECT name FROM pragma_table_info('events')" | node scripts/check-columns.mjs
fi

echo "deploy: wrangler deploy -c $CONFIG"
CLOUDFLARE_API_TOKEN="$(cat "$TOKEN_FILE")" CLOUDFLARE_ACCOUNT_ID="$(cat "$ACCOUNT_FILE")" \
  wrangler deploy -c "$CONFIG"
