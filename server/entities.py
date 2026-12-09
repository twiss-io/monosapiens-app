"""Monosapiens entities: the nouns of a life (people, orgs, projects, money, goals), each stored once,
linked to each other, and shown in the pillars they belong to.

schema.json (next to this file) defines the types. An entity's pillars come from three places, and each
one is reported with its reason so the HUD and the agent can say *why* something is in a pillar:
  type     the type's default (money -> Finance), or its kind (an employer org -> Career + Work)
  tag      an explicit `pillars:` field (or a project's `- Pillar: 08 Brand` line)
  via X    inherited from what it links to, one hop (a salary linked to Twiss shows in Work too)

Pure standard library and no model calls: computing every pillar view takes milliseconds.
The Hermes plugin carries a copy (profile/plugins/monosapiens/entities.py); edit this one, then copy.
"""
from __future__ import annotations

import json
import os
import re
import tempfile
import unicodedata
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
LINK = re.compile(r"\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]")


class EntityError(ValueError):
    """A write the schema refuses: unknown type or field, bad value, or a link to nothing."""


def load_schema(path: str | Path | None = None) -> dict:
    return json.loads(Path(path or HERE / "schema.json").read_text(encoding="utf-8"))


def slug(name: str) -> str:
    s = unicodedata.normalize("NFKD", str(name)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or "untitled"


# ---------------------------------------------------------------- frontmatter
def split_front(text: str) -> tuple[list[tuple[str, str]], str]:
    """Ordered (key, raw value) pairs and the body. Keeps every key, known or not."""
    if not text.startswith("---"):
        return [], text
    end = text.find("\n---", 3)
    if end < 0:
        return [], text
    pairs = []
    for line in text[3:end].splitlines():
        m = re.match(r"^([A-Za-z_][\w-]*):\s?(.*)$", line)
        if m:
            pairs.append((m.group(1), m.group(2).rstrip()))
    body = text[end + 4:]
    return pairs, body[1:] if body.startswith("\n") else body


def parse_value(raw: str):
    """`a` -> "a"; `[a, "[[b]]"]` -> ["a", "[[b]]"]. Quotes stripped."""
    v = raw.strip()
    if v.startswith("[") and v.endswith("]") and not (v.startswith("[[") and v.endswith("]]") and v.count("[[") == 1):
        return [x.strip().strip("'\"") for x in re.findall(r'"[^"]*"|\'[^\']*\'|[^,]+', v[1:-1]) if x.strip().strip("'\"")]
    return v.strip("'\"")


def render_value(v) -> str:
    if isinstance(v, (list, tuple)):
        return "[" + ", ".join(json.dumps(str(x), ensure_ascii=False) for x in v) + "]"
    s = str(v if v is not None else "")
    if "\n" in s or "\r" in s:
        raise EntityError("line breaks aren't allowed in a field")
    return json.dumps(s, ensure_ascii=False) if s.startswith("[[") else s


def link_targets(v) -> list[str]:
    """Every link name in a field value: "[[twiss]]", "Twiss", or a list of either."""
    out = []
    for item in (v if isinstance(v, list) else [v] if v else []):
        found = LINK.findall(str(item))
        out += [f.strip() for f in found] if found else ([str(item).strip()] if str(item).strip() else [])
    return out


def as_link(target_id: str) -> str:
    return f"[[{target_id}]]"


# ---------------------------------------------------------------- reading the vault
def _pillar_ids(v) -> list[str]:
    ids = []
    for item in (v if isinstance(v, list) else [v] if v else []):
        ids += re.findall(r"\b(0[1-9]|1[0-2])\b", str(item))
    return list(dict.fromkeys(ids))


def _read(p: Path) -> str:
    try:
        return p.read_text(encoding="utf-8")
    except OSError:
        return ""


def _file_entities(vault: Path, tname: str, tdef: dict) -> list[dict]:
    folder = vault / tdef["folder"]
    out = []
    for f in sorted(folder.glob("*.md")) if folder.is_dir() else []:
        if f.name.startswith(("_", ".")):
            continue
        pairs, _ = split_front(_read(f))
        fields = {k: parse_value(v) for k, v in pairs}
        out.append({"type": tname, "id": f.stem, "name": fields.get("name") or f.stem, "fields": fields,
                    "path": str(f.relative_to(vault))})
    return out


SECTION = re.compile(r"^##\s+(.+?)\s*(?:\|\s*(\w+))?\s*$")
KV_LINE = re.compile(r"^\s*-\s+([A-Za-z][\w ]{0,20}):\s*(.*)$")


def _project_entities(vault: Path, tdef: dict) -> list[dict]:
    """Projects are `## Name | status` sections of 00-core/projects.md; `- Key: value` lines are fields."""
    text = _read(vault / tdef["folder"])
    out, cur = [], None
    for line in text.splitlines():
        m = SECTION.match(line)
        if m:
            cur = {"type": "project", "id": slug(m.group(1)), "name": m.group(1).strip(),
                   "fields": {"name": m.group(1).strip(), "status": (m.group(2) or "todo").lower()},
                   "path": tdef["folder"]}
            out.append(cur)
            continue
        kv = KV_LINE.match(line) if cur else None
        if kv:
            key = kv.group(1).strip().lower().replace(" ", "_")
            key = "pillars" if key == "pillar" else key
            val = kv.group(2).strip()
            cur["fields"][key] = [x.strip() for x in re.split(r",\s*(?=\[\[)", val)] if key in ("people",) else val
    return out


def load(vault: str | Path, schema: dict | None = None) -> list[dict]:
    vault, schema = Path(vault), schema or load_schema()
    ents = []
    for tname, tdef in schema["types"].items():
        ents += _project_entities(vault, tdef) if tdef.get("storage") == "section" else _file_entities(vault, tname, tdef)
    return ents


# ---------------------------------------------------------------- the index
class Index:
    """Every entity, resolved links both ways, and each entity's pillars with reasons."""

    def __init__(self, vault: str | Path, schema: dict | None = None):
        self.vault = Path(vault)
        self.schema = schema or load_schema()
        self.entities = load(self.vault, self.schema)
        self.by_key = {(e["type"], e["id"]): e for e in self.entities}
        self._names = {}
        for e in self.entities:
            for alias in {e["id"], slug(e["name"]), e["name"].lower()}:
                self._names.setdefault((e["type"], alias), e)
        self.problems: list[str] = []
        self.links: dict[tuple, list[tuple[str, tuple]]] = {}
        self.backlinks: dict[tuple, list[tuple[str, tuple]]] = {}
        for e in self.entities:
            self._resolve(e)
        for e in self.entities:
            e["pillars"] = self._pillars(e)

    @staticmethod
    def key(e: dict) -> tuple:
        return (e["type"], e["id"])

    def find(self, name: str, tname: str | None = None) -> dict | None:
        """By id, slug or name (case-insensitive); `tname` narrows the type."""
        n = LINK.sub(lambda m: m.group(1), str(name)).strip()
        for t in ([tname] if tname else list(self.schema["types"])):
            for alias in (n, slug(n), n.lower()):
                e = self._names.get((t, alias))
                if e:
                    return e
        return None

    def _resolve(self, e: dict) -> None:
        tdef = self.schema["types"][e["type"]]
        out = self.links.setdefault(self.key(e), [])
        for fname, fdef in tdef["fields"].items():
            if fdef["kind"] not in ("link", "links"):
                continue
            for target in link_targets(e["fields"].get(fname)):
                hit = self.find(target, fdef["to"])
                if not hit:
                    self.problems.append(f"{e['type']} {e['name']}: {fname} → '{target}' is not a known {fdef['to']}")
                    continue
                out.append((fname, self.key(hit)))
                self.backlinks.setdefault(self.key(hit), []).append((fname, self.key(e)))

    def _own(self, e: dict) -> list[tuple[str, str]]:
        """Pillars from the entity itself: its type/kind, and explicit tags."""
        tdef = self.schema["types"][e["type"]]
        kind = e["fields"].get("kind", "")
        base = tdef.get("pillars_by_kind", {}).get(kind) or tdef.get("pillars", [])
        own = [(p, f"type: {kind or e['type']}") for p in base]
        own += [(p, "tagged") for p in _pillar_ids(e["fields"].get("pillars")) if p not in base]
        return own

    def _pillars(self, e: dict) -> list[dict]:
        seen: dict[str, list[str]] = {}
        for p, why in self._own(e):
            seen.setdefault(p, []).append(why)
        inherit = self.schema["types"][e["type"]].get("inherit_from", [])
        for fname, tk in self.links.get(self.key(e), []):
            if fname in inherit:
                t = self.by_key[tk]
                for p, _ in self._own(t):
                    seen.setdefault(p, []).append(f"via {t['name']}")
        return [{"id": p, "name": self.schema["pillars"][p], "why": whys} for p, whys in sorted(seen.items())]

    # -------- views
    def brief(self, e: dict) -> dict:
        return {"type": e["type"], "id": e["id"], "name": e["name"], "pillars": [p["id"] for p in e["pillars"]]}

    def context(self, name: str, tname: str | None = None) -> dict | None:
        """An entity, its pillars (with reasons), what it links to and what links to it."""
        e = self.find(name, tname)
        if not e:
            return None
        k = self.key(e)
        return {**self.brief(e), "fields": e["fields"], "path": e["path"], "pillars": e["pillars"],
                "links": [{"field": f, **self.brief(self.by_key[t])} for f, t in self.links.get(k, [])],
                "linked_from": [{"field": f, **self.brief(self.by_key[s])} for f, s in self.backlinks.get(k, [])]}

    def pillar(self, pid: str) -> list[dict]:
        out = []
        for e in self.entities:
            for p in e["pillars"]:
                if p["id"] == pid:
                    out.append({**self.brief(e), "why": p["why"]})
        return out

    def summary(self) -> dict:
        return {"entities": [{**self.brief(e), "why": {p["id"]: p["why"] for p in e["pillars"]},
                              "links": [{"field": f, "type": t[0], "id": t[1]} for f, t in self.links.get(self.key(e), [])]}
                             for e in self.entities],
                "problems": self.problems}


# ---------------------------------------------------------------- writing
def _check(schema: dict, idx: Index, tname: str, fields: dict) -> dict:
    """Validate and normalise fields for type `tname`; links become [[id]] of an existing entity."""
    tdef = schema["types"].get(tname)
    if not tdef:
        raise EntityError(f"unknown type '{tname}'; known: {', '.join(schema['types'])}")
    allowed = {**schema["common_fields"], **tdef["fields"]}
    clean = {}
    for k, v in fields.items():
        fdef = allowed.get(k)
        if not fdef:
            raise EntityError(f"{tname} has no field '{k}'; fields: {', '.join(allowed)}")
        kind = fdef["kind"]
        if kind in ("link", "links"):
            names = link_targets(v)
            ids = []
            for n in names:
                hit = idx.find(n, fdef["to"])
                if not hit:
                    raise EntityError(f"'{n}' is not a known {fdef['to']}. Create it first (entity_upsert type={fdef['to']}).")
                ids.append(as_link(hit["id"]))
            clean[k] = ids if kind == "links" else (ids[0] if ids else "")
        elif kind == "enum":
            if v and v not in fdef["values"]:
                raise EntityError(f"{k} must be one of {', '.join(fdef['values'])}")
            clean[k] = v or ""
        elif kind == "pillars":
            ids = _pillar_ids(v)
            clean[k] = ids
        elif kind == "number":
            if v in ("", None):
                clean[k] = ""
            else:
                try:
                    clean[k] = float(str(v).replace(",", "")) if "." in str(v) else int(str(v).replace(",", ""))
                except ValueError:
                    raise EntityError(f"{k} must be a number")
        else:
            clean[k] = v
    return clean


def _atomic_write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-", suffix=".md")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


def _merge_front(text: str, fields: dict, append_lists: bool) -> str:
    pairs, body = split_front(text)
    order = [k for k, _ in pairs]
    cur = {k: parse_value(v) for k, v in pairs}
    for k, v in fields.items():
        if append_lists and isinstance(v, list) and isinstance(cur.get(k), list):
            v = list(dict.fromkeys([*cur[k], *v]))
        cur[k] = v
        if k not in order:
            order.append(k)
    front = "\n".join(f"{k}: {render_value(cur[k])}".rstrip() for k in order)
    return f"---\n{front}\n---\n{body}"


def upsert(vault: str | Path, tname: str, name: str, fields: dict | None = None, *, source: str = "ai",
           append_lists: bool = True, schema: dict | None = None, today: date | None = None) -> dict:
    """Create or update one entity. Lists (orgs, people) are added to, never silently replaced.
    Returns {"id", "type", "created"}. Raises EntityError when the schema refuses it."""
    vault, schema = Path(vault), schema or load_schema()
    idx = Index(vault, schema)
    name = str(name or "").strip()
    if not name:
        raise EntityError("a name is required")
    clean = _check(schema, idx, tname, {k: v for k, v in (fields or {}).items() if k not in ("name", "updated")})
    stamp = (today or date.today()).isoformat()
    existing = idx.find(name, tname)
    tdef = schema["types"][tname]
    if tdef.get("storage") == "section":
        return _upsert_project(vault, tdef, existing, name, clean, schema["pillars"])
    if existing:
        path = vault / existing["path"]
        text = _merge_front(_read(path), {**clean, "updated": stamp}, append_lists)
        _atomic_write(path, text)
        return {"id": existing["id"], "type": tname, "created": False}
    eid = slug(name)
    path = vault / tdef["folder"] / f"{eid}.md"
    n = 2
    while path.exists():
        eid = f"{slug(name)}-{n}"
        path, n = vault / tdef["folder"] / f"{eid}.md", n + 1
    front = {"type": tname, "name": name, **clean, "source": clean.get("source") or source, "updated": stamp}
    heading = "## Notes from meetings" if tname == "person" else "## Notes"
    _atomic_write(path, _merge_front("---\n---\n", front, False) + f"# {name}\n\n{heading}\n")
    return {"id": eid, "type": tname, "created": True}


def _upsert_project(vault: Path, tdef: dict, existing: dict | None, name: str, clean: dict, pnames: dict) -> dict:
    path = vault / tdef["folder"]
    lines = _read(path).splitlines() or ["# Projects", ""]
    status = clean.pop("status", "") or (existing or {}).get("fields", {}).get("status", "todo")
    label = {"org": "Org", "people": "People", "goal": "Goal", "pillars": "Pillar"}
    if not existing:
        lines += ["", f"## {name} | {status}"]
        start, end = len(lines) - 1, len(lines)
    else:
        start = next(i for i, l in enumerate(lines) if (m := SECTION.match(l)) and slug(m.group(1)) == existing["id"])
        end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith("## ")), len(lines))
        lines[start] = f"## {existing['name']} | {status}"
    for k, v in clean.items():
        if k in ("source", "confirmed"):
            continue
        if k == "people" and existing:
            v = list(dict.fromkeys([*link_targets(existing["fields"].get("people", [])), *link_targets(v)]))
            v = [as_link(x) for x in v]
        val = ", ".join(v) if isinstance(v, list) else str(v)
        if k == "pillars":
            val = ", ".join(f"{p} {pnames.get(p, '')}".strip() for p in v)
        line = f"- {label.get(k, k.capitalize())}: {val}"
        hit = next((i for i in range(start + 1, end) if KV_LINE.match(lines[i]) and
                    KV_LINE.match(lines[i]).group(1).strip().lower() in (k, label.get(k, "").lower())), None)
        if hit is not None:
            lines[hit] = line
        else:
            lines.insert(start + 1, line)
            end += 1
    _atomic_write(path, "\n".join(lines).rstrip("\n") + "\n")
    return {"id": existing["id"] if existing else slug(name), "type": "project", "created": not existing}


def link(vault: str | Path, from_name: str, field: str, to_name: str, *, schema: dict | None = None) -> dict:
    """Add one link, e.g. link(v, "Xavier", "orgs", "Twiss"). The source entity must exist."""
    vault, schema = Path(vault), schema or load_schema()
    idx = Index(vault, schema)
    for tname, tdef in schema["types"].items():
        if field in tdef["fields"] and tdef["fields"][field]["kind"] in ("link", "links"):
            e = idx.find(from_name, tname)
            if e:
                kind = tdef["fields"][field]["kind"]
                return upsert(vault, tname, e["name"], {field: [to_name] if kind == "links" else to_name}, schema=schema)
    raise EntityError(f"no entity '{from_name}' with a link field '{field}'")


if __name__ == "__main__":
    import sys
    print(json.dumps(Index(sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/monosapiens")).summary(),
                     indent=1, ensure_ascii=False))
