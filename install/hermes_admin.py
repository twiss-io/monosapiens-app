"""Everything the Monosapiens profile can use, for the HUD's Plugins page: skills, tools, plugins
and scheduled jobs, each with an on/off switch.

Run with Hermes's own Python (hermes-admin.sh finds it). Lists and switches go through the same
functions Hermes's own dashboard uses, so the Plugins page and Hermes always agree.

  hermes-admin.sh list --json                  {"skills":[...], "tools":[...], "plugins":[...], "schedules":[...]}
  hermes-admin.sh set KIND ID on|off           KIND: skill | tool | plugin | schedule
Each row: {"id", "name", "description", "enabled", "group", "note"}.
"""
from __future__ import annotations

import asyncio
import json
import os
import re
import subprocess
import sys
from pathlib import Path

PROFILE_NAME = "monosapiens"
HERMES = os.path.expanduser("~/.local/bin/hermes")
KINDS = ("skill", "tool", "plugin", "schedule")


# ---- pure helpers (tested) ----

def schedule_words(expr: str) -> str:
    """A cron line in plain words, for the common shapes; anything else stays as written."""
    m = re.fullmatch(r"\*/(\d+) \* \* \* \*", expr or "")
    if m:
        return f"every {m.group(1)} minutes"
    m = re.fullmatch(r"(\d+) (\d+) \* \* \*", expr or "")
    if m:
        return f"daily at {int(m.group(2)):02d}:{int(m.group(1)):02d}"
    return expr or ""


def rows(skills: list, toolsets: list, cron: list, plugins: list) -> dict:
    def row(id_, name, desc, enabled, group, note=""):
        return {"id": id_, "name": name, "description": desc or "", "enabled": bool(enabled), "group": group, "note": note}
    return {
        "skills": [row(s["name"], s["name"], s.get("description"), s.get("enabled"), s.get("category") or "other",
                       f"used {s['usage']} times" if s.get("usage") else "") for s in skills],
        "tools": [row(t["name"], t.get("label") or t["name"], t.get("description"), t.get("enabled"), "toolset",
                      "" if t.get("configured", True) else "needs setup") for t in toolsets],
        "plugins": [row(p["name"], p["name"], p.get("description"), p.get("status") == "enabled",
                        p.get("source") or "", p.get("version") or "") for p in plugins],
        "schedules": [row(c["id"], c.get("name") or c["id"], c.get("prompt") or c.get("script") or "",
                          c.get("enabled") and c.get("state") != "paused", "schedule",
                          schedule_words(c.get("schedule_display") or "")) for c in cron],
    }


def valid_toggle(kind: str, id_: str) -> bool:
    return kind in KINDS and bool(re.fullmatch(r"[A-Za-z0-9._/@:-]{1,120}", id_ or ""))


def parse_connectors(text: str) -> list[dict]:
    out = []
    for line in text.splitlines():
        m = re.match(r"^([a-z0-9_]+)\s{2,}(.+)$", line.strip())
        if m:
            out.append({"id": m.group(1), "connected": not m.group(2).strip().startswith("not ")})
    return out


def parse_auth_providers(text: str) -> list[str]:
    return re.findall(r"(?m)^([a-z0-9-]+) \(\d+ credentials?\):", text)


def mcp_rows(cfg: dict) -> list[dict]:
    rows = []
    for name, c in ((cfg or {}).get("mcp_servers") or {}).items():
        c = c or {}
        kind = "url" if c.get("url") else "command"
        target = c.get("url") or " ".join([str(c.get("command") or "")] + [str(a) for a in c.get("args") or []]).strip()
        rows.append({"name": name, "kind": kind, "target": target, "enabled": c.get("enabled", True) is not False})
    return rows


# ---- Hermes ----

def _load():
    os.environ["HERMES_HOME"] = os.path.expanduser(f"~/.hermes/profiles/{PROFILE_NAME}")
    sys.path.insert(0, sys.argv[1])
    import hermes_bootstrap  # noqa: F401


