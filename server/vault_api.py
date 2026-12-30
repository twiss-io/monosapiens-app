"""Read and write the Monosapiens vault for the HUD's pages.

Same file formats the Monosapiens skills use (profile/skills/monosapiens/ms-vault/SKILL.md), so an
edit on a page and an edit from chat are the same change. Every page write is compare-and-swap:
the page sends the version it read, and the write is refused (Conflict) if the file changed since,
so a page left open can never overwrite what Monosapiens just wrote.

Pure functions over text, plus the small file layer (read_versioned / write_cas). No web code here.
"""
from __future__ import annotations

import fcntl
import os
import re
import tempfile
import unicodedata
from contextlib import contextmanager
from datetime import date
from pathlib import Path

import entities as ents


class Conflict(Exception):
    """The file changed since the page read it."""


# ---------------------------------------------------------------- files

def version_of(path: Path) -> str:
    try:
        st = path.stat()
    except FileNotFoundError:
        return "0"
    return f"{st.st_mtime_ns}-{st.st_size}"


def read_versioned(path: Path) -> tuple[str, str]:
    try:
        with open(path, encoding="utf-8", newline="") as f:   # keep \r\n as written
            # An atomic save can replace the path during this read. Return
            # the version of our open copy, never that of the replacement.
            st = os.fstat(f.fileno())
            return f.read(), f"{st.st_mtime_ns}-{st.st_size}"
    except FileNotFoundError:
        return "", "0"


LOCK_DIR = Path(tempfile.gettempdir()) / "monosapiens-vault-locks"   # never inside the vault


@contextmanager
def _locked(path: Path):
    import hashlib
    path.parent.mkdir(parents=True, exist_ok=True)
    LOCK_DIR.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha1(str(path.resolve()).encode()).hexdigest()
    with open(LOCK_DIR / key, "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def write_cas(path: Path, text: str, expected: str) -> str:
    """Write *text* if the file is still at version *expected*; atomic. Returns the new version."""
    with _locked(path):
        if version_of(path) != expected:
            raise Conflict(str(path))
        fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
                f.write(text)
            if path.exists():
                os.chmod(tmp, path.stat().st_mode & 0o777)
            os.replace(tmp, path)
        except BaseException:
            Path(tmp).unlink(missing_ok=True)
            raise
        return version_of(path)


def single_line(s: str) -> str:
    s = str(s or "")
    if "\n" in s or "\r" in s:
        raise ValueError("line breaks aren't allowed here")
    return s.strip()


# ---------------------------------------------------------------- tasks (pillars/00-core/tasks.md)
# - [ ] text #Tag +Project ⭐   (trailing tokens in any order)

_TASK = re.compile(r"^- \[( |x|X)\] (.*)$")
_TAG = re.compile(r"^#([A-Za-z][\w-]*)$")
_PROJ = re.compile(r"^\+([\w][\w-]*)$")


def _lines(text: str) -> tuple[list[str], str]:
    nl = "\r\n" if "\r\n" in text else "\n"
    return text.split(nl), nl


def _parse_task_body(body: str) -> tuple[str, list[str], str, bool]:
    words = body.rstrip().split(" ")
    tags: list[str] = []
    project, star = "", False
    while words:
        w = words[-1]
        if w == "⭐":
            star = True
        elif _TAG.match(w):
            tags.insert(0, _TAG.match(w).group(1))
        elif _PROJ.match(w) and not project:
            project = _PROJ.match(w).group(1)
        elif w == "":
            pass
        else:
            break
        words.pop()
    return " ".join(words).rstrip(), tags, project, star


def _render_task(text: str, done: bool, tags, project: str, star: bool) -> str:
    parts = [f"- [{'x' if done else ' '}] {single_line(text)}"]
    parts += [f"#{single_line(t).lstrip('#')}" for t in tags if str(t).strip()]
    if project:
        parts.append(f"+{single_line(project).lstrip('+')}")
    if star:
        parts.append("⭐")
    return " ".join(parts)


def parse_tasks(text: str) -> list[dict]:
    lines, _ = _lines(text)
    out = []
    for i, line in enumerate(lines):
        m = _TASK.match(line)
        if not m:
            continue
        body, tags, project, star = _parse_task_body(m.group(2))
        out.append({"id": i, "text": body, "done": m.group(1) != " ", "star": star,
                    "tags": tags, "project": project})
    return out


def add_task(text: str, title: str, tags=(), project: str = "", star: bool = False) -> str:
    line = _render_task(title, False, list(tags), project, star)
    if not text:
        return line + "\n"
    nl = "\r\n" if "\r\n" in text else "\n"
    return text + ("" if text.endswith(nl) else nl) + line + nl


def _task_at(text: str, task_id: int, expect: str | None = None) -> tuple[list[str], str, dict]:
    """The task on that line. With *expect* (the text the page showed), refuse if the line now holds a
    different task: someone added or removed a line above it since the page loaded."""
    lines, nl = _lines(text)
    if not (0 <= task_id < len(lines)) or not _TASK.match(lines[task_id]):
        raise KeyError(task_id)
    t = next(t for t in parse_tasks(text) if t["id"] == task_id)
    if expect is not None and t["text"] != expect:
        raise Conflict(f"task {task_id} changed")
    return lines, nl, t


def update_task(text: str, task_id: int, expect: str | None = None, **fields) -> str:
    lines, nl, t = _task_at(text, task_id, expect)
    t.update({k: v for k, v in fields.items() if v is not None and k in ("text", "done", "star", "tags", "project")})
    if "title" in fields and fields["title"] is not None:
        t["text"] = fields["title"]
    lines[task_id] = _render_task(t["text"], bool(t["done"]), t["tags"], t["project"], bool(t["star"]))
    return nl.join(lines)


def delete_task(text: str, task_id: int, expect: str | None = None) -> str:
    lines, nl, _ = _task_at(text, task_id, expect)
    del lines[task_id]
    return nl.join(lines)


# ---------------------------------------------------------------- people (library/people/<slug>.md)

PERSON_KEYS = ("type", "name", "circle", "last_met", "updated")


def slug(name: str) -> str:
    s = unicodedata.normalize("NFKD", str(name or "")).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:60].strip("-")
    return s or "person"


