#!/usr/bin/env bash
# Skills, tools, plugins and schedules for the HUD Plugins page. Usage: hermes-admin.sh list | set KIND ID on|off
# Runs hermes_admin.py with Hermes's own Python.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
. "$HERE/hermes-python.sh"
[ -n "$HERMES_PY" ] || { echo '{"ok":false,"message":"Hermes is not installed."}'; exit 1; }
exec "$HERMES_PY" -I "$HERE/hermes_admin.py" "$HERMES_AGENT" "$@" 2> >(grep -v "^Preparing" >&2)