def plugin_list() -> list:
    out = subprocess.run([HERMES, "-p", PROFILE_NAME, "plugins", "list", "--json"],
                         capture_output=True, text=True, timeout=90, stdin=subprocess.DEVNULL).stdout
    start = out.find("[")
    return json.loads(out[start:]) if start >= 0 else []


def list_all() -> dict:
    _load()
    from hermes_cli.web_routers.skills import get_skills
    from hermes_cli.web_routers.tools import get_toolsets
    from hermes_cli.web_routers.cron import list_cron_jobs
    skills = asyncio.run(get_skills(profile=PROFILE_NAME))
    toolsets = asyncio.run(get_toolsets(profile=PROFILE_NAME))
    cron = asyncio.run(list_cron_jobs(profile=PROFILE_NAME))
    if isinstance(cron, dict):
        cron = cron.get("jobs") or []
    return rows(skills, toolsets, cron, plugin_list())


def set_one(kind: str, id_: str, on: bool) -> None:
    if kind == "plugin":
        r = subprocess.run([HERMES, "-p", PROFILE_NAME, "plugins", "enable" if on else "disable", id_],
                           capture_output=True, text=True, timeout=90, stdin=subprocess.DEVNULL)
        if r.returncode != 0:
            raise RuntimeError((r.stderr or r.stdout).strip().splitlines()[-1] if (r.stderr or r.stdout).strip() else "Hermes refused")
        return
    _load()
    if kind == "skill":
        from hermes_cli.web_routers.skills import toggle_skill
        from hermes_cli.web_models import SkillToggle
        asyncio.run(toggle_skill(SkillToggle(name=id_, enabled=on, profile=PROFILE_NAME)))
    elif kind == "tool":
        from hermes_cli.web_routers.tools import toggle_toolset
        from hermes_cli.web_models import ToolsetToggle
        asyncio.run(toggle_toolset(id_, ToolsetToggle(enabled=on, profile=PROFILE_NAME)))
    elif kind == "schedule":
        from hermes_cli.web_routers.cron import pause_cron_job, resume_cron_job
        asyncio.run((resume_cron_job if on else pause_cron_job)(id_, profile=PROFILE_NAME))


def _hermes(*args: str, timeout: int = 90) -> subprocess.CompletedProcess:
    return subprocess.run([HERMES, "-p", PROFILE_NAME, *args], capture_output=True, text=True,
                          timeout=timeout, stdin=subprocess.DEVNULL)


def _last_line(r: subprocess.CompletedProcess) -> str:
    out = (r.stderr or r.stdout or "").strip().splitlines()
    return out[-1] if out else "Hermes refused"


