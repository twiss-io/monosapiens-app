"""The vault as an LLM-maintained wiki (after Karpathy's "LLM Wiki"): raw sources, the wiki, and the schema.

  raw/          immutable sources: raw/chat/YYYY-MM-DD.md (every exchange, copied from the shared thread),
                raw/imports/ (CVs, recordings, documents). inbox/files/ and journal/ are raw too.
                The AI reads them and never edits them; entries cite them in `sources`.
  the wiki      entity pages (server/entities.py) plus a generated overview per pillar (NN-x/_overview.md),
                .system/index.md (every page, one line each), .system/log.md (append-only), .system/attention.md (lint).
  the schema    server/schema.json, rendered as .system/SCHEMA.md in the vault.

Everything here is code, no model calls: cheap enough to run every 15 minutes. The parts that need judgement
(the "What we know" synthesis on each pillar overview, contradictions) are written by the nightly sweep
between markers this code preserves. Files are only rewritten when their content changes.
"""
from __future__ import annotations

import json
import re
from datetime import date, datetime
from pathlib import Path

import entities as E

THREAD = Path.home() / ".monosapiens" / "chat" / "thread.jsonl"
PLACES = {"hud": "HUD (typed)", "voice": "HUD (spoken)", "telegram": "Telegram"}
KEEP = re.compile(r"<!-- ai:start -->.*?<!-- ai:end -->", re.S)
AI_BLOCK = "<!-- ai:start -->\n_Written by Monosapiens at night from the entries below._\n<!-- ai:end -->"
STALE_DAYS = 180
GENERATED = {"index.md", "SCHEMA.md", "attention.md", "log.md"}   # written by this module; their [[links]] are examples or copies


def _write(path: Path, text: str) -> bool:
    """Write only when the content changes (keeps git quiet and doesn't wake file watchers)."""
    try:
        if path.read_text(encoding="utf-8") == text:
            return False
    except OSError:
        pass
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return True


def log(vault: Path, kind: str, text: str, when: datetime | None = None) -> None:
    """Append one line-headed entry to .system/log.md: `## [YYYY-MM-DD HH:MM] kind | text`."""
    when = when or datetime.now()
    p = Path(vault) / ".system" / "log.md"
    if not p.exists():
        p.write_text("# Log\n\nAppend-only record of what changed in the vault and why. Newest at the bottom.\n", encoding="utf-8")
    with p.open("a", encoding="utf-8") as f:
        f.write(f"\n## [{when:%Y-%m-%d %H:%M}] {kind} | {text}\n")


# ---------------------------------------------------------------- raw: chat transcripts
def export_chat(vault: Path, thread: Path = THREAD) -> list[str]:
    """Copy answered exchanges from the shared thread into raw/chat/<day>.md, append-only and idempotent."""
    vault = Path(vault)
    state_p = vault / ".system" / "raw-state.json"
    try:
        state = json.loads(state_p.read_text())
    except (OSError, ValueError):
        state = {}
    last = float(state.get("chat_last_ts", 0))
    try:
        lines = thread.read_text(encoding="utf-8").splitlines()
    except OSError:
        return []
    rows = []
    for line in lines:
        try:
            r = json.loads(line)
        except ValueError:
            continue
        if isinstance(r, dict) and r.get("assistant") and float(r.get("ts", 0)) > last:
            rows.append(r)
    rows.sort(key=lambda r: float(r["ts"]))
    days = []
    for r in rows:
        t = datetime.fromtimestamp(float(r["ts"]))
        p = vault / "raw" / "chat" / f"{t:%Y-%m-%d}.md"
        if not p.exists():
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(f"---\ntype: raw\nkind: chat\ndate: {t:%Y-%m-%d}\n---\n# Chat · {t:%A %d %B %Y}\n\n"
                         "Everything said to Monosapiens this day, as it happened. Never edited, except words you asked it to forget ([forgotten]).\n", encoding="utf-8")
        with p.open("a", encoding="utf-8") as f:
            f.write(f"\n## {t:%H:%M} · {PLACES.get(r.get('via'), r.get('via') or 'chat')}\n\n"
                    f"**You:** {str(r.get('user', '')).strip()}\n\n**Monosapiens:** {str(r['assistant']).strip()}\n")
        days.append(f"{t:%Y-%m-%d}")
        last = float(r["ts"])
    if rows:
        state["chat_last_ts"] = last
        state_p.parent.mkdir(parents=True, exist_ok=True)
        state_p.write_text(json.dumps(state))
    return sorted(set(days))


# ---------------------------------------------------------------- the wiki: index, pillar overviews, schema
def _one_line(e: dict) -> str:
    f = e["fields"]
    bits = [f.get(k) for k in ("kind", "role", "my_role", "status", "circle", "horizon", "statement", "target") if f.get(k)]
    return " · ".join(str(b) for b in bits[:3])


