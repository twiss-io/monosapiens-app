"""Forget: take something back out of the vault and keep it out.

The person says "forget that", "that was a test", "scratch that", or presses Forget on an entry. Then:
  1. the entries it created are deleted, and links to them from other entries are removed;
  2. single facts added to existing entries are taken off (a field, or one value of a list field);
  3. the words themselves are blanked in the chat transcripts (raw/chat/), the shared thread and the XP log,
     so the wiki pass and the nightly sweep can't read them again;
  4. what was forgotten is recorded in .system/forgotten.jsonl (entry names and fields, never the words), and the
     agent's write tools refuse to file a forgotten entry or fact again unless the person restates it.

Stdlib only; vendored into the plugin with entities.py and wiki.py.
"""
from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path

import entities as E

FORGOTTEN = ".system/forgotten.jsonl"
REDACTED = "[forgotten]"
MIN_QUOTE = 8          # shorter quotes would blank unrelated lines


def _norm(s) -> str:
    return re.sub(r"\s+", " ", str(s or "")).strip().lower()


def records(vault: str | Path) -> list[dict]:
    p = Path(vault) / FORGOTTEN
    out = []
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            try:
                out.append(json.loads(line))
            except ValueError:
                pass
    return out


def blocked(vault: str | Path, tname: str, name: str, fields: dict | None = None) -> str | None:
    """Why this write would re-file something the person asked to forget, else None."""
    keys = {E.slug(name), _norm(name)}
    for r in records(vault):
        for e in r.get("entities", []):
            if e.get("type") == tname and ({e.get("id"), _norm(e.get("name"))} & keys):
                return f"The person asked to forget {tname} '{e.get('name')}' on {r.get('at', '')[:10]}."
        for f in r.get("fields", []):
            if f.get("type") != tname or not ({f.get("id"), _norm(f.get("name"))} & keys):
                continue
            new = (fields or {}).get(f.get("field"))
            if new is None:
                continue
            vals = [_norm(x) for x in (new if isinstance(new, list) else [new])]
            if f.get("value") in (None, "") or _norm(f.get("value")) in vals:
                return f"The person asked to forget {f.get('field')} on {tname} '{f.get('name')}' on {r.get('at', '')[:10]}."
    return None


def _drop_link(value, target_ids: set):
    """A link field without the forgotten targets (lists lose items; a single link becomes empty)."""
    if isinstance(value, list):
        return [v for v in value if not (set(E.link_targets(v)) & target_ids or E.slug(str(v)) in target_ids)]
    hits = set(E.link_targets(value)) | {E.slug(str(value or ""))}
    return "" if hits & target_ids else value


def _redact_text(text: str, quotes: list[str]) -> tuple[str, int]:
    n = 0
    lines = text.split("\n")
    for i, line in enumerate(lines):
        low = _norm(line)
        if any(q in low for q in quotes):
            m = re.match(r"^(\s*(?:\*\*[^*]+\*\*:?\s*|[-*>]\s+(?:[A-Za-z ]{1,20}:\s*)?|[A-Za-z ]{1,20}:\s*)?)", line)
            lines[i] = (m.group(1) if m else "") + REDACTED
            n += 1
    return "\n".join(lines), n


