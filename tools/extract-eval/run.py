"""Score the extractor against tests/extract/cases.json with a real model (through Hermes and your sign-in).

    tools/extract-eval/run.sh                       # default model: claude-sonnet-5-5
    tools/extract-eval/run.sh claude-haiku-5-5      # another model
    tools/extract-eval/run.sh claude-sonnet-5-5 lunch-cost gym-friend   # just these cases

Read-only: nothing is written to the vault. For each case it checks:
  found      every expected entry came out (type alternatives "a|b", name regex; or `match` on its fields)
  pillars    each found entry reaches its expected pillars (type, field values, domains, set fields, links that carry)
  asks       it asked instead of guessing when it should (e.g. a missing currency)
  forbid     it didn't do what it mustn't ("currency" set when none was said; "cost:million" cost on a target)
  quiet      small talk and commands produce nothing (max_entries)
and prints a score per case and overall. Exit 0 always; it's a measurement.
"""
import json
import re
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "server"))
import extract  # noqa: E402

SCHEMA = json.loads((REPO / "server" / "schema.json").read_text())
CASES = json.loads((REPO / "tests" / "extract" / "cases.json").read_text())


def pillars_of(e: dict) -> set:
    ps = extract.predicted_pillars(e, SCHEMA)
    fdefs = {**SCHEMA["common_fields"], **SCHEMA["types"][e["type"]]["fields"]}
    for f, v in (e.get("fields") or {}).items():
        d = fdefs.get(f) or {}
        if d.get("carries") and v not in (None, "", []):
            ps |= set(SCHEMA["types"][d["to"]].get("pillars") or [])
    return ps


def text_of(e: dict) -> str:
    return (e["name"] + " " + json.dumps(e.get("fields") or {}, ensure_ascii=False)).lower()


def score(case: dict, out: dict) -> tuple[int, int, list[str]]:
    got, total, notes = 0, 0, []
    used = set()
    for exp in case.get("expect", []):
        total += 2                                            # one point for finding it, one for its pillars
        types = exp["type"].split("|")
        hit = None
        for i, e in enumerate(out["entries"]):
            if i in used or e["type"] not in types:
                continue
            if exp.get("name") and not re.search(exp["name"], e["name"], re.I):
                continue
            if exp.get("match") and not re.search(exp["match"], text_of(e), re.I):
                continue
            hit = i
            break
        if hit is None:
            notes.append(f"missed {exp['type']} ~{exp.get('name') or exp.get('match')}")
            continue
        used.add(hit)
        got += 1
        ps = pillars_of(out["entries"][hit])
        want = [p.split("|") for p in exp.get("pillars", [])]
        miss = ["/".join(w) for w in want if not set(w) & ps]
        if miss:
            notes.append(f"{out['entries'][hit]['name']}: pillars {sorted(ps)} lack {miss}")
        else:
            got += 1
    if case.get("ask"):
        total += 1
        answered = case.get("ask_or_field") and any(re.search(case["ask_or_field"], text_of(e)) for e in out["entries"])
        if answered or any(re.search(case["ask"], q, re.I) for q in out["questions"]):
            got += 1
        else:
            notes.append(f"didn't ask about {case['ask']}")
    for f in case.get("forbid", []):
        total += 1
        field, _, name = f.partition(":")
        bad = [e for e in out["entries"] if (e.get("fields") or {}).get(field) not in (None, "", [])
               and (not name or re.search(name, e["name"], re.I))]
        if bad:
            notes.append(f"set {field} on {', '.join(e['name'] for e in bad)}")
        else:
            got += 1
    if "max_entries" in case:
        total += 1
        if len(out["entries"]) <= case["max_entries"]:
            got += 1
        else:
            notes.append(f"filed {len(out['entries'])} entries from small talk/command")
    if case.get("note_pillars"):
        total += 1
        if any(set(case["note_pillars"]) & set(n["pillars"]) for n in out["notes"]) or \
           any(set(case["note_pillars"]) & pillars_of(e) for e in out["entries"]):
            got += 1
        else:
            notes.append("kept nothing about it")
    return got, total, notes


def main():
    model = sys.argv[1] if len(sys.argv) > 1 else "claude-sonnet-5-5"
    only = set(sys.argv[2:])
    from agent.auxiliary_client import call_llm

    def call(msgs, tool):
        r = call_llm(task="monosapiens_extract", provider="anthropic", model=model, messages=msgs, tools=[tool],
                     max_tokens=4000, temperature=0)
        return extract.tool_args(r)

    G = T = 0
    started = time.time()
    for c in CASES:
        if only and c["id"] not in only:
            continue
        try:
            out = extract.extract(call, SCHEMA, said=c["said"], asked=c.get("asked", ""), creates=c.get("creates", ""),
                                  known=c.get("known"))
        except Exception as exc:                               # a failed call scores zero, it doesn't stop the run
            out = {"entries": [], "notes": [], "questions": [], "dropped": []}
            print(f"  ! {c['id']}: call failed: {exc}")
        g, t, notes = score(c, out)
        G, T = G + g, T + t
        mark = "PASS" if g == t else "    "
        print(f"{mark} {c['id']:22} {g}/{t}  " + ("; ".join(notes) if notes else ""))
        if "-v" in only:
            print(json.dumps(out, ensure_ascii=False, indent=1))
    print(f"\n{model}: {G}/{T} = {100 * G / max(T, 1):.0f}%   ({time.time() - started:.0f}s)")


if __name__ == "__main__":
    main()
