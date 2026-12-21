"""Optional Windows-only focus sessions, attached to the local launcher ACL.

There is no process inventory, foreground history, or persistent worker. A
single timer exists only after an explicit start, never on enable or reload.
"""
from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import date, timedelta
import json
import math
import os
from pathlib import Path
import re
import tempfile
import time
import uuid

from starlette.requests import Request
from starlette.responses import JSONResponse


PATH = "/api/native/focus-activity"
PICK_SECONDS, SAMPLE_SECONDS, IDLE_SECONDS = 8, 5, 60


def foreground():
    """Only the foreground process number and a boolean idle signal, in RAM."""
    import ctypes
    from ctypes import wintypes

    class LastInput(ctypes.Structure):
        _fields_ = [("cbSize", wintypes.UINT), ("dwTime", wintypes.DWORD)]

    user = ctypes.windll.user32
    window = user.GetForegroundWindow
    window.restype = wintypes.HWND
    process = user.GetWindowThreadProcessId
    process.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    pid = wintypes.DWORD()
    handle = window()
    if handle:
        process(handle, ctypes.byref(pid))
    last = LastInput(ctypes.sizeof(LastInput), 0)
    if not user.GetLastInputInfo(ctypes.byref(last)):
        raise OSError("Idle status unavailable")
    # Both tick counts roll over at 32 bits.
    idle_ms = (ctypes.windll.kernel32.GetTickCount() - last.dwTime) & 0xffffffff
    return pid.value, idle_ms >= IDLE_SECONDS * 1000


def valid_slot(row, today, history=False):
    try:
        day = date.fromisoformat(row["day"])
        return (day.isoformat() == row["day"] and
                today - timedelta(days=27 if history else 1) <= day <= today + timedelta(days=1) and
                re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", row["time"]) and
                type(row["minutes"]) is int and 1 <= row["minutes"] <= 120)
    except (KeyError, ValueError, TypeError):
        return False


def valid_record(row, today):
    return (isinstance(row, dict) and
            set(row) == {"day", "time", "minutes", "active", "away", "switches", "finished"} and
            valid_slot(row, today, True) and type(row["finished"]) is bool and
            type(row["switches"]) is int and 0 <= row["switches"] <= 1440 and
            all(type(row[k]) in (int, float) and 0 <= row[k] <= row["minutes"] for k in ("active", "away")) and
            row["active"] + row["away"] <= row["minutes"])


@dataclass
class Session:
    key: str
    day: str
    time: str
    minutes: int
    pick: float
    end: float
    target: int = 0
    previous: int = 0
    last: float = 0
    focused: bool = False
    active: float = 0
    away: float = 0
    switches: int = 0


