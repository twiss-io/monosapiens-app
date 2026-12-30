#!/usr/bin/env bash
# Live check of an installed Monosapiens: services, HUD and API, the Hermes dashboard, the data, the agent profile,
# the wiki and live updates. Read-only except that it runs the wiki pass once. Prints PASS/FAIL per check.
#   ~/.monosapiens/app/install/check.sh
set -u
export PATH="$HOME/.local/bin:$PATH"
T=$(grep '^JARVIS_HUD_TOKEN=' ~/.monosapiens/app/server/.env | cut -d= -f2-)
K=$(grep '^API_SERVER_KEY=' ~/.hermes/profiles/monosapiens/.env | cut -d= -f2-)
pass=0; fail=0
ok() { if [ "$2" = 0 ]; then printf "PASS  %s\n" "$1"; pass=$((pass+1)); else printf "FAIL  %s %s\n" "$1" "${3:-}"; fail=$((fail+1)); fi; }
code() { curl -sk -o /dev/null -w '%{http_code}' --max-time ${3:-30} -H "x-jarvis-token: $T" "$1" ; }

echo "== services"
for p in 8642 8765 443 8766 9443 9119; do lsof -nP -iTCP:$p -sTCP:LISTEN >/dev/null 2>&1; ok "port $p listening" $?; done
for l in com.monosapiens.voice ai.hermes.gateway; do launchctl print gui/$(id -u)/$l 2>/dev/null | grep -q "state = running"; ok "launchd $l running" $?; done
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $K" http://127.0.0.1:8642/p/monosapiens/v1/capabilities)" = 200 ]; ok "Hermes answers for profile monosapiens" $?
launchctl print gui/$(id -u)/com.monosapiens.dashboard 2>/dev/null | grep -q "run interval = 300"; ok "dashboard watchdog loaded (every 5 min)" $?
[ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:9119/)" = 200 ]; ok "Hermes dashboard answers" $?

echo "== HUD and API (GET)"
for u in /hud/ /hud/pages/settings.js /hud/pages/lifeos.js /api/life /api/entities /api/pillars/measures /api/pillars/01 /api/pillars/12 /api/providers /api/settings/app /api/settings/keys /api/connections /api/system /api/sources /api/vault/tasks /api/vault/people /api/vault/projects /api/vault/business /api/vault/pillars /api/vault/notes /api/vault/journal /api/automations /api/chats /api/memory /api/connectors /api/mcp /api/plugins /api/calendar /api/thread /api/usage; do
  c=$(code "http://localhost:8765$u" 90); [ "$c" = 200 ]; ok "GET $u" $? "($c)"; done
[ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8765/api/life)" = 401 ]; ok "API refuses requests without the HUD code" $?
[ "$(curl -s -o /dev/null -w '%{http_code}' -X PUT -H "x-jarvis-token: $T" -H 'Origin: https://evil.example' -H 'content-type: application/json' -d '{}' http://localhost:8765/api/settings/app)" = 403 ]; ok "writes from another website are refused" $?

echo "== Hermes dashboard through the proxy"
[ "$(curl -sk -o /dev/null -w '%{http_code}' https://127.0.0.1:9443/models)" = 401 ]; ok "dashboard proxy refuses without the HUD code" $?
for r in models env mcp channels pairing webhooks skills plugins config cron sessions analytics logs system profiles files; do
  c=$(code "https://127.0.0.1:9443/$r" 30); [ "$c" = 200 ]; ok "dashboard /$r" $? "($c)"; done

echo "== data"
curl -s -H "x-jarvis-token: $T" http://localhost:8765/api/entities | python3 -c "import json,sys;d=json.load(sys.stdin);sys.exit(0 if d['ok'] and not d['problems'] else 1)"; ok "entity index: no broken links" $?
curl -s -H "x-jarvis-token: $T" http://localhost:8765/api/life | python3 -c "import json,sys;d=json.load(sys.stdin);sys.exit(0 if d['ok'] and len(d['pillars'])==12 and sum(p['placeholders'] for p in d['pillars'])==0 else 1)"; ok "12 pillars, no placeholder answers" $?
curl -s -H "x-jarvis-token: $T" http://localhost:8765/api/providers | python3 -c "import json,sys;d=json.load(sys.stdin);sys.exit(0 if len(d['providers'])>=40 and d['typing'].get('provider') else 1)"; ok "AI providers: catalog + current model from this profile" $?

echo "== agent profile"
[ "$(hermes -p monosapiens config get tools.tool_search.enabled 2>&1 | tail -1)" = off ]; ok "plugin tools visible every turn" $?
n=$(hermes -p monosapiens curator status 2>&1 | grep -oE "locked \(([0-9]+)\)" | grep -oE "[0-9]+"); [ "${n:-0}" -ge 9 ]; ok "Monosapiens skills locked" $? "(${n:-0})"
[ -f ~/.hermes/profiles/monosapiens/skills/personal/ms-learned/SKILL.md ]; ok "ms-learned exists" $?
cd ~/.hermes/profiles/monosapiens/plugins/monosapiens 2>/dev/null && python3 -c "import sys;sys.path.insert(0,'.');import schemas;sys.exit(0 if set('hud_open hud_close hud_display hud_dismiss log_event life_status people_search entity_get entity_upsert entity_link wiki_note forget pillar_view'.split()).issubset(schemas.ALL) else 1)"; ok "plugin declares the required tools including People search" $?; cd ~
for j in ms-calendar-sync ms-wiki ms-noticed ms-nightly-sweep; do hermes -p monosapiens cron list 2>&1 | grep -B1 -A1 "Name:      $j" | grep -q "\[active\]"; ok "job $j active" $?; done
for id in ca1e5c000001 3c1f0e000001; do last=$(hermes -p monosapiens cron list 2>&1 | grep -A9 "$id" | grep "Last run"); [ -z "$last" ] || echo "$last" | grep -q " ok"; ok "job $id: last run ok (or not run yet)" $?; done

echo "== wiki and live updates"
hermes -p monosapiens cron run 3c1f0e000001 2>&1 | grep -q succeeded; ok "wiki pass runs" $?
for f in .system/index.md .system/SCHEMA.md .system/attention.md pillars/07-career/_overview.md; do [ -s ~/monosapiens/$f ]; ok "vault has $f" $?; done
cd ~/.monosapiens/app/server && .venv/bin/python - "$T" <<'PY'
import asyncio,json,sys,os,pathlib,websockets
async def main():
    async with websockets.connect(f"ws://localhost:8765/ws?token={sys.argv[1]}") as ws:
        await asyncio.sleep(1.5); os.utime(pathlib.Path.home()/"monosapiens/.system/xp-ledger.jsonl",None)
        while True:
            m=json.loads(await asyncio.wait_for(ws.recv(),8))
            if m.get("type")=="life_changed": return 0
try: sys.exit(asyncio.run(main()))
except Exception: sys.exit(1)
PY
ok "live push to the HUD (life_changed)" $?; cd ~
echo
echo "RESULT: $pass passed, $fail failed"
