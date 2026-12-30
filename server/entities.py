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
import math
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
# Vault files move between Windows and macOS. Match the delimiters independently
# so a pasted body or a mixed-ending header can't change how the file is parsed.
FRONT = re.compile(r"\A\ufeff?---(?P<nl>\r?\n)(?P<head>.*?)^---(?:\r?\n|\Z)", re.M | re.S)


def patch_front(text: str, replacements: dict[str, str]) -> str:
    """Replace whole field lines by key. Keep all other text and line endings verbatim."""
    match = FRONT.match(text)
    if match:
        nl = match["nl"]
        before, after = text[:match.start("head")], text[match.end("head"):]
        lines = match["head"].splitlines(keepends=True)
    else:
        nl = "\r\n" if "\r\n" in text else "\n"
        before, after = f"---{nl}", f"---{nl}" + text
        lines = []
    seen = set()
    for i, line in enumerate(lines):
        key, sep, _ = line.partition(":")
        if sep and key in replacements:
            lines[i] = replacements[key] + line[len(line.rstrip("\r\n")):]
            seen.add(key)
    lines.extend(line + nl for key, line in replacements.items() if key not in seen)
    return before + "".join(lines) + after


def split_front(text: str) -> tuple[list[tuple[str, str]], str]:
    """Ordered (key, raw value) pairs and the body. Keeps every key, known or not."""
    match = FRONT.match(text)
    if not match:
        return [], text
    pairs = []
    for line in match["head"].splitlines():
        m = re.match(r"^([A-Za-z_][\w-]*):\s?(.*)$", line)
        if m:
            pairs.append((m.group(1), m.group(2).rstrip()))
    return pairs, text[match.end():]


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


def _num(v):
    """A number from a field ("1,200" -> 1200.0); None when it isn't one."""
    try:
        return float(str(v).replace(",", "")) if str(v).strip() else None
    except ValueError:
        return None


def _read(p: Path) -> str:
    try:
        with p.open(encoding="utf-8", newline="") as f:
            return f.read()
    except OSError:
        return ""


BODY_KV = re.compile(r"^\s*-\s+([\w .:-]+?):\s*(.+?)\s*$")


def _body_kv(body: str) -> dict:
    """`- key: value` lines of a body (metric readings by date, time-budget hours by category)."""
    out = {}
    for line in body.splitlines():
        m = BODY_KV.match(line)
        if m:
            v = m.group(2)
            try:
                v = float(v) if "." in v else int(v)
            except ValueError:
                pass
            out[m.group(1).strip()] = v
    return out


