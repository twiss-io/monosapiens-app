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
    async def call(path, method="GET", origin=host.ORIGIN, sid="first"):
        messages = []
        async def send(m):
            messages.append(m)
        headers=[(b"origin",origin.encode()),(b"host",host.AUTHORITY.encode()),(b"cookie",f"{host.COOKIE}={sid}".encode())]
        await gate({"type":"http","method":method,"path":path,"client":(host.HOST,30123),"headers":headers},None,send)
        return messages[0]["status"],dict(messages[0]["headers"])
    assert (await call("/api/life"))[1][b"x-monosapien-session"]==b"local"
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
    assert (await call("/api/life",sid="second"))[0]==200
    print("PASS local session capability, origin and method guards, sign out, second session retained")
asyncio.run(run())
