#!/usr/bin/env bash
# Show the HUD with demo data, or switch back to your real vault. Your real vault is never changed.
#   install/demo-vault.sh on     build ~/monosapiens-demo (fresh) and point the HUD at it
#   install/demo-vault.sh off    point the HUD back at ~/monosapiens
# Note: while the demo is on, chat and voice still use your real vault (Monosapiens itself isn't switched).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="${MS_APP:-$HOME/.monosapiens/app}"
CFG="$APP/server/config/server.yaml"
DEMO="$HOME/monosapiens-demo"; REAL="$HOME/monosapiens"
case "${1:-}" in
  on)  python3 "$APP/server/scripts/make_sample_vault.py" "$DEMO" >/dev/null; target="$DEMO" ;;
  off) target="$REAL" ;;
  *)   echo "usage: demo-vault.sh on|off"; exit 2 ;;
esac
/usr/bin/sed -i '' -E "/^monosapiens:/,/^[a-z]/ s|^(  vault:)[^#]*|\1 $target        |" "$CFG"
launchctl kickstart -k "gui/$(id -u)/com.monosapiens.voice"
echo "HUD now shows: $target"
