"""Write today's events to <vault>/.cache/calendar-today.json for the HUD.

Uses the google-workspace skill's google_api.py. Prints nothing on success (cron-quiet).
"""
import datetime as dt
import json
import os
import subprocess
import sys
from pathlib import Path

home = Path(os.environ.get("HERMES_HOME", Path.home() / ".hermes"))
_rel = "skills/productivity/google-workspace/scripts/google_api.py"
# The profile's own copy first (installed by Monosapiens), then the one bundled with Hermes.
api = next((p for p in (home / _rel, Path.home() / ".hermes/hermes-agent" / _rel) if p.exists()), home / _rel)
vault = Path(os.path.expanduser(os.environ.get("MONOSAPIENS_VAULT", "~/monosapiens")))
out = vault / ".cache" / "calendar-today.json"
if not api.exists():
    sys.exit("google-workspace skill not installed; calendar not synced.")

now = dt.datetime.now().astimezone()
start = now.replace(hour=0, minute=0, second=0, microsecond=0)
res = subprocess.run([sys.executable, str(api), "calendar", "list", "--start", start.isoformat(),
                      "--end", (start + dt.timedelta(days=1)).isoformat()], capture_output=True, text=True, timeout=60)
if res.returncode:
    sys.exit(f"calendar list failed: {res.stderr.strip()[:200]}")
try:
    raw = json.loads(res.stdout)
except ValueError:
    sys.exit("calendar list did not return JSON")
items = raw.get("items", raw) if isinstance(raw, dict) else raw

ICON = [("lunch", "fork"), ("dinner", "fork"), ("coffee", "fork"), ("1:1", "user"), ("sync", "users"),
        ("review", "diamond"), ("gym", "heartpulse"), ("call", "users")]
events = []
for it in items or []:
    s = (it.get("start") or {})
    s = s.get("dateTime") or s.get("date") if isinstance(s, dict) else s
    e = (it.get("end") or {})
    e = e.get("dateTime") or e.get("date") if isinstance(e, dict) else e
    try:
        sd = dt.datetime.fromisoformat(str(s).replace("Z", "+00:00")).astimezone()
        ed = dt.datetime.fromisoformat(str(e).replace("Z", "+00:00")).astimezone() if e else sd
    except ValueError:
        continue
    title = it.get("summary") or it.get("title") or "(no title)"
    icon = next((i for k, i in ICON if k in title.lower()), "calendar")
    events.append({"start": sd.strftime("%H:%M"), "title": title, "icon": icon,
                   "done": ed < now, "now": sd <= now < ed})
events.sort(key=lambda x: x["start"])
out.parent.mkdir(parents=True, exist_ok=True)
tmp = out.with_suffix(".tmp")
tmp.write_text(json.dumps({"synced": now.isoformat(timespec="seconds"), "events": events}, ensure_ascii=False))
tmp.replace(out)
