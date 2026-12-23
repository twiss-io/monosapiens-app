"""No network or live profile. Exercise real chat, transport, and approval bookkeeping."""
import asyncio
import json
import os
from pathlib import Path
import runpy
import tempfile
import threading
import types
import unittest
from unittest.mock import AsyncMock, patch

import httpx

ACCEPT = "application/x-ndjson"
OWNER = "test-owner"
ORIGIN = "http://localhost:8765"


class ChatStream(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        home = tempfile.TemporaryDirectory()
        cls.addClassCleanup(home.cleanup)
        cls.app = runpy.run_path(str(Path(__file__).with_name("test_mac_pairing.py")))["load"](Path(home.name))

    def setUp(self):
        app = self.app
        self.enterContext(patch.dict(os.environ, JARVIS_HUD_TOKEN=OWNER))
        self.hermes = self.enterContext(patch.object(app, "HERMES"))
        self.hermes.get_session_id.return_value = "sid"
        self.hermes.run_status.return_value = {}
        self.history = self.enterContext(patch.object(app, "share_exchange"))
        self.enterContext(patch.object(app, "_assistant_name", return_value=""))
        self.enterContext(patch.object(app, "_typing_pin", return_value={"model": "selected", "provider": "fake"}))
        self.enterContext(patch.object(app, "active_run_ids", return_value=[]))
        self.enterContext(patch.object(app, "_MAC_HOST", False))

    async def direct(self):
        request = types.SimpleNamespace(headers={"accept": ACCEPT, "x-jarvis-token": OWNER},
                                        json=AsyncMock(return_value={"input": "Plan a walk", "conversation": "main"}))
        response = await self.app.hud_chat(request)
        self.assertEqual(response.media_type, ACCEPT)
        return response.body_iterator

    async def post(self, text="Plan a walk", accept=ACCEPT, owner=True):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=self.app.app), base_url=ORIGIN) as client:
            headers = {"accept": accept, "origin": ORIGIN}
            if owner:
                headers["x-jarvis-token"] = OWNER
            return await client.post("/api/chat", json={"input": text}, headers=headers)

    async def test_delta_before_completion_and_authoritative_history(self):
        release = threading.Event()

        def fake(*args):
            yield "run", "r1"
            yield "approval", json.dumps({"request_id":"a1", "command":"review"})
            yield "text", "One "
            if not release.wait(4):
                raise AssertionError("The response waited for completion")
            yield "text", "step."
            yield "final", json.dumps({"content":"A revised answer."})

        self.hermes.chat_stream_events.side_effect = fake
        stream = await self.direct()
        try:
            self.assertEqual(json.loads(await asyncio.wait_for(anext(stream), 2)), {"type":"delta", "text":"One "})
            self.assertEqual(self.app.CHAT_APPROVALS.pending()[0]["id"], "a1")
            self.history.assert_not_called()
        finally:
            release.set()
        last = [json.loads(line) async for line in stream]
        self.assertEqual(last, [{"type":"delta", "text":"step."},
                                {"type":"done","result":{"text":"A revised answer.", "tools":[], "run_id":"r1"}}])
        self.assertEqual(self.app.CHAT_APPROVALS.pending(), [])
        self.hermes.get_session_id.assert_called_once_with("main", pin={"model":"selected","provider":"fake"})
        self.history.assert_called_once_with("hud", "sid", "Plan a walk", "A revised answer.")

    async def test_json_default_local_shortcut_and_final_only(self):
        self.hermes.chat_stream_events.side_effect = lambda *args: iter([("final", '{"content":"Ready."}')])
        normal = await self.post(accept="*/*")
        self.assertEqual(normal.json(), {"text":"Ready.", "tools":[], "run_id":None})
        streamed = await self.post()
        self.assertEqual(streamed.headers["content-type"], ACCEPT)
        self.assertEqual([json.loads(line) for line in streamed.text.splitlines()], [{"type":"done","result":normal.json()}])
        self.assertEqual((await self.post("")).status_code, 400)
        self.assertEqual((await self.post(owner=False)).status_code, 401)
        with patch.object(self.app, "_quick_reply", return_value=("Yes.", None)):
            self.assertEqual((await self.post()).json()["text"], "Yes.")
        self.assertEqual(self.hermes.chat_stream_events.call_count, 2)

    async def test_phone_response_is_still_guarded_at_completion(self):
        self.hermes.chat_stream_events.side_effect = lambda *args: iter([("text","Done.")])
        with patch.object(self.app.PHONE, "device", AsyncMock(side_effect=["phone","phone","phone",None])):
            self.assertEqual((await self.post(owner=False)).json()["text"], "Done.")
            revoked = await self.post(owner=False)
            self.assertEqual(revoked.status_code, 401)
            self.assertNotIn("Done.", revoked.text)

    async def test_never_preview_hidden_blocks_private_fields_or_tools(self):
        for hidden in ("<think>hidden</think>", "<tool_call>hidden</tool_call>", "password=hidden",
                       "sk-hidden123456789123456789", "-----BEGIN PRIVATE KEY----- hidden", '{"tool":"hidden"}',
                       "Bearer hidden", "<analysis>hidden", "x" * 80):
            preview = self.app._ChatPreview()
            shown = "".join(preview.append(c) for c in "Visible. " + hidden + " ")
            self.assertEqual(shown.strip(), "Visible.", hidden)
        self.hermes.chat_stream_events.return_value = iter([
            ("tool",'{"name":"calendar","preview":"private tool data"}'),
            ("text","Ready."), ("final",'{"content":"Ready."}')])
        lines = [json.loads(line) async for line in await self.direct()]
        self.assertEqual(lines[0], {"type":"delta","text":"Ready."})
        self.assertEqual(lines[1]["type"], "done")

    async def test_stream_failure_does_not_repeat_an_admitted_turn(self):
        def fake(*args):
            yield "run", "admitted"
            yield "text", "Hello."
            raise RuntimeError("404 private provider detail")

        self.hermes.chat_stream_events.side_effect = fake
        lines = [json.loads(line) async for line in await self.direct()]
        self.assertEqual(lines, [{"type":"delta","text":"Hello."},{"type":"error"}])
        self.hermes.chat_stream_events.assert_called_once()
        self.history.assert_not_called()

    async def test_voice_brief_reuses_dashboard_counts_only_for_current_vault_day_and_ttl(self):
        app = self.app
        entry = {"today":"2030-01-02", "pillars":[], "overall":{"level":1,"xp":2},
                 "streak":{"days":1,"checked_in_today":False},
                 "tasks":[{"done":True},{"done":False,"text":"private task"}],
                 "calendar":{"events":[{"title":"private meeting"}],"synced":True}}
        with patch.object(app, "_vault", return_value="a") as vault, \
                patch.object(app, "_today", return_value=entry["today"]) as day, \
                patch.object(app, "_VOICE_STATE", None), \
                patch.object(app.life, "snapshot", return_value=entry) as snapshot:
            await app.life_snapshot()
            brief = app._voice_brief("Answer briefly.")
            self.assertIn("Answer briefly.", brief)
            self.assertIn("Open tasks: 1. Calendar events today: 1.", brief)
            self.assertNotIn("private", brief)
            snapshot.assert_called_once_with("a")
            vault.return_value = "b"
            app._voice_brief()
            snapshot.assert_called_with("b")
            vault.return_value = "a"
            day.return_value = "2030-01-03"
            app._voice_brief()
            day.return_value = entry["today"]
            app._VOICE_STATE = ("a", entry["today"], app.time.monotonic() - 9, "stale")
            self.assertNotIn("stale", app._voice_brief())
            self.assertEqual(snapshot.call_count, 4)

    async def test_disconnect_cleans_approvals_and_stops_pending_run(self):
        release = threading.Event()

        def fake(*args):
            yield "run", "pending"
            yield "approval", '{"request_id":"one"}'
            yield "text", "Still here."
            release.wait(4)
            yield "approval", '{"request_id":"late"}'

        self.hermes.chat_stream_events.side_effect = fake
        self.hermes.stop_run.side_effect = lambda *_: release.set()
        stream = await self.direct()
        try:
            await asyncio.wait_for(anext(stream), 2)
            await stream.aclose()
        finally:
            release.set()
        self.hermes.stop_run.assert_called_once_with("pending")
        self.assertEqual(self.app.CHAT_APPROVALS.pending(), [])
        self.history.assert_not_called()


if __name__ == "__main__":
    unittest.main()
