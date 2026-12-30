"""Exercise the Mac service in a disposable home, with no network, vault or model."""
import asyncio
from contextlib import closing
import importlib.util
import json
import os
from pathlib import Path
import shutil
import sqlite3
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

import httpx

ROOT = Path(__file__).resolve().parents[2]
LOCAL = "http://localhost:8765"
PHONE = "https://host.test.ts.net:8443"
DOMAIN = "https://hud.example.invalid"
DEVICES = "/api/connections/devices"
PAIR = "/api/pairing/"
OWNER = "test-owner-only"
ROLE = "x-monosapiens-pairing"
COOKIE = "__Host-ms-phone"


def load(tmp):
    """Do not import a developer's server.yaml or .env."""
    server = tmp / "app/server"
    server.mkdir(parents=True)
    for script in (ROOT / "server").glob("*.py"):
        shutil.copyfile(script, server / script.name)
    (server / "config").mkdir()
    shutil.copyfile(ROOT / "server/config/server.example.yaml", server / "config/server.yaml")
    script = Path("profile/plugins/monosapiens/thread.py")
    (tmp / "app" / script).parent.mkdir(parents=True)
    shutil.copyfile(ROOT / script, tmp / "app" / script)
    home = tmp / ".monosapiens"
    home.mkdir()
    (home / "remote.json").write_text(json.dumps({"host": "host.test.ts.net"}))
    (home / "cloudflare.json").write_text(json.dumps({"host": "hud.example.invalid", "dash": "dash.example.invalid"}))
    env = dict(HOME=str(tmp), USERPROFILE=str(tmp), MONOSAPIENS_HOME=str(home), HERMES_HOME=str(tmp / ".hermes"))
    spec = importlib.util.spec_from_file_location("pair_server", server / "server.py")
    module = importlib.util.module_from_spec(spec)
    with patch.dict(os.environ, env), patch.object(sys, "path", [str(server)] + sys.path), patch.dict(sys.modules):
        for script in server.glob("*.py"):
            sys.modules.pop(script.stem, None)
        sys.modules["RealtimeSTT"] = types.SimpleNamespace(AudioToTextRecorder=object)
        if os.name == "nt":  # No vault I/O in this harness
            sys.modules["fcntl"] = types.SimpleNamespace()
        shutil.copyfile(ROOT / "server/schema.json", server / "schema.json")
        sys.modules[spec.name] = module
        spec.loader.exec_module(module)
    module.life.snapshot = lambda path: {"person": {"alias": "Sam"}, "pillars": []}
    module._PAIR_NETWORK.fetch = lambda: dict(installed=True, signed_in=True, ready=True, url=PHONE)
    return module


