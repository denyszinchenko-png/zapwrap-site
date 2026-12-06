#!/usr/bin/env bash
# Deploy the quote-notify Edge Function and point the insert trigger at it.
# One-time prerequisite on this Mac: `supabase login` (opens the browser).
# Secrets come from ~/.zapwrap/zapwrap-secrets.env and never touch the repo.
set -euo pipefail
cd "$(dirname "$0")/.."
ENV="$HOME/.zapwrap/zapwrap-secrets.env"
get() { (grep "^$1=" "$ENV" || true) | head -1 | cut -d= -f2- | sed "s/^['\"]//; s/['\"]$//"; }
REF="$(get SUPABASE_PROJECT_REF)"; TOKEN="$(get TELEGRAM_BOT_TOKEN)"; CHAT="$(get TELEGRAM_CHAT_ID)"
DBPW="$(get SUPABASE_DB_PASSWORD)"; SECRET="$(get ZW_WEBHOOK_SECRET)"
if [ -z "$SECRET" ]; then
  SECRET="$(openssl rand -hex 24)"
  printf 'ZW_WEBHOOK_SECRET=%s\n' "$SECRET" >> "$ENV"
  echo "generated ZW_WEBHOOK_SECRET and saved it to $ENV"
fi
[ -n "$REF" ] && [ -n "$TOKEN" ] && [ -n "$CHAT" ] || { echo "missing secrets in $ENV"; exit 1; }

supabase --workdir dev functions deploy quote-notify --project-ref "$REF" --no-verify-jwt --use-api
supabase --workdir dev secrets set --project-ref "$REF" \
  TELEGRAM_BOT_TOKEN="$TOKEN" TELEGRAM_CHAT_ID="$CHAT" ZW_WEBHOOK_SECRET="$SECRET"

TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT
sed "s/PUT_PROJECT_REF_HERE/$REF/; s/PUT_WEBHOOK_SECRET_HERE/$SECRET/" dev/supabase-quote-webhook.sql > "$TMP"
supabase --workdir dev link --project-ref "$REF" -p "$DBPW" >/dev/null
supabase --workdir dev db query --linked -f "$TMP"
echo "done: trigger now posts to the quote-notify function"
