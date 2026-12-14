"""Monosapiens life model: reads the vault and returns everything the HUD shows.

Pure standard library, no model calls, so the HUD can poll it every few seconds.
The Monosapiens profile only WRITES the vault (notes, journal, tasks, the XP
ledger); this module only READS it. Two numbers per pillar:

  completeness %  how well the vault knows this pillar (stops at 100)
  level / XP      how much the person shows up (never tops out)
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
from pathlib import Path

# Vault layout (structure 2). The root stays small: Home.md, pillars/, library/, journal/, inbox/, raw/.
#   pillars/   the 12 pillar folders (overview, card, questions, notes) and 00-core (profile, tasks, projects)
#   library/   every entry, one folder per type (schema.json `folder`)
#   .system/   Monosapiens' own files: vault.yaml, SCHEMA.md, index.md, log.md, attention.md, templates/, ledgers
PILLARS_DIR = "pillars"
CORE = "pillars/00-core"
SYSTEM = ".system"


def pillar_dir(v, folder: str) -> Path:
    """A pillar's folder: `01-faith` -> <vault>/pillars/01-faith."""
    return Path(v) / PILLARS_DIR / folder


def is_vault(v) -> bool:
    return (Path(v) / SYSTEM / "vault.yaml").exists()


PILLARS = [
    ("01", "01-faith", "Faith & Inner Compass", "direction"),
    ("02", "02-identity", "Personal Identity & Life Vision", "clarity"),
    ("03", "03-health", "Health & Longevity", "capacity"),
    ("04", "04-time", "Time & Energy Mastery", "allocation"),
    ("05", "05-people", "Family, People & Relationships", "access"),
    ("06", "06-learning", "Personal Development & Capability Stack", "skill"),
    ("07", "07-career", "Professional & Career Architecture", "credibility"),
    ("08", "08-brand", "Personal Branding & Authority", "visibility"),
    ("09", "09-work", "Work, Business & Opportunities", "opportunity"),
    ("10", "10-finance", "Finance & Wealth", "resources"),
    ("11", "11-lifestyle", "Lifestyle, Recreation & Material", "fulfilment"),
    ("12", "12-legacy", "Legacy, Stewardship & Succession", "meaning"),
]

# XP rules. The agent never invents XP: it logs an event kind, the server prices it.
XP_RULES = {
    "checkin": 20,          # evening check-in, keeps the streak
    "weekly_review": 50,
    "meeting": 15,
    "pillar_review": 15,
    "task_done": 10,
    "capture": 5,
    "milestone": 100,
    "onboarding_complete": 100,
    "streak_bonus": 50,     # every 7th streak day, split across all pillars
}
UNCAPPED = {"milestone", "onboarding_complete", "streak_bonus"}
DAILY_CAP = 60              # XP per pillar per day from capped kinds

# completeness weights (sum 100)
W_ONBOARD, W_CARD, W_NOTES, W_FRESH = 40, 25, 20, 15
CARD_FIELDS = ("why", "goals", "current_state")
FRESH_DAYS, NOTES_FULL = 30, 10


def vault_path(cfg_path: str | None = None) -> Path:
    return Path(os.path.expanduser(cfg_path or os.environ.get("MONOSAPIENS_VAULT") or "~/monosapiens"))


# ---------------------------------------------------------------- parsing helpers
def _front(text: str) -> tuple[dict, str]:
    """Tiny YAML-frontmatter reader: flat `key: value` and `key: [a, b]` only."""
    if not text.startswith("---"):
        return {}, text
    end = text.find("\n---", 3)
    if end < 0:
        return {}, text
    meta: dict = {}
    for line in text[3:end].splitlines():
        m = re.match(r"^([A-Za-z_][\w-]*):\s*(.*)$", line)
        if not m:
            continue
        k, v = m.group(1), m.group(2).strip()
        if v.startswith("[") and v.endswith("]"):
            meta[k] = [x.strip().strip("'\"") for x in v[1:-1].split(",") if x.strip()]
        else:
            meta[k] = v.strip("'\"")
    return meta, text[end + 4:]


def _read(p: Path) -> str:
    try:
        return p.read_text(encoding="utf-8")
    except OSError:
        return ""


def _date(s: str) -> dt.date | None:
    try:
        return dt.date.fromisoformat(str(s)[:10])
    except ValueError:
        return None


def level_for(xp: int, base: int = 100, step: int = 50) -> dict:
    """Level 1 at 0 XP; going from level n to n+1 costs base + step*(n-1)."""
    lv, need, rest = 1, base, xp
    while rest >= need:
        rest -= need
        lv += 1
        need = base + step * (lv - 1)
    return {"level": lv, "into": rest, "need": need}


