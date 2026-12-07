#!/usr/bin/env bash
# Connect Telegram to Monosapiens. Usage: connect-telegram.sh [token] [--json]
# (no args: new bot by QR code; token: a bot you already made in @BotFather)
# Runs connect_telegram.py with Hermes's own Python, which already has its pairing code.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
. "$HERE/hermes-python.sh"
if [ -z "$HERMES_PY" ]; then
  msg="Hermes isn't installed where expected ($HERMES_AGENT)."
  if printf "%s\n" "$@" | grep -qx -- --json; then printf '{"event":"error","message":"%s"}\n' "$msg"; else echo "✗ $msg"; fi
  exit 1
fi
exec "$HERMES_PY" -I "$HERE/connect_telegram.py" "$HERMES_AGENT" "$@"
