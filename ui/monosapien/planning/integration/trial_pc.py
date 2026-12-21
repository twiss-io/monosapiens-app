"""Short-lived outbound client for an owner-private test Site. No inbound listener."""
import argparse
import base64
import threading
from concurrent.futures import ThreadPoolExecutor, wait
import getpass
import hashlib
import http.client
import json
from pathlib import Path
import os
import re
import secrets
import sys
import time
import tempfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(Path(os.environ["LOCALAPPDATA"]) / "Monosapiens-Cockpit-Trial/remote-packages"))
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
import remote_actions
import device_pairing


def client_html(native=False, *, review=False):
    directory = HERE.parent / "release-review" if review else HERE.parent
    source = (directory / "Monosapiens-Remote.html").read_text(encoding="utf8")
    transport = (HERE / "remote-client.js").read_text(encoding="utf8")
    if native:
        transport = "window.monosapiensNative=true;\n" + transport
    if source.count("await fetch(") != 1 or source.count("new WebSocket(") != 1:
        raise RuntimeError("Recheck cockpit transport before continuing.")
    source = source.replace("await fetch(", "await window.trialFetch(")
    source = source.replace("new WebSocket(", "new window.TrialSocket(")
    source = source.replace("<script>window.pictures=", "<script>" + transport + "</script><script>window.pictures=", 1)
    if not native:
        source = source.replace("Local trial", "PC trial").replace("this PC", "the Windows PC")
    return source.encode("utf8")


