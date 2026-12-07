"""Google Calendar for the HUD's Calendar page, through the google-workspace add-on's google_api.py.

Run with Hermes's own Python (gcal.sh). One JSON line out:
  gcal.sh list START END        {"ok":true,"events":[{id,title,start,end,all_day,location,description}]}
  gcal.sh create  (JSON on stdin) {"ok":true,"id":...}
  gcal.sh delete ID             {"ok":true}
  any, when Google isn't connected: {"ok":false,"connected":false}
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

PROFILE = Path(os.path.expanduser(os.environ.get("MS_PROFILE_HOME", "~/.hermes/profiles/monosapiens")))
API_REL = "skills/productivity/google-workspace/scripts/google_api.py"


# ---- pure helpers (tested) ----

def _iso(s: str) -> datetime:
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except ValueError:
        raise ValueError("Times must look like 2026-12-08T12:30:00+08:00.")


def event_args(ev: dict) -> list[str]:
    title = " ".join(str(ev.get("title") or "").split())
    if not title:
        raise ValueError("Give the event a title.")
    if ev.get("all_day"):
        d = date.fromisoformat(str(ev.get("date") or "")[:10])
        tz = ev.get("tz") or "+00:00"
        start, end = f"{d.isoformat()}T00:00:00{tz}", f"{(d + timedelta(days=1)).isoformat()}T00:00:00{tz}"
    else:
        start, end = str(ev.get("start") or ""), str(ev.get("end") or "")
        if _iso(end) <= _iso(start):
            raise ValueError("The end has to be after the start.")
    args = ["calendar", "create", "--summary", title, "--start", start, "--end", end]
    for key, flag in (("location", "--location"), ("description", "--description")):
        if ev.get(key):
            args += [flag, str(ev[key])]
    return args


def event_body(ev: dict) -> dict:
    """The fields to change on an existing event (Google patch body). Guests, repeats and Meet links
    aren't touched."""
    title = " ".join(str(ev.get("title") or "").split())
    if not title:
        raise ValueError("Give the event a title.")
    if ev.get("all_day"):
        d = date.fromisoformat(str(ev.get("date") or "")[:10])
        body = {"summary": title, "start": {"date": d.isoformat()}, "end": {"date": (d + timedelta(days=1)).isoformat()}}
    else:
        if _iso(ev.get("end")) <= _iso(ev.get("start")):
            raise ValueError("The end has to be after the start.")
        body = {"summary": title, "start": {"dateTime": ev["start"]}, "end": {"dateTime": ev["end"]}}
    for key in ("location", "description"):
        if ev.get(key):
            body[key] = str(ev[key])
    return body


def parse_list(stdout: str) -> list[dict]:
    raw = json.loads(stdout or "[]")
    items = raw.get("items", raw) if isinstance(raw, dict) else raw
    out = []
    for e in items or []:
        s, en = str(e.get("start") or ""), str(e.get("end") or "")
        out.append({"id": e.get("id", ""), "title": e.get("summary") or "(no title)", "start": s, "end": en,
                    "all_day": len(s) == 10, "location": e.get("location") or "", "description": e.get("description") or ""})
    return out


# ---- running google_api.py ----

def _api() -> Path:
    for p in (PROFILE / API_REL, Path.home() / ".hermes/hermes-agent" / API_REL):
        if p.exists():
            return p
    return PROFILE / API_REL


_BOOT = ("import sys, runpy; sys.path.insert(0, sys.argv[1]); import hermes_bootstrap; "
         "api = sys.argv[2]; sys.argv = [api] + sys.argv[3:]; runpy.run_path(api, run_name='__main__')")


def _run(args: list[str]) -> subprocess.CompletedProcess:
    """google_api.py with Hermes's libraries loaded first (hermes_bootstrap), as Hermes runs it."""
    env = {**os.environ, "HERMES_HOME": str(PROFILE)}
    agent = os.environ.get("HERMES_AGENT") or str(Path.home() / ".hermes/hermes-agent")
    return subprocess.run([sys.executable, "-c", _BOOT, agent, str(_api()), *args],
                          capture_output=True, text=True, timeout=60, env=env)


_PATCH = ("import sys, json, runpy; sys.path.insert(0, sys.argv[1]); import hermes_bootstrap; "
          "g = runpy.run_path(sys.argv[2]); eid, body = sys.argv[3], json.loads(sys.argv[4]); "
          "r = (g['_run_gws'](['calendar','events','patch'], params={'calendarId':'primary','eventId':eid}, body=body) "
          "if g['_gws_binary']() else g['build_service']('calendar','v3').events().patch(calendarId='primary', eventId=eid, body=body).execute()); "
          "print(json.dumps({'status':'updated','id':r.get('id', eid)}))")


def _patch(eid: str, body: dict) -> subprocess.CompletedProcess:
    """Update an event in place, through the add-on's own Google client (google_api.py has no update)."""
    env = {**os.environ, "HERMES_HOME": str(PROFILE)}
    agent = os.environ.get("HERMES_AGENT") or str(Path.home() / ".hermes/hermes-agent")
    return subprocess.run([sys.executable, "-c", _PATCH, agent, str(_api()), eid, json.dumps(body)],
                          capture_output=True, text=True, timeout=60, env=env)


def _say(obj: dict) -> None:
    print(json.dumps(obj, ensure_ascii=False), flush=True)


def main() -> None:
    args = sys.argv[1:]
    try:
        if args[:1] == ["list"] and len(args) == 3:
            r = _run(["calendar", "list", "--start", args[1], "--end", args[2], "--max", "250"])
        elif args[:1] == ["create"]:
            r = _run(event_args(json.loads(sys.stdin.read() or "{}")))
        elif args[:1] == ["update"] and len(args) == 2:
            r = _patch(args[1], event_body(json.loads(sys.stdin.read() or "{}")))
        elif args[:1] == ["delete"] and len(args) == 2:
            r = _run(["calendar", "delete", args[1]])
        else:
            return _say({"ok": False, "message": "usage: list START END | create | delete ID"})
    except ValueError as e:
        return _say({"ok": False, "message": str(e)})
    if r.returncode:
        err = (r.stderr or r.stdout).strip()
        if "Not authenticated" in err or "setup" in err.lower() and "token" in err.lower():
            return _say({"ok": False, "connected": False, "message": "Google isn't connected."})
        return _say({"ok": False, "message": (err.splitlines() or ["Google Calendar failed."])[-1][:300]})
    if args[0] == "list":
        return _say({"ok": True, "events": parse_list(r.stdout)})
    if args[0] == "update":
        return _say({"ok": True, "id": args[1]})
    if args[0] == "create":
        return _say({"ok": True, "id": json.loads(r.stdout).get("id")})
    return _say({"ok": True})


if __name__ == "__main__":
    main()