def forget(vault: str | Path, *, entities: list | None = None, fields: list | None = None, quotes: list | None = None,
           what: str = "", thread_file: str | Path | None = None, by: str = "person", schema: dict | None = None,
           now: datetime | None = None) -> dict:
    """entities: [{type, name}]; fields: [{type, name, field, value?}]; quotes: exact words to blank."""
    vault, schema = Path(vault), schema or E.load_schema()
    now = now or datetime.now()
    idx = E.Index(vault, schema)
    gone, unset, missing, changed_files = [], [], [], set()

    # 1. entries: delete them, then remove links to them
    targets = []
    for spec in entities or []:
        e = idx.find(spec.get("name") or spec.get("id") or "", spec.get("type") or None)
        if not e:
            missing.append(f"{spec.get('type', '')} {spec.get('name') or spec.get('id')}".strip())
            continue
        if e.get("room"):
            raise ValueError("Manage the original room entry in the Atrium.")
        targets.append(e)
    target_keys = {idx.key(e) for e in targets}
    for e in targets:
        for fname, src in idx.backlinks.get(idx.key(e), []):
            if src in target_keys:
                continue
            s = idx.by_key[src]
            ids = {e["id"], E.slug(e["name"])}
            if schema["types"][s["type"]].get("storage") == "section":
                path = vault / s["path"]
                txt = path.read_text(encoding="utf-8")
                txt = re.sub(rf",?\s*\[\[{re.escape(e['id'])}(\|[^\]]*)?\]\]", "", txt)
                E._atomic_write(path, txt)
            else:
                path = vault / s["path"]
                E._atomic_write(path, E._merge_front(E._read(path), {fname: _drop_link(s["fields"].get(fname), ids)}, False))
            changed_files.add(s["path"])
    for e in targets:
        if schema["types"][e["type"]].get("storage") == "section":
            path = vault / e["path"]
            lines = path.read_text(encoding="utf-8").split("\n")
            start = next(i for i, l in enumerate(lines) if (m := E.SECTION.match(l)) and E.slug(m.group(1)) == e["id"])
            end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith("## ")), len(lines))
            del lines[start:end]
            E._atomic_write(path, "\n".join(lines).rstrip("\n") + "\n")
        else:
            (vault / e["path"]).unlink(missing_ok=True)
        gone.append({"type": e["type"], "id": e["id"], "name": e["name"]})

    # 2. single facts on entries that stay
    for spec in fields or []:
        e = idx.find(spec.get("name") or "", spec.get("type") or None)
        fname = spec.get("field")
        if not e or e.get("room") or not fname or e in targets:
            missing.append(f"{spec.get('field')} on {spec.get('name')}")
            continue
        path = vault / e["path"]
        cur = e["fields"].get(fname)
        val = spec.get("value")
        if isinstance(cur, list) and val not in (None, ""):
            new = [v for v in cur if _norm(v) != _norm(val) and not (E.slug(str(val)) in set(E.link_targets(v)))]
        else:
            new = ""
        pairs, body = E.split_front(E._read(path))
        if new == "" and not isinstance(cur, list):
            front = "\n".join(f"{k}: {v}".rstrip() for k, v in pairs if k != fname)
            E._atomic_write(path, f"---\n{front}\n---\n{body}")
        else:
            E._atomic_write(path, E._merge_front(E._read(path), {fname: new}, False))
        changed_files.add(e["path"])
        unset.append({"type": e["type"], "id": e["id"], "name": e["name"], "field": fname, "value": val})

    # 3. the words, wherever Monosapiens keeps chat
    qs = [_norm(q) for q in (quotes or []) if len(_norm(q)) >= MIN_QUOTE]
    names = [_norm(g["name"]) for g in gone if g["type"] in ("event", "money") and len(g["name"]) >= MIN_QUOTE]
    redacted = 0
    if qs:
        for f in sorted((vault / "raw" / "chat").glob("*.md")):
            txt, n = _redact_text(f.read_text(encoding="utf-8"), qs)
            if n:
                E._atomic_write(f, txt)
                redacted += n
        tf = Path(thread_file) if thread_file else None
        if tf and tf.exists():
            out = []
            for line in tf.read_text(encoding="utf-8").splitlines():
                try:
                    row = json.loads(line)
                except ValueError:
                    out.append(line)
                    continue
                for k in ("user", "assistant"):
                    if any(q in _norm(row.get(k)) for q in qs):
                        row[k] = REDACTED
                        redacted += 1
                out.append(json.dumps(row, ensure_ascii=False))
            tf.write_text("\n".join(out) + ("\n" if out else ""), encoding="utf-8")
    ledger = vault / ".system" / "xp-ledger.jsonl"
    if ledger.exists() and (qs or names):
        keep, dropped = [], 0
        for line in ledger.read_text(encoding="utf-8").splitlines():
            try:
                note = _norm(json.loads(line).get("note"))
            except ValueError:
                keep.append(line)
                continue
            if any(q in note for q in qs + names):
                dropped += 1
            else:
                keep.append(line)
        if dropped:
            ledger.write_text("\n".join(keep) + ("\n" if keep else ""), encoding="utf-8")
            redacted += dropped
    # .system/log.md keeps the record of the forgetting, not links to what's gone
    log = vault / ".system" / "log.md"
    if log.exists() and gone:
        txt = log.read_text(encoding="utf-8")
        for g in gone:
            txt = txt.replace(f"[[{g['id']}]]", "(forgotten)")
        log.write_text(txt, encoding="utf-8")

    rec = {"at": now.isoformat(timespec="seconds"), "by": by, "what": str(what or "")[:200], "entities": gone, "fields": unset}
    if gone or unset:
        p = vault / FORGOTTEN
        p.parent.mkdir(parents=True, exist_ok=True)
        with p.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
    return {"ok": True, "forgot": gone, "unset": unset, "not_found": missing, "lines_blanked": redacted,
            "changed": sorted(changed_files)}