class Connection:
    def __init__(self, settings, qa, *, native=None):
        self.qa = qa
        self.native = native
        self.port = 18765 if native else 5208 if qa else 5198
        self.turns = {}
        self.host = settings["host"]
        if not qa and not re.fullmatch(r"[a-z0-9-]+\.[a-z0-9-]+\.chatgpt\.site", self.host):
            raise ValueError("Expected the private Site hostname.")
        self.headers = {"OAI-Sites-Authorization": "Bearer " + settings["token"],
                        "X-PC-Session": settings["pc"], "X-PC-ID": secrets.token_hex(16),
                        "Content-Type": "application/octet-stream"}
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.expiry = int(time.time() + (180 if qa else 4 * 3600))
        self.stop = False
        self.seen = set()
        self.guard = threading.Lock()
        self.registry = None
        if qa and native:
            # Loopback tests use the same checks, in a disposable registry.
            self.sandbox = tempfile.TemporaryDirectory()
            self.registry = Path(self.sandbox.name) / "test.sqlite3"
            device_pairing.publish("https://private.invalid", self.expiry, self.registry)

    def companion(self, request):
        """Only registration and status can be requested from the phone."""
        try:
            action = request["path"].split("/")[-1]
            if (action not in ("status", "request") or request.get("method") !=
                    ("GET" if action == "status" else "POST")):
                raise ValueError("Unknown pairing action.")
            raw = request.get("body", "")
            if not isinstance(raw, str) or len(raw) > 1024 or (raw and action == "status"):
                raise ValueError("Check your pairing request.")
            data = json.loads(raw) if raw else {}
            state = device_pairing.remote(action, data, request.get("device"), self.registry)
            return {"status": 200, "body": json.dumps(state)}
        except ValueError as exc:
            return {"status": 400, "body": json.dumps({"message": str(exc)})}

    @staticmethod
    def locked():
        return {"status": 403, "pairingRequired": True,
                "body": '{"ok":false,"message":"Pair this browser from your PC."}'}

    def dispatch(self, request):
        """Keep a native turn on this PC even if it outlasts one Site request.

        A follow-up request only retrieves the original result. It never repeats
        the write. Pending identifiers are random and expire with this session.
        """
        if request.get("native", False) is not bool(self.native):
            return {"status": 409, "body": '{"ok":false,"message":"Reload the current session."}'}
        if not self.native:
            return remote_actions.handle(request, port=self.port)
        route = request.get("path")
        if route in ("/api/companion/status", "/api/companion/request"):
            return self.companion(request)
        if (route == "/api/native/health" and request.get("method") == "GET"
                and request.get("body") == "" and "pending" not in request):
            return remote_actions.handle(request, self.port, native=self.native)
        token = request.get("device", "")
        if not device_pairing.allowed(token, self.registry):
            return self.locked()
        # Never pass the browser credential into the vault or agent.
        request = {k: request.get(k) for k in ("path", "method", "body", "pending")}
        owner = hashlib.sha256(token.encode()).digest()
        ticket = request.get("pending")
        if ticket is None and not (request.get("method") == "POST" and
            isinstance(request.get("path"), str) and (
                request["path"] in ("/voice", "/api/chat", "/api/trial/transcribe", "/api/native/narrate") or
                re.fullmatch(r"/api/chats/[^/]{1,120}/send", request["path"]))):
            response = remote_actions.handle(request, self.port, native=self.native)
            return response if device_pairing.allowed(token, self.registry) else self.locked()
        with self.guard:
            if ticket is None:
                if len(self.turns) >= 6:
                    return {"status": 429, "body": '{"ok":false,"message":"Wait for the previous turns to finish."}'}
                ticket = secrets.token_hex(24)
                result = self.turn_pool.submit(remote_actions.handle, request, self.port, native=self.native)
                self.turns[ticket] = (time.monotonic(), result, owner)
            elif not isinstance(ticket, str) or ticket not in self.turns or self.turns[ticket][2] != owner:
                return {"status": 410, "body": '{"ok":false,"message":"Turn expired. Check the conversation."}'}
            else:
                _, result, _ = self.turns[ticket]
        complete, _ = wait({result}, timeout=18)
        if not device_pairing.allowed(token, self.registry):
            return self.locked()
        if not complete:
            return {"status": 202, "pending": ticket}
        with self.guard:
            self.turns.pop(ticket, None)
        return result.result()

    def site(self, path, body=None):
        if self.qa:
            conn = http.client.HTTPConnection("127.0.0.1", 5209, timeout=15)
        else:
            conn = http.client.HTTPSConnection(self.host, timeout=35)
        try:
            conn.request("GET" if body is None else "POST", "/pc/" + path, body, self.headers)
            r = conn.getresponse()
            data = r.read(4300000)
            if r.status != 200 or (path in ("app", "online", "reader") and data != b"OK"):
                if r.status in (401, 403, 409) and path == "next":
                    self.stop = True
                raise RuntimeError(f"PC request {path.split('/')[0]} failed ({r.status}).")
            return data
        finally:
            conn.close()

    def job(self, job_id):
        if not re.fullmatch("[a-f0-9]{32}", job_id) or self.stop or time.time() >= self.expiry:
            return
        try:
            job = self.site("job/" + job_id)
            peer = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), job[:65])
            cipher = AESGCM(self.key.exchange(ec.ECDH(), peer))
            request = json.loads(cipher.decrypt(job[65:77], job[77:], None))
            if not isinstance(request, dict) or time.time() >= self.expiry:
                return
            with self.guard:
                if job[:65] in self.seen:
                    return
                self.seen.add(job[:65])
            try:
                answer = self.dispatch(request)
            except Exception:
                answer = {"status": 502, "body": '{"ok":false,"message":"Check the PC connection."}'}
            iv = os.urandom(12)
            self.site("job/" + job_id, iv + cipher.encrypt(iv, json.dumps(answer).encode(), None))
        except Exception as exc:
            print("Unable to complete request", type(exc).__name__, flush=True)

    def probe(self):
        # Exercise the live encrypted queue without changing any test records.
        try:
            key = ec.generate_private_key(ec.SECP256R1())
            public = key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
            cipher = AESGCM(key.exchange(ec.ECDH(), self.key.public_key()))
            iv = os.urandom(12)
            query = json.dumps({
                "path": "/api/native/health" if self.native else "/api/chat/approvals",
                "method": "GET", "body": "", "native": bool(self.native)
            }).encode()
            packet = self.site("probe", public + iv + cipher.encrypt(iv, query, None))
            result = json.loads(cipher.decrypt(packet[:12], packet[12:], None))
            if result["status"] == 200 and json.loads(result["body"])["ok"]:
                if self.native:
                    print("Verified remote request, authenticated native response and decryption.", flush=True)
                else:
                    print("Verified remote request, local trial response and decryption.", flush=True)
            else:
                print("Remote status check failed.", flush=True)
        except Exception as exc:
            print("Connection test failed", type(exc).__name__, str(exc) if isinstance(exc, RuntimeError) else "", flush=True)

    def update(self):
        before = json.loads(self.site("client-status"))
        if before["expires"] <= time.time()*1000:
            raise RuntimeError("The previous session ended. No changes made.")
        self.upload_assets()
        after = json.loads(self.site("client-status"))
        if (before["expires"] != after["expires"] or after["html"] != len(client_html(bool(self.native)))
                or after["reader"] != (HERE.parent / "day/scan/pack.json").stat().st_size):
            raise RuntimeError("Client check failed.")
        print("Verified client bytes", after["html"], "on-demand reader", after["reader"],
              "unchanged expiry", time.strftime("%H:%M:%S", time.localtime(after["expires"]/1000)), flush=True)

    def upload_assets(self):
        html = client_html(bool(self.native))
        self.site("reader", (HERE.parent / "day/scan/pack.json").read_bytes())
        self.site("app", html)
        if self.native and not self.qa:
            meta = json.loads(self.site("client-status"))
            if meta.get("html") != len(html) or meta.get("sha256") != hashlib.sha256(html).hexdigest():
                raise RuntimeError("The private Site did not confirm the uploaded version.")
            print("Hosted client verified against local release.", flush=True)

    def run(self, resume=False):
        if resume:
            before = json.loads(self.site("client-status"))
            self.expiry = int(before["expires"] // 1000)
            if self.expiry <= time.time():
                raise RuntimeError("The existing trial has ended.")
        hello = {"session": self.headers["X-PC-ID"], "expires": self.expiry * 1000,
                 "key": base64.b64encode(self.key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)).decode()}
        self.upload_assets()
        self.site("online", json.dumps(hello).encode())
        if self.native and not self.qa:
            device_pairing.publish("https://" + self.host, self.expiry)
        print("Private session ready until", time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(self.expiry)), flush=True)
        active, pending = time.time() + 20, {}
        with ThreadPoolExecutor(max_workers=6) as turns, ThreadPoolExecutor(max_workers=6) as pool:
            self.turn_pool = turns
            pool.submit(self.probe)
            while not self.stop and time.time() < self.expiry:
                try:
                    with self.guard:
                        for token, (started, result, _) in tuple(self.turns.items()):
                            if time.monotonic() - started > 190 and result.done():
                                del self.turns[token]
                    ids = json.loads(self.site("next"))
                    for job_id in ids:
                        if job_id not in pending and len(pending) < 12:
                            pending[job_id] = pool.submit(self.job, job_id)
                            active = time.time() + 15
                    pending = {j: f for j, f in pending.items() if not f.done()}
                    time.sleep(.25 if time.time() < active else 2.5)
                except (OSError, RuntimeError, http.client.HTTPException, ValueError):
                    time.sleep(3)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--qa", action="store_true", help="Use local mock Site and disposable QA only")
    mode.add_argument("--native", action="store_true", help="Use the authenticated native server on this PC")
    parser.add_argument("--resume", action="store_true", help="Reconnect only until the current session expires")
    parser.add_argument("--update-client", action="store_true", help="Replace static assets in the current session only")
    args = parser.parse_args()
    native = remote_actions.native_key() if args.native else None
    if native:
        print("Verified local native server and authentication.", flush=True)
    if args.qa:
        settings = dict(host="localhost", pc="test-session", token="offline")
    else:
        print("Private Site connection settings (input hidden)", flush=True)
        settings = json.loads(getpass.getpass(""))
    connection = Connection(settings, args.qa, native=native)
    if args.update_client:
        connection.update()
    else:
        connection.run(resume=args.resume)