def person_path(folder: Path, name: str) -> Path:
    base = slug(name)
    p, n = folder / f"{base}.md", 2
    while p.exists():
        p, n = folder / f"{base}-{n}.md", n + 1
    return p


def split_front(text: str) -> tuple[dict, str]:
    """`---` key: value lines `---` + body. Values are plain strings."""
    match = ents.FRONT.match(text)
    if not match:
        return {}, text
    meta = {}
    for line in match["head"].splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            meta[k.strip()] = v.strip()
    return meta, text[match.end():]


_CONTACT_ATTRIBUTES = {"birthday": "birthday", "dish": "favourite", "reminder": "next"}


def _display_connection(meta):
    """Keep legacy contact views current after Hermes edits a structured field."""
    import json
    raw = meta.get("connection", "")
    try:
        link = _object(raw)
    except ValueError:
        return raw
    updates = {k: meta[v] for k, v in _CONTACT_ATTRIBUTES.items()
               if v in meta and meta[v] != link.get(k, "")}
    if updates:
        return json.dumps({**link, **updates}, ensure_ascii=False, separators=(",", ":"))
    return raw


def parse_person(text: str) -> dict:
    meta, body = split_front(text)
    lines = body.split("\n")
    if lines and lines[0].startswith("# "):
        lines = lines[1:]
    connection = _display_connection(meta)
    return {"name": meta.get("name", ""), "circle": meta.get("circle", ""), "last_met": meta.get("last_met", ""),
            "updated": meta.get("updated", ""), **({"connection": connection} if connection else {}),
            "orgs": link_names(meta.get("orgs", "")), "role": meta.get("role", ""),
            "notes": "\n".join(lines).lstrip("\r\n")}


