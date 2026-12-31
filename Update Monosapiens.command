#!/bin/bash
# Dashboard and service update for an existing Mac installation.
set -eu
unset CDPATH
export PATH=/usr/bin:/bin:/usr/sbin:/sbin LC_ALL=en_US.UTF-8
cd -P "$(dirname "$0")"
fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ "$(uname -s)" == Darwin && $EUID != 0 ]] || fail 'Run this on your Mac without sudo.'
python="$HOME/.monosapiens/app/server/.venv/bin/python"
[[ -x "$python" ]] || fail 'Open Monosapiens Setup first to finish installing this Mac.'

# Keep the input list fixed. Never let a supplied manifest choose which files to check.
files=(install/pair_phone.py server/mac_actions.py server/mac_pairing.py
       server/vault_api.py server/entities.py server/schema.json server/extract.py server/forget.py server/room_sync.py profile/plugins/monosapiens/entities.py profile/plugins/monosapiens/extract.py profile/plugins/monosapiens/filer.py profile/plugins/monosapiens/forget.py profile/plugins/monosapiens/plugin.yaml profile/plugins/monosapiens/schema.json profile/plugins/monosapiens/schemas.py profile/plugins/monosapiens/tools.py profile/plugins/monosapiens/room_sync.py profile/scripts/ms_noticed.py profile/SOUL.md profile/skills/monosapiens/ms-people/SKILL.md profile/skills/monosapiens/ms-coach/SKILL.md profile/plugins/monosapiens/__init__.py server/pages_api.py server/chat_approvals.py server/server.py
       server/requirements.txt server/hud/cockpit/memory-lane.html server/hud/cockpit/index.html)
for folder in app install server server/hud server/hud/cockpit profile profile/scripts profile/plugins profile/plugins/monosapiens profile/skills profile/skills/monosapiens profile/skills/monosapiens/ms-people profile/skills/monosapiens/ms-coach; do
  [[ -d "$folder" && ! -L "$folder" ]] || fail 'Extract the entire update into its own folder first.'
done
for file in "${files[@]}"; do
  [[ -f "$file" && -s "$file" && ! -L "$file" ]] || fail 'Files are missing or linked. Download a fresh update.'
done
if [[ -e .git || -L .git ]]; then
  for file in "${files[@]}"; do
    ref=$(git rev-parse --verify "HEAD:$file") || fail 'The Git checkout could not be verified.'
    [[ "$(git hash-object --no-filters -- "$file")" == "$ref" ]] ||
      fail 'The update files have local edits. Your installation is unchanged.'
  done
else
  pin=app/update.sha256
  [[ -f "$pin" && ! -L "$pin" ]] || fail 'Extract the complete GitHub ZIP first.'
  actual=$(shasum -a 256 "${files[@]}") || fail 'The update could not be verified.'
  [[ "$actual" == "$(cat "$pin")" ]] || fail 'This update does not match the ZIP. Download a fresh copy.'
fi

# The shared updater asks for confirmation, backs up changed files and
# waits for the local service before returning. Cancellation stops here.
printf '%s\n' 'Keep Monosapiens running and finish any active voice conversation first.'
"$python" -I -B -X utf8 install/pair_phone.py --voice
printf '%s\n' 'Update complete. Sign in on this Mac if asked. To replay the tour, say "Show me around."'
open 'http://localhost:8765/hud/cockpit/?open=devices&setup=phone'