class Pairing(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.app = load(Path(cls.tmp.name))

    async def asyncSetUp(self):
        env = patch.dict(os.environ, JARVIS_HUD_TOKEN=OWNER)
        env.start()
        self.addCleanup(env.stop)
        self.db = self.app.PHONE.registry.file
        self.db.unlink(missing_ok=True)
        self.app._PAIR_NETWORK.invalidate()
        self.app._PAIR_NETWORK.fetch = lambda: dict(installed=True, signed_in=True, ready=True, url=PHONE)
        self.desktop = self.client(LOCAL, owner=True)
        self.phone = self.client(PHONE)

    def client(self, address, owner=False, peer="127.0.0.1"):
        c = httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app.app, client=(peer, 55100)), base_url=address,
                              headers={"origin": address, **({"x-jarvis-token": OWNER} if owner else {})})
        self.addAsyncCleanup(c.aclose)
        return c

    async def action(self, action, **args):
        r = await self.desktop.post(DEVICES, json={"action": action, **args})
        self.assertEqual(r.status_code, 200, r.text[:100])
        return r.json()

    async def start(self):
        data = await self.action("start")
        self.assertEqual(data["network"], "tailscale")
        self.assertIn("qr", data["invite"])
        self.assertRegex(data["invite"]["code"], "^[0-9]{8}$")
        return data["invite"]["code"]

    async def request(self, code, client=None):
        return await (client or self.phone).post(PAIR+"request", json={"code": code, "label": "My phone"})

    async def pending(self):
        r = await self.request(await self.start())
        self.assertEqual(r.status_code, 200)
        details = r.json()
        self.assertEqual(details["status"], "pending")
        self.assertRegex(details["match"], "^[0-9]{6}$")
        self.assertNotIn(OWNER, r.text)
        for flag in ("HttpOnly", "Secure", "SameSite=strict", "Path=/"):
            self.assertIn(flag, r.headers["set-cookie"])
        state = (await self.desktop.get(DEVICES)).json()
        self.assertEqual(state["pending"]["match"], details["match"])
        self.assertIsNone(state["invite"])
        return state["pending"]["id"]

    async def paired(self):
        key = await self.pending()
        data = await self.action("approve", id=key)
        self.assertEqual(data["devices"][0]["label"], "My phone")
        self.assertEqual((await self.phone.post(PAIR+"status", json={})).json()["status"], "paired")
        return key

    async def test_desktop_draft_marker_requires_same_local_owner_and_vault(self):
        app = self.app
        await self.paired()
        path, key = "/api/life", "x-monosapien-workspace"
        with tempfile.TemporaryDirectory() as home, patch.object(app, "_MAC_HOST", True), \
                patch.object(app, "_vault", return_value=home), patch.object(app, "_typing_pin", return_value={}), \
                patch.object(app, "_voice_pin", return_value={}), patch.object(app, "speech_key", return_value=""):
            manifest = Path(home) / app.life.SYSTEM / "vault.yaml"
            self.assertNotIn(key, (await self.desktop.get(path)).headers)
            manifest.parent.mkdir()
            manifest.write_text("name: isolated")
            response = await self.desktop.get(path)
            marker = response.headers[key]
            self.assertRegex(marker, r"^mac-v1-[0-9a-f]{64}$")
            self.assertEqual(response.headers["cache-control"], "private, no-store")
            self.assertNotIn(marker, response.text)
            self.assertEqual((await self.desktop.get(path)).headers[key], marker)
            anonymous = self.client(LOCAL)
            for client in (anonymous, self.phone, self.client(PHONE, True), self.client(LOCAL, True, "192.0.2.1")):
                self.assertNotIn(key, (await client.get(path)).headers)
            self.assertEqual((await anonymous.get(path, headers={"x-jarvis-token":marker})).status_code, 401)
            self.assertNotIn(key, (await self.desktop.get(path, headers={"x-forwarded-for":"127.0.0.1"})).headers)
            with patch.dict(os.environ, JARVIS_HUD_TOKEN="other-owner"):
                self.assertNotEqual((await self.desktop.get(path, headers={"x-jarvis-token":"other-owner"})).headers[key], marker)
            with patch.dict(os.environ, JARVIS_HUD_TOKEN=""):
                self.assertNotIn(key, (await self.desktop.get(path)).headers)
            with patch.object(app, "_DRAFT_KEY", b"new-test-process"):
                self.assertNotEqual((await self.desktop.get(path)).headers[key], marker)
            manifest.rename(manifest.with_name("prior.yaml"))
            manifest.write_text("name: replaced")
            self.assertNotEqual((await self.desktop.get(path)).headers[key], marker)

    async def test_mac_permissions_poll_is_private_read_only_and_fresh(self):
        app = self.app
        url = "/api/mac/permissions"
        before = dict(installed=True, accessibility=False, screen_recording=False)
        after = dict(before, accessibility=True)
        # A poll must bypass cached Setup results. Only three flags are public.
        with patch.object(app, "_MAC_HOST", True), patch.object(app, "_APPS") as cache, \
                patch.object(app.connections, "run_json", side_effect=[
                    dict(before, message="helper details"), dict(after, ready=False), None,
                    dict(before, accessibility="true")]) as helper, \
                patch.object(app.mac_actions, "execute") as execute:
            for expected in (before, after):
                response = await self.desktop.get(url)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), expected)
                self.assertIn("no-store", response.headers["cache-control"])
            for _ in range(2):
                self.assertEqual((await self.desktop.get(url)).status_code, 503)
            self.assertEqual(helper.call_count, 4)
            for call in helper.call_args_list:
                self.assertEqual(call.args[0], ["/bin/bash", str(app.INSTALL_DIR/"computer-use.sh"), "status"])
            self.assertFalse(cache.mock_calls)
            execute.assert_not_called()
            helper.reset_mock()
            helper.side_effect = None
            helper.return_value = after
            for invalid in ({}, [], {"which": None}, {"which": "other"}):
                self.assertEqual((await self.desktop.post("/api/connections/apps", json=invalid)).status_code, 400)
            helper.assert_not_called()
            for which in ("accessibility", "screen-recording"):
                r = await self.desktop.post("/api/connections/apps", json={"which": which})
                self.assertEqual(r.status_code, 200)
                self.assertEqual(helper.call_args.args[0], ["/bin/bash", str(app.INSTALL_DIR/"computer-use.sh"), "open", which])
            self.assertEqual(helper.call_count, 2)

    async def test_mac_consent_requires_local_owner_even_with_a_valid_request_id(self):
        app = self.app
        endpoint = "/api/mac/decision"
        command = {"input": "Monosapiens, open Calculator"}
        await self.paired()
        with patch.object(app, "_MAC_HOST", True), patch.object(app, "_assistant_name", return_value=""), \
                patch.object(app, "_MAC_PENDING", {}), patch.object(app, "share_exchange"), \
                patch.object(app.connections, "run_json") as helper, patch.object(app, "HERMES") as agent, \
                patch.object(app.mac_actions, "execute") as execute:
            key = (await self.desktop.post("/api/chat", json=command)).json()["macAction"]["id"]
            decision = {"id":key, "allow":True}
            anonymous = self.client(LOCAL)
            self.assertEqual((await anonymous.post(endpoint, json=decision)).status_code, 401)
            self.assertEqual((await anonymous.get("/api/mac/permissions")).status_code, 401)
            for client in (self.phone, self.client(PHONE, True), self.client(LOCAL, True, "192.0.2.1")):
                self.assertEqual((await client.get("/api/mac/permissions")).status_code, 403)
                self.assertEqual((await client.post(endpoint, json=decision)).status_code, 403)
                self.assertEqual((await client.post("/api/connections/apps", json={"which":"accessibility"})).status_code, 403)
                preview = await client.post("/api/chat", json=command)
                self.assertNotIn("macAction", preview.json())
                self.assertIn("signed-in dashboard", preview.json()["text"])
                self.assertEqual(set(app._MAC_PENDING), {key})
            for headers in ({"origin":PHONE}, {"x-forwarded-for":"127.0.0.1"}, {"sec-fetch-site":"cross-site"}):
                self.assertEqual((await self.desktop.post(endpoint, json=decision, headers=headers)).status_code, 403)
            with patch.object(app, "_MAC_HOST", False):
                self.assertEqual((await self.desktop.get("/api/mac/permissions")).status_code, 403)
                self.assertEqual((await self.desktop.post(endpoint, json=decision)).status_code, 403)
            with patch.dict(os.environ, JARVIS_HUD_TOKEN=""):
                self.assertEqual((await self.desktop.post(endpoint, json=decision)).status_code, 403)
            self.assertEqual(set(app._MAC_PENDING), {key})
            helper.assert_not_called()
            execute.assert_not_called()
            agent.get_session_id.assert_not_called()

    async def test_mac_chat_confirms_only_the_original_command_once(self):
        app = self.app
        endpoint = "/api/mac/decision"
        command = "Alfred, open Calculator"
        expected = app.mac_actions.plan("open Calculator")
        with patch.object(app, "_MAC_HOST", True), patch.object(app, "_assistant_name", return_value="Alfred"), \
                patch.object(app, "_MAC_PENDING", {}), patch.object(app, "share_exchange") as history, \
                patch.object(app, "HERMES") as agent, patch.object(app.mac_actions, "execute",
                        return_value={"ok":True, "message":"Calculator approved."}) as execute:
            async def request():
                preview = await self.desktop.post("/api/chat", json={"input":command})
                self.assertEqual(preview.status_code, 200)
                self.assertIn("no-store", preview.headers["cache-control"])
                action = preview.json()["macAction"]
                self.assertEqual(set(action), {"id", "title", "detail"})
                self.assertEqual(action["title"], expected["title"])
                self.assertEqual(action["detail"], expected["detail"])
                return action["id"]

            key = await request()
            execute.assert_not_called()
            history.assert_not_called()
            for bogus in ("different", "", None, []):
                self.assertEqual((await self.desktop.post(endpoint, json={"id":bogus, "allow":True})).status_code, 410)
            data = {"id":key, "allow":True, "action":{"kind":"app", "app":"Safari"}}
            first, duplicate = await asyncio.gather(*(self.desktop.post(endpoint, json=data) for _ in range(2)))
            self.assertEqual(sorted((first.status_code, duplicate.status_code)), [200, 410])
            success = first if first.status_code == 200 else duplicate
            self.assertEqual(success.json()["text"], "Calculator approved.")
            execute.assert_called_once_with(expected)
            history.assert_called_once_with("hud", "", command, "Calculator approved.")
            for denied in (False, 1, "true"):
                key = await request()
                result = await self.desktop.post(endpoint, json={"id":key, "allow":denied})
                self.assertEqual(result.status_code, 200)
                self.assertIn("left your Mac", result.json()["text"])
                self.assertEqual((await self.desktop.post(endpoint, json={"id":key, "allow":True})).status_code, 410)
            key = await request()
            app._MAC_PENDING[key] = (0, *app._MAC_PENDING[key][1:])
            self.assertEqual((await self.desktop.post(endpoint, json={"id":key, "allow":True})).status_code, 410)
            key = await request()
            with patch.dict(os.environ, JARVIS_HUD_TOKEN="replacement"):
                result = await self.client(LOCAL, True).post(endpoint, json={"id":key, "allow":True},
                                                             headers={"x-jarvis-token":"replacement"})
                self.assertEqual(result.status_code, 410)
            self.assertEqual(app._MAC_PENDING, {})
            execute.assert_called_once_with(expected)
            agent.get_session_id.assert_not_called()

    async def test_local_owner_only(self):
        probe = self.client(LOCAL)
        r = await probe.get("/api/life")
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.headers[ROLE], "desktop")
        self.assertEqual((await self.desktop.get("/api/life")).headers[ROLE], "desktop")
        self.assertEqual((await self.phone.get("/api/life")).headers[ROLE], "available")
        self.assertEqual((await self.client(PHONE, True).get("/api/life")).status_code, 200)
        for client in (probe, self.phone, self.client(PHONE, True), self.client(LOCAL, True, "192.0.2.1"),
                       self.client("https://127.0.0.1", True)):
            self.assertEqual((await client.get(DEVICES)).status_code, 403)
            self.assertEqual((await client.post(DEVICES, json={"action": "start"})).status_code, 403)
        for key, value in (("origin", PHONE), ("x-forwarded-for", "127.0.0.1"), ("sec-fetch-site", "cross-site")):
            self.assertEqual((await self.desktop.post(DEVICES, json={"action": "start"}, headers={key: value})).status_code, 403)
        with patch.dict(os.environ, JARVIS_HUD_TOKEN=""):
            self.assertEqual((await self.desktop.get(DEVICES)).status_code, 403)
            self.assertEqual((await self.phone.post(PAIR+"status", json={})).status_code, 403)

    async def test_qr_is_local_and_single_claim(self):
        encoder = self.app.PHONE.registry.desktop.__globals__["_qr"]
        seen = []
        def capture(url):
            seen.append(url)
            return encoder(url)
        with patch.dict(self.app.PHONE.registry.desktop.__globals__, _qr=capture):
            data = await self.action("start")
        invite = data["invite"]
        self.assertTrue(len(invite["qr"]) > 30)
        link, = seen
        self.assertTrue(link.startswith(PHONE + "/hud/cockpit/?open=pair#pair="))
        secret = link.split("#pair=")[1]
        self.assertNotIn(secret, json.dumps(data))
        self.assertNotIn(OWNER, link)
        b = self.client(PHONE)
        results = await asyncio.gather(self.request(secret), self.request(invite["code"], b))
        self.assertEqual(sorted(r.status_code for r in results), [200, 400])
        self.assertEqual((await self.phone.get("/api/life")).status_code, 401)
        self.assertEqual((await b.get("/api/life")).status_code, 401)
        await self.action("cancel")
        self.assertEqual((await self.request(secret)).status_code, 400)

    async def test_paired_assistant_name_is_shared_with_desktop(self):
        url = "/api/assistant-name"
        name = "Alfred Pennyworth"
        with tempfile.TemporaryDirectory(dir=self.tmp.name) as vault, patch.object(self.app, "_vault", return_value=vault):
            folder = Path(vault) / self.app.life.SYSTEM
            folder.mkdir()
            (folder / "vault.yaml").write_text("{}", encoding="utf-8")
            saved = folder / "assistant-name.json"
            self.assertEqual((await self.phone.put(url, json={"name": name})).status_code, 401)
            self.assertFalse(saved.exists())
            key = await self.paired()
            response = await self.phone.put(url, json={"name": name})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json(), {"ok": True, "assistantName": name})
            self.assertEqual(json.loads(saved.read_text(encoding="utf-8"))["name"], name)
            self.assertEqual((await self.desktop.get("/api/life")).json()["assistantName"], name)
            await self.action("revoke", id=key)
            self.assertEqual((await self.phone.put(url, json={"name": ""})).status_code, 401)
            self.assertEqual((await self.desktop.get("/api/life")).json()["assistantName"], name)

    async def test_room_access_follows_device_approval(self):
        routes = ["/api/learning/" + action for action in ("coach", "hear", "say")]
        for path in routes:
            response = await self.phone.post(path, json={}, headers={"paired_workspace":"true"})
            self.assertEqual(response.status_code, 401)
        key = await self.paired()
        for path in routes:
            # Invalid media reaches validation without launching AI or audio.
            response = await self.phone.post(path, content=b"", headers={"content-type":"text/plain"})
            self.assertEqual(response.status_code, 415)
            self.assertEqual(response.headers[ROLE], "phone")
            self.assertEqual((await self.phone.get(path)).status_code, 403)
        for path in ["/api/learning/admin", "/api/vault/room-revision", "/api/vault/boards"]:
            self.assertEqual((await self.phone.post(path, json={})).status_code, 403)
        await self.action("revoke", id=key)
        for path in routes:
            self.assertEqual((await self.phone.post(path, json={})).status_code, 401)

    async def test_grant_scope_restart_revoke(self):
        key = await self.paired()
        r = await self.phone.get("/api/life")
        self.assertEqual(r.json()["person"]["alias"], "Sam")
        self.assertEqual(r.headers[ROLE], "phone")
        self.assertIn("no-store", r.headers["cache-control"])
        self.assertNotIn(self.phone.cookies[COOKIE].encode(), self.db.read_bytes())
        for path in ["/api/settings/keys", "/api/dash-ticket", "/api/system", "/api/backup", "/api/providers",
                     "/api/vault/export", "/api/hermes/health", DEVICES, "/api/connections"]:
            self.assertEqual((await self.phone.get(path)).status_code, 403)
        self.assertEqual((await self.phone.get("/api/voice/options")).status_code, 200)
        self.assertEqual((await self.phone.put("/api/settings/keys", json={})).status_code, 403)
        self.assertEqual((await self.phone.post("/api/connections/elevenlabs", json={})).status_code, 403)
        self.assertEqual((await self.phone.post("/api/chat", json={})).status_code, 400)
        self.assertEqual((await self.phone.post("/api/chat/approvals/one", json={})).status_code, 403)
        self.assertEqual((await self.phone.get("/api/life", headers={"origin": DOMAIN})).status_code, 401)
        registry = self.app.PHONE.registry
        other = type(registry)(registry.home)
        self.assertEqual(other.status(self.phone.cookies[COOKIE], PHONE, self.app.PHONE.owner())["id"], key)
        self.assertEqual(other.status(self.phone.cookies[COOKIE], DOMAIN, self.app.PHONE.owner())["status"], "unpaired")
        await self.action("revoke", id=key)
        self.assertEqual((await self.phone.get("/api/life")).status_code, 401)
        self.assertEqual((await self.phone.post(PAIR+"status", json={})).json()["status"], "revoked")

    async def test_deny_timeout_replacement_and_limits(self):
        old = await self.start()
        code = await self.start()
        self.assertEqual((await self.request(old)).status_code, 400)
        for _ in range(4):
            self.assertEqual((await self.request(old)).status_code, 400)
        self.assertIn("Too many", (await self.request(code)).json()["detail"])
        await self.action("cancel")
        code = await self.start()
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("UPDATE invite SET expires=0")
        self.assertEqual((await self.request(code)).status_code, 400)
        key = await self.pending()
        await self.action("deny", id=key)
        self.assertEqual((await self.phone.post(PAIR+"status", json={})).json()["status"], "denied")
        key = await self.pending()
        with closing(sqlite3.connect(self.db)) as db, db:
            db.execute("UPDATE phones SET expires=0")
        self.assertEqual((await self.desktop.post(DEVICES, json={"action":"approve","id":key})).status_code, 400)
        self.assertEqual((await self.phone.get("/api/life")).status_code, 401)

    async def test_phone_logout_and_owner_rotation(self):
        await self.paired()
        r = await self.phone.post(PAIR+"forget", json={})
        self.assertEqual(r.json()["status"], "unpaired")
        self.assertNotIn(COOKIE, self.phone.cookies)
        self.assertEqual((await self.desktop.get(DEVICES)).json()["devices"], [])
        await self.paired()
        with patch.dict(os.environ, JARVIS_HUD_TOKEN="new-owner-code"):
            self.assertEqual((await self.phone.get("/api/life")).status_code, 401)

    async def test_domain_fallback_and_disabled_network(self):
        self.app._PAIR_NETWORK.fetch = lambda: {"installed": False}
        domain = self.client(DOMAIN)
        start = await self.action("start")
        self.assertEqual(start["origin"], DOMAIN)
        self.assertEqual((await self.request(start["invite"]["code"])).status_code, 400)
        self.assertEqual((await self.request(start["invite"]["code"], domain)).status_code, 200)
        key = (await self.desktop.get(DEVICES)).json()["pending"]["id"]
        await self.action("approve", id=key)
        self.assertEqual((await domain.get("/api/life")).status_code, 200)
        with patch.dict(self.app.PHONE.origins, clear=True):
            self.assertEqual((await domain.get("/api/life")).status_code, 401)
            self.assertFalse((await self.desktop.get(DEVICES)).json()["online"])
            self.assertEqual((await self.desktop.post(DEVICES, json={"action":"start"})).status_code, 400)

    async def test_spoken_reply_and_sound_check(self):
        import io
        import wave
        from unittest.mock import AsyncMock

        raw = b"\0\0" * 1600
        data = io.BytesIO()
        with wave.open(data, "wb") as wav:
            wav.setparams((1, 2, 16000, 0, "NONE", ""))
            wav.writeframes(raw)
        sample = "/api/voice/sample"
        pipe = self.app.VoicePipelineServer.__new__(self.app.VoicePipelineServer)
        pipe.cfg = {"voice": {}}
        ws = types.SimpleNamespace(send_bytes=AsyncMock())
        with patch.object(self.app, "mac_spoken_wav", AsyncMock(return_value=data.getvalue())) as synth, \
                patch.object(self.app.connections, "speech_ready", return_value=False) as ready:
            self.assertEqual((await self.phone.post(sample)).status_code, 401)
            synth.assert_not_called()
            await self.paired()
            r = await self.phone.post(sample)
            self.assertEqual(r.content, data.getvalue())
            self.assertIn("no-store", r.headers["cache-control"])
            self.assertEqual(r.headers["content-type"], "audio/wav")
            synth.reset_mock()
            timing = self.app.TurnTiming(1, speak=True)
            await pipe._send_tts_sentence(ws, "Hello.", timing)
            ws.send_bytes.assert_awaited_once_with(raw)
            self.assertEqual(timing.tts_model, "macOS")
            ready.return_value = True
            timing.speak = False
            await pipe._send_tts_sentence(ws, "Keep quiet.", timing)
            synth.assert_awaited_once_with("Hello.")
            ws.send_bytes.assert_awaited_once_with(raw)
            timing.speak = True
            # A previous sentence played. An empty next stream still deserves a fallback.
            pipe.tts_chunks_sync = lambda *args: iter(())
            await pipe._send_tts_sentence(ws, "Next.", timing)
            synth.assert_awaited_with("Next.")
            self.assertEqual(ws.send_bytes.await_count, 2)

            def interrupted(*args):
                yield b"heard"
                raise OSError("test stream ended")

            pipe.tts_chunks_sync = interrupted
            await pipe._send_tts_sentence(ws, "Partial.", self.app.TurnTiming(2, speak=True))
            ws.send_bytes.assert_awaited_with(b"heard")
            self.assertEqual(synth.await_count, 2)  # no duplicate audio

    async def test_paired_voice_and_immediate_disconnect(self):
        from starlette.websockets import WebSocket
        key = await self.paired()
        scope = dict(type="websocket", scheme="wss", path="/ws", query_string=b"",
                     client=("127.0.0.1", 55000), headers=[
                         (b"origin", PHONE.encode()), (b"host", PHONE.split("//")[1].encode()),
                         (b"cookie", (COOKIE+"="+self.phone.cookies[COOKIE]).encode())])
        incoming = asyncio.Queue()
        outgoing = []
        done = asyncio.Event()
        turns = []

        async def send(message):
            outgoing.append(message)

        async def turn(ws, pipe, conn):
            turns.append(conn.timing.speak)
            done.set()

        await incoming.put({"type": "websocket.connect"})
        for event in [{"type":"start"}, {"type":"approval_decision"}, {"type":"stop", "speak":True}]:
            await incoming.put({"type":"websocket.receive", "text":json.dumps(event)})
        pipe = types.SimpleNamespace(next_turn_id=lambda: 1)
        with patch.object(self.app, "get_pipeline", return_value=pipe), \
                patch.object(self.app, "_start_soniox"), patch.object(self.app, "_run_turn", turn):
            ws = WebSocket(scope, incoming.get, send)
            task = asyncio.create_task(self.app.websocket_endpoint(ws))
            try:
                await asyncio.wait_for(done.wait(), 4)
                self.assertEqual(turns, [True])
                self.assertEqual(outgoing[0]["type"], "websocket.accept")
                self.assertTrue(any("Review this request on your Mac" in m.get("text","") for m in outgoing))
                self.assertEqual(self.app.PHONE.sockets[ws], key)
                with patch.object(self.app, "_MAC_HOST", True), patch.object(self.app.mac_actions, "execute") as execute:
                    conn = self.app.ConnState()
                    action = self.app.mac_actions.plan("open Calculator")
                    reply = await asyncio.wait_for(self.app._voice_mac_action(ws, conn, action), 2)
                    self.assertIn("signed-in dashboard", reply)
                    self.assertIsNone(conn.mac_review)
                    execute.assert_not_called()
                await self.action("revoke", id=key)
                self.assertEqual(outgoing[-1]["code"], 4401)
                self.assertNotIn(ws, self.app.PHONE.sockets)
            finally:
                await incoming.put({"type":"websocket.disconnect","code":1000})
                await asyncio.wait_for(task, 3)
            outgoing.clear()
            await asyncio.wait_for(self.app.websocket_endpoint(WebSocket(scope, incoming.get, send)), 3)
            self.assertEqual(len(outgoing), 1)
            self.assertEqual(outgoing[0]["code"], 4401)


if __name__ == "__main__":
    unittest.main()
