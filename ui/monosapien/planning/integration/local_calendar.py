"""Local, single-event calendar. No external providers, messages or reminders."""
from __future__ import annotations

import asyncio
from datetime import date, datetime, timedelta, timezone
import json
import os
from pathlib import Path
import secrets
import tempfile
import threading
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from starlette.responses import JSONResponse
from starlette.routing import Route


SOURCE = "windows-local"


def utc(value):
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        raise ValueError
    return dt.astimezone(timezone.utc)


class Invalid(Exception):
    pass


def instant(value, zone):
    local = datetime.strptime(value, "%Y-%m-%dT%H:%M")
    choices = set()
    for fold in (0, 1):
        dt = local.replace(fold=fold, tzinfo=zone).astimezone(timezone.utc)
        if dt.astimezone(zone).replace(tzinfo=None) == local:
            choices.add(dt)
    if not choices:
        raise Invalid("That time is skipped by a clock change. Choose another time.")
    if len(choices) > 1:
        raise Invalid("That time occurs twice during a clock change. Choose another time.")
    return choices.pop()


def event(data):
    if not isinstance(data, dict) or data.get("source") != SOURCE:
        raise Invalid("Choose the Windows calendar before saving.")
    allowed = {"title", "location", "description", "tz", "date", "start", "end",
               "source", "version", "all_day", "request_id"}
    if set(data) - allowed or type(data.get("all_day")) is not bool:
        raise Invalid("Only individual events are supported.")
    row = {"all_day": data["all_day"]}
    for key, limit in (("title", 250), ("location", 500), ("description", 4000), ("tz", 100)):
        value = data.get(key, "")
        if not isinstance(value, str) or len(value) > limit or "\0" in value:
            raise Invalid("Check the event details and shorten any long text.")
        row[key] = value.strip()
    if not row["title"]:
        raise Invalid("Give this event a title.")
    zone = ZoneInfo(row["tz"])
    if row["all_day"]:
        day = date.fromisoformat(data["date"])
        row.update(start=day.isoformat(), end=(day + timedelta(days=1)).isoformat())
    else:
        start, end = instant(data["start"], zone), instant(data["end"], zone)
        if start >= end:
            raise Invalid("The event must end after it begins.")
        if data["start"][:10] != data["end"][:10]:
            raise Invalid("Choose times on the same day for a Windows event.")
        row.update(start=start.isoformat(), end=end.isoformat())
    return row


def visible(row, start, end):
    if not row["all_day"]:
        return utc(row["start"]) < end and utc(row["end"]) > start
    # All-day entries use their civil day. Query windows span whole local days.
    noon = datetime.fromisoformat(row["start"] + "T12:00").replace(tzinfo=ZoneInfo(row["tz"]))
    return start <= noon.astimezone(timezone.utc) < end


def reply(status=200, **fields):
    return JSONResponse({"ok":status==200, **fields}, status, headers={"Cache-Control":"no-store"})


class Calendar:
    def __init__(self, vault):
        self.file = Path(vault) / ".system" / "local-calendar.json"
        self.lock = threading.Lock()

    def check_path(self):
        folder = self.file.parent
        if folder.is_symlink() or self.file.is_symlink() or folder.resolve().parent!=folder.parent.resolve():
            raise Invalid("The local calendar path is unavailable.")

    def read(self):
        self.check_path()
        if not self.file.exists():
            return {}
        try:
            records = json.loads(self.file.read_text(encoding="utf8"))
            if not isinstance(records, dict) or not all(
                isinstance(item,dict) and item.get("id")==key and item.get("version")
                for key,item in records.items()
            ):
                raise ValueError
            return records
        except ValueError:
            raise Invalid("Calendar data needs attention. No changes were made.")

    def save(self, records):
        # One writer process protected by LocalAccess. Replace the file only
        # after a complete write so readers never see a half-written event.
        folder = self.file.parent
        folder.mkdir(parents=True, exist_ok=True)
        self.check_path()
        temp = tempfile.NamedTemporaryFile(dir=folder, delete=False, mode="w", encoding="utf8")
        try:
            with temp as stream:
                json.dump(records, stream, ensure_ascii=False)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temp.name, self.file)
        finally:
            Path(temp.name).unlink(missing_ok=True)

    def perform(self, method, query, eid, data, editable):
        with self.lock:
            rows = self.read()
            if method in ("GET", "HEAD"):
                start, end = utc(query["start"]), utc(query["end"])
                if not timedelta(0) < end-start <= timedelta(days=64):
                    raise Invalid("Choose a calendar range of up to 64 days.")
                events = [item for item in rows.values() if visible(item,start,end)]
                return reply(connected=False, source=SOURCE, editable=editable,
                             events=sorted(events,key=lambda item:item["start"]))
            if method == "POST":
                new = event(data)
                eid = data.get("request_id")
                if not isinstance(eid,str) or len(eid)!=36 or not all(c in "0123456789abcdef-" for c in eid):
                    raise Invalid("Reopen the event and try again.")
                if eid in rows:
                    if all(rows[eid].get(k)==v for k,v in new.items()):
                        return reply(id=eid)
                    return reply(409, message="Check the saved event before trying again.")
            else:
                version = query.get("version") if method=="DELETE" else data.get("version")
                if eid not in rows or rows[eid]["version"]!=version:
                    return reply(409, message="This event changed. Reopen the calendar.")
                if method=="PUT":
                    new = event(data)
            if method=="DELETE":
                del rows[eid]
            else:
                rows[eid] = dict(new, id=eid, version=secrets.token_hex(12))
            self.save(rows)
            return reply(id=eid)

    async def endpoint(self, request):
        editable = request.scope.get("monosapien.local_browser") is True
        if request.method not in ("GET","HEAD") and not editable:
            return reply(403,message="Edit events from the signed-in Windows browser.")
        try:
            data = {}
            if request.method in ("POST","PUT"):
                if request.headers.get("content-type","").split(";")[0]!="application/json":
                    return reply(415, message="Use a calendar form to save this event.")
                if int(request.headers.get("content-length","0"))>32768:
                    return reply(413,message="Shorten your event notes.")
                data = await request.json()
                if not isinstance(data,dict):
                    raise ValueError
            return await asyncio.to_thread(self.perform,request.method,request.query_params,
                                           request.path_params.get("eid"),data,editable)
        except Invalid as err:
            return reply(400,message=str(err))
        except (ValueError, KeyError, TypeError, OverflowError, ZoneInfoNotFoundError, AttributeError):
            return reply(400,message="Check the date, times and time zone before continuing.")
        except OSError:
            return reply(503,message="The Windows calendar is unavailable. Check the vault on this PC.")


def install(app, vault):
    # These routes stay behind the installed FastAPI authentication and
    # same-origin middleware. Only the Windows host opts in to this adapter.
    service = Calendar(vault)
    app.router.routes[:0] = [
        Route("/api/calendar",service.endpoint,methods=["GET","POST"]),
        Route("/api/calendar/{eid}",service.endpoint,methods=["PUT","DELETE"])
    ]
