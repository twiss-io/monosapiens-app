"""Mac phone pairing. A browser receives only a revocable device session.
The Mac's long-lived HUD credential never travels in the invitation.
"""
from __future__ import annotations

import asyncio
from contextlib import closing, contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import urlsplit

from fastapi import Request
from fastapi.responses import JSONResponse

COOKIE = "__Host-ms-phone"
LIFETIME = 90 * 86400
TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")
DEVICE = re.compile(r"[a-f0-9]{32}")
HOST = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2,}[a-z][a-z0-9-]{1,62}")
PAIR_HEADER = "X-Monosapiens-Pairing"


def configured(home):
    """Only names saved by the Mac setup helpers can receive a pairing link."""
    result = {}
    for filename, network in [("remote.json", "tailscale"), ("cloudflare.json", "domain")]:
        try:
            host = json.loads((home / filename).read_text())["host"].strip().lower()
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            continue
        tail = network == "tailscale"
        if len(host) <= 253 and HOST.fullmatch(host) and host.endswith(".ts.net") == tail:
            result["https://" + host + (":8443" if tail else "")] = network
    return result


def on_mac(req, port):
    """A direct, local HUD window. Neither HTTPS proxy listens on this port."""
    host = req.headers.get("host", "").lower()
    address = req.scope.get("server")
    if (req.scope.get("scheme") != "http" or not address or address[1] != port
            or not req.client or req.client.host not in ("127.0.0.1", "::1")
            or host not in {f"{name}:{port}" for name in ("localhost", "127.0.0.1", "[::1]")}
            or any(k in req.headers for k in ("forwarded", "x-forwarded-for", "x-forwarded-host",
                                             "x-forwarded-proto", "cf-connecting-ip", "tailscale-user-login"))):
        return False
    origin = req.headers.get("origin")
    if req.headers.get("sec-fetch-site") not in (None, "same-origin", "none"):
        return False
    return (origin is None and req.method == "GET") or origin == "http://" + host


def phone_origin(req, origins):
    if req.scope.get("scheme") not in ("https", "wss"):
        return None
    if req.headers.get("sec-fetch-site") not in (None, "same-origin", "none"):
        return None
    host = req.headers.get("host", "").lower()
    direct = "https://" + host.removesuffix(":443")
    origin = req.headers.get("origin")
    read = req.scope["type"] == "http" and req.method == "GET"
    if not origin and not read:
        return None
    if direct in origins and (origin is None or origin == direct):
        return direct
    # Some versions of Serve replace Host with the upstream address. A same-origin
    # fetch still sends the original Origin (or Referer for a GET).
    if host in ("127.0.0.1:443", "127.0.0.1", "localhost:443", "localhost"):
        if origin is None and read:
            try:
                ref = urlsplit(req.headers.get("referer", ""))
                origin = ref.scheme + "://" + ref.netloc
            except ValueError:
                return None
        if origin in origins:
            return origin
    return None


def companion_route(method, path):
    """Limit a phone to the personal workspace. New server routes are opt-in."""
    if method == "GET" and path in ("/api/life", "/api/sources", "/api/thread", "/api/usage", "/api/vault/study-image",
                                     "/api/onboarding/questions", "/api/chat/approvals", "/api/voice/options"):
        return True
    if path == "/api/vault/boards" and method in ("GET", "PUT"):
        return True
    if method == "GET" and path == "/api/vault/room-revision":
        return True
    if method == "POST" and path in ("/api/learning/hear", "/api/learning/say", "/api/learning/coach"):
        return True
    if method == "PUT" and path == "/api/assistant-name":
        return True
    if method == "POST" and path in ("/api/chat", "/api/voice/sample"):
        return True
    return bool(re.fullmatch(
        r"/api/(?:vault/(?:tasks|people|business|projects|pillars|doc|journal|notes|files|upload)"
        r"|chats|calendar|entities|pillars|memory)(?:/[^/\\]+)*", path)
        and all(piece not in (".", "..") for piece in path.split("/")))


def _digest(value):
    return hashlib.sha256(value.encode("utf-8")).digest()


