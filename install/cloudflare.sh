#!/usr/bin/env bash
# Your own domain: open the HUD at https://hud.example.com from any computer, through a Cloudflare Tunnel.
# The tunnel connects out from this Mac, so no port is opened and nothing clashes with the voice server.
# Unlike Tailscale this is on the public internet: the HUD access code is the lock, and Cloudflare Access
# (an email login in front, set up in Cloudflare's dashboard) is strongly recommended.
#   cloudflare.sh status        one JSON line: installed, signed_in, ready, host, url, message
#   cloudflare.sh get           download cloudflared (Cloudflare's signed, notarized build) to ~/.monosapiens/bin
#   cloudflare.sh signin        open Cloudflare in the browser to pick the domain this Mac may use (writes ~/.cloudflared/cert.pem)
#   cloudflare.sh enable HOST   create the tunnel "monosapiens-<mac>", point HOST (the HUD) and HOST's "-dash" sibling
#                               (its Hermes-dashboard proxy) at it, run it at login, allow HOST in the voice server
#   cloudflare.sh disable       stop the tunnel and forget the name (the DNS records and tunnel stay in Cloudflare)
set -u
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
LOG="$HOME/Library/Logs/monosapiens-install.log"
APPDIR="${MS_APP_DIR:-$HOME/.monosapiens/app}"
BIN="$HOME/.monosapiens/bin/cloudflared"
DIR="$HOME/.monosapiens/cloudflare"
CONF="$DIR/config.yml"
STATE="$HOME/.monosapiens/cloudflare.json"      # {"host": "...", "dash": "..."}: read by the voice server at start
CERT="$HOME/.cloudflared/cert.pem"
LABEL="com.monosapiens.cloudflared"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
TEAM="68WVV388M8"                                # Cloudflare Inc.'s Apple Developer ID