# ---------------------------------------------------------------- pieces
def _ledger(v: Path) -> list[dict]:
    out = []
    for line in _read(v / ".system" / "xp-ledger.jsonl").splitlines():
        try:
            e = json.loads(line)
        except ValueError:
            continue
        if isinstance(e, dict) and e.get("kind") in XP_RULES:
            out.append(e)
    return out


def _price(events: list[dict]) -> tuple[dict, list[dict]]:
    """Apply XP rules and the per-pillar daily cap. Returns xp per pillar + priced events."""
    xp = {pid: 0 for pid, *_ in PILLARS}
    capped_today: dict[tuple[str, str], int] = {}
    priced = []
    for e in sorted(events, key=lambda e: str(e.get("ts", ""))):
        kind, day = e["kind"], str(e.get("ts", ""))[:10]
        pills = [p for p in (e.get("pillars") or []) if p in xp] or ["04"]
        if kind == "streak_bonus":
            pills = list(xp)
        amount = XP_RULES[kind]
        share = max(1, round(amount / len(pills)))
        gained = 0
        for p in pills:
            add = share
            if kind not in UNCAPPED:
                used = capped_today.get((p, day), 0)
                add = max(0, min(share, DAILY_CAP - used))
                capped_today[(p, day)] = used + add
            xp[p] += add
            gained += add
        priced.append({**e, "pillars": pills, "xp": gained})
    return xp, priced


def _streak(v: Path, events: list[dict], today: dt.date) -> dict:
    days = {str(e.get("ts", ""))[:10] for e in events if e["kind"] == "checkin"}
    jdir = v / "journal"
    if jdir.exists():
        for f in jdir.rglob("*.md"):
            d = _date(f.stem)
            if d:
                days.add(d.isoformat())
    run, cur = 0, today
    if cur.isoformat() not in days:          # today not checked in yet: count up to yesterday
        cur -= dt.timedelta(days=1)
    while cur.isoformat() in days:
        run += 1
        cur -= dt.timedelta(days=1)
    last9 = [(today - dt.timedelta(days=i)).isoformat() in days for i in range(8, -1, -1)]
    return {"days": run, "last9": last9, "checked_in_today": today.isoformat() in days}


PLACEHOLDER = re.compile(r"\((?:[^)]*\b)?(?:mock|inferred)\b[^)]*\)", re.I)


def _real(text) -> bool:
    """A filled answer or field that isn't a placeholder: '(mock)' or '(inferred)' marks one."""
    t = str(text or "").strip()
    return bool(t) and not PLACEHOLDER.search(t)


def _completeness(folder: Path, today: dt.date, entries: int = 0) -> dict:
    """% known: real onboarding answers (40), real card fields (25), notes plus entries in this pillar (20),
    freshness (15). Placeholders marked (mock) or (inferred) count as not known."""
    meta, body = _front(_read(folder / "README.md"))
    ob = _read(folder / "onboarding.md")
    qs = re.findall(r"^\s*-\s*Q:.*?(?:\n\s*A:(.*))?$", ob, flags=re.M)
    total = len(qs)
    answered = sum(1 for a in qs if _real(a))
    placeholders = sum(1 for a in qs if a and a.strip() and not _real(a))
    card = sum(1 for f in CARD_FIELDS if _real(meta.get(f, ""))) / len(CARD_FIELDS)
    notes = [f for f in folder.rglob("*.md")
             if f.name not in ("README.md", "onboarding.md") and not f.name.startswith("_")] if folder.exists() else []
    updated = _date(meta.get("updated", ""))
    fresh = bool(updated and (today - updated).days <= FRESH_DAYS)
    parts = {
        "onboarding": round(W_ONBOARD * (answered / total if total else 0)),
        "card": round(W_CARD * card),
        "notes": round(W_NOTES * min(len(notes) + entries, NOTES_FULL) / NOTES_FULL),
        "fresh": W_FRESH if fresh else 0,
    }
    return {"pct": min(100, sum(parts.values())), "parts": parts, "answered": answered, "total": total,
            "placeholders": placeholders, "entries": entries, "notes": len(notes), "updated": updated.isoformat() if updated else None,
            "onboarded": bool(total and answered == total), "meta": meta}


def _entry_counts(v: Path) -> dict:
    """Entries (server/entities.py) that land in each pillar, not counting files inside the pillar's own folder
    (those are already counted as notes)."""
    try:
        import entities
    except ImportError:
        return {}
    try:
        idx = entities.Index(v)
    except Exception:   # never let the entity layer break the HUD's main numbers
        return {}
    folders = {pid: folder for pid, folder, *_ in PILLARS}
    out: dict = {}
    for e in idx.entities:
        if e.get("unconfirmed"):        # AI guesses count once confirmed
            continue
        for p in e["pillars"]:
            if not e["path"].startswith(f"{PILLARS_DIR}/{folders[p['id']]}/"):
                out[p["id"]] = out.get(p["id"], 0) + 1
    return out


