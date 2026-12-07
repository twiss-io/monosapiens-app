# Sourced by the connect helpers and install.sh: find Hermes's own Python (it carries
# Hermes's libraries via hermes_bootstrap). Sets HERMES_AGENT and HERMES_PY ("" if missing).
HERMES_AGENT="${HERMES_AGENT_DIR:-$HOME/.hermes/hermes-agent}"
HERMES_PY="$(sed -n 's/^exec \([^ ]*python3[^ ]*\) .*/\1/p' "$HERMES_AGENT/.hermes/bin/hermes" 2>/dev/null | head -1)"
[ -x "$HERMES_PY" ] || HERMES_PY=""