def _file_entities(vault: Path, tname: str, tdef: dict) -> list[dict]:
    folder = vault / tdef["folder"]
    out = []
    files = (folder.rglob("*.md") if tdef.get("recursive") else folder.glob("*.md")) if folder.is_dir() else []
    for f in sorted(files):
        if f.name.startswith(("_", ".")) or any(part.startswith(".") for part in f.relative_to(folder).parts):
            continue
        pairs, body = split_front(_read(f))
        fields = {k: parse_value(v) for k, v in pairs}
        if tdef.get("body_kv"):
            fields[tdef["body_kv"]] = _body_kv(body)
        out.append({"type": tname, "id": f.stem, "name": fields.get("name") or f.stem, "fields": fields,
                    "path": f.relative_to(vault).as_posix()})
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
    # A room note stays authoritative. Recompute its index entry on every
    # snapshot so edits, moves, archive and undo cannot leave stale copies.
    from room_sync import from_rooms
    seen = {(e["type"],e["id"]) for e in ents}
    for row in from_rooms(vault, _read, split_front):
        if (row["type"],row["id"]) not in seen and row["type"] in schema["types"]:
            ents.append(row)
            seen.add((row["type"],row["id"]))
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
        self._ambiguous_people = set()
        for e in self.entities:
            for alias in {e["id"], slug(e["name"]), e["name"].lower()}:
                prior = self._names.setdefault((e["type"], alias), e)
                if e["type"] == "person" and prior is not e:
                    self._ambiguous_people.add(alias)
        self.problems: list[str] = []
        self.links: dict[tuple, list[tuple[str, tuple]]] = {}
        self.backlinks: dict[tuple, list[tuple[str, tuple]]] = {}
        for e in self.entities:
            self._resolve(e)
        for e in self.entities:
            e["pillars"] = self._pillars(e)
            # an AI guess stays out of the numbers until the person confirms it
            e["unconfirmed"] = e["fields"].get("source") == "ai" and not str(e["fields"].get("confirmed") or "").strip()

    @staticmethod
    def key(e: dict) -> tuple:
        return (e["type"], e["id"])

    def find(self, name: str, tname: str | None = None) -> dict | None:
        """By id, slug or name (case-insensitive); `tname` narrows the type."""
        n = LINK.sub(lambda m: m.group(1), str(name)).strip()
        for t in ([tname] if tname else list(self.schema["types"])):
            if t == "person":
                if (t, n) in self.by_key:
                    return self.by_key[t, n]
                if n.lower() in self._ambiguous_people or slug(n) in self._ambiguous_people:
                    return None
            for alias in (n, slug(n), n.lower()):
                e = self._names.get((t, alias))
                if e:
                    return e
        return None

    def _resolve(self, e: dict) -> None:
        out = self.links.setdefault(self.key(e), [])
        for fname, fdef in self.fields_of(e["type"]).items():
            if fdef["kind"] not in ("link", "links"):
                continue
            for target in link_targets(e["fields"].get(fname)):
                hit = self.find(target, fdef["to"])
                if not hit:
                    self.problems.append(f"{e['type']} {e['name']}: {fname} → '{target}' is not a known {fdef['to']}")
                    continue
                out.append((fname, self.key(hit)))
                self.backlinks.setdefault(self.key(hit), []).append((fname, self.key(e)))

    def fields_of(self, tname: str) -> dict:
        return {**self.schema["common_fields"], **self.schema["types"][tname]["fields"]}

    def domains(self, e: dict) -> list[str]:
        """Explicit `domains` plus those implied by field values (an event of kind workout is health.movement)."""
        tdef, f = self.schema["types"][e["type"]], e["fields"]
        out = [d for d in (f.get("domains") if isinstance(f.get("domains"), list) else [f.get("domains")] if f.get("domains") else [])]
        for field, table in tdef.get("domains_by", {}).items():
            out += table.get(str(f.get(field, "")), [])
        return [d for d in dict.fromkeys(out) if d in self.schema["domains"]]

    def _own(self, e: dict) -> list[tuple[str, str]]:
        """Pillars from the entity itself: type, field values, domains, field rules and tags (never from links)."""
        tdef, f = self.schema["types"][e["type"]], e["fields"]
        own: list[tuple[str, str]] = []
        by = [(p, f"{field}: {f.get(field)}") for field, table in tdef.get("pillars_by", {}).items()
              for p in table.get(str(f.get(field, "")), [])]
        own += by or [(p, f"type: {e['type']}") for p in tdef.get("pillars", [])]
        for d in self.domains(e):
            pid, label = self.schema["domains"][d][0], self.schema["domains"][d][1]
            own.append((pid, f"domain: {label}"))
        for field, (pid, why) in tdef.get("pillar_if_set", {}).items():
            if str(f.get(field, "")).strip() not in ("", "0"):
                own.append((pid, f"{why}: {f.get(field)}"))
        own += [(p, "tagged") for p in _pillar_ids(f.get("pillars"))]
        return own

    def _pillars(self, e: dict) -> list[dict]:
        seen: dict[str, list[str]] = {}
        for p, why in self._own(e):
            if why not in seen.setdefault(p, []):
                seen[p].append(why)
        fields = self.fields_of(e["type"])
        for fname, tk in self.links.get(self.key(e), []):
            if fields.get(fname, {}).get("carries"):
                t = self.by_key[tk]
                for p, _ in self._own(t):
                    why = f"via {t['name']}"
                    if why not in seen.setdefault(p, []):
                        seen[p].append(why)
        return [{"id": p, "name": self.schema["pillars"][p], "why": whys} for p, whys in sorted(seen.items())]

    @staticmethod
    def _active_connection(fields):
        if fields.get("cadence") == "archive":
            return None
        try:
            link = json.loads(fields.get("connection") or "{}")
        except (TypeError, ValueError):
            return None
        return link if isinstance(link, dict) and not link.get("archived") else None

    def people_search(self, terms, introduced_by="", limit=8):
        """Return evidence for each match. Never search private FORM HD fields."""
        def key(value):
            normalized = "".join(c for c in unicodedata.normalize("NFKD", str(value)).casefold()
                                 if not unicodedata.combining(c))
            normalized = re.sub(r"\bkuala lumpur\b", "kl", normalized)
            return re.sub(r"\b(?:cyclists?|biking|cycle|bike)\b", "cycling", normalized)
        words = [key(w).strip() for w in terms if isinstance(w, str) and w.strip()]
        by = key(introduced_by).strip()
        if not words and not by:
            return []
        hits = []
        for person in self.entities:
            if person["type"] != "person":
                continue
            f = person["fields"]
            link = self._active_connection(f)
            if link is None:
                continue
            values = {k: str(f[k]) for k in (
                "name", "aliases", "company", "orgs", "region", "circle", "role", "tags",
                "occupation", "metAt", "introducedBy", "recreation", "dreams", "favourite",
                "promise", "promiseDue", "promiseFrom", "next", "family", "birthday") if f.get(k)}
            if link.get("dish") and "favourite" not in values:
                values["favourite"] = str(link["dish"])
            source = self.by_key.get(("person", str(link.get("by"))))
            if source:
                values["introducedBy"] = source["name"]
            if by and by not in key(values.get("introducedBy", "")):
                continue
            # Include the linked event or company that explains the match.
            for edge, target in self.backlinks.get(self.key(person), []) + self.links.get(self.key(person), []):
                entity = self.by_key[target]
                if entity["type"] in ("org", "event"):
                    values[entity["type"]+"/"+entity["id"]] = entity["name"]
            evidence = {}
            if by:
                evidence["introducedBy"] = values["introducedBy"]
            for word in words:
                match = next((k for k, v in values.items() if word in key(v)), None)
                if match is None:
                    break
                evidence[match] = values[match][:160]
            else:
                hits.append({"id": person["id"], "name": person["name"],
                             "company": values.get("company") or values.get("orgs", ""),
                             "matched": evidence, "unconfirmed": person["unconfirmed"]})
        hits.sort(key=lambda r: (key(r["name"]) not in words, key(r["name"]), r["id"]))
        return hits[:limit]

    # -------- views
    def brief(self, e: dict) -> dict:
        return {"type": e["type"], "id": e["id"], "name": e["name"], "pillars": [p["id"] for p in e["pillars"]],
                **({"unconfirmed": True} if e.get("unconfirmed") else {})}

    def context(self, name: str, tname: str | None = None) -> dict | None:
        """An entity, its pillars (with reasons), what it links to and what links to it."""
        e = self.find(name, tname)
        if not e:
            return None
        k = self.key(e)
        fields = e["fields"]
        if e["type"] == "person":
            fields = {k: v for k, v in fields.items() if k not in ("money", "health", "connection", "room_profile")}
        return {**self.brief(e), **({"room": e["room"]} if e.get("room") else {}), "fields": fields, "path": e["path"], "pillars": e["pillars"],
                "links": [{"field": f, **self.brief(self.by_key[t])} for f, t in self.links.get(k, [])],
                "linked_from": [{"field": f, **self.brief(self.by_key[s])} for f, s in self.backlinks.get(k, [])]}

    def pillar(self, pid: str) -> list[dict]:
        out = []
        for e in self.entities:
            for p in e["pillars"]:
                if p["id"] == pid:
                    out.append({**self.brief(e), "why": p["why"]})
        return out

    def measures(self, today: date | None = None) -> dict:
        """What the pillars measure, computed from entities (no model calls):
        hours per pillar and per time category in the last 7 days against the active 168-hour budget,
        people overdue for their catch-up rhythm, and monthly cash flow by tier."""
        today = today or date.today()
        week = {(today.toordinal() - i) for i in range(7)}
        def day(v):
            try:
                return date.fromisoformat(str(v)[:10]).toordinal()
            except ValueError:
                return None
        hours_by_pillar, hours_by_cat = {}, {}
        for e in self.entities:
            if e["type"] == "event" and day(e["fields"].get("date")) in week and e["fields"].get("status", "done") == "done" and not e.get("unconfirmed"):
                h = _num(e["fields"].get("duration_min")) or 0
                if not math.isfinite(h) or h < 0:
                    continue
                for p in e["pillars"]:
                    hours_by_pillar[p["id"]] = hours_by_pillar.get(p["id"], 0) + h
                c = e["fields"].get("category")
                if c:
                    hours_by_cat[c] = hours_by_cat.get(c, 0) + h
        hours_by_pillar = {k: round(v / 60, 1) for k, v in hours_by_pillar.items()}
        hours_by_cat = {k: round(v / 60, 1) for k, v in hours_by_cat.items()}
        budget = next((e for e in self.entities if e["type"] == "time_budget" and not e.get("unconfirmed") and e["fields"].get("status", "active") == "active"), None)
        plan = {k: float(v) for k, v in ((budget or {}).get("fields", {}).get("hours") or {}).items() if isinstance(v, (int, float))}
        cadence = {"weekly": 7, "monthly": 31, "quarterly": 92, "yearly": 366}
        last = {}
        for e in self.entities:
            if e["type"] == "event" and e["fields"].get("status", "done") == "done" and not e.get("unconfirmed"):
                d = day(e["fields"].get("date"))
                for f, tk in self.links.get(self.key(e), []):
                    if f == "with" and d:
                        last[tk] = max(last.get(tk, 0), d)
        overdue = []
        for e in self.entities:
            limit = cadence.get(e["fields"].get("cadence", "")) if e["type"] == "person" else None
            if limit and not e.get("unconfirmed") and self._active_connection(e["fields"]) is not None:
                seen = max(filter(None, [last.get(self.key(e)), day(e["fields"].get("last_met")),
                                         day(e["fields"].get("lastContact"))]), default=None)
                gap = today.toordinal() - seen if seen else None
                if gap is None or gap > limit:
                    overdue.append({"id": e["id"], "name": e["name"], "cadence": e["fields"]["cadence"], "days": gap})
        per_month = {"monthly": 1, "weekly": 52 / 12, "yearly": 1 / 12}
        currencies: dict = {}
        for e in self.entities:
            f = e["fields"]
            amount = _num(f.get("amount"))
            if e["type"] == "money" and f.get("frequency") in per_month and amount is not None and math.isfinite(amount) and not e.get("unconfirmed"):
                currency = str(f.get("currency") or "").strip().upper() or "Unspecified"
                flow = currencies.setdefault(currency, {})
                key = "income" if f.get("kind") == "income" else f.get("tier") or f.get("kind")
                flow[key] = flow.get(key, 0) + amount * per_month[f["frequency"]]
        currencies = {c: {k: round(v, 2) for k, v in rows.items()} for c, rows in currencies.items()}
        # Older dashboards can only handle a single currency safely.
        flow = next(iter(currencies.values())) if len(currencies) == 1 else {}
        return {"today": today.isoformat(), "hours_by_pillar": hours_by_pillar, "hours_by_category": hours_by_cat,
                "budget": {"name": budget["name"], "hours": plan, "total": sum(plan.values())} if budget else None,
                "people_overdue": overdue, "money_per_month": flow, "money_by_currency": currencies,
                "count_by_pillar": {pid: sum(1 for x in self.pillar(pid) if not x.get("unconfirmed")) for pid in self.schema["pillars"]},
                "unconfirmed": [self.brief(e) for e in self.entities if e.get("unconfirmed")]}

    def pillar_page(self, pid: str, today: date | None = None) -> dict:
        """Everything a pillar's page shows: the model (purpose, gives/receives, domains, what it keeps, measures,
        questions), the entries in it with why, the other pillars it reaches through real entries, and its measures."""
        ids = sorted(self.schema["pillars"])
        i = ids.index(pid)
        up, dn = ids[(i - 1) % 12], ids[(i + 1) % 12]
        model = self.schema.get("pillar_model", {})
        here = self.pillar(pid)
        shared: dict[str, list[str]] = {}
        for e in self.entities:
            ps = [p["id"] for p in e["pillars"]]
            if pid in ps:
                for o in ps:
                    if o != pid:
                        shared.setdefault(o, []).append(e["name"])
        m = self.measures(today)
        return {"id": pid, "name": self.schema["pillars"][pid], **model.get(pid, {}),
                "receives": {"from": up, "name": self.schema["pillars"][up], "gives": model.get(up, {}).get("gives", "")},
                "gives_to": {"to": dn, "name": self.schema["pillars"][dn]},
                "domains": [{"id": d, "name": v[1], "skills": v[2]} for d, v in self.schema["domains"].items() if v[0] == pid],
                "entities": here,
                "links": [{"pillar": o, "name": self.schema["pillars"][o], "via": sorted(set(v))}
                          for o, v in sorted(shared.items(), key=lambda x: -len(set(x[1])))],
                "numbers": {"hours_this_week": m["hours_by_pillar"].get(pid, 0),
                             **({"budget": m["budget"], "hours_by_category": m["hours_by_category"]} if pid == "04" else {}),
                             **({"people_overdue": m["people_overdue"]} if pid == "05" else {}),
                             **({"money_per_month": m["money_per_month"], "money_by_currency": m["money_by_currency"]} if pid == "10" else {})}}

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
        if k == tdef.get("body_kv"):
            if not isinstance(v, dict):
                raise EntityError(f"{k} must be an object of key: value")
            clean[k] = v
            continue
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
        elif kind == "sources":
            refs = []
            for x in (v if isinstance(v, list) else [v]):
                ref = LINK.sub(lambda m: m.group(1), str(x)).strip().removesuffix(".md")
                if not ref:
                    continue
                if not re.match(r"^(raw|inbox|journal)/", ref):
                    raise EntityError(f"sources must point to raw/, inbox/ or journal/ files, e.g. [[raw/chat/2026-12-09]]; got {x}")
                refs.append(as_link(ref))
            clean[k] = refs
        elif kind == "domains":
            ds = [str(x).strip() for x in (v if isinstance(v, list) else [v]) if str(x).strip()]
            bad = [d for d in ds if d not in schema["domains"]]
            if bad:
                raise EntityError(f"unknown domain {', '.join(bad)}; domains look like pillar.area, e.g. health.movement")
            clean[k] = ds
        elif kind == "date":
            if v and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(v)):
                raise EntityError(f"{k} must be a date YYYY-MM-DD")
            clean[k] = str(v or "")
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
    with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    os.replace(tmp, path)


