"""Nightly, read-only observations. A missing record is never a missed goal."""
import datetime as dt
import json
from pathlib import Path
import re
import sys


def observations(snapshot, today):
    def due_date(task):
        tags = task.get("tags", [])
        raw = next((t[3:] for t in tags if t.startswith("on-")), task.get("due"))
        try:
            return dt.date.fromisoformat(raw)
        except (TypeError, ValueError):
            return None

    def link(task):
        tags = task.get("tags", [])
        names = "faith identity health time people learning career brand work finance lifestyle legacy".split()
        for p in snapshot.get("pillars", []):
            pid = str(p.get("id","")).zfill(2)
            keys = {str(p.get("title","")).partition(" ")[0].lower()}
            if pid in {f"{n:02d}" for n in range(1,13)}:
                keys.add(names[int(pid)-1])
            if any(re.match(r"^(?:strategy-|season-)?"+re.escape(key)+r"(?:-|$)", t) for key in keys if key for t in tags):
                return {"pillar": p["id"]}
        return {}

    tasks = [t for t in snapshot.get("tasks", []) if not any(
        t.get(k) for k in ("hidden", "private", "archived", "unconfirmed"))]
    pending = [(due_date(t), t) for t in tasks if not t.get("done")]
    pending.sort(key=lambda pair: pair[0] or dt.date.max)
    blocked = [t for _, t in pending if "blocked" in t.get("tags", [])]
    overdue = [(d,t) for d,t in pending if d and d < today]
    due = [t for d,t in pending if d == today]
    # Keep names, amounts and task titles off a shared screen.
    items = []
    if blocked:
        items.append(dict(kind="Decision", text="A task is marked blocked. Whose decision would unlock it?",
                          **link(blocked[0])))
    if overdue:
        days = (today - overdue[0][0]).days
        age = "yesterday" if days == 1 else f"{days} days ago"
        items.append(dict(kind="Review", text=f"A task due {age} is still open. Is it finished, worth moving or no longer needed?",
                          **link(overdue[0][1])))
    if len(due) >= 2:
        items.append(dict(kind="Trade-off", text=f"{len(due)} open tasks are due today. Which needs your attention first?"))
    if not items:
        done = [t for t in tasks if t.get("done") and due_date(t) == today]
        if done:
            items.append(dict(kind="Reflection", text="A task due today is marked done. What changed as a result?",
                              **link(done[0])))
    return items


def main():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "plugins" / "monosapiens"))
    import life
    from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
    s = life.snapshot()
    if not s.get("ok"):
        raise SystemExit(s.get("error"))
    try:
        today = dt.datetime.now(ZoneInfo((s.get("person") or {}).get("timezone") or "")).date()
    except (ZoneInfoNotFoundError, ValueError, TypeError):
        today = dt.date.today()
    out = Path(s["vault"]) / ".cache" / "noticed.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    temp = out.with_suffix(".tmp")
    temp.write_text(json.dumps({"built": today.isoformat(), "items": observations(s, today)}, ensure_ascii=False), encoding="utf-8")
    temp.replace(out)


if __name__ == "__main__":
    main()