def _qr(link):
    try:
        import qrcode
    except ImportError:
        return []  # A manual code still works if the optional encoder is missing.
    qr = qrcode.QRCode(border=4)
    qr.add_data(link)
    qr.make(fit=True)
    return ["".join("1" if cell else "0" for cell in row) for row in qr.get_matrix()]


class Registry:
    """One outstanding invitation or request per Mac, serialized across listeners."""

    def __init__(self, home):
        self.home = home
        self.file = home / "devices" / "phones.sqlite3"

    @contextmanager
    def connect(self, owner):
        self.file.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        with closing(sqlite3.connect(self.file, timeout=3)) as db, db:
            if os.name == "posix":
                self.file.chmod(0o600)
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA secure_delete=ON")
            db.execute("BEGIN IMMEDIATE")
            db.execute("""CREATE TABLE IF NOT EXISTS invite(
                slot INTEGER PRIMARY KEY CHECK(slot=1), owner BLOB, origin TEXT,
                secret TEXT, code TEXT, expires INTEGER, misses INTEGER, reset INTEGER)""")
            db.execute("""CREATE TABLE IF NOT EXISTS phones(
                digest BLOB PRIMARY KEY, id TEXT UNIQUE, owner BLOB, origin TEXT, label TEXT,
                status TEXT, match TEXT, expires INTEGER, paired INTEGER, seen INTEGER)""")
            db.execute("CREATE UNIQUE INDEX IF NOT EXISTS one_pending ON phones(status) WHERE status='pending'")
            now = int(time.time())
            db.execute("DELETE FROM invite WHERE expires<=? OR owner!=?", (now, owner))
            db.execute("DELETE FROM phones WHERE owner!=? OR expires<=?", (owner, now - 86400))
            db.execute("UPDATE phones SET status='expired',match=NULL,label='' WHERE expires<=?", (now,))
            yield db, now

    def desktop(self, body, origin, owner):
        action = body.get("action")
        by_id = action in ("approve", "deny", "revoke")
        if (action not in ("list", "start", "approve", "deny", "revoke", "cancel")
                or set(body) != ({"action", "id"} if by_id else {"action"})
                or by_id and not DEVICE.fullmatch(str(body["id"]))):
            raise ValueError("Choose a device action.")
        with self.connect(owner) as (db, now):
            # Do not carry an invitation to a different address.
            if origin:
                db.execute("DELETE FROM invite WHERE origin!=?", (origin,))
                db.execute("DELETE FROM phones WHERE status='pending' AND origin!=?", (origin,))
            if action in ("approve", "start") and not origin:
                raise ValueError("Connect your Mac first, then try again.")
            if action == "start":
                if db.execute("SELECT 1 FROM phones WHERE status='pending'").fetchone():
                    raise ValueError("Review the waiting request first.")
                db.execute("INSERT OR REPLACE INTO invite VALUES(1,?,?,?,?,?,0,0)",
                           (owner, origin, secrets.token_urlsafe(32), f"{secrets.randbelow(10**8):08d}", now + 300))
            elif action == "cancel":
                db.execute("DELETE FROM invite")
                db.execute("UPDATE phones SET status='denied',match=NULL,label='' WHERE status='pending'")
            elif by_id:
                if action == "approve":
                    changed = db.execute("""UPDATE phones SET status='paired',match=NULL,expires=?,paired=?,seen=?
                        WHERE id=? AND status='pending' AND origin=?""",
                                         (now + LIFETIME, now, now, body["id"], origin))
                else:
                    prior, status = ("pending", "denied") if action == "deny" else ("paired", "revoked")
                    changed = db.execute("""UPDATE phones SET status=?,match=NULL,label='',expires=?
                        WHERE id=? AND status=?""", (status, now + 3600, body["id"], prior))
                if changed.rowcount != 1:
                    raise ValueError("This request has changed or expired. Check your devices again.")
            row = db.execute("SELECT * FROM invite WHERE origin=?", (origin,)).fetchone()
            pending = db.execute("SELECT id,label,match,expires FROM phones WHERE status='pending'").fetchone()
            devices = [dict(d) for d in db.execute("""SELECT id,label,paired,seen AS lastSeen FROM phones
                WHERE status='paired' ORDER BY seen DESC,id""")]
        invite = None
        if row:
            url = origin + "/hud/cockpit/?open=pair#pair=" + row["secret"]
            invite = dict(code=row["code"], expires=row["expires"], qr=_qr(url))
        return dict(ok=True, mac=True, required=True, online=bool(origin), origin=origin, until=0,
                    invite=invite, pending=dict(pending) if pending else None, devices=devices)

    def claim(self, body, origin, owner):
        label, code = body.get("label"), body.get("code")
        if (set(body) != {"code", "label"} or not isinstance(label, str)
                or not label.strip() or len(label) > 64 or not label.isprintable()):
            raise ValueError("Choose a device name of up to 64 characters.")
        if not isinstance(code, str) or not (TOKEN.fullmatch(code) or re.fullmatch("[0-9]{8}", code)):
            raise ValueError("Use the QR code or the eight digits on the Mac.")
        with self.connect(owner) as (db, now):
            row = db.execute("SELECT * FROM invite WHERE origin=?", (origin,)).fetchone()
            if row and row["reset"] > now and row["misses"] >= 5:
                raise ValueError("Too many attempts. Wait one minute or make a new code on your Mac.")
            if row and (secrets.compare_digest(code, row["secret"]) or secrets.compare_digest(code, row["code"])):
                token, match = secrets.token_urlsafe(32), f"{secrets.randbelow(10**6):06d}"
                db.execute("DELETE FROM invite")
                db.execute("INSERT INTO phones VALUES(?,?,?,?,?,'pending',?,?,0,0)",
                           (_digest(token), secrets.token_hex(16), owner, origin, label.strip(), match, now + 120))
                return token, dict(status="pending", label=label.strip(), match=match, expires=now + 120)
            if row:
                if row["reset"] <= now:
                    db.execute("UPDATE invite SET misses=1,reset=?", (now + 60,))
                else:
                    db.execute("UPDATE invite SET misses=misses+1")
        raise ValueError("This code is invalid or expired. Create a new one on the Mac.")

    def status(self, token, origin, owner, forget=False):
        if not token or not TOKEN.fullmatch(token) or not self.file.is_file():
            return {"status": "unpaired"}
        digest = _digest(token)
        with self.connect(owner) as (db, now):
            row = db.execute("SELECT * FROM phones WHERE digest=? AND origin=?", (digest, origin)).fetchone()
            if not row:
                return {"status": "unpaired"}
            if forget:
                db.execute("DELETE FROM phones WHERE digest=?", (digest,))
                return {"status": "unpaired", "id": row["id"]}
            result = dict(status=row["status"])
            if row["status"] == "pending":
                result.update(match=row["match"], label=row["label"], expires=row["expires"])
            if row["status"] == "paired":
                result.update(id=row["id"], label=row["label"])
                if row["seen"] < now - 30:
                    db.execute("UPDATE phones SET seen=? WHERE digest=?", (now, digest))
            return result


