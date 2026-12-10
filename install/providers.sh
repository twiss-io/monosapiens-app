#!/usr/bin/env bash
# AI providers for Settings: catalog, accounts, keys, fallbacks. Usage: providers.sh list | add-key P [LABEL] | remove P TARGET | fallbacks
# Runs providers.py with Hermes's own Python, which has Hermes's model lists.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
. "$HERE/hermes-python.sh"
[ -n "$HERMES_PY" ] || { echo '{"ok":false,"message":"Hermes is not installed."}'; exit 1; }
exec "$HERMES_PY" -I "$HERE/providers.py" "$HERMES_AGENT" "$@" 2> >(grep -v "^Preparing" >&2)