class FocusActivity:
    """All state transitions run synchronously on the host's one ASGI loop."""
    def __init__(self, base, *, sample=foreground, now=time.monotonic, today=date.today, schedule=None):
        self.path = Path(base) / "focus-activity.json"  # local app data, outside the vault
        self.sample, self.now, self.today = sample, now, today
        self.schedule = schedule or (lambda delay, fn: asyncio.get_running_loop().call_later(delay, fn))
        self.current = self.timer = self.authorized = None
        self.cancelled = {}
        self.message = ""

    def _store(self, rows):
        fd, name = tempfile.mkstemp(prefix=".focus-", dir=self.path.parent)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as out:
                json.dump({"enabled": True, "records": rows[-4096:]}, out, allow_nan=False)
                out.flush()
                os.fsync(out.fileno())
            os.replace(name, self.path)
        finally:
            Path(name).unlink(missing_ok=True)

    def _records(self):
        # No file means no consent. A malformed file never enables sampling.
        if self.path.is_symlink():
            raise OSError("Unexpected link")
        try:
            if self.path.stat().st_size > 4 * 1024 * 1024:
                raise OSError("Unexpected file size")
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return None
        if not isinstance(data, dict) or data.get("enabled") is not True or not isinstance(data.get("records"), list):
            raise OSError("Invalid focus data")
        rows = [r for r in data["records"] if valid_record(r, self.today())][-4096:]
        if len(rows) != len(data["records"]):
            self._store(rows)
        return rows

    def cancel(self):
        if self.timer:
            self.timer.cancel()
        if self.current:
            self.cancelled[self.current.key] = self.now() + 180
        self.current = self.timer = self.authorized = None

    @staticmethod
    def _credit(s, now):
        if not s.target:
            return
        # Never infer activity during an unobserved sleep or scheduling gap.
        seconds = max(0, min(SAMPLE_SECONDS, min(now, s.end) - s.last))
        if s.focused:
            s.active += seconds
        else:
            s.away += seconds
        s.last = now

    def _finish(self, now):
        s = self.current
        self.cancel()
        self._credit(s, now)
        if s.active + s.away < 1:
            return
        records = self._records()
        if records is not None:
            records.append(dict(day=s.day, time=s.time, minutes=s.minutes,
                                active=round(s.active / 60, 2), away=round(s.away / 60, 2),
                                switches=s.switches, finished=now >= s.end - 1))
            self._store(records)

    def _tick(self, s):
        if self.current is not s:
            return
        try:
            if not self.authorized():
                self.cancel()
                return
            now = self.now()
            if now >= s.end:
                self._finish(now)
                return
            self._credit(s, now)
            pid, idle = self.sample()
            if not s.target:
                if not pid:
                    raise OSError("No window selected")
                s.target = pid
            if pid and s.previous and pid != s.previous:
                s.switches += 1
            s.previous, s.last, s.focused = pid, now, pid == s.target and not idle
            self.timer = self.schedule(min(SAMPLE_SECONDS, s.end - now), lambda: self._tick(s))
        except Exception:
            self.cancel()
            self.message = "Windows couldn’t measure this session. Start again when you’re ready."

    def apply(self, data, authorized):
        now = self.now()
        self.cancelled = {k: end for k, end in self.cancelled.items() if end > now}
        if self.current and not self.authorized():
            self.cancel()
        if data == {"action": "disable"}:
            self.cancel()
            self.path.unlink(missing_ok=True)
            self.message = ""
        if self.current and now >= self.current.end:
            self._finish(now)
        rows = self._records()
        if data == {"action": "enable"}:
            if rows is None:
                self._store([])
                rows = []
        elif data is not None and data != {"action": "disable"}:
            action = data.get("action")
            key = data.get("sessionId")
            if "sessionId" in data and (not isinstance(key, str) or
                    not re.fullmatch(r"[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}", key)):
                raise ValueError
            if action == "start":
                if (set(data) - {"sessionId"} != {"action", "day", "time", "minutes", "consent"} or
                        data["consent"] is not True or not valid_slot(data, self.today())):
                    raise ValueError
                if rows is None or self.current or key in self.cancelled:
                    raise ValueError
                self.message = ""
                s = Session(key or str(uuid.uuid4()), data["day"], data["time"], data["minutes"],
                            now + PICK_SECONDS, now + data["minutes"] * 60)
                self.timer = self.schedule(PICK_SECONDS, lambda: self._tick(s))
                self.current, self.authorized = s, authorized
            elif action == "stop" and set(data) <= {"action", "sessionId"}:
                # A delayed stop from another tab cannot end a newer session.
                if key:
                    self.cancelled[key] = now + 180
                if self.current and (not key or key == self.current.key):
                    self._finish(now)
                    rows = self._records()
            else:
                raise ValueError
        s = self.current
        return dict(ok=True, enabled=rows is not None, active=s is not None, records=rows or [],
                    sessionId=s.key if s else "", remaining=max(0, math.ceil(s.end-now)) if s else 0,
                    picking=max(0, math.ceil(s.pick-now)) if s else 0, message=self.message)

    async def handle(self, scope, receive, origin, authorized):
        request = Request(scope, receive)
        method, headers = request.method, request.headers
        def reply(data, code=200):
            return JSONResponse(data, status_code=code,
                                headers={"Cache-Control":"no-store", "X-Monosapiens-Native":"windows"})
        origins = headers.getlist("origin")
        if (not authorized() or method not in ("GET", "POST") or scope.get("query_string") or
                (origins != [origin] and (method != "GET" or origins)) or
                headers.getlist("sec-fetch-site") not in ([], ["same-origin"]) or
                headers.getlist("sec-fetch-dest") not in ([], ["empty"])):
            return reply(dict(ok=False, message="Open the signed-in app on this PC."), 403)
        data = None
        if method == "POST":
            try:
                if (len(headers.getlist("content-type")) != 1 or
                        headers.get("content-type").split(";")[0].strip().lower() != "application/json"):
                    raise ValueError
                body = bytearray()
                async for chunk in request.stream():
                    if len(body) + len(chunk) > 1024:
                        raise ValueError
                    body.extend(chunk)
                data = json.loads(body)
                if not isinstance(data, dict):
                    raise ValueError
            except (ValueError, RecursionError):
                return reply(dict(ok=False, message="Invalid focus request."), 400)
        if not authorized():
            return reply(dict(ok=False, message="Sign in again."), 403)
        try:
            return reply(self.apply(data, authorized))
        except (json.JSONDecodeError, OSError, RecursionError):
            return reply(dict(ok=False, message="Couldn’t read or save focus history on this PC."), 503)
        except ValueError:
            return reply(dict(ok=False, message="Check your focus session and consent before starting."), 400)
