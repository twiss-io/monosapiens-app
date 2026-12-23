#!/bin/bash
# Refresh the dashboard of an existing Mac installation without rerunning setup.
set -eu
unset CDPATH
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
cd -P "$(dirname "$0")/.."
operation=install
case "${1:-}" in
  --restore) operation=restore ;;
  '') ;;
  *) printf 'Use --restore to undo this dashboard update.\n' >&2; exit 2 ;;
esac
/bin/bash ui/monosapien/planning/integration/Open-Cockpit.command --from-checkout "$operation"
if [[ "$operation" == install ]]; then
  open 'http://localhost:8765/hud/cockpit/?tour=all'
fi