def extra(cmd: list[str]) -> dict:
    """Connectors, MCP servers and the skill hub, through Hermes's own CLI."""
    op = cmd[0] if cmd else ""
    if op == "connectors":
        r = _hermes("connectors", "list")
        nous = "nous" in parse_auth_providers(_hermes("auth", "list").stdout)
        return {"ok": True, "nous": nous, "connectors": parse_connectors(r.stdout)}
    if op == "connect":                       # starts the browser sign-in and returns at once
        args = ["connectors", "connect", cmd[1]] + (["--alias", cmd[2]] if len(cmd) > 2 and cmd[2] else [])
        subprocess.Popen([HERMES, "-p", PROFILE_NAME, *args], stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        return {"ok": True, "started": True}
    if op == "rename":
        r = _hermes("connectors", "rename", cmd[1], cmd[2], "--to", cmd[3])
    elif op == "disconnect":
        r = _hermes("connectors", "disconnect", cmd[1], "--yes", *(["--alias", cmd[2]] if len(cmd) > 2 and cmd[2] else []))
    elif op == "mcp":
        _load()
        from hermes_cli.config import load_config     # Hermes's own config reader
        return {"ok": True, "servers": mcp_rows(load_config() or {})}
    elif op == "mcp-add":
        r = _hermes("mcp", "add", cmd[1], "--url", cmd[2])
    elif op == "mcp-remove":
        r = _hermes("mcp", "remove", cmd[1])
    elif op == "hub-search":
        r = _hermes("skills", "search", cmd[1], "--limit", "20", "--json", timeout=120)
        start = r.stdout.find("[")
        raw = json.loads(r.stdout[start:]) if start >= 0 else []
        return {"ok": True, "results": [{"id": x.get("identifier") or x.get("id") or x.get("name"), "name": x.get("name", ""),
                                         "description": x.get("description", ""), "source": x.get("source", ""),
                                         "trust": x.get("trust_level", "")} for x in raw]}
    elif op == "hub-install":
        r = _hermes("skills", "install", cmd[1], "--yes", timeout=300)
    elif op == "hub-uninstall":
        r = _hermes("skills", "uninstall", cmd[1], "--yes", timeout=120)
    else:
        return {"ok": False, "message": "unknown command"}
    return {"ok": r.returncode == 0, "message": "" if r.returncode == 0 else _last_line(r)}


def memory_op(req: dict) -> dict:
    """Knowledge → Memory: Hermes's own memory (MEMORY.md = its notes, USER.md = about you)."""
    _load()
    from tools.memory_tool_store import MemoryStore
    store = MemoryStore()
    store.load_from_disk()
    op, target = req.get("op"), req.get("target")
    if op == "list":
        return {"ok": True, "memory": list(store.memory_entries), "user": list(store.user_entries)}
    if target not in ("memory", "user"):
        return {"ok": False, "message": "unknown memory target"}
    if op == "add":
        res = store.add(target, str(req.get("content") or ""))
    elif op == "replace":
        old = str(req.get("old") or "")      # the page's copy must still be the whole entry, or it's stale
        res = store.replace(target, old, str(req.get("content") or ""), matched_entry=old)
    elif op == "remove":
        old = str(req.get("old") or "")
        res = store.remove(target, old, matched_entry=old)
    else:
        return {"ok": False, "message": "unknown memory op"}
    ok = bool(res.get("success", res.get("ok", True))) if isinstance(res, dict) else True
    stale = isinstance(res, dict) and "stale" in str(res.get("error_class") or res.get("code") or res.get("error") or "").lower()
    return {"ok": ok, "stale": stale, "message": (res.get("error") or res.get("message") or "") if isinstance(res, dict) else ""}


def main() -> None:
    args = [a for a in sys.argv[2:] if a != "--json"]
    try:
        if args[:1] in (["connectors"], ["connect"], ["rename"], ["disconnect"], ["mcp"], ["mcp-add"], ["mcp-remove"],
                        ["hub-search"], ["hub-install"], ["hub-uninstall"]):
            os.environ["HERMES_HOME"] = os.path.expanduser(f"~/.hermes/profiles/{PROFILE_NAME}")
            out = extra(args)
            print(json.dumps(out, default=str)); sys.exit(0 if out.get("ok") else 1)
        if args[:1] == ["memory"]:
            out = memory_op(json.loads(sys.stdin.read() or "{}"))
            print(json.dumps(out, default=str)); sys.exit(0 if out.get("ok") else 1)
        if args[:1] == ["list"]:
            print(json.dumps(list_all(), default=str), flush=True)
        elif args[:1] == ["set"] and len(args) == 4 and valid_toggle(args[1], args[2]) and args[3] in ("on", "off"):
            set_one(args[1], args[2], args[3] == "on"); print(json.dumps({"ok": True}))
        else:
            print(json.dumps({"ok": False, "message": "usage: list | set skill|tool|plugin|schedule ID on|off"}))
            sys.exit(2)
    except Exception as e:  # one plain line for the HUD, never a traceback
        detail = getattr(e, "detail", None) or str(e)
        print(json.dumps({"ok": False, "message": f"{type(e).__name__}: {detail}"[:300]}))
        sys.exit(1)


if __name__ == "__main__":
    main()
