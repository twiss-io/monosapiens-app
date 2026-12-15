#!/usr/bin/env bash
# Use Monosapiens from anywhere: your other computers and phone reach this Mac's HUD over Tailscale, a private
# network between your own devices. Nothing is put on the public internet; the HUD access code still applies.
#   remote.sh status     one JSON line: installed, signed_in, https, serving, url, message
#   remote.sh get        open the Mac App Store page for Tailscale
#   remote.sh signin     open Tailscale (its menu-bar icon → Log in)
#   remote.sh enable     serve the HUD at https://<this-mac>.<tailnet>.ts.net:8443 (→ local 443) and its Hermes-dashboard
#                        proxy at :9444 (→ local 9443). Not 443/9443 themselves: Tailscale's listener would take those
#                        ports from the voice server the next time it restarts.
#                        with a real certificate, allow that name in the voice server, restart it.
#                        If the tailnet hasn't turned on HTTPS certificates yet: {"needs_url": …} to click once.
#   remote.sh disable    stop serving and forget the name
# Tailscale's own app does the network part; this only points it at the HUD. The Mac must be awake.
set -u
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
LOG="$HOME/Library/Logs/monosapiens-install.log"
APPDIR="${MS_APP_DIR:-$HOME/.monosapiens/app}"
STATE="$HOME/.monosapiens/remote.json"          # {"host": "<name>.ts.net"}: read by the voice server at start
MAP="8443:443 9444:9443"                          # tailnet port : local port (the HUD, its Hermes-dashboard proxy)
PORTS="8443 9444"
OLD_PORTS="443 9443"                              # what the first version served; cleared so the HUD gets its ports back

ts() {
  local c
  for c in "/Applications/Tailscale.app/Contents/MacOS/Tailscale" "$(command -v tailscale 2>/dev/null)"; do
    [ -n "$c" ] && [ -x "$c" ] && { "$c" "$@"; return $?; }
  done
  return 127
}
installed() { [ -d /Applications/Tailscale.app ] || command -v tailscale >/dev/null 2>&1; }

status() {
  if ! installed; then
    echo '{"installed":false,"signed_in":false,"https":false,"serving":false,"url":"","message":"Tailscale isn'"'"'t installed yet."}'
    return
  fi
  local st sv
  st="$(ts status --json 2>/dev/null)"; sv="$(ts serve status --json 2>/dev/null)"
  ST="$st" SV="$sv" PORTS="$PORTS" STATE="$STATE" python3 - <<'PY'
import json, os
def load(s):
    try:
        return json.loads(s or "{}") or {}
    except ValueError:
        return {}
st, sv = load(os.environ["ST"]), load(os.environ["SV"])
running = st.get("BackendState") == "Running"
host = ((st.get("Self") or {}).get("DNSName") or "").rstrip(".")
https = bool(st.get("CertDomains"))
tcp = {str(k) for k in (sv.get("TCP") or {})}
serving = running and all(p in tcp for p in os.environ["PORTS"].split())
try:
    saved = json.load(open(os.environ["STATE"])).get("host", "")
except (OSError, ValueError):
    saved = ""
ready = serving and host and saved == host
url = f"https://{host}:8443" if host else ""
msg = ("Open " + url + " on any of your devices signed in to Tailscale." if ready else
       "Signed in. Next: turn on access from anywhere." if running and https else
       "Signed in. Next: Turn on (the first time, Tailscale opens a page: click Enable for HTTPS)." if running else
       "Open Tailscale and log in." if not st else "Log in to Tailscale (its icon in the menu bar).")
if st.get("BackendState") == "Stopped":
    msg = "Tailscale is switched off. Switch it on from its menu-bar icon."
print(json.dumps({"installed": True, "signed_in": running, "https": https, "serving": serving, "ready": bool(ready),
                  "url": url if ready else "", "host": host, "message": msg}))
PY
}

save_host() {   # save_host NAME|"" : what the voice server accepts as the HUD's address from elsewhere
  mkdir -p "$(dirname "$STATE")"
  if [ -n "$1" ]; then printf '{"host": "%s"}\n' "$1" > "$STATE"; else rm -f "$STATE"; fi
  bash "$APPDIR/install/restart.sh" voice >>"$LOG" 2>&1 || true
}

enable() {
  installed || { echo '{"ready":false,"message":"Install Tailscale first."}'; return 1; }
  local host out p pid
  host="$(ts status --json 2>/dev/null | python3 -c 'import json,sys;print(((json.load(sys.stdin).get("Self") or {}).get("DNSName") or "").rstrip("."))' 2>/dev/null)"
  [ -n "$host" ] || { echo '{"ready":false,"message":"Log in to Tailscale first."}'; return 1; }
  for p in $OLD_PORTS; do ts serve --https="$p" off >>"$LOG" 2>&1 || true; done
  local m local_port
  for m in $MAP; do
    p="${m%%:*}"; local_port="${m##*:}"
    # `serve` waits for a click when the tailnet hasn't enabled HTTPS yet: give it a few seconds, then hand the link back
    out="$(mktemp)"
    ts serve --bg --yes --https="$p" "https+insecure://127.0.0.1:$local_port" >"$out" 2>&1 &
    pid=$!
    for _ in $(seq 1 20); do kill -0 "$pid" 2>/dev/null || break; sleep 0.5; done
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null
      cat "$out" >>"$LOG"
      local link; link="$(grep -Eo 'https://login\.tailscale\.com/[^ ]+' "$out" | head -1)"; rm -f "$out"
      [ -n "$link" ] && open "$link"
      printf '{"ready":false,"needs_url":"%s","message":"Tailscale needs HTTPS turned on for your network: click Enable on the page that opened, then press Turn on again."}\n' "$link"
      return 2
    fi
    wait "$pid"; local rc=$?
    cat "$out" >>"$LOG"
    if [ "$rc" != 0 ]; then
      local link; link="$(grep -Eo 'https://login\.tailscale\.com/[^ ]+' "$out" | head -1)"; rm -f "$out"
      if [ -n "$link" ]; then
        open "$link"
        printf '{"ready":false,"needs_url":"%s","message":"Tailscale needs HTTPS turned on for your network: click Enable on the page that opened, then press Turn on again."}\n' "$link"
        return 2
      fi
      echo '{"ready":false,"message":"Tailscale couldn'"'"'t serve the HUD. See the install log."}'; return 1
    fi
    rm -f "$out"
  done
  save_host "$host"
  status
}

disable() {
  if installed; then for p in $PORTS $OLD_PORTS; do ts serve --https="$p" off >>"$LOG" 2>&1 || true; done; fi
  save_host ""
  echo '{"ready":false,"message":"Access from other devices is off."}'
}

case "${1:-status}" in
  status) status ;;
  get) open "macappstore://apps.apple.com/app/tailscale/id1475387142" 2>/dev/null || open "https://tailscale.com/download/mac"; status ;;
  signin) open -a Tailscale 2>/dev/null || true; status ;;
  enable) enable ;;
  disable) disable ;;
  *) echo "usage: remote.sh status|get|signin|enable|disable" >&2; exit 2 ;;
esac
