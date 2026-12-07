"""Nightly: write <vault>/.cache/noticed.json (the HUD's 'AI Noticed' card). No model calls."""
import datetime as dt
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "plugins" / "monosapiens"))
import life  # noqa: E402

s = life.snapshot()
if not s.get("ok"):
    sys.exit(s.get("error"))
today = dt.date.fromisoformat(s["today"])
P = s["pillars"]
items = []
stale = sorted((p for p in P if not p["updated"] or (today - dt.date.fromisoformat(p["updated"])).days > 30),
               key=lambda p: p["pct"])
if stale:
    p = stale[0]
    age = f"hasn't been touched in {(today - dt.date.fromisoformat(p['updated'])).days} days" if p["updated"] else "has never been updated"
    items.append({"kind": "Missing", "text": f"{p['title']} is only {p['pct']}% known and {age}.", "pillar": p["id"]})
for i, p in enumerate(P):
    up = P[i - 1]
    if p["pct"] < 60 and up["pct"] >= 85:
        items.append({"kind": "Opportunity", "pillar": p["id"],
                      "text": f"{up['title']} is strong ({up['pct']}%) and feeds {p['title']} ({p['pct']}%). Turn one {up['gives']} win into {p['gives']}?"})
        break
gaps = [p for p in P if p["answered"] < p["total"]]
if gaps:
    p = min(gaps, key=lambda p: p["answered"])
    items.append({"kind": "Info needed", "pillar": p["id"],
                  "text": f"{p['total'] - p['answered']} onboarding questions left for {p['title']}. Five minutes now?"})
out = Path(s["vault"]) / ".cache" / "noticed.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps({"built": s["today"], "items": items[:3]}, ensure_ascii=False))