def link_names(raw: str) -> list[str]:
    """`["[[twiss]]", "[[biohackk]]"]` -> ["twiss", "biohackk"] (entity ids, see server/entities.py)."""
    return re.findall(r"\[\[([^\]|#]+)", raw or "") or [x.strip().strip("'\"") for x in (raw or "").strip("[]").split(",") if x.strip()]


def render_person(p: dict, today: date, keep: dict | None = None, *, original: str | None = None) -> str:
    """The card from a page's fields. `keep` is the file's current frontmatter: every field the page doesn't
    edit (orgs, role, source, pillars, anything added by hand or by Monosapiens) is written back unchanged."""
    name = single_line(p.get("name", ""))
    if not name:
        raise ValueError("a person needs a name")
    vals = {"type": "person", "name": name, "circle": single_line(p.get("circle", "")),
            "last_met": single_line(p.get("last_met", "")), "updated": today.isoformat()}
    extra = {k: single_line(v) for k, v in (keep or {}).items() if k not in PERSON_KEYS}
    if "orgs" in p:      # the page sends ids; stored as Obsidian links
        orgs = [slug(o) for o in (p.get("orgs") or []) if str(o).strip()]
        extra["orgs"] = "[" + ", ".join(f'"[[{o}]]"' for o in orgs) + "]" if orgs else ""
    if "role" in p:
        extra["role"] = single_line(p.get("role", ""))
    if "connection" in p:
        import json
        raw = single_line(p["connection"])
        if len(raw) > 16384 or not isinstance(json.loads(raw), dict):
            raise ValueError("A relationship needs a valid profile")
        extra["connection"] = raw
    if original is not None:
        prior = parse_person(original)
        changes = {k: v for k, v in {**vals, **extra}.items() if k == "type" or (k in p and p[k] != prior.get(k))}
        if "connection" in changes:
            previous = _object(prior.get("connection"))
            edited = _object(changes["connection"])
            for k, attr in _CONTACT_ATTRIBUTES.items():
                if edited.get(k, "") != previous.get(k, ""):
                    changes[attr] = single_line(edited.get(k, ""))
            if edited.get("by") != previous.get("by"):
                changes["introducedBy"] = ""
        text = set_front(original, changes, today)
        _, body = split_front(text)
        nl = ents.FRONT.match(text)["nl"]
        # Browser textareas normalise newlines. Preserve the original notes on metadata-only saves.
        notes = str(p.get("notes") or "").replace("\r\n", "\n")
        if "notes" in p and notes != prior["notes"].replace("\r\n", "\n"):
            notes = notes.lstrip("\n").replace("\n", nl) or "## Notes from meetings"
            return with_body(text, f"# {name}{nl}{nl}{notes}" + ("" if notes.endswith("\n") else nl))
        if name != prior["name"] and body.startswith("# "):
            return with_body(text, re.sub(r"^# [^\r\n]*", lambda _: f"# {name}", body))
        return text
    lines = [f"{k}: {vals[k]}" for k in PERSON_KEYS[:-1]] + [f"{k}: {v}".rstrip() for k, v in extra.items()]
    front = "\n".join(lines + [f"updated: {vals['updated']}"])
    notes = str(p.get("notes") or "## Notes from meetings\n")
    return f"---\n{front}\n---\n# {name}\n\n{notes.lstrip(chr(10))}" + ("" if notes.endswith("\n") else "\n")



# One person file serves the contact book, Hermes and the Atrium. Never send
# private topics in list projections, room indexes or board snapshots.
PERSON_PUBLIC = ("family", "occupation", "recreation", "dreams", "company", "region",
                 "introducedBy", "metAt", "promise", "next", "aliases", "cadence", "tags",
                 "promiseDue", "promiseFrom", "lastContact", "favourite")
