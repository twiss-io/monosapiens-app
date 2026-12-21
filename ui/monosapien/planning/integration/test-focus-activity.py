"""Offline tests with a fake scheduler and samples. Never call Windows or bind a port."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch
from datetime import date, timedelta

sys.path.insert(0, str(Path(__file__).resolve().parent))
import native_host as host
import focus_activity as focus
import remote_actions


class Clock:
    now = 0
    timer = None
    sample = (424242, False)
    reads = 0

    def call_later(self, delay, fn):
        assert self.timer is None
        self.timer = (self.now + delay, fn)
        return self

    def cancel(self):
        self.timer = None

    def tick(self, seconds):
        stop = self.now + seconds
        while self.timer and self.timer[0] <= stop:
            self.now, callback = self.timer
            self.timer = None
            callback()
        self.now = stop

    def foreground(self):
        self.reads += 1
        return self.sample


async def exercise(base):
    async def upstream(*_):
        raise AssertionError("Must never proxy the activity route")
    gate = host.LocalAccess(upstream, "mock-hud")
    clock = Clock()
    day = date(2026, 12, 21)
    gate.focus_activity = focus.FocusActivity(base, sample=clock.foreground, now=lambda:clock.now,
                                              today=lambda:day, schedule=clock.call_later)
    path = gate.focus_activity.path
    gate.sessions["pc"] = host.time.time() + 600
    async def request(data=None, *, sid="pc", status=200, method=None, origin=host.ORIGIN,
                      site="same-origin", route=focus.PATH, mime="application/json", query=b"",
                      client=host.HOST):
        async def receive():
            return {"type":"http.request", "body":json.dumps(data).encode()}
        result = []
        async def send(message):
            result.append(message)
        headers = [(b"host",host.AUTHORITY.encode()), (b"cookie",f"{host.COOKIE}={sid}; jarvis_token=mock-hud".encode()),
                   (b"content-type",mime.encode()), (b"sec-fetch-site",site.encode())]
        if origin:
            headers.append((b"origin",origin.encode()))
        await gate(dict(type="http",path=route,client=(client,2048),headers=headers,
                        query_string=query,method=method or ("GET" if data is None else "POST")), receive,send)
        assert result[0]["status"] == status, result
        if status == 200:
            assert dict(result[0]["headers"])[b"cache-control"] == b"no-store"
        return json.loads(result[1]["body"])

    key = "80fae794-bcb8-46dc-a20d-6db6b96cffe5"
    start = dict(action="start",day=str(day),time="12:45",minutes=1,consent=True,sessionId=key)
    enable, disable = dict(action="enable"), dict(action="disable")
    stop = dict(action="stop")
    assert not (await request(origin=None))["enabled"]
    with patch.object(remote_actions,"_local",side_effect=AssertionError("No relay access")):
        for verb, body in (("GET",""), ("POST",json.dumps(enable)), ("POST",json.dumps(start))):
            packet = dict(path=focus.PATH, method=verb, body=body)
            assert remote_actions.handle(packet,18765,native="mock-hud")["status"] == 403
    for kwargs in [dict(sid="remote"),dict(client="192.0.2.4"),dict(origin="https://example.invalid"),
                   dict(site="cross-site"),dict(query=b"start=1")]:
        await request(status=403,**kwargs)
        await request(start,status=403,**kwargs)
    await request(enable,status=403,origin=None)
    await request(enable,status=400,mime="text/plain")
    await request(disable,status=403,method="DELETE")
    await request(start,status=400)
    assert not path.exists()
    assert (await request(enable))["enabled"]
    for bad in [dict(consent=False),dict(consent=1),dict(sessionId="oops"),dict(minutes=True),
                dict(minutes=0),dict(minutes=121),dict(minutes=1.2),dict(day="2026-01-01"),
                dict(time="24:00"),dict(target=33),dict(extra="x"*1200)]:
        await request({**start, **bad},status=400)
    await request({k:v for k,v in start.items() if k!="consent"},status=400)
    clock.tick(10000)
    assert not clock.reads and clock.timer is None
    s = await request(start)
    assert s["active"] and s["remaining"]==60 and s["picking"]==8 and s["sessionId"]==key
    await request(start,status=400)
    clock.tick(7)
    assert clock.reads == 0
    clock.tick(1)
    assert clock.reads == 1
    clock.tick(10)
    clock.sample = (989898,False)
    clock.tick(10)
    clock.sample = (424242,True)
    clock.tick(10)
    clock.sample = (424242,False)
    clock.tick(22)
    complete = await request()
    assert not complete["active"] and clock.timer is None
    assert complete["records"] == [dict(day=str(day),time="12:45",minutes=1,active=0.53,away=0.33,switches=2,finished=True)]
    assert "424242" not in path.read_text() and "989898" not in path.read_text() and key not in path.read_text()
    assert (await request(stop))["records"]==complete["records"]
    await request(start,status=400)
    late = "f62f988c-7466-4e91-9819-170fb772d8ac"
    await request(dict(stop,sessionId=late))
    await request(dict(start,sessionId=late),status=400)
    del start["sessionId"]
    s = await request(start)
    assert (await request(dict(stop,sessionId=key)))["sessionId"]==s["sessionId"]
    clock.tick(23)
    partial = await request(dict(stop,sessionId=s["sessionId"]))
    assert not partial["active"] and partial["enabled"] and len(partial["records"])==2
    assert partial["records"][1]["active"] == 0.25 and not partial["records"][1]["finished"]
    await request(start)
    clock.tick(4)
    assert (await request(stop))["records"]==partial["records"] and not clock.timer
    # A fresh instance restores aggregates and consent, never an active session.
    gate.focus_activity = focus.FocusActivity(base, sample=clock.foreground, now=lambda:clock.now,
                                              today=lambda:day, schedule=clock.call_later)
    assert (await request())["records"]==partial["records"] and clock.timer is None
    day+=timedelta(days=27)
    assert len((await request())["records"])==2
    day+=timedelta(days=1)
    assert (await request())["records"]==[] and json.loads(path.read_text())["records"]==[]
    start["day"] = str(day)
    await request(start)
    before = clock.reads
    gate.sessions.clear()
    clock.tick(60)
    assert not clock.timer and clock.reads == before
    gate.sessions["pc"] = host.time.time() + 600
    await request(start)
    clock.tick(10)
    off = await request(disable)
    assert not off["enabled"] and not off["active"] and not off["records"] and not path.exists()
    before = clock.reads
    clock.tick(100)
    assert clock.reads == before and not clock.timer
    await request(enable)
    await request(start)
    await request({},route="/_signout")
    assert not gate.focus_activity.current and not clock.timer
    await request(status=403)
    gate.sessions["pc"]=host.time.time()+200
    with patch.object(focus.os,"replace",side_effect=OSError("offline failure")):
        await request(start)
        clock.tick(60)
    assert not (await request())["records"] and not clock.timer
    assert list(base.iterdir())==[path]
    await request(disable)
    print("PASS local ACL, CSRF, explicit start, synthetic process and idle transitions, automatic end, partial stop, sign-out, retention and deletion")


if __name__=="__main__":
    with TemporaryDirectory() as folder:
        # Direct ASGI calls with no server or event loop. The synthetic schedule
        # is the only clock the sampler can see.
        test=exercise(Path(folder))
        try:
            test.send(None)
        except StopIteration:
            pass
        else:
            raise AssertionError("Unexpected asynchronous operation")