def _merge_front(text: str, fields: dict, append_lists: bool) -> str:
    cur = {k: parse_value(v) for k, v in split_front(text)[0]}
    changes = {}
    for k, v in fields.items():
        if append_lists and isinstance(v, list) and isinstance(cur.get(k), list):
            v = list(dict.fromkeys([*cur[k], *v]))
        changes[k] = f"{k}: {render_value(v)}".rstrip()
    return patch_front(text, changes)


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
    # A habit's name repeats. Only an explicit record ID may move a previous
    # occurrence to another date. Replaying the same day remains idempotent.
    if tname == "event" and clean.get("date") and (not existing or existing["id"] != name):
        existing = next((e for e in idx.entities if e["type"] == tname
                         and e["name"].casefold() == name.casefold()
                         and str(e["fields"].get("date")) == clean["date"]), None)
    if tname == "person":
        matches = [e for e in idx.entities if e["type"] == "person" and e["name"].casefold() == name.casefold()]
        if len(matches) > 1:
            raise EntityError("Several people share that name. Ask which person and use their exact record ID.")
        if len(matches) == 1:
            existing = matches[0]
        elif (existing and existing["id"] != name) or (not existing and slug(name) in idx._ambiguous_people):
            raise EntityError("That name resembles an existing person. Confirm their identity and use the record ID.")
    tdef = schema["types"][tname]
    kv = clean.pop(tdef["body_kv"], None) if tdef.get("body_kv") else None
    if not existing:
        missing = [f for f, d in tdef["fields"].items() if d.get("required") and f != "name" and not clean.get(f)]
        if missing:
            raise EntityError(f"a new {tname} needs {', '.join(missing)}")
    if tdef.get("storage") == "section":
        return _upsert_project(vault, tdef, existing, name, clean, schema["pillars"])
    if existing and existing.get("room"):
        raise EntityError("This record belongs to the Atrium. Edit its original room entry.")
    if existing:
        path = vault / existing["path"]
        text = _merge_front(_read(path), {**clean, "updated": stamp}, append_lists)
        _atomic_write(path, _with_kv(text, kv) if kv else text)
        return {"id": existing["id"], "type": tname, "created": False}
    base, folder = slug(name), vault / tdef["folder"]
    if tname == "event":    # events/YYYY/YYYY-MM-DD-name.md
        base, folder = f"{clean['date']}-{slug(name)}", folder / clean["date"][:4]
    eid, path, n = base, folder / f"{base}.md", 2
    while path.exists():
        eid = f"{base}-{n}"
        path, n = folder / f"{eid}.md", n + 1
    front = {"type": tname, "name": name, **clean, "source": clean.get("source") or source, "updated": stamp}
    heading = "## Notes from meetings" if tname == "person" else "## Notes"
    text = _merge_front("---\n---\n", front, False) + f"# {name}\n\n{heading}\n"
    _atomic_write(path, _with_kv(text, kv) if kv else text)
    return {"id": eid, "type": tname, "created": True}


