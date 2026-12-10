#!/usr/bin/env bash
# Restart Monosapiens reliably: Hermes's gateway, then the voice server, and wait until both answer.
#   install/restart.sh            restart both
#   install/restart.sh voice      only the voice server (after a server/ or hud/ change)
# launchd alone isn't enough: the gateway's KeepAlive only revives a crash (not a clean restart), and a freshly
# loaded voice service can stay loaded without running. This checks and nudges both.
set -u
PROFILE="${MS_PROFILE:-monosapiens}"
LABEL="com.monosapiens.voice"
LOG="$HOME/Library/Logs/monosapiens-install.log"
PORT="$(grep -s '^API_SERVER_PORT=' "$HOME/.hermes/.env" | cut -d= -f2-)"; PORT="${PORT:-8642}"
KEY="$(grep -s '^API_SERVER_KEY=' "$HOME/.hermes/profiles/$PROFILE/.env" | cut -d= -f2-)"
HUD="$(grep -s '^JARVIS_HUD_TOKEN=' "$HOME/.monosapiens/app/server/.env" | cut -d= -f2-)"

hermes_ok() { [ "$(/usr/bin/curl -s -o /dev/null -w '%{http_code}' --max-time 2 -H "Authorization: Bearer $KEY" "http://127.0.0.1:$PORT/p/$PROFILE/v1/capabilities")" = 200 ]; }
voice_ok() { /usr/bin/curl -fs --max-time 3 -H "X-Jarvis-Token: $HUD" "http://127.0.0.1:8765/api/life" | grep -q '"ok": *true'; }

if [ "${1:-all}" != voice ]; then
  echo "Restarting Hermes…"
  hermes gateway restart >>"$LOG" 2>&1 || true
  for i in $(seq 1 90); do
    hermes_ok && break
    if [ "$i" = 10 ] || [ "$i" = 40 ]; then pgrep -f "hermes.*gateway" >/dev/null 2>&1 || hermes gateway start >>"$LOG" 2>&1 || true; fi
    sleep 1
  done
  hermes_ok && echo "  Hermes is answering." || { echo "  Hermes didn't come back. See $LOG and ~/.hermes/logs/gateway.error.log"; exit 1; }
fi

echo "Restarting the voice server…"
launchctl kickstart -k "gui/$(id -u)/$LABEL" >>"$LOG" 2>&1 || launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/$LABEL.plist" >>"$LOG" 2>&1
for i in $(seq 1 60); do
  voice_ok && { echo "  Voice server is answering: http://localhost:8765/hud/"; break; }
  [ "$i" = 20 ] && launchctl kickstart "gui/$(id -u)/$LABEL" >>"$LOG" 2>&1
  sleep 2
done
voice_ok || { echo "  The voice server didn't answer. See ~/Library/Logs/monosapiens-voice.log"; exit 1; }

# Hermes's settings dashboard (Settings → Everything in Hermes). Restarting Hermes can stop it; start it again.
if launchctl print "gui/$(id -u)/com.monosapiens.dashboard" >/dev/null 2>&1; then
  echo "Checking Hermes's dashboard…"
  for i in $(seq 1 45); do
    [ "$(/usr/bin/curl -s -o /dev/null -w '%{http_code}' --max-time 2 http://127.0.0.1:9119/)" = 200 ] && { echo "  Dashboard is answering."; exit 0; }
    [ "$i" = 1 ] || [ "$i" = 20 ] && launchctl kickstart "gui/$(id -u)/com.monosapiens.dashboard" >>"$LOG" 2>&1
    sleep 2
  done
  echo "  The dashboard didn't answer. See ~/Library/Logs/monosapiens-dashboard.log"; exit 1
fi