ROOM_EXTRAS = ("hoursTogether", "budget", "checkIn", "filedAway", "profileDate", "attachment")
PRIVATE_TOPICS = ("money", "health")


def _object(raw):
    import json
    value = json.loads(raw or "{}")
    if not isinstance(value, dict):
        raise ValueError("Check this person's original profile before editing.")
    return value


def room_person(pid, text, version, today):
    meta, _ = split_front(text)
    person = parse_person(text)
    link = _object(meta.get("connection"))
    extras = _object(meta.get("room_profile"))
    fields = {k: meta[k] for k in PERSON_PUBLIC if meta.get(k)}
    fields.update({k: extras[k] for k in ROOM_EXTRAS if isinstance(extras.get(k), str) and extras[k]})
    for k, value in (("group", meta.get("circle")), ("birthday", meta.get("birthday") or link.get("birthday")),
                     ("favourite", meta.get("favourite", link.get("dish"))), ("next", meta.get("next") or link.get("reminder"))):
        if isinstance(value, str) and value:
            fields[k] = value
    if link.get("archived") or meta.get("cadence") == "archive":
        fields["filedAway"] = "yes"
    for k, value in (("occupation", person["role"]), ("company", ", ".join(person["orgs"]))):
        if value and not fields.get(k):
            fields[k] = value
    fields["profileKind"] = "person"
    stamp = fields.pop("profileDate", "") or meta.get("updated", "")
    try:
        day = date.fromisoformat(stamp)
    except ValueError:
        day = today
    result = dict(id="people/"+pid, version=version, pillar="People", date=day.isoformat(),
                  title=person["name"] or pid, fields=fields, text=person["notes"],
                  updated=(day-date(1970, 1, 1)).days*86400000)
    attachment = fields.pop("attachment", "")
    if re.fullmatch(r"study-[0-9a-f]{32}\.jpg", attachment):
        result["attachment"] = attachment
    if extras.get("removed"):
        result["archived"] = True
    if link.get("by") and isinstance(link["by"], str):
        result["introducedId"] = link["by"]
    return result


def room_people(folder, today):
    rows, skipped = [], 0
    for f in sorted(folder.glob("*.md")):
        if not re.fullmatch(r"[a-z0-9-]{1,80}", f.stem):
            continue
        try:
            rows.append(room_person(f.stem, *read_versioned(f), today))
        except ValueError:
            skipped += 1
    names = {r["id"][7:]: r["title"] for r in rows if not r.get("archived")}
    for row in rows:
        if row.get("introducedId") in names:
            row["fields"]["introducedBy"] = names[row["introducedId"]]
    return {"profiles": [r for r in rows if not r.get("archived")], "unreadable": skipped}


def render_room_person(row, today, original=None):
    import json
    fields = row.get("fields", {})
    if not isinstance(fields, dict):
        raise ValueError("Check the profile fields.")
    meta = split_front(original)[0] if original else {}
    link = _object(meta.get("connection"))
    extras = _object(meta.get("room_profile"))
    def value(key):
        v = fields.get(key, "")
        if not isinstance(v, str) or len(v) > 2000 or any(ch in v for ch in "\r\n\0"):
            raise ValueError("Use a single short line for each profile detail.")
        return v.strip()
    payload = dict(name=row["title"], notes=row.get("text", ""), circle=value("group"),
                   last_met=meta.get("last_met", ""))
    changes = {}
    for key in PERSON_PUBLIC:
        v = value(key)
        if key == "cadence" and v not in ("", "weekly", "monthly", "quarterly", "yearly", "archive"):
            raise ValueError("Choose how often to catch up.")
        if v or key in meta:
            changes[key] = v
    if link.get("by") and value("introducedBy") != row.get("priorIntroducer"):
        link.pop("by", None)
    for key in ROOM_EXTRAS:
        if key not in ("attachment", "profileDate"):
            extras[key] = value(key)
    extras["profileDate"] = date.fromisoformat(row["date"]).isoformat()
    attachment = row.get("attachment") or ""
    if attachment and not re.fullmatch(r"study-[0-9a-f]{32}\.jpg", attachment):
        raise ValueError("Invalid photo reference.")
    extras["attachment"] = attachment
    extras["removed"] = bool(row.get("archived"))
    link["archived"] = bool(extras["removed"] or value("filedAway") == "yes")
    if not link["archived"] and changes.get("cadence") == "archive":
        changes["cadence"] = ""
    bday = value("birthday")
    changes["birthday"] = bday
    link.update(birthday=bday, dish=value("favourite"), reminder=value("next"))
    payload["connection"] = json.dumps(link, ensure_ascii=False, separators=(",", ":"))
    changes["room_profile"] = json.dumps(extras, ensure_ascii=False, separators=(",", ":"))
    rendered = render_person(payload, today, original=original)
    return set_front(rendered, changes, today)