def reply(data, code=200):
    return JSONResponse(data, status_code=code, headers={"Cache-Control": "private, no-store"})


def failure(message, status=403):
    return reply(dict(ok=False, detail=message, message=message), status)


async def read_body(request):
    if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
        raise ValueError("Use the pairing screen.")
    raw = bytearray()
    async for part in request.stream():
        if len(raw) + len(part) > 2048:
            raise ValueError("The request is too long.")
        raw.extend(part)
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError("Check the pairing request.")
    return data


class MacPairing:
    def __init__(self, home, port, hud_token):
        self.registry = Registry(home)
        self.hud_token = hud_token
        self.origins = configured(home)
        self.port = port
        self.sockets = {}

    def owner(self):
        # Rotating the access code also invalidates outstanding device grants.
        return _digest(self.hud_token())

    def source(self, req):
        if not self.hud_token():
            return None
        origin = phone_origin(req, self.origins)
        if origin and origin in configured(self.registry.home):
            return origin
        return None

    async def device(self, req):
        value = req.cookies.get(COOKIE)
        if not value:
            return None
        origin = self.source(req)
        if not origin:
            return None
        try:
            state = await asyncio.to_thread(self.registry.status, value, origin, self.owner())
            return state.get("id") if state["status"] == "paired" else None
        except (OSError, sqlite3.Error, ValueError):
            return None

    async def disconnect(self, device):
        if not device:
            return
        for ws, key in tuple(self.sockets.items()):
            if key == device:
                self.sockets.pop(ws, None)
                try:
                    await ws.close(code=4401)
                except (OSError, RuntimeError):
                    pass

    async def guard_voice(self, ws, device):
        # Also expire a socket when the Mac's network or access code changes.
        while ws in self.sockets:
            await asyncio.sleep(10)
            if ws in self.sockets and await self.device(ws) != device:
                await self.disconnect(device)
                return

    async def devices(self, request, remote_status):
        if request.method not in ("GET", "POST"):
            return failure("Choose a device action.", 405)
        try:
            body = await read_body(request) if request.method == "POST" else {"action": "list"}
            remote = await remote_status()
            available = configured(self.registry.home)
            origin = next((url for url, network in self.origins.items() if url in available
                           and (network == "domain" or (remote.get("ready") and remote.get("url") == url))), "")
            data = await asyncio.to_thread(self.registry.desktop, body, origin, self.owner())
            if body["action"] == "revoke":
                await self.disconnect(body["id"])
            return reply(dict(data, remote=remote, network=self.origins.get(origin, "tailscale")))
        except ValueError as e:
            return failure(str(e), 400)
        except (OSError, sqlite3.Error):
            return failure("Couldn’t open paired devices on this Mac. Try again.", 503)

    async def phone(self, request, action):
        origin = self.source(request)
        if not origin or request.method != "POST" or action not in ("request", "status", "forget"):
            return failure("Open the current pairing link from your Mac.")
        try:
            body = await read_body(request)
            credential = request.cookies.get(COOKIE)
            state = await asyncio.to_thread(self.registry.status, credential, origin, self.owner())
            issued = None
            if action == "request":
                if state["status"] not in ("pending", "paired"):
                    issued, state = await asyncio.to_thread(self.registry.claim, body, origin, self.owner())
            elif body:
                return failure("Use the pairing screen.", 400)
            elif action == "forget":
                state = await asyncio.to_thread(self.registry.status, credential, origin, self.owner(), True)
                await self.disconnect(state.get("id"))
            state.pop("id", None)
            response = reply(dict(ok=True, required=True, **state))
            if issued:
                response.set_cookie(COOKIE, issued, max_age=LIFETIME, secure=True, httponly=True, samesite="strict")
            elif action == "forget":
                response.delete_cookie(COOKIE, secure=True, httponly=True, samesite="strict")
            return response
        except ValueError as e:
            return failure(str(e), 400)
        except (OSError, sqlite3.Error):
            return failure("Your Mac couldn’t check this device. Try again.", 503)

    async def handle(self, request: Request, call_next, owner_authed, remote_status):
        """Handle pairing routes separately from the normal desktop credential."""
        path = request.url.path
        local = self.hud_token() and on_mac(request, self.port)
        if path == "/api/connections/devices":
            if not local or not owner_authed:
                return failure("Use the signed-in dashboard on your Mac to manage devices.")
            return await self.devices(request, remote_status)
        if path.startswith("/api/pairing/"):
            if owner_authed and self.hud_token():
                return failure("This browser is already signed in. Sign out here before pairing it.")
            return await self.phone(request, path[len("/api/pairing/"):])
        if not owner_authed:
            device = await self.device(request)
            if not device:
                denied = failure("jarvis auth required", 401)
                if path == "/api/life" and (local or self.source(request)):
                    denied.headers[PAIR_HEADER] = "desktop" if local else "available"
                return denied
            if not companion_route(request.method, path):
                return failure("Manage this on your Mac.")
            if path == "/api/chat/approvals":
                return reply(dict(ok=True, approvals=[]))
            # An internal request attribute, never a header supplied by the browser.
            request.state.paired_workspace = True
            response = await call_next(request)
            if await self.device(request) != device:
                return failure("This phone is no longer paired.", 401)
            response.headers[PAIR_HEADER] = "phone"
            response.headers["Cache-Control"] = "private, no-store"
            return response
        response = await call_next(request)
        if local and path == "/api/life":
            response.headers[PAIR_HEADER] = "desktop"
        return response