def _with_kv(text: str, kv: dict) -> str:
    """Set `- key: value` lines in the body (adds or replaces each key; other lines stay)."""
    nl = "\r\n" if "\r\n" in text else "\n"
    lines = text.splitlines(keepends=True)
    for k, v in kv.items():
        line = f"- {k}: {v}"
        hit = next((i for i, l in enumerate(lines) if (m := BODY_KV.match(l)) and m.group(1).strip() == str(k)), None)
        if hit is None:
            if lines and not lines[-1].endswith("\n"):
                lines[-1] += nl
            lines.append(line + nl)
        else:
            old = lines[hit]
            lines[hit] = line + old[len(old.rstrip("\r\n")):]
    return "".join(lines)


def _upsert_project(vault: Path, tdef: dict, existing: dict | None, name: str, clean: dict, pnames: dict) -> dict:
    path = vault / tdef["folder"]
    text = _read(path)
    nl = "\r\n" if "\r\n" in text else "\n"
    lines = text.splitlines() or ["# Projects", ""]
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
    _atomic_write(path, nl.join(lines).rstrip("\r\n") + nl)
    return {"id": existing["id"] if existing else slug(name), "type": "project", "created": not existing}


def confirm(vault: str | Path, tname: str, name: str, *, today: date | None = None, schema: dict | None = None) -> dict:
    """The person says an entry is right: stamp `confirmed:` so it counts. Projects (sections) are always theirs."""
    vault, schema = Path(vault), schema or load_schema()
    e = Index(vault, schema).find(name, tname)
    if not e:
        raise EntityError(f"no {tname} called '{name}'")
    if e.get("room"):
        raise EntityError("This room entry is already confirmed.")
    if schema["types"][tname].get("storage") == "section":
        return {"id": e["id"], "type": tname, "created": False}
    path = vault / e["path"]
    _atomic_write(path, _merge_front(_read(path), {"confirmed": (today or date.today()).isoformat()}, False))
    return {"id": e["id"], "type": tname, "created": False}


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
