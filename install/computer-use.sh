#!/usr/bin/env bash
# Let Monosapiens use your Mac's apps (Hermes computer use, through the CuaDriver helper).
#   computer-use.sh status   one JSON line: {"installed":bool,"ready":bool,"message":...}
#   computer-use.sh grant    install the helper if needed, open the two macOS permission screens
#                            (Accessibility and Screen Recording, for CuaDriver), then report status
# Opening apps and websites works without this; it's for acting inside apps (click, type, read the screen).
set -u
export PATH="$HOME/.local/bin:$HOME/.hermes/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
LOG="$HOME/Library/Logs/monosapiens-install.log"

status() {
  if ! command -v hermes >/dev/null 2>&1; then echo '{"installed":false,"ready":false,"message":"Hermes isn'"'"'t installed."}'; return; fi
  if ! hermes computer-use status >>"$LOG" 2>&1; then
    echo '{"installed":false,"ready":false,"message":"The computer-use helper isn'"'"'t installed yet."}'; return
  fi
  if hermes computer-use doctor >>"$LOG" 2>&1; then
    echo '{"installed":true,"ready":true,"message":"Monosapiens can use your apps. Each action still asks you first."}'
  else
    echo '{"installed":true,"ready":false,"message":"Allow CuaDriver under Accessibility and Screen Recording (System Settings → Privacy & Security)."}'
  fi
}

case "${1:-status}" in
  status) status ;;
  grant)
    hermes computer-use status >>"$LOG" 2>&1 || hermes computer-use install >>"$LOG" 2>&1
    hermes computer-use permissions grant >>"$LOG" 2>&1 || true
    open "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"
    sleep 1
    open "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"
    status ;;
  *) echo "usage: computer-use.sh status|grant" >&2; exit 2 ;;
esac
