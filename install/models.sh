#!/usr/bin/env bash
# Choose the AI model for typing and for voice. Usage: models.sh list | set typing|voice PROVIDER MODEL
# Runs models.py with Hermes's own Python, which has Hermes's model lists.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
. "$HERE/hermes-python.sh"
[ -n "$HERMES_PY" ] || { echo '{"ok":false,"message":"Hermes is not installed."}'; exit 1; }
exec "$HERMES_PY" -I "$HERE/models.py" "$HERMES_AGENT" "$@" 2> >(grep -v "^Preparing" >&2)