def list_people(folder: Path) -> list[dict]:
    rows = []
    for f in sorted(folder.glob("*.md")):
        if f.name.startswith("_"):
            continue
        text, version = read_versioned(f)
        p = parse_person(text)
        rows.append({"id": f.stem, "name": p["name"] or f.stem, "circle": p["circle"], "last_met": p["last_met"],
                     "orgs": p["orgs"], "role": p["role"], "updated": p["updated"], "version": version,
                     **({"connection": p["connection"]} if "connection" in p else {})})
    return rows


def touch_updated(text: str, today: date) -> str:
    """Set the frontmatter `updated:` date (pillar READMEs, per the vault rules)."""
    return set_front(text, {}, today) if ents.FRONT.match(text) else text


# ---------------------------------------------------------------- schedules (Automations page)
# Plain pickers -> the 5-field cron expression Hermes's scheduler takes, and back to words.

DAYS = {"sun": 0, "mon": 1, "tue": 2, "wed": 3, "thu": 4, "fri": 5, "sat": 6}
_DAY_NAMES = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"]
_CRON_FIELD = re.compile(r"^[0-9*/,\-]+$")


def _hm(t: str) -> tuple[int, int]:
    m = re.fullmatch(r"(\d{1,2}):(\d{2})", str(t or ""))
    if not m or int(m.group(1)) > 23 or int(m.group(2)) > 59:
        raise ValueError("Pick a time like 07:30.")
    return int(m.group(1)), int(m.group(2))


def schedule_from(preset: dict) -> str:
    kind = (preset or {}).get("kind")
    if kind in ("daily", "weekdays"):
        h, m = _hm(preset.get("time"))
        return f"{m} {h} * * {'1-5' if kind == 'weekdays' else '*'}"
    if kind == "every":
        try:
            n = int(preset.get("minutes"))
        except (TypeError, ValueError):
            n = 0
        if not 1 <= n <= 720:
            raise ValueError("Every 1 to 720 minutes.")
        return f"*/{n} * * * *" if n < 60 else f"0 */{max(1, n // 60)} * * *"
    if kind == "weekly":
        day = str(preset.get("day", "")).lower()[:3]
        if day not in DAYS:
            raise ValueError("Pick a day of the week.")
        h, m = _hm(preset.get("time"))
        return f"{m} {h} * * {DAYS[day]}"
    if kind == "cron":
        expr = " ".join(str(preset.get("expr", "")).split())
        fields = expr.split(" ")
        if len(fields) != 5 or not all(_CRON_FIELD.match(f) for f in fields):
            raise ValueError("A schedule code has 5 parts, like 30 7 * * *.")
        return expr
    raise ValueError("Pick how often it should run.")


def schedule_words(expr: str) -> str:
    e = " ".join(str(expr or "").split())
    m = re.fullmatch(r"\*/(\d+) \* \* \* \*", e)
    if m:
        return f"Every {m.group(1)} minutes"
    m = re.fullmatch(r"(\d+) (\d+) \* \* (\*|1-5|[0-6])", e)
    if m:
        t = f"{int(m.group(2)):02d}:{int(m.group(1)):02d}"
        d = m.group(3)
        return f"Every day at {t}" if d == "*" else f"Weekdays at {t}" if d == "1-5" else f"{_DAY_NAMES[int(d)]} at {t}"
    return e


