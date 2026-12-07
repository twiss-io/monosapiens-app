#!/usr/bin/env bash
# Connect your own Google account to Monosapiens through Hermes's Google add-on.
# Usage: connect-google.sh status|find-file|store PATH|sign-in [--json]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
. "$HERE/hermes-python.sh"
if [ -z "$HERMES_PY" ]; then
  msg="Hermes isn't installed where expected ($HERMES_AGENT)."
  case " $* " in *" --json "*) printf '{"event":"error","message":"%s","step":null}\n' "$msg" ;; *) echo "✗ $msg" ;; esac
  exit 1
fi
exec "$HERMES_PY" -I "$HERE/connect_google.py" "$HERMES_AGENT" "$@"
