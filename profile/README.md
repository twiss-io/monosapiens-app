# Monosapiens profile

A Hermes profile: an AI chief of staff built on 12 life pillars, a private vault,
XP and streaks, and the 3D HUD in `server/hud/`.

| Part | Where |
|---|---|
| Personality | `SOUL.md` |
| Skills (10) | `skills/monosapiens/` |
| Tools: `hud_open`, `hud_close`, `hud_display`, `hud_dismiss`, `log_event`, `life_status`, `people_search`, `entity_get`, `entity_upsert`, `entity_link`, `wiki_note`, `forget`, `pillar_view` | `plugins/monosapiens/` |
| Entity schema (people, orgs, projects, money, goals) | `plugins/monosapiens/schema.json` (copy of `server/schema.json`) |
| Vault template (12 pillars) | `vault-template/` |
| Scripts: init vault, calendar sync, nightly "noticed" | `scripts/` |
| Cron: calendar every 15 min, sweep 23:30 (memory + chats → vault), noticed 23:50 (a laptop sleeps at night); brief + check-in ship paused | `cron/jobs.json` |

`plugins/monosapiens/life.py`, `entities.py` and `schema.json` are copies of the files in `server/` (the source).
After changing them run: `cp server/{life.py,entities.py,schema.json} profile/plugins/monosapiens/`.

## Install
```
hermes profile install ./profile --name monosapiens -y
hermes -p monosapiens plugins enable monosapiens               # user plugins install disabled
hermes -p monosapiens cron resume ca1e5c000001 && hermes -p monosapiens cron resume 0b5e7ed00001 && hermes -p monosapiens cron resume 5e3e9d000001   # cron installs paused
python3 ~/.hermes/profiles/monosapiens/scripts/ms_init_vault.py   # creates ~/monosapiens if missing
```
Then set `monosapiens.vault` in `server/config/server.yaml` and restart the voice server.