# ---------------------------------------------------------------- business (pillars/00-core/ecosystem.md)
# ## Group | subtitle   then   - item   (what Home's Ecosystem card reads)

def _sections(text: str) -> tuple[str, list[tuple[str, list[str]]]]:
    """Split at '## ' headings: (everything before the first, [(heading, body lines)])."""
    pre, secs = [], []
    for line in text.split("\n"):
        if line.startswith("## "):
            secs.append((line[3:], []))
        elif secs:
            secs[-1][1].append(line)
        else:
            pre.append(line)
    return "\n".join(pre), secs


def parse_ecosystem(text: str) -> list[dict]:
    out = []
    for head, body in _sections(text)[1]:
        name, _, sub = head.partition("|")
        items = [re.sub(r"^\s*-\s+", "", l).strip() for l in body if re.match(r"^\s*-\s+", l)]
        out.append({"id": len(out), "name": name.strip(), "subtitle": sub.strip(), "items": items})
    return out


def render_ecosystem(original: str, groups: list[dict], today: date) -> str:
    pre = _sections(original or "---\ntype: ecosystem\nupdated: \n---\n# Ecosystem\n")[0].rstrip("\n")
    pre = touch_updated(pre + "\n", today).rstrip("\n")
    parts = [pre, ""]
    for g in groups:
        name, sub = single_line(g.get("name", "")), single_line(g.get("subtitle", ""))
        if not name:
            raise ValueError("Each venture needs a name.")
        parts.append(f"## {name}" + (f" | {sub}" if sub else ""))
        parts += [f"- {single_line(i)}" for i in g.get("items", []) if str(i).strip()]
        parts.append("")
    return "\n".join(parts).rstrip("\n") + "\n"


# ---------------------------------------------------------------- projects (pillars/00-core/projects.md)
# ## Name | todo|doing|done   then   - note      Tasks join a project with a +Project-Name tag.

STATUSES = ("todo", "doing", "done")


def parse_projects(text: str) -> list[dict]:
    out = []
    for head, body in _sections(text)[1]:
        name, _, status = head.partition("|")
        status = status.strip().lower() or "todo"
        notes = [re.sub(r"^\s*-\s+", "", l).strip() for l in body if re.match(r"^\s*-\s+", l)]
        out.append({"id": len(out), "name": name.strip(), "status": status if status in STATUSES else "todo", "notes": notes})
    return out


def render_projects(projects: list[dict]) -> str:
    parts = ["# Projects", ""]
    for p in projects:
        name, status = single_line(p.get("name", "")), str(p.get("status") or "todo")
        if not name:
            raise ValueError("A project needs a name.")
        if status not in STATUSES:
            raise ValueError("Status is To do, Doing or Done.")
        parts.append(f"## {name} | {status}")
        parts += [f"- {single_line(n)}" for n in p.get("notes", []) if str(n).strip()]
        parts.append("")
    return "\n".join(parts).rstrip("\n") + "\n"


def project_tag(name: str) -> str:
    return re.sub(r"[^\w-]+", "-", single_line(name)).strip("-")


def retag_tasks(text: str, old: str, new: str) -> str:
    """Rename (or with new="" remove) a +Project tag on every task."""
    pat = re.compile(rf"(?m)^(- \[[ xX]\] .*?) \+{re.escape(old)}(?=\s|$)")
    return pat.sub(lambda m: m.group(1) + (f" +{new}" if new else ""), text)


# ---------------------------------------------------------------- Life OS + Knowledge

