#!/usr/bin/env bash
# Let Monosapiens use your Mac's apps (Hermes computer use, through the CuaDriver helper app).
#   computer-use.sh status                    one JSON line: installed, accessibility, screen_recording, ready, message
#   computer-use.sh open accessibility        start CuaDriver (so it's listed) and open System Settings → Accessibility
#   computer-use.sh open screen-recording     … and → Screen Recording
#   computer-use.sh ensure                    put Hermes's pinned CuaDriver.app in /Applications (macOS attributes the
#                                             two permissions to that copy); also run by the installer and updates
# Opening apps and websites works without any of this; it's for acting inside apps (click, type, read the screen).
set -u
export PATH="$HOME/.local/bin:$HOME/.hermes/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
LOG="$HOME/Library/Logs/monosapiens-install.log"
APP="/Applications/CuaDriver.app"
DRV="$APP/Contents/MacOS/cua-driver"

pinned() { find "$HOME/.hermes/tools" -maxdepth 2 -name CuaDriver.app -type d 2>/dev/null | sort | tail -1; }
ver() { /usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$1/Contents/Info.plist" 2>/dev/null; }

ensure() {
  local src; src="$(pinned)"
  if [ -z "$src" ]; then
    hermes computer-use install >>"$LOG" 2>&1 || true
    src="$(pinned)"
  fi
  [ -n "$src" ] || return 1
  if [ ! -d "$APP" ] || [ "$(ver "$src")" != "$(ver "$APP")" ]; then
    rm -rf "$APP" && ditto "$src" "$APP" >>"$LOG" 2>&1 || return 1
  fi
  "$DRV" telemetry disable >/dev/null 2>&1 || true      # no usage reporting from this Mac
  return 0
}

status() {
  if [ ! -x "$DRV" ]; then
    echo '{"installed":false,"accessibility":false,"screen_recording":false,"ready":false,"message":"The CuaDriver helper isn'"'"'t installed yet."}'
    return
  fi
  "$DRV" permissions status --json 2>/dev/null | python3 -c '
import json, sys
raw = sys.stdin.read()
try:
    d = json.loads(raw[raw.index("{"):])
except (ValueError, json.JSONDecodeError):
    d = {}
ax, sr = d.get("accessibility") is True, d.get("screen_recording") is True
msg = ("Monosapiens can use your apps. Each action still asks you first." if ax and sr else
       "Next: Screen Recording." if ax else "Start with Accessibility.")
print(json.dumps({"installed": True, "accessibility": ax, "screen_recording": sr, "ready": ax and sr, "message": msg}))'
}

pane() {
  case "$1" in
    accessibility) echo "Privacy_Accessibility" ;;
    screen-recording) echo "Privacy_ScreenCapture" ;;
    *) return 1 ;;
  esac
}

case "${1:-status}" in
  status) status ;;
  ensure) ensure && status ;;
  open)
    p="$(pane "${2:-}")" || { echo "usage: computer-use.sh open accessibility|screen-recording" >&2; exit 2; }
    ensure || { echo '{"installed":false,"ready":false,"message":"Couldn'"'"'t install the CuaDriver helper. See the install log."}'; exit 1; }
    open -g -a "$APP" >>"$LOG" 2>&1 || true            # running once puts CuaDriver in the list to switch on
    sleep 1
    open "x-apple.systempreferences:com.apple.preference.security?$p"
    status ;;
  grant)                                                # both screens, one after the other (older callers)
    ensure && open -g -a "$APP" >>"$LOG" 2>&1
    open "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility"
    status ;;
  *) echo "usage: computer-use.sh status|ensure|open accessibility|open screen-recording" >&2; exit 2 ;;
esac