def _link(e: dict) -> str:
    return "[[projects]] · " + e["name"] if e["type"] == "project" else f"[[{e['id']}|{e['name']}]]"


def build_index(idx: E.Index) -> str:
    s = idx.schema
    out = ["# Index", "", "Every page in this vault, one line each. Generated; don't edit by hand.", "",
           "## Pillars", ""]
    for pid, name in sorted(s["pillars"].items()):
        folder = next(f for p, f, *_ in _pillars() if p == pid)
        n = sum(1 for e in idx.entities if any(p["id"] == pid for p in e["pillars"]))
        out.append(f"- [[pillars/{folder}/_overview|{pid} {s['pillar_model'][pid]['title']}]] · {n} entries")
    for tname, tdef in s["types"].items():
        items = [e for e in idx.entities if e["type"] == tname]
        if not items:
            continue
        out += ["", f"## {tname.replace('_', ' ').title()} ({len(items)})", ""]
        for e in sorted(items, key=lambda e: e["name"].lower()):
            line = _one_line(e)
            ps = ", ".join(s["pillars"][p["id"]] for p in e["pillars"])
            out.append(f"- {_link(e)}{' · ' + line if line else ''}{' · ' + ps if ps else ''}")
    raw = sorted(p.relative_to(idx.vault).with_suffix("").as_posix() for p in (idx.vault / "raw").rglob("*.md")) \
        if (idx.vault / "raw").exists() else []
    if raw:
        out += ["", f"## Raw sources ({len(raw)})", ""] + [f"- [[{r}]]" for r in raw[-60:]]
    return "\n".join(out) + "\n"


def _pillars():
    import life
    return life.PILLARS


def build_overview(idx: E.Index, pid: str, existing: str = "") -> str:
    pg = idx.pillar_page(pid)
    keep = KEEP.search(existing)
    ai = keep.group(0) if keep else AI_BLOCK
    out = [f"---\ntype: pillar-overview\npillar: {pid}\n---", f"# {pg['title']}", "",
           f"Receives **{pg['receives']['gives']}** from {pg['receives']['name']} · gives **{pg['gives']}** to {pg['gives_to']['name']}.", "",
           pg.get("purpose", ""), "", "## What we know", "", ai, "", f"## Entries ({len(pg['entities'])})", ""]
    by = {}
    for e in pg["entities"]:
        by.setdefault(e["type"], []).append(e)
    for t, items in by.items():
        out.append(f"**{t.replace('_', ' ').title()}**")
        for e in items:
            full = idx.by_key[(e["type"], e["id"])]
            out.append(f"- {_link(full)} · {', '.join(e['why'])}{' · unconfirmed' if e.get('unconfirmed') else ''}")
        out.append("")
    if not pg["entities"]:
        out += ["_Nothing yet._", ""]
    out += [f"## Connected pillars ({len(pg['links'])} of 11)", ""]
    folders = {p: f for p, f, *_ in _pillars()}
    out += [f"- [[pillars/{folders[l['pillar']]}/_overview|{l['name']}]] through {', '.join(l['via'][:6])}" for l in pg["links"]] or ["_None yet._"]
    out += ["", "## Card and questions", "", "[[README]] · [[onboarding]]", ""]
    return "\n".join(out)


def build_schema_doc(schema: dict) -> str:
    out = ["# Schema", "", "How this vault is structured. Generated from schema.json; change the rules there.", "",
           "## Three layers", "", "- **raw/**: sources, never edited (chat transcripts, imports, inbox/files, journal).",
           "- **The wiki**: entries (one page per person, org, role, goal…) and an overview per pillar, linked with [[links]].",
           "- **This schema**: the types, their fields and the rules that place an entry in a pillar.", "",
           "Every entry should cite where it came from in `sources:` (e.g. [[raw/chat/2026-12-09]]). "
           "`source: ai` without `confirmed:` is a guess: it shows as \"is this right?\" and doesn't count.", "",
           "## Pillars (a loop: each gives the next)", ""]
    for pid, m in sorted(schema["pillar_model"].items()):
        doms = ", ".join(v[1] for d, v in schema["domains"].items() if v[0] == pid)
        out.append(f"- **{pid} {m['title']}** gives {m['gives']}. Domains: {doms}.")
    out += ["", "## Entry types", ""]
    for t, d in schema["types"].items():
        fields = ", ".join(f + (f" → {fd['to']}" if fd.get("to") else "") for f, fd in d["fields"].items() if f != "name")
        out.append(f"- **{t}** (`{d['folder']}`): {d['about']} Fields: {fields}.")
    out += ["", "Every entry also takes: " + ", ".join(schema["common_fields"]) + "."]
    return "\n".join(out) + "\n"