j() { python3 -c 'import json,sys; print(json.dumps(dict(zip(sys.argv[1::2], sys.argv[2::2]))))' "$@"; }
cf() { "$BIN" "$@"; }
installed() { [ -x "$BIN" ]; }
running() { launchctl print "gui/$(id -u)/$LABEL" 2>/dev/null | grep -q "state = running"; }
saved() { python3 -c 'import json,sys
try: print(json.load(open(sys.argv[1])).get(sys.argv[2],""))
except Exception: print("")' "$STATE" "$1"; }
# The id of this Mac's tunnel NAME, or "". cloudflared marks a live tunnel's deleted_at with Go's zero time
# (0001-01-01…), so only a real date counts as deleted.
tunnel_id() {
  cf tunnel list --output json --name "$1" 2>>"$LOG" | python3 -c 'import json,sys
raw=sys.stdin.read(); i=raw.find("[")
try: ts=json.loads(raw[i:]) if i>=0 else []
except ValueError: ts=[]
live=[t for t in ts or [] if t.get("name")==sys.argv[1] and str(t.get("deleted_at") or "0001").startswith("0001")]
print(live[0]["id"] if live else "")' "$1" 2>/dev/null
}
dash_of() { local h="$1"; echo "${h%%.*}-dash.${h#*.}"; }   # hud.example.com → hud-dash.example.com (same certificate level)

status() {
  local host; host="$(saved host)"
  local inst=false si=false ready=false
  installed && inst=true
  [ -f "$CERT" ] && si=true
  [ -n "$host" ] && running && ready=true
  local msg
  if ! installed; then msg="Get Cloudflare's tunnel app first (one download)."
  elif [ ! -f "$CERT" ]; then msg="Next: sign in to Cloudflare and pick the domain to use."
  elif [ "$ready" = true ]; then msg="Open https://$host on any computer. Add Cloudflare Access in front of it so only your email can reach it."
  elif [ -n "$host" ]; then msg="The tunnel for $host isn't running. Press Turn on again."
  else msg="Signed in. Next: type the address to use (for example hud.yourdomain.com) and press Turn on."
  fi
  python3 - "$inst" "$si" "$ready" "$host" "$msg" <<'PY'
import json, sys
inst, si, ready, host, msg = sys.argv[1:]
print(json.dumps({"installed": inst == "true", "signed_in": si == "true", "ready": ready == "true", "host": host,
                  "url": f"https://{host}" if ready == "true" else "", "message": msg}))
PY
}

get() {
  local arch tmp
  arch="$(uname -m)"; [ "$arch" = x86_64 ] && arch=amd64
  tmp="$(mktemp -d)"
  if ! /usr/bin/curl -fsSL --max-time 300 -o "$tmp/cf.tgz" \
       "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-$arch.tgz" >>"$LOG" 2>&1 \
     || ! tar -xzf "$tmp/cf.tgz" -C "$tmp" cloudflared >>"$LOG" 2>&1; then
    rm -rf "$tmp"; j ok "" message "Couldn't download Cloudflare's tunnel app. Check the internet and try again."; return 1
  fi
  if ! codesign --verify --strict "$tmp/cloudflared" >>"$LOG" 2>&1 \
     || ! codesign -dv "$tmp/cloudflared" 2>&1 | grep -q "TeamIdentifier=$TEAM"; then
    rm -rf "$tmp"; j ok "" message "The download wasn't signed by Cloudflare, so it wasn't installed."; return 1
  fi
  mkdir -p "$(dirname "$BIN")"; mv -f "$tmp/cloudflared" "$BIN"; chmod 755 "$BIN"; rm -rf "$tmp"
  status
}

signin() {
  installed || { j ok "" message "Get Cloudflare's tunnel app first."; return 1; }
  [ -f "$CERT" ] && { status; return; }
  # `tunnel login` opens the browser and waits for the domain to be picked; leave it running on its own
  local out; out="$(mktemp)"
  nohup "$BIN" tunnel login >"$out" 2>&1 </dev/null &
  local link=""
  for _ in $(seq 1 20); do
    link="$(grep -Eo 'https://dash\.cloudflare\.com/argotunnel[^ ]*' "$out" | head -1)"; [ -n "$link" ] && break; sleep 0.5
  done
  [ -n "$link" ] && open "$link"
  j ok "1" message "Cloudflare opened in your browser: pick the domain, press Authorize. This card updates by itself."
}

enable() {
  local host="${1:-}"
  host="$(printf %s "$host" | tr 'A-Z' 'a-z' | sed -E 's#^https?://##; s#/.*$##')"
  if ! printf %s "$host" | grep -Eq '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' || [ "${host#*.}" = "$host" ]; then
    j ready "" message "Type a full address, for example hud.yourdomain.com."; return 1
  fi
  [ "$(printf %s "$host" | tr -cd . | wc -c | tr -d ' ')" -ge 2 ] || { j ready "" message "Use a name under your domain, for example hud.yourdomain.com, not the domain itself."; return 1; }
  case "$host" in *.ts.net|*.trycloudflare.com|*.local) j ready "" message "Use an address on your own domain."; return 1 ;; esac
  installed || { j ready "" message "Get Cloudflare's tunnel app first."; return 1; }
  [ -f "$CERT" ] || { j ready "" message "Sign in to Cloudflare first."; return 1; }
  local dash name id creds
  dash="$(dash_of "$host")"
  name="monosapiens-$(scutil --get LocalHostName 2>/dev/null | tr 'A-Z' 'a-z' | tr -cd 'a-z0-9-' | cut -c1-40)"
  [ "$name" = "monosapiens-" ] && name="monosapiens-mac"
  id="$(tunnel_id "$name")"
  if [ -z "$id" ]; then
    local err; err="$(cf tunnel create "$name" 2>&1)"; local rc=$?; printf '%s\n' "$err" >>"$LOG"
    [ $rc = 0 ] || printf %s "$err" | grep -qi "already exists" \
      || { j ready "" message "Cloudflare couldn't create the tunnel: $(printf %s "$err" | grep -iE 'err|fail' | tail -1 | cut -c1-160)"; return 1; }
    id="$(tunnel_id "$name")"
  fi
  creds="$HOME/.cloudflared/$id.json"
  [ -n "$id" ] && [ -f "$creds" ] || { j ready "" message "This Mac lacks the tunnel's key (made on another Mac?). Delete the tunnel $name in Cloudflare, then Turn on again."; return 1; }
  local h
  for h in "$host" "$dash"; do
    cf tunnel route dns --overwrite-dns "$id" "$h" >>"$LOG" 2>&1 \
      || { j ready "" message "Cloudflare couldn't point $h at this Mac. Is that domain in the Cloudflare account you signed in with?"; return 1; }
  done
  mkdir -p "$DIR"
  cat > "$CONF" <<EOF
# Written by Monosapiens (install/cloudflare.sh). The HUD and its Hermes-dashboard proxy use self-signed certificates here.
tunnel: $id
credentials-file: $creds
ingress:
  - hostname: $host
    service: https://127.0.0.1:443
    originRequest: {noTLSVerify: true}
  - hostname: $dash
    service: https://127.0.0.1:9443
    originRequest: {noTLSVerify: true}
  - service: http_status:404
EOF
  mkdir -p "$(dirname "$PLIST")"
  cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$BIN</string><string>tunnel</string><string>--no-autoupdate</string>
    <string>--config</string><string>$CONF</string><string>run</string></array>
  <key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/monosapiens-cloudflared.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/monosapiens-cloudflared.log</string>
</dict></plist>
EOF
  launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || true
  launchctl bootstrap "gui/$(id -u)" "$PLIST" >>"$LOG" 2>&1 || { j ready "" message "The tunnel didn't start. See the install log."; return 1; }
  printf '{"host": "%s", "dash": "%s"}\n' "$host" "$dash" > "$STATE"
  bash "$APPDIR/install/restart.sh" voice >>"$LOG" 2>&1 || true
  status
}

disable() {
  launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || true
  rm -f "$PLIST" "$STATE"
  bash "$APPDIR/install/restart.sh" voice >>"$LOG" 2>&1 || true
  j ready "" message "Your domain no longer reaches this Mac."
}

case "${1:-status}" in
  status) status ;;
  get) get ;;
  signin) signin ;;
  enable) enable "${2:-}" ;;
  disable) disable ;;
  *) echo "usage: cloudflare.sh status|get|signin|enable HOST|disable" >&2; exit 2 ;;
esac
