#!/usr/bin/env bash
# Score the extractor with a real model through Hermes (uses your sign-in; reads nothing from your vault).
#   tools/extract-eval/run.sh [model] [case ids…]
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
. "$REPO/install/hermes-python.sh"
[ -n "$HERMES_PY" ] || { echo "Hermes isn't installed."; exit 1; }
cd "$HERE" && HERMES_HOME="$HOME/.hermes/profiles/${MS_PROFILE:-monosapiens}" exec "$HERMES_PY" -I -c '
import sys, runpy; sys.path.insert(0, sys.argv[1]); import hermes_bootstrap
sys.argv = [sys.argv[2]] + sys.argv[3:]; runpy.run_path(sys.argv[0], run_name="__main__")' "$HERMES_AGENT" "$HERE/run.py" "$@"