# ---------------------------------------------------------------- lint
def lint(idx: E.Index, today: date | None = None) -> dict:
    """Mechanical health checks. Contradictions need judgement: the nightly sweep adds those."""
    today = today or date.today()
    linked = {k for k, v in idx.links.items() if v} | set(idx.backlinks)
    out = {"broken_links": list(idx.problems), "unconfirmed": [], "unsourced": [], "orphans": [], "stale": [],
           "missing_pages": [], "unanswered": []}
    for e in idx.entities:
        k, f = idx.key(e), e["fields"]
        if e.get("unconfirmed"):
            out["unconfirmed"].append(e["name"])
        if e["type"] != "project" and not f.get("sources") and f.get("source") in ("ai", "you"):
            out["unsourced"].append(e["name"])
        if k not in linked and e["type"] not in ("person", "project", "habit", "value", "goal"):
            out["orphans"].append(e["name"])
        try:
            upd = date.fromisoformat(str(f.get("updated", ""))[:10])
            if (today - upd).days > STALE_DAYS and f.get("status") in ("active", "current", "doing", "open", "pursuing"):
                out["stale"].append(f"{e['name']} ({(today - upd).days} days)")
        except ValueError:
            pass
    known = {e["id"] for e in idx.entities} | {"projects", "README", "onboarding", "index", "log", "attention", "SCHEMA"}
    for p in idx.vault.rglob("*.md"):
        rel = p.relative_to(idx.vault).parts
        if any(part.startswith(".") for part in rel) or rel[0] == "raw" or p.name in GENERATED or p.name == "_overview.md":
            continue
        for target in E.LINK.findall(p.read_text(encoding="utf-8", errors="ignore")):
            t = target.strip()
            if "/" not in t and t not in known and not (idx.vault / f"{t}.md").exists():
                out["missing_pages"].append(f"[[{t}]] in {p.relative_to(idx.vault).as_posix()}")
    import life
    snap = life.snapshot(idx.vault, today)
    if snap.get("ok"):
        out["unanswered"] = [f"{p['title']}: {p['total'] - p['answered']} of {p['total']}" for p in snap["pillars"] if p["answered"] < p["total"]]
    out["missing_pages"] = sorted(set(out["missing_pages"]))[:40]
    return out


def build_attention(found: dict, existing: str = "") -> str:
    keep = KEEP.search(existing)
    titles = {"broken_links": "Links to nothing", "unconfirmed": "Guesses to confirm", "unsourced": "Entries without a source",
              "orphans": "Pages nothing links to", "stale": "Active but not updated in 6 months",
              "missing_pages": "Mentioned but no page", "unanswered": "Unanswered onboarding questions"}
    out = ["# Needs attention", "", "Generated every 15 minutes from the vault; the nightly sweep adds contradictions below.", ""]
    total = 0
    for k, title in titles.items():
        items = found.get(k) or []
        total += len(items)
        if items:
            out += [f"## {title} ({len(items)})", ""] + [f"- {x}" for x in items] + [""]
    if not total:
        out += ["Nothing needs attention.", ""]
    out += ["## Contradictions", "", keep.group(0) if keep else "<!-- ai:start -->\n_None found yet._\n<!-- ai:end -->", ""]
    return "\n".join(out)


# ---------------------------------------------------------------- one pass
def run(vault: str | Path, thread: Path = THREAD, today: date | None = None) -> dict:
    vault = Path(vault)
    if not (vault / ".system" / "vault.yaml").exists():
        return {"ok": False, "error": f"No Monosapiens vault at {vault}"}
    days = export_chat(vault, thread)
    if days:
        log(vault, "raw", f"chat transcript updated: {', '.join(f'[[raw/chat/{d}]]' for d in days)}")
    idx = E.Index(vault)
    changed = []
    if _write(vault / ".system" / "index.md", build_index(idx)):
        changed.append(".system/index.md")
    if _write(vault / ".system" / "SCHEMA.md", build_schema_doc(idx.schema)):
        changed.append(".system/SCHEMA.md")
    for pid, folder, *_ in _pillars():
        p = vault / "pillars" / folder / "_overview.md"
        try:
            old = p.read_text(encoding="utf-8")
        except OSError:
            old = ""
        if _write(p, build_overview(idx, pid, old)):
            changed.append(f"pillars/{folder}/_overview.md")
    found = lint(idx, today)
    att = vault / ".system" / "attention.md"
    try:
        old = att.read_text(encoding="utf-8")
    except OSError:
        old = ""
    if _write(att, build_attention(found, old)):
        changed.append(".system/attention.md")
    return {"ok": True, "raw_days": days, "changed": changed, "lint": {k: len(v) for k, v in found.items()}}


if __name__ == "__main__":
    import os
    import sys
    print(json.dumps(run(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("MONOSAPIENS_VAULT", str(Path.home() / "monosapiens"))),
                     indent=1))
