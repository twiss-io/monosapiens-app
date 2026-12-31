#!/bin/bash
# Existing Monosapiens installation, separate feature checkout. Never enables a tunnel.
set -eu
unset CDPATH
export PATH=/usr/bin:/bin:/usr/sbin:/sbin LC_ALL=en_US.UTF-8
cd -P "$(dirname "$0")/.."
fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ "$(uname -s)" == Darwin && $EUID != 0 ]] || fail 'Run this on your Mac without sudo.'
python="$HOME/.monosapiens/app/server/.venv/bin/python"
[[ -x "$python" ]] || fail 'Open Monosapiens Setup first to finish installing this Mac.'
for file in install/pair_phone.py server/mac_actions.py server/mac_pairing.py server/vault_api.py server/entities.py server/schema.json server/extract.py server/forget.py server/room_sync.py profile/plugins/monosapiens/entities.py profile/plugins/monosapiens/extract.py profile/plugins/monosapiens/filer.py profile/plugins/monosapiens/forget.py profile/plugins/monosapiens/plugin.yaml profile/plugins/monosapiens/schema.json profile/plugins/monosapiens/schemas.py profile/plugins/monosapiens/tools.py profile/plugins/monosapiens/room_sync.py profile/scripts/ms_noticed.py profile/SOUL.md profile/skills/monosapiens/ms-people/SKILL.md profile/skills/monosapiens/ms-coach/SKILL.md profile/plugins/monosapiens/__init__.py server/pages_api.py server/chat_approvals.py server/server.py server/requirements.txt server/hud/cockpit/memory-lane.html server/hud/cockpit/index.html; do
  ref=$(git rev-parse --verify "HEAD:$file") || fail 'Run this from the updated Git checkout.'
  [[ -f "$file" && ! -L "$file" && "$(git hash-object --no-filters -- "$file")" == "$ref" ]] ||
    fail 'The update files have local edits. Your installation is unchanged.'
done
# Update Voice opens the dashboard itself, only after a successful update.
if [[ "${1:-}" == --voice ]]; then
  exec "$python" -I -B -X utf8 install/pair_phone.py --voice
fi
"$python" -I -B -X utf8 install/pair_phone.py --interactive
printf '%s\n' 'Sign in on this Mac if asked, then use the camera on your phone to scan the pairing code.'
open 'http://localhost:8765/hud/cockpit/?open=devices'