def set_front(text: str, fields: dict, today: date) -> str:
    """Set single-line frontmatter fields (and `updated:`), keeping every other line, the body and the
    file's line endings as written. A file without frontmatter gets a new block in front of it."""
    fields = {**{k: single_line(v) for k, v in fields.items()}, "updated": today.isoformat()}
    return ents.patch_front(text, {k: f"{k}: {v}" for k, v in fields.items()})


def parse_onboarding(text: str) -> list[dict]:
    out, cur = [], None
    for line in text.split("\n"):
        m = re.match(r"^- Q: (.*)$", line)
        if m:
            cur = {"q": m.group(1).strip(), "a": ""}
            out.append(cur)
            continue
        m = re.match(r"^\s+A:\s?(.*)$", line)
        if m and cur is not None:
            cur["a"] = m.group(1).strip()
            continue
        m = re.match(r"^\s+Options:\s?(.*)$", line)          # choices to offer (the agent and the pillar page)
        if m and cur is not None:
            cur["options"] = [x.strip() for x in m.group(1).split("|") if x.strip()]
            continue
        m = re.match(r"^\s+Example:\s?(.*)$", line)          # what an answer can look like
        if m and cur is not None:
            cur["example"] = m.group(1).strip()
    return out


def set_answers(text: str, answers: list, today: date) -> str:
    lines, i = text.splitlines(keepends=True), -1
    for n, line in enumerate(lines):
        if re.match(r"^- Q: ", line):
            i += 1
        elif re.match(r"^\s+A:", line) and 0 <= i < len(answers) and answers[i] is not None:
            lines[n] = f"  A: {single_line(answers[i])}" + line[len(line.rstrip("\r\n")):]
    return touch_updated("".join(lines), today)


PILLAR_DIR = re.compile(r"^\d{2}-[a-z0-9-]+$")
NOTE_FOLDER = re.compile(r"^(\d{2}-[a-z0-9-]+|inbox)$")
RESERVED = {"readme", "onboarding"}


def note_dir(vault: Path, folder: str) -> Path:
    """A note folder id (`01-faith` or `inbox`) to its place on disk (pillars/01-faith, inbox)."""
    return vault / folder if folder == "inbox" else vault / "pillars" / folder


def note_path(vault: Path, folder: str, title: str) -> Path:
    if not NOTE_FOLDER.match(folder or "") or not note_dir(vault, folder).is_dir():
        raise KeyError(folder)
    base = slug(title)
    if base in RESERVED:
        base += "-note"
    p, n = note_dir(vault, folder) / f"{base}.md", 2
    while p.exists():
        p, n = note_dir(vault, folder) / f"{base}-{n}.md", n + 1
    return p


def existing_note(vault: Path, folder: str, name: str) -> Path:
    # _overview is a pillar's wiki page (the AI keeps its own section; the rest is yours to edit)
    if not NOTE_FOLDER.match(folder or "") or not (name == "_overview" or re.fullmatch(r"[a-z0-9-]{1,80}", name or "")) or name.lower() in RESERVED:
        raise KeyError(name)
    p = note_dir(vault, folder) / f"{name}.md"
    if not p.is_file():
        raise KeyError(name)
    return p


def upload_name(filename: str) -> str:
    stem, dot, ext = str(filename or "file").rpartition(".")
    if not dot:
        stem, ext = ext, ""
    ext = re.sub(r"[^a-z0-9]", "", ext.lower())[:10]
    s = slug(stem)
    if s == "person" and "person" not in stem.lower():   # slug()'s fallback name
        s = "file"
    return s + (f".{ext}" if ext else "")


def with_body(text: str, body: str) -> str:
    """Keep the file's frontmatter block, replace everything after it."""
    match = ents.FRONT.match(text)
    head = text[:match.end()] if match else ""
    # Textareas send LF even when a title-only change leaves the original body untouched.
    if text[len(head):].replace("\r\n", "\n") == str(body or "").replace("\r\n", "\n"):
        return text
    if head and body and not head.endswith("\n"):
        head += match["nl"]
    return head + str(body or "")
