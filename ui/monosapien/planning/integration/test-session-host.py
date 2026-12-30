"""Pure ASGI session tests. No port, service, user vault or credential files."""
import asyncio
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).parent))
import native_host as host

async def run():
    async def app(scope, receive, send):
        signed = (b"cookie", b"jarvis_token=example-only") in scope["headers"]
        await send({"type":"http.response.start", "status":200 if signed else 401,"headers":[]})
        await send({"type":"http.response.body","body":b""})
    gate = host.LocalAccess(app, "example-only")
    gate.sessions = {"first":host.time.time()+100, "second":host.time.time()+100}
    async def call(path, method="GET", origin=host.ORIGIN, sid="first", site="same-origin"):
        messages = []
        async def send(m):
            messages.append(m)
        headers=[(b"origin",origin.encode()),(b"host",host.AUTHORITY.encode()),(b"cookie",f"{host.COOKIE}={sid}".encode())]
        headers.append((b"sec-fetch-site",site.encode()))
        await gate({"type":"http","method":method,"path":path,"client":(host.HOST,30123),"headers":headers},None,send)
        return messages[0]["status"],dict(messages[0]["headers"])
    assert (await call("/api/life"))[1][b"x-monosapien-session"]==b"local"
    lane = "/hud/cockpit/memory-lane.html"
    assert host.MEMORY_LANE.is_file()
    status, headers = await call(lane, "HEAD")
    assert status == 200 and headers[b"x-frame-options"] == b"SAMEORIGIN"
    assert headers[b"cache-control"] == b"no-store"
    assert int(headers[b"content-length"]) == host.MEMORY_LANE.stat().st_size
    assert (await call(lane, sid="remote"))[0] == 403
    assert (await call(lane, "POST"))[0] == 403
    assert (await call(lane, site="cross-site"))[0] == 403
    assert (await call(lane, origin="https://example.invalid"))[0] == 403
    # These use the normal signed-in vault API, never the unauthenticated HUD route.
    for item, method in [("boards", "GET"), ("boards", "PUT"), ("study-image", "GET"),
                         ("upload", "POST"), ("notes", "GET"), ("notes", "POST")]:
        route = "/api/vault/" + item
        assert (await call(route, method))[0] == 200
        assert (await call(route, method, sid="expired"))[0] == 401
        assert (await call(route, method, origin="https://example.invalid"))[0] == 403
    devices = "/api/connections/devices"
    assert (await call(devices))[0] == 200
    assert (await call(devices, "POST"))[0] == 200
    assert (await call(devices, sid="remote"))[0] == 403
    assert (await call(devices, "POST", "https://example.invalid"))[0] == 403
    assert (await call(devices, "DELETE"))[0] == 403
    assert (await call("/_signout"))[0]==403
    assert (await call("/_signout","POST","https://example.invalid"))[0]==403
    assert (await call("/api/life"))[0]==200
    status, headers=await call("/_signout","POST")
    assert status==200 and b"Max-Age=0" in headers[b"set-cookie"]
    assert (await call("/api/life"))[0]==401
    assert (await call(lane))[0] == 403
    assert (await call("/api/life",sid="second"))[0]==200
    print("PASS local session capability, origin and method guards, sign out, second session retained")
asyncio.run(run())
