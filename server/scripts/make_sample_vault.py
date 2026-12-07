"""Build a SAMPLE Monosapiens vault for previewing the HUD (never your real one).

    python3 server/scripts/make_sample_vault.py /tmp/ms-sample-vault

Copies profile/vault-template and fills it with made-up data matching the
Jem OS mockup: a person called Jeremy, a 34-day streak, varied pillars.
"""
import datetime as dt
import json
import random
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "server"))
import life  # noqa: E402

dest = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/ms-sample-vault")
if dest.exists():
    shutil.rmtree(dest)
shutil.copytree(ROOT / "profile" / "vault-template", dest)
rnd = random.Random(7)
today = dt.date.today()

# how far along each pillar is: (answered of 5, card fields filled, notes, updated days ago)
SHAPE = {
    "01-faith": (3, 2, 3, 9), "02-identity": (5, 3, 6, 4), "03-health": (4, 3, 5, 2),
    "04-time": (5, 3, 8, 1), "05-people": (5, 3, 10, 0), "06-learning": (4, 2, 6, 6),
    "07-career": (5, 3, 9, 3), "08-brand": (2, 1, 3, 21), "09-work": (5, 3, 10, 0),
    "10-finance": (5, 3, 7, 0), "11-lifestyle": (3, 2, 4, 12), "12-legacy": (1, 1, 1, 48),
}
for folder, (ans, card, notes, ago) in SHAPE.items():
    f = dest / folder
    ob = (f / "onboarding.md").read_text()
    n = 0

    def fill(m):
        global n
        n += 1
        return m.group(0) + (" Sample answer." if n <= ans else "")
    (f / "onboarding.md").write_text(re.sub(r"  A:", fill, ob))
    rd = (f / "README.md").read_text()
    for field in life.CARD_FIELDS[:card]:
        rd = rd.replace(f"{field}: \n", f"{field}: sample {field.replace('_', ' ')}\n", 1)
    rd = rd.replace("updated: \n", f"updated: {(today - dt.timedelta(days=ago)).isoformat()}\n", 1)
    (f / "README.md").write_text(rd)
    for i in range(notes):
        (f / f"note-{i + 1}.md").write_text(f"---\ntype: note\nupdated: {today}\n---\nSample note {i + 1}.\n")

(dest / "00-core/profile.md").write_text(
    "---\ntype: profile\nalias: Jeremy\ninitials: JT\ntimezone: Asia/Singapore\nsetup: done\nonboarding: in-progress\n"
    f"updated: {today}\n---\n# Profile\n")
(dest / "00-core/tasks.md").write_text("""---
type: tasks
updated: {d}
---
# Tasks

- [x] Send meeting notes to Xavier #SuperCane
- [x] Update ESPE AI feature list (v2) #Esperanza
- [ ] Draft SuperCane proposal (final) #SuperCane
- [ ] Review Biohackk 2027 strategy #Biohackk ⭐
- [ ] Prepare AP townhall talking points #AP
""".format(d=today))
(dest / "00-core/ecosystem.md").write_text("""---
type: ecosystem
---
# Ecosystem

## Axcel Partners | Strategy · Advisory · Ecosystem
## Axcel In Business
- TWISS
- WeFound
- WorkJoy Group
- Glouu
- Techflouu
- War Studio
- Pixie Pitch
## Axcel Ventures
- Biohackk
- BeFound
- SuperCane
- The Edu Experience
## Axcel Capital
- Esperanza Fintech
- IP Strategy
""")
(dest / ".cache/calendar-today.json").write_text(json.dumps({"synced": f"{today}T12:05:00+08:00", "events": [
    {"start": "09:30", "title": "Axcel Partners – Team Sync", "icon": "users", "done": True, "pillars": ["09"]},
    {"start": "11:30", "title": "SuperCane – Retainer Discussion", "icon": "cube", "done": True, "pillars": ["09", "10"]},
    {"start": "12:30", "title": "Lunch with Xavier", "icon": "fork", "amount": "S$324.80", "now": True, "pillars": ["05", "10"]},
    {"start": "15:00", "title": "Esperanza – Product / AI Review", "icon": "diamond", "pillars": ["07", "09"]},
    {"start": "17:30", "title": "1:1 – Jeremy", "icon": "user", "pillars": ["05"]},
]}, ensure_ascii=False))
(dest / ".cache/noticed.json").write_text(json.dumps({"items": [
    {"kind": "Missing", "text": "Legacy & Stewardship is only 15% known and hasn't been touched in 48 days.", "pillar": "12"},
    {"kind": "Opportunity", "text": "Branding is your weakest working pillar; Career (07) feeds it. Turn this week's Esperanza win into a post?", "pillar": "08"},
    {"kind": "Info needed", "text": "Esperanza regulatory update (MENA). Would you like me to retrieve the latest?", "pillar": "09"},
]}, ensure_ascii=False))

# ledger: 34-day check-in streak (a gap 36 days ago), plus everyday activity
KINDS = [("capture", ["09"]), ("capture", ["10"]), ("meeting", ["05", "09"]), ("task_done", ["07"]),
         ("capture", ["03"]), ("task_done", ["09"]), ("meeting", ["05"]), ("capture", ["06"]),
         ("pillar_review", ["04"]), ("capture", ["02"]), ("task_done", ["03"]), ("capture", ["11"])]
for back in range(60, 0, -1):
    day = today - dt.timedelta(days=back)
    if back != 35:
        life.log_event("checkin", rnd.sample(["03", "04", "05", "01", "06", "11"], 2),
                       "Evening check-in", dest, f"{day}T22:{rnd.randint(0, 50):02d}:00+08:00")
    for _ in range(rnd.randint(1, 4)):
        k, p = rnd.choice(KINDS)
        life.log_event(k, p, "", dest, f"{day}T{rnd.randint(9, 18):02d}:{rnd.randint(0, 59):02d}:00+08:00")
    if day.weekday() == 6:
        life.log_event("weekly_review", ["04"], "Weekly review", dest, f"{day}T20:00:00+08:00")
for f in ("02-identity", "04-time", "05-people", "07-career", "09-work", "10-finance"):
    life.log_event("onboarding_complete", [f[:2]], "Onboarding finished", dest, f"{today - dt.timedelta(days=50)}T10:00:00+08:00")
for e in [("meeting", ["09"], "Esperanza – Product / AI Review prep", "09:40"),
          ("capture", ["10"], "Logged expense: S$324.80 (Lunch)", "13:02"),
          ("meeting", ["05", "10", "09"], "Analysed meeting: Lunch with Xavier", "13:05"),
          ("task_done", ["09"], "Send meeting notes to Xavier", "13:20")]:
    life.log_event(e[0], e[1], e[2], dest, f"{today}T{e[3]}:00+08:00")

s = life.snapshot(dest)
print(f"sample vault at {dest}: overall Lv {s['overall']['level']}, streak {s['streak']['days']}")
for p in s["pillars"]:
    print(f"  {p['id']} {p['title']:<24} {p['pct']:>3}%  Lv {p['level']:>2}  ({p['into']}/{p['need']})")