def _tasks(v: Path) -> list[dict]:
    out = []
    for line in _read(v / CORE / "tasks.md").splitlines():
        m = re.match(r"^\s*-\s*\[( |x|X)\]\s*(.+)$", line)
        if not m:
            continue
        # trailing #tags, +Project and ⭐ are metadata (same rules as the HUD's vault_api.parse_tasks)
        words, tags, project, star = m.group(2).rstrip().split(" "), [], "", False
        while words:
            w = words[-1]
            if w in ("⭐", "*"):
                star = True
            elif re.fullmatch(r"#([\w-]+)", w):
                tags.insert(0, w[1:])
            elif re.fullmatch(r"\+([\w-]+)", w) and not project:
                project = w[1:]
            elif w != "":
                break
            words.pop()
        out.append({"text": " ".join(words).rstrip(), "tag": tags[0] if tags else "", "tags": tags,
                    "project": project, "done": m.group(1) != " ", "star": star})
    return out


def _ecosystem(v: Path) -> list[dict]:
    groups, cur = [], None
    for line in _read(v / CORE / "ecosystem.md").splitlines():
        if line.startswith("## "):
            title, _, sub = line[3:].partition("|")
            cur = {"name": title.strip(), "sub": sub.strip(), "items": []}
            groups.append(cur)
        elif cur and re.match(r"^\s*-\s+", line):
            cur["items"].append(re.sub(r"^\s*-\s+", "", line).strip())
    return groups


def _json(p: Path, default):
    try:
        return json.loads(_read(p) or "null") or default
    except ValueError:
        return default


# ---------------------------------------------------------------- public
def snapshot(vault: str | Path | None = None, today: dt.date | None = None) -> dict:
    v = Path(vault) if vault else vault_path()
    today = today or dt.date.today()
    if not is_vault(v):
        return {"ok": False, "error": f"No Monosapiens vault at {v}", "vault": str(v)}
    events = _ledger(v)
    xp, priced = _price(events)
    counts = _entry_counts(v)
    pillars = []
    for pid, folder, title, gives in PILLARS:
        c = _completeness(pillar_dir(v, folder), today, counts.get(pid, 0))
        lv = level_for(xp[pid])
        pillars.append({"id": pid, "folder": folder, "title": title, "gives": gives,
                        "pct": c["pct"], "parts": c["parts"], "answered": c["answered"], "total": c["total"],
                        "placeholders": c["placeholders"], "entries": c["entries"],
                        "notes": c["notes"], "updated": c["updated"], "onboarded": c["onboarded"],
                        "xp": xp[pid], **lv})
    total_xp = sum(xp.values())
    profile, _ = _front(_read(v / CORE / "profile.md"))
    return {
        "ok": True, "vault": str(v), "today": today.isoformat(),
        "person": {"alias": profile.get("alias", ""), "initials": profile.get("initials", ""),
                   "timezone": profile.get("timezone", "")},
        "overall": {"xp": total_xp, **level_for(total_xp, base=300, step=150)},
        "streak": _streak(v, events, today),
        "pillars": pillars,
        "activity": [{"ts": e.get("ts"), "kind": e["kind"], "note": e.get("note", ""),
                      "pillars": e["pillars"], "xp": e["xp"]} for e in reversed(priced[-30:])],
        "calendar": _json(v / ".cache" / "calendar-today.json", {"events": [], "synced": None}),
        "noticed": _json(v / ".cache" / "noticed.json", {"items": []}),
        "tasks": _tasks(v),
        "ecosystem": _ecosystem(v),
        "ledger_mtime": (v / ".system" / "xp-ledger.jsonl").stat().st_mtime
        if (v / ".system" / "xp-ledger.jsonl").exists() else 0,
    }


def log_event(kind: str, pillars: list[str], note: str = "", vault: str | Path | None = None,
              ts: str | None = None) -> dict:
    """Append one event to the XP ledger (used by the plugin and by scripts)."""
    if kind not in XP_RULES:
        raise ValueError(f"unknown event kind {kind!r}; allowed: {sorted(XP_RULES)}")
    valid = {pid for pid, *_ in PILLARS}
    pillars = [p for p in pillars if p in valid]
    v = Path(vault) if vault else vault_path()
    (v / ".system").mkdir(parents=True, exist_ok=True)
    e = {"ts": ts or dt.datetime.now().astimezone().isoformat(timespec="seconds"),
         "kind": kind, "pillars": pillars, "note": note[:200]}
    with open(v / ".system" / "xp-ledger.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps(e, ensure_ascii=False) + "\n")
    return e


if __name__ == "__main__":
    import sys
    print(json.dumps(snapshot(sys.argv[1] if len(sys.argv) > 1 else None), indent=1, ensure_ascii=False))
