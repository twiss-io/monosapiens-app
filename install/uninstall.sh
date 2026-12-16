#!/usr/bin/env bash
# Remove Monosapiens from this Mac. Backs up first; your vault stays unless you ask.
#
#   install/uninstall.sh                 remove Monosapiens + Hermes; keep the vault (~/monosapiens) in place
#   install/uninstall.sh --vault         also move the vault into the backup (a fresh install starts empty)
#   install/uninstall.sh --keep-hermes   remove only Monosapiens's parts; Hermes and its other profiles stay
#   add --yes to skip the question
#
# Backup: ~/monosapiens-backup-<date>/  (Hermes data incl. sign-ins and chat history, Monosapiens settings,
# keys and conversation, logs, and the vault when --vault). Nothing in it is uploaded anywhere.
set -u
VAULT_TOO=0; KEEP_HERMES=0; YES=0
for a in "$@"; do
  case "$a" in
    --vault) VAULT_TOO=1 ;; --keep-hermes) KEEP_HERMES=1 ;; --yes|-y) YES=1 ;;
    -h|--help) sed -n 2,11p "$0"; exit 0 ;;
    *) echo "unknown option: $a" >&2; exit 2 ;;
  esac
done
export PATH="$HOME/.local/bin:$HOME/.hermes/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
PROFILE="${MS_PROFILE:-monosapiens}"
B="$HOME/monosapiens-backup-$(date +%Y-%m-%d-%H%M)"
U="$(id -u)"

echo "This removes Monosapiens$([ $KEEP_HERMES = 1 ] && echo "" || echo " and Hermes") from this Mac."
echo "  Backup goes to: $B"
[ $VAULT_TOO = 1 ] && echo "  Your vault (~/monosapiens) is moved into the backup." || echo "  Your vault (~/monosapiens) stays where it is."
if [ $YES = 0 ]; then read -r -p "Continue? [y/N] " ok; [ "$ok" = y ] || [ "$ok" = Y ] || { echo "Nothing changed."; exit 0; }; fi

mkdir -p "$B/logs" && chmod 700 "$B"
echo "• Backing up"
( cd "$HOME" && [ -d .hermes ] && tar -czf "$B/hermes-data.tgz" --exclude='.hermes/hermes-agent' --exclude='.hermes/tools' \
    --exclude='.hermes/installs' --exclude='.hermes/cache' --exclude='*/node_modules' .hermes 2>/dev/null )
( cd "$HOME" && [ -d .monosapiens ] && tar -czf "$B/monosapiens-app-data.tgz" --exclude='.monosapiens/app/server/.venv' \
    --exclude='.monosapiens/bin' --exclude='.monosapiens/src' --exclude='__pycache__' .monosapiens 2>/dev/null )
chmod 600 "$B"/*.tgz 2>/dev/null
mv "$HOME"/Library/Logs/monosapiens-*.log "$B/logs/" 2>/dev/null

echo "• Stopping Monosapiens's services"
pkill -f "MonosapiensSetup" 2>/dev/null
for l in com.monosapiens.voice com.monosapiens.dashboard com.monosapiens.update; do
  launchctl bootout "gui/$U/$l" 2>/dev/null; rm -f "$HOME/Library/LaunchAgents/$l.plist"
done

echo "• Turning off access from other devices (Tailscale itself stays; it's your app)"
for p in 8443 9444 443 9443; do /Applications/Tailscale.app/Contents/MacOS/Tailscale serve --https="$p" off >/dev/null 2>&1; done
rm -f "$HOME/.monosapiens/remote.json"

echo "• Stopping your own domain's tunnel (Cloudflare). The tunnel and DNS records stay in your Cloudflare account"
launchctl bootout "gui/$U/com.monosapiens.cloudflared" 2>/dev/null
rm -f "$HOME/Library/LaunchAgents/com.monosapiens.cloudflared.plist" "$HOME/.monosapiens/cloudflare.json"
rm -rf "$HOME/.monosapiens/cloudflare"

echo "• Removing the computer-use helper (CuaDriver) and its two macOS switches"
pkill -f CuaDriver 2>/dev/null
if [ -d /Applications/CuaDriver.app ]; then          # reset while the app is still there, or macOS can't find it
  tccutil reset Accessibility com.trycua.driver >/dev/null 2>&1
  tccutil reset ScreenCapture com.trycua.driver >/dev/null 2>&1
  rm -rf /Applications/CuaDriver.app
fi
rm -rf "$HOME/.cua-driver"

if [ $KEEP_HERMES = 1 ]; then
  echo "• Removing the $PROFILE profile (Hermes stays)"
  hermes profile delete "$PROFILE" --yes >/dev/null 2>&1 || rm -rf "$HOME/.hermes/profiles/$PROFILE"
  hermes gateway restart >/dev/null 2>&1 || true
else
  echo "• Uninstalling Hermes"
  command -v hermes >/dev/null 2>&1 && hermes uninstall --full --yes >/dev/null 2>&1
  rm -rf "$HOME/.hermes"                                # its uninstall keeps named profiles; they're in the backup
fi

echo "• Removing Monosapiens's app folder"
rm -rf "$HOME/.monosapiens"
if [ $VAULT_TOO = 1 ] && [ -d "$HOME/monosapiens" ]; then mv "$HOME/monosapiens" "$B/vault"; fi

echo
echo "Done. Backup: $B"
echo "To install again, open Monosapiens Setup."
[ $VAULT_TOO = 0 ] && [ -d "$HOME/monosapiens" ] && echo "Your vault is still at ~/monosapiens; Setup will use it."
exit 0
