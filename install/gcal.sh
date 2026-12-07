#!/usr/bin/env bash
# Google Calendar for the HUD's Calendar page. Usage: gcal.sh list START END | create (JSON on stdin) | delete ID
# Runs gcal.py with Hermes's own Python (it has the Google libraries the add-on uses).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
. "$HERE/hermes-python.sh"
[ -n "$HERMES_PY" ] || { echo '{"ok":false,"message":"Hermes is not installed."}'; exit 0; }
HERMES_AGENT="$HERMES_AGENT" exec "$HERMES_PY" -I "$HERE/gcal.py" "$@" 2> >(grep -v "^Preparing" >&2)
