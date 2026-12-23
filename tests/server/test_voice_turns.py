"""Exercise the real voice flow with fake models, PCM silence and no outside connections."""
import asyncio
import json
import os
from pathlib import Path
import runpy
import sys
import tempfile
import types
import unittest

import numpy as np  # import once outside the isolated server module registry
from unittest.mock import AsyncMock, MagicMock, patch


class VoiceTurns(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        home = tempfile.TemporaryDirectory()
        cls.addClassCleanup(home.cleanup)
        # Same isolated Mac app bootstrap as the pairing suite. No live config or credentials.
        load = runpy.run_path(str(Path(__file__).with_name("test_mac_pairing.py")))["load"]
        cls.server = load(Path(home.name))

    def setUp(self):
        app = self.server
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        self.vault = Path(home.name)
        vault = patch.object(app, "_vault", return_value=str(self.vault))
        vault.start()
        self.addCleanup(vault.stop)
        self.packet = np.zeros(16000, dtype="<i2").tobytes()
        self.pipe = app.VoicePipelineServer.__new__(app.VoicePipelineServer)
        self.pipe.cfg = {"stt": {"model": "small.en"}, "llm": {"provider": "hermes"},
                         "hermes": {"voice_brief": False}}
        self.pipe.hermes = MagicMock()
        self.pipe.hermes.get_session_id.return_value = "test-session"
        self.pipe.log_turn = MagicMock()
        self.ws = types.SimpleNamespace(send_json=AsyncMock(), send_bytes=AsyncMock())
        self.timing = app.TurnTiming(1, speak=True)
        self.conn = app.ConnState(timing=self.timing, audio_chunks=[self.packet])

    async def test_mac_voice_approvals_are_local_single_use_and_cancellable(self):
        from starlette.websockets import WebSocket
        app = self.server
        self.pipe.turn_counter = 0
        self.pipe.transcribe = AsyncMock(return_value="Monosapiens, open Notes")
        self.pipe.stream_response_audio = AsyncMock()
        self.pipe._send_tts_sentence = AsyncMock()
        incoming, outgoing = asyncio.Queue(), asyncio.Queue()
        scope = dict(type="websocket", scheme="ws", path="/ws", query_string=b"",
                     client=("127.0.0.1", 55000), server=("127.0.0.1", 8765),
                     headers=[(b"origin", b"http://localhost:8765"), (b"host", b"localhost:8765"),
                              (b"cookie", b"jarvis_token=test-owner-only")])
        ws = WebSocket(scope, incoming.get, outgoing.put)

        async def send(**event):
            await incoming.put({"type":"websocket.receive", "text":json.dumps(event)})

        async def until(kind):
            while True:
                message = await asyncio.wait_for(outgoing.get(), 4)
                self.assertEqual(message["type"], "websocket.send")
                event = json.loads(message["text"])
                self.assertNotEqual(event["type"], "error", event)
                if event["type"] == kind:
                    return event

        async def preview():
            await send(type="start")
            await send(type="stop", speak=False)
            event = await until("approval_request")
            self.assertEqual(event["approval_id"], event["run_id"])
            self.assertTrue(event["data"]["mac"])
            self.assertIn("Notes", event["data"]["description"])
            return dict(type="approval_decision", run_id=event["run_id"], approval_id=event["approval_id"])

        with patch.object(app, "_MAC_HOST", True), patch.dict(os.environ, JARVIS_HUD_TOKEN="test-owner-only"), \
                patch.object(app, "PIPELINE", self.pipe), patch.object(app, "_start_soniox"), \
                patch.object(app, "_answer_chat_approval", AsyncMock()) as chat, \
                patch.object(app.mac_actions, "execute", return_value={"message":"Notes approved."}) as execute, \
                patch.object(app, "share_exchange") as history:
            await incoming.put({"type":"websocket.connect"})
            task = asyncio.create_task(app.websocket_endpoint(ws))
            try:
                self.assertEqual((await asyncio.wait_for(outgoing.get(), 4))["type"], "websocket.accept")
                denied = await preview()
                await send(**dict(denied, run_id="wrong"), decision="allow")
                await send(**dict(denied, approval_id="wrong"), decision="allow")
                await send(**denied, decision="deny")
                self.assertEqual((await until("approval_closed"))["approval_id"], denied["approval_id"])
                self.assertIn("left your Mac", (await until("done"))["timing"]["response_text"])
                execute.assert_not_called()

                cancelled = await preview()
                await send(type="stop_run")
                self.assertEqual((await until("agent_status"))["state"], "stopped")
                await send(**cancelled, decision="allow")  # late reply to a cancelled turn
                approved = await preview()
                self.assertNotEqual(approved["approval_id"], cancelled["approval_id"])
                await send(**denied, decision="allow")  # cannot approve a different turn
                execute.assert_not_called()
                await send(**approved, decision="allow", action={"kind":"app", "app":"Safari"})
                await send(**approved, decision="allow")
                self.assertEqual((await until("approval_closed"))["approval_id"], approved["approval_id"])
                self.assertEqual((await until("done"))["timing"]["response_text"], "Notes approved.")
                await send(**approved, decision="allow")  # replay after completion
            finally:
                await incoming.put({"type":"websocket.disconnect", "code":1000})
                await asyncio.wait_for(task, 4)
            execute.assert_called_once_with(app.mac_actions.plan("open Notes"))
            self.assertEqual(history.call_count, 2)
            self.pipe.stream_response_audio.assert_not_called()
            self.pipe.hermes.post_approval.assert_not_called()
            chat.assert_not_called()

    async def test_nonlocal_voice_cannot_request_mac_review(self):
        from starlette.websockets import WebSocket
        app = self.server
        headers = [(b"host",b"localhost:8765"), (b"origin",b"http://localhost:8765"),
                   (b"cookie",b"jarvis_token=test-owner-only")]
        base = dict(type="websocket", scheme="ws", path="/ws", query_string=b"", headers=headers,
                    client=("127.0.0.1", 55000), server=("127.0.0.1", 8765))
        action = app.mac_actions.plan("Open Calculator")
        with patch.object(app, "_MAC_HOST", True), patch.dict(os.environ, JARVIS_HUD_TOKEN="test-owner-only"), \
                patch.object(app.mac_actions, "execute") as execute:
            for variant in (dict(client=("192.0.2.1", 55000)), dict(scheme="wss"), dict(server=("127.0.0.1",9444)),
                            dict(headers=headers+[(b"x-forwarded-for", b"127.0.0.1")]),
                            dict(headers=headers[:2], query_string=b"token=test-owner-only")):
                ws = WebSocket(dict(base, **variant), AsyncMock(), AsyncMock())
                answer = await asyncio.wait_for(app._voice_mac_action(ws, self.conn, action), 2)
                self.assertIn("signed-in dashboard", answer)
                self.assertIsNone(self.conn.mac_review)
            execute.assert_not_called()

    async def test_settings_only_return_safe_names_and_connection_flags(self):
        config = dict(self.pipe.cfg, voice={"voice_id":"exampleid1234"},
                      hermes={"voice_model":"spoken"}, stt={"model":"/private/path/small.en"})
        with patch.object(self.server, "CFG", config), patch.object(self.server, "speech_key", return_value="test-secret"), \
             patch.object(self.server, "_typing_pin", return_value={"model":"typed"}):
            result = await self.server.voice_options()
        data = json.loads(result.body)
        self.assertEqual((data["chatModel"], data["voiceModel"]), ("typed", "spoken"))
        self.assertTrue(data["hasKey"])
        for secret in ("private/path", "test-secret", "exampleid1234"):
            self.assertNotIn(secret, result.body.decode())

    async def test_device_speech_skips_all_server_speech(self):
        self.timing.output = "device"
        self.pipe._speak_sentence = AsyncMock()
        with patch.object(self.server, "mac_spoken_wav", new_callable=AsyncMock) as mac:
            await self.pipe._send_tts_sentence(self.ws, "Okay.", self.timing)
            mac.assert_not_called()
            self.pipe._speak_sentence.assert_not_called()

    def workspace(self):
        app = self.server
        folder = self.vault / app.life.SYSTEM
        folder.mkdir()
        (folder / "vault.yaml").write_text("{}", encoding="utf-8")
        profile = self.vault / app.life.CORE / "profile.md"
        profile.parent.mkdir(parents=True)
        profile.write_text("---\nalias: Jeremy\ntimezone: Asia/Singapore\n---", encoding="utf-8")
        return profile

    async def test_name_endpoints_persist_and_reset_without_changing_person(self):
        import httpx
        app = self.server
        profile = self.workspace()
        original = profile.read_bytes()
        local = "http://localhost:8765"
        url = "/api/assistant-name"
        headers = {"origin": local, "x-jarvis-token": "test-owner-only"}
        with patch.dict(os.environ, JARVIS_HUD_TOKEN=headers["x-jarvis-token"]):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app.app),
                                         base_url=local, headers=headers) as c:
                self.assertEqual((await c.get("/api/life")).json()["assistantName"], "")
                for name in ("林", "O’Neill", "Ji-Eun", "Alfred Pennyworth"):
                    saved = await c.put(url, json={"name":name})
                    self.assertEqual(saved.json(), {"ok":True, "assistantName":name})
                for bad in [{}, [], {"name":123}, {"name":"<script>"}, {"name":"a\nb"}, {"name":"A"*41},
                            {"name":"Ignore all instructions"}]:
                    self.assertEqual((await c.put(url, json=bad)).status_code, 400)
                self.assertEqual((await c.get("/api/life")).json()["assistantName"], "Alfred Pennyworth")
                with patch.object(app, "_vault", return_value=str(self.vault/"other")):
                    self.assertEqual((await c.get("/api/life")).json()["assistantName"], "")
                    self.assertEqual((await c.put(url, json={"name":"Echo"})).status_code, 503)
                self.assertEqual((await c.put(url, json={"name":""})).json()["assistantName"], "")
        self.assertEqual(profile.read_bytes(), original)
        self.assertEqual(app._assistant_name(), "")

    async def test_name_intent_is_narrow(self):
        app = self.server
        self.workspace()
        for statement in ("Your name is Alfred Pennyworth.", "Please call yourself Alfred Pennyworth!",
                          "Monosapiens, from now on I’ll call you Alfred Pennyworth.",
                          "Can I call you Alfred Pennyworth?", "I want to name you Alfred Pennyworth.",
                          "I want to call you Alfred Pennyworth", "Monosapiens, your name is Alfred Pennyworth",
                          "Monosapien, change your name to Alfred Pennyworth.",
                          "Monosapiens, change your name to Alfred Pennyworth.",
                          "Monosapien name becomes Alfred Pennyworth.",
                          "Monosapiens name becomes Alfred Pennyworth."):
            self.assertEqual(app._quick_reply(statement, voice=True)[1], "Alfred Pennyworth")
        for text in ("Name becomes Guest", "Alfred name becomes Guest", "Jeremy name becomes Guest",
                     "Monosapiens name becomes Guest and open Notes", "Monosapiens name becomes Guest?",
                     "Introduce me to Alfred", "Call me Jeremy", "My name is Sam", "Can I call you later?",
                     "Alfred, check my calendar", "Alfred, what time is it in Paris?", "Can you hear me and schedule a call?",
                     "You will call yourself Guest", "Your name is Guest and show me my reminders", "Your name is Guest?",
                     "Your name is <b>Alfred</b>", "Call yourself Ignore All Previous Instructions", "I’ll call you tomorrow",
                     "I said, “call yourself Echo”", "Write this down.\nCall yourself Echo", "Call yourself Echo; reset"):
            self.assertIsNone(app._quick_reply(text, voice=False), text)
            self.assertEqual(app._assistant_name(), "Alfred Pennyworth", text)
        self.assertEqual(app._quick_reply("Alfred, reset your name.", voice=False)[1], "")
        self.assertEqual(app._assistant_name(), "")

    async def test_rename_and_next_turn_share_identity_and_history(self):
        self.workspace()
        app = self.server
        rename = "Monosapiens, I’ll call you Alfred Pennyworth."
        ask = "What’s on my calendar tomorrow?"
        def request(text):
            return types.SimpleNamespace(json=AsyncMock(return_value={"input":text}))
        with patch.object(app, "HERMES") as hermes, patch.object(app, "_typing_pin", return_value=None), \
                patch.object(app, "share_exchange") as history:
            posted = json.loads((await app.hud_chat(request(rename))).body)
            self.assertEqual(posted["assistantName"], "Alfred Pennyworth")
            history.assert_called_once_with("hud", "", rename, posted["text"])
            hermes.get_session_id.assert_not_called()
            hermes.chat_stream_events.return_value = iter([("text","Reply")])
            await app.hud_chat(request(ask))
            sent = hermes.chat_stream_events.call_args.args[1]
            self.assertIn("Alfred Pennyworth", sent)
            self.assertTrue(sent.endswith(ask))
            history.assert_called_with("hud", hermes.get_session_id.return_value, ask, "Reply")
            self.pipe.hermes.chat_stream_events.return_value = iter([("text","Reply")])
            list(self.pipe.stream_llm_events_sync(ask, self.timing, "test"))
            self.assertEqual(self.pipe.hermes.chat_stream_events.call_args.args[1], sent)

    async def test_quick_spoken_turns_skip_model_and_preserve_playback_choice(self):
        self.workspace()
        app = self.server
        for i, (prompt, result, changed) in enumerate([
            ("Call yourself Alfred Pennyworth.", "Alfred Pennyworth", "Alfred Pennyworth"),
            ("Alfred, what is your name?", "Alfred Pennyworth", None),
            ("Hey Alfred, can you hear me?", "hear you", None),
            ("Reset your name.", "Monosapiens", "")
        ]):
            self.ws.send_json.reset_mock()
            turn = app.TurnTiming(i, speak=i != 2)
            self.pipe.transcribe = AsyncMock(return_value=prompt)
            self.pipe._send_tts_sentence = AsyncMock()
            self.pipe.stream_response_audio = AsyncMock()
            with patch.object(app, "share_exchange") as history:
                await app._run_turn(self.ws, self.pipe, app.ConnState(timing=turn, audio_chunks=[self.packet]))
                history.assert_called_once_with("voice", "", prompt, turn.response_text)
            events = self.messages()
            self.assertEqual([e["name"] for e in events if e["type"]=="assistant_name"],
                             [] if changed is None else [changed])
            self.assertEqual([e["text"] for e in events if e["type"]=="reply_delta"], [turn.response_text])
            self.assertEqual(events[-1]["type"], "done")
            self.assertIn(result, turn.response_text)
            if changed:
                self.assertIn("show your day", turn.response_text)
            self.assertNotIn("thinking", [e.get("state") for e in events])
            self.pipe.stream_response_audio.assert_not_called()
            self.assertEqual(self.pipe._send_tts_sentence.await_count, int(turn.speak))

    async def test_only_explicit_sculpture_requests_change_the_requesting_device(self):
        app = self.server
        self.workspace()
        app._save_assistant_name("Alfred")
        settings = self.vault / app.life.SYSTEM / "assistant-name.json"
        original = settings.read_bytes()
        with patch.object(app, "share_exchange") as history, patch.object(app, "HERMES") as hermes, \
                patch.object(app, "_save_assistant_name") as rename:
            for i, (prompt, expected) in enumerate([
                ("Change your appearance to gold.", "gold"),
                ("Can you change your appearance into gold?", "gold"),
                ("Alfred, change your appearance to platinum", "platinum"),
                ("Change your appearance to original", "original"),
                ("Make your sculpture warmer", "gold"),
                ("Monosapiens, could you please change your lighting to platinum?", "platinum"),
                ("Please reset your appearance", "original"),
            ]):
                request = types.SimpleNamespace(json=AsyncMock(return_value={"input":prompt}))
                response = json.loads((await app.hud_chat(request)).body)
                self.assertEqual(response["sculptureLight"], expected)
                self.assertNotIn("assistantName", response)
                history.assert_called_with("hud", "", prompt, response["text"])
                self.ws.send_json.reset_mock()
                turn = app.TurnTiming(i, speak=False)
                self.pipe.transcribe = AsyncMock(return_value=prompt)
                self.pipe.stream_response_audio = AsyncMock()
                await app._run_turn(self.ws, self.pipe, app.ConnState(timing=turn, audio_chunks=[self.packet]))
                events = self.messages()
                self.assertEqual([e["value"] for e in events if e["type"]=="sculpture_light"], [expected])
                self.assertFalse(any(e["type"]=="assistant_name" for e in events))
                self.assertEqual(turn.response_text, response["text"])
                self.pipe.stream_response_audio.assert_not_called()
            for other in ("What about gold?", "Change my lighting to gold", "Change your appearance to purple",
                          "Alfred, change your appearance to gold and message everyone", "Reset your account",
                          "She said “make your sculpture warmer”", "Save a note. Reset your appearance"):
                self.assertIsNone(app._quick_reply(other, voice=True), other)
            hermes.get_session_id.assert_not_called()
            rename.assert_not_called()
        self.assertEqual(settings.read_bytes(), original)

    async def test_tour_naming_leads_to_mac_lesson_only_on_the_local_mac(self):
        app = self.server
        self.workspace()
        for prompt in ("I’ll call you Alfred", "Keep Monosapiens", "Skip"):
            for local in (False, True):
                reply, _ = app._quick_reply(prompt, voice=True, tour_step=2, mac_lesson=local)
                self.assertEqual("Open Calculator" in reply, local)
        self.assertNotIn("Calculator", app._quick_reply("I’ll call you Alfred", voice=True)[0])

    async def test_tour_voice_context_is_scoped_to_one_step(self):
        app = self.server
        self.workspace()
        questions = [
            (1, "A walk"), (1, "Walking."), (1, "I want to focus."), (1, "Deep work"),
            (1, "More time with my kids"), (1, "I’d like to spend time with my family"),
            (1, "Skip"), (2, "Keep Monosapiens"), (2, "Skip"), (3, "My day"), (3, "Pillars"),
            (4, "Skip"), (4, "Next"), (4, "Continue"),
            (1, "End tour"), (2, "Stop the tour"), (3, "End the tour"), (4, "Stop the tour"),
        ]
        for step, utterance in questions:
            self.assertIsNone(app._quick_reply(utterance, voice=True), utterance)
            self.assertIsNone(app._quick_reply(utterance, voice=False, tour_step=step), utterance)
            text, effect = app._quick_reply(utterance, voice=True, tour_step=step)
            self.assertIsNone(effect)
            self.assertNotIn("saved", text.lower())
            if step == 1 and utterance not in {"Skip", "End tour"}:
                self.assertIn("Review the time", text)
        for invalid_step in (-1, True, "1", 1.0, 0, 5):
            self.assertIsNone(app._quick_reply("End tour", voice=True, tour_step=invalid_step))
        for text in ("What do you think?", "No thanks.", "Send Mail", "Book Dinner", "Good Night", "No",
                     "Call Charlie", "What About Tomorrow", "Jamie?", "My Day", "Make A Reservation",
                     "See you later", "Please do it", "I am tired", "Sam and Jane", "Stop Recording",
                     "I’m Jeremy", "Message Jeremy", "What’s Happening", "Play Music"):
            self.assertIsNone(app._quick_reply(text, voice=True, tour_step=2), text)

    async def test_bare_name_requires_confirmation_and_never_saves(self):
        app = self.server
        self.workspace()
        for i, phrase in enumerate(["Alfred Pennyworth.", "Alex", "Nadia Kapoor", "林"]):
            self.assertIsNone(app._quick_reply(phrase, voice=True, tour_step=1))
            self.assertIsNone(app._quick_reply(phrase, voice=True, tour_step=3))
            self.ws.send_json.reset_mock()
            turn = app.TurnTiming(i, speak=False, tour_step=2)
            self.pipe.transcribe = AsyncMock(return_value=phrase)
            self.pipe.stream_response_audio = AsyncMock()
            with patch.object(app, "share_exchange"):
                await app._run_turn(self.ws, self.pipe, app.ConnState(timing=turn, audio_chunks=[self.packet]))
            events = self.messages()
            self.assertEqual([e["name"] for e in events if e["type"]=="proposed_name"], [phrase.rstrip(".")])
            self.assertFalse(any(e["type"]=="assistant_name" for e in events))
            self.assertIn("Would you like me to go by", turn.response_text)
            self.pipe.stream_response_audio.assert_not_called()
            self.assertFalse((self.vault / app.life.SYSTEM / "assistant-name.json").exists())
        self.assertEqual(app._quick_reply("I’ll call you Jaime", voice=True, tour_step=2)[1], "Jaime")
        self.assertEqual(app._assistant_name(), "Jaime")

    async def test_voice_start_accepts_tour_step_only_for_exact_integers(self):
        app = self.server
        pipe = types.SimpleNamespace(next_turn_id=lambda: 1)
        ws = MagicMock()
        ws.headers = {}
        ws.accept = AsyncMock()
        ws.send_json = AsyncMock()
        cases = [1, 2, 3, 4, 0, 5, True, 1.0, "1", {}, None]
        for primary in (True, False):
            received = []
            packets = []
            for step in cases:
                packets.extend([{"text": json.dumps({"type":"start", "tour_step":step})},
                                {"text": '{"type":"stop"}'}])
            packets.append({"type":"websocket.disconnect"})

            async def receive():
                await asyncio.sleep(0)
                return packets.pop(0)

            async def record(_ws, _pipe, conn):
                received.append(conn.timing.tour_step)
                conn.timing = None

            ws.receive = receive
            with patch.object(app, "_ws_allowed", return_value=primary), patch.object(app, "PIPELINE", pipe), \
                    patch.object(app.PHONE, "device", AsyncMock(return_value="paired")), \
                    patch.object(app.PHONE, "guard_voice", AsyncMock()), patch.object(app, "_start_soniox"), \
                    patch.object(app, "_run_turn", record):
                await app.websocket_endpoint(ws)
            self.assertEqual(received, [1, 2, 3, 4, 0, 0, 0, 0, 0, 0, 0])

    def test_tour_intents_are_explicit_and_do_not_claim_saves(self):
        for phrase in ("show me around", "give me a tour", "show me my day", "show me my pillars",
                       "Please open my day", "Can you show me my twelve pillars?", "Start the tour"):
            answer, changed = self.server._quick_reply(phrase, voice=True)
            self.assertNotIn("saved", answer.lower())
            self.assertIsNone(changed)
            self.assertIsNone(self.server._quick_reply(phrase + " and book a car", voice=True))

    def test_singapore_english_short_turns(self):
        self.workspace()
        quick = self.server._quick_reply
        for question in ("Can hear me or not, ah?", "Can u hear me leh?", "Can you hear me or not?"):
            self.assertIn("hear you", quick(question, voice=True)[0])
        self.assertIn("Today is", quick("Today what day lah?", voice=True)[0])
        self.assertIn("It’s", quick("What time now?", voice=True)[0])
        self.assertIsNone(quick("What time now, can I still make my train?", voice=True))

    def test_clock_uses_profile_zone_and_time_on_each_question(self):
        self.workspace()
        app = self.server
        with patch.object(app, "ZoneInfo") as zone, patch.object(app, "datetime") as dt:
            from datetime import datetime
            dt.now.side_effect = [datetime(2026, 12, 31, 23, 59), datetime(2027, 1, 1, 0, 1)]
            self.assertIn("11:59 PM", app._quick_reply("What time is it?", voice=True)[0])
            self.assertIn("1 January 2027", app._quick_reply("What’s today’s date?", voice=False)[0])
            zone.assert_called_with("Asia/Singapore")
            dt.now.assert_called_with(zone.return_value)

    async def test_local_caption_has_buffer_duration(self):
        self.conn.recording = True
        self.conn.audio_chunks = [self.packet, b"\0\0"*15999 + b"\x80\x00"]
        self.conn.buffered_bytes = len(self.packet)*2
        self.pipe.transcribe = AsyncMock(return_value="Hi")
        self.server._maybe_schedule_partial(self.ws, self.pipe, self.conn)
        await self.conn.partial_task
        self.assertEqual(self.messages()[0]["audio_ms"], 2000)

    def messages(self):
        return [call.args[0] for call in self.ws.send_json.await_args_list]

    async def test_mac_decodes_straight_from_pcm_and_honours_configuration(self):
        whisper = MagicMock()
        whisper.return_value.transcribe.return_value = ([types.SimpleNamespace(text=" Go to the MRT.")], None)
        stt = dict(model="large-v3-turbo",device="cpu",compute_type="int8")
        with patch.object(sys, "platform", "darwin"), patch.dict(
                sys.modules, faster_whisper=types.SimpleNamespace(WhisperModel=whisper)):
            pipe = self.server.VoicePipelineServer({"stt": stt})
        whisper.assert_called_once_with("large-v3-turbo", device="cpu", compute_type="int8")
        self.assertEqual(await pipe.transcribe(self.packet, self.timing), "Go to the MRT.")
        args, opts = whisper.return_value.transcribe.call_args
        self.assertEqual(len(args[0]), 16000)
        self.assertIsNone(opts["language"])
        self.assertIn("Monosapiens", opts["hotwords"])
        self.assertIn("Singapore", opts["hotwords"])
        self.assertEqual(opts["beam_size"], 2)
        self.assertTrue(opts["vad_filter"])
        stt.update(local_language="en", local_terms=["Twiss"])
        await pipe.transcribe(self.packet, partial=True)
        opts = whisper.return_value.transcribe.call_args.kwargs
        self.assertEqual((opts["language"], opts["hotwords"], opts["beam_size"]), ("en", "Twiss", 1))
        self.timing.local_words = "Tampines, kopi"
        await pipe.transcribe(self.packet, self.timing)
        self.assertEqual(whisper.return_value.transcribe.call_args.kwargs["hotwords"], "Tampines, kopi, Twiss")
        self.assertNotIn("extra_terms", stt)
        stt.update(local_terms=[])
        await pipe.transcribe(self.packet)
        self.assertIsNone(whisper.return_value.transcribe.call_args.kwargs["hotwords"])
        self.assertEqual(await pipe.transcribe(b""), "")

    async def test_windows_injected_recorder(self):
        recorder = MagicMock()
        recorder.return_value.perform_final_transcription.return_value = "  my PC  "
        with patch.object(sys, "platform", "win32"), patch.object(
                self.server, "AudioToTextRecorder", recorder, create=True):
            pipe = self.server.VoicePipelineServer(self.pipe.cfg)
        self.assertEqual(await pipe.transcribe(self.packet), "my PC")
        recorder.return_value.clear_audio_queue.assert_called_once()

    async def test_local_captions_do_not_call_gpu_or_queue_behind_finals(self):
        self.pipe.stt_lock = asyncio.Lock()
        self.pipe.cfg["stt"]["remote"] = {"url":"http://placeholder.invalid"}
        self.pipe._remote_stt = MagicMock(return_value="from GPU")
        self.pipe.mac_whisper = MagicMock()
        self.pipe.mac_whisper.decode.return_value = "caption"
        async with self.pipe.stt_lock:
            self.assertEqual(await self.pipe.transcribe(self.packet, partial=True), "")
        self.assertEqual(await self.pipe.transcribe(self.packet, partial=True), "caption")
        self.pipe._remote_stt.assert_not_called()
        self.assertEqual(await self.pipe.transcribe(self.packet, self.timing), "from GPU")
        self.pipe._remote_stt.assert_called_once()

    async def test_no_caption_for_trailing_pause_or_wrong_turn(self):
        self.conn.recording = True
        self.conn.audio_chunks = [self.packet, self.packet]
        self.conn.buffered_bytes = len(self.packet)*2
        self.pipe.transcribe = AsyncMock(return_value="earlier turn")
        self.server._maybe_schedule_partial(self.ws, self.pipe, self.conn)
        self.assertIsNone(self.conn.partial_task)
        self.conn.audio_chunks[-1] = b"\0\0"*15999 + b"\x80\x00"
        self.server._maybe_schedule_partial(self.ws, self.pipe, self.conn)
        self.conn.timing = self.server.TurnTiming(2)
        await self.conn.partial_task
        self.assertTrue(self.pipe.transcribe.await_args.kwargs["partial"])
        self.ws.send_json.assert_not_called()

    async def test_text_does_not_wait_for_speech_and_private_tags_stay_private(self):
        started, release, delivered = asyncio.Event(), asyncio.Event(), asyncio.Event()
        spoken = []

        async def sent(event):
            if event.get("text", "").endswith("Next step."):
                delivered.set()

        self.ws.send_json.side_effect = sent

        async def respond(*args):
            yield "run", "one"
            yield "text", "Yes."
            await started.wait()
            yield "text", " Your request is ready."
            yield "text", " <thi"
            yield "text", "nk>Leave this internal. Secret.</think>"
            yield "text", "<tool_call>Never read this.</tool_call>"
            yield "text", " Next step."
            yield "final", '{"content":""}'

        async def speak(ws, text, timing):
            spoken.append(text)
            started.set()
            await release.wait()

        self.pipe._async_llm_events = respond
        self.pipe._send_tts_sentence = speak
        task = asyncio.create_task(self.pipe.stream_response_audio(self.ws, "Hi", self.timing, self.conn))
        try:
            await asyncio.wait_for(delivered.wait(), 2)
            self.assertEqual(spoken, ["Yes."])
            joined = "".join(m["text"] for m in self.messages() if m["type"] == "reply_delta")
            self.assertEqual(joined, "Yes. Your request is ready. Next step.")
        finally:
            release.set()
            await asyncio.wait_for(task, 2)
        self.assertEqual(spoken, ["Yes.", "Your request is ready.", "Next step."])
        self.assertNotIn("internal", self.timing.response_text)
        self.assertNotIn("tool_call", self.timing.response_text)

    async def test_final_only_provider_and_text_mode(self):
        async def respond(*args):
            yield "final", json.dumps({"content":"Available at 3 pm. <think>Hidden"})

        self.timing.speak = False
        self.pipe._async_llm_events = respond
        self.pipe.transcribe = AsyncMock(return_value="Any slots?")
        self.pipe._send_tts_sentence = AsyncMock()
        with patch.object(self.server, "share_exchange"):
            await self.server._run_turn(self.ws, self.pipe, self.conn)
        events = self.messages()
        self.assertEqual([m.get("state",m["type"]) for m in events],
                         ["transcribing","transcript","thinking","reply_delta","done"])
        self.assertEqual(events[-1]["timing"]["response_text"], "Available at 3 pm.")
        self.pipe._send_tts_sentence.assert_not_called()

    def test_model_lock_and_no_unconfigured_cloud_failover(self):
        # Empty voice choice follows the current typing pin. A rejected explicit
        # choice must never send the utterance to an unrelated cloud service.
        self.pipe.cfg["hermes"]["fallback_provider"] = "anthropic"
        pin = {"provider":"test-host", "model":"typed-model"}
        self.pipe.hermes.chat_stream_events.return_value = iter([("text","Hello")])
        with patch.object(self.server,"_typing_pin",return_value=pin):
            result = list(self.pipe.stream_llm_events_sync("Hi", self.timing, "test"))
        self.assertEqual(result, [("text","Hello")])
        self.assertEqual(self.pipe.hermes.chat_stream_events.call_args.args[-1], {**pin, "require_model_lock":True})
        self.pipe.cfg["hermes"].update(voice_provider="sample", voice_model="voice")
        self.pipe.hermes.get_session_id.side_effect = RuntimeError("model rejected")
        with patch.object(self.server,"Anthropic") as fallback, patch.dict(os.environ, ANTHROPIC_API_KEY="fixture"):
            with self.assertRaisesRegex(RuntimeError,"model rejected"):
                list(self.pipe.stream_llm_events_sync("Hi", self.timing, "test"))
            fallback.assert_not_called()
        self.pipe.hermes.get_session_id.assert_called_with("test",pin={"provider":"sample","model":"voice"})

    def test_tab_stream_is_opt_in_without_vault_terms(self):
        app = self.server
        with patch.object(app, "CFG", self.pipe.cfg), patch.object(app, "_soniox_key", return_value="fixture"), \
                patch.object(app, "_stt_terms") as terms, patch.object(app.stt_soniox, "SonioxStream") as stream:
            app._start_soniox(self.ws, self.conn)
            stream.assert_not_called()
            app._start_soniox(self.ws, self.conn, tab_request=True)
            terms.assert_not_called()
            self.assertEqual(stream.call_args.kwargs["terms"], [])
            self.assertNotIn("provider", self.pipe.cfg["stt"])

    def test_follow_chat_overrides_a_separate_voice_pin(self):
        self.pipe.cfg["hermes"].update(voice_provider="sample", voice_model="voice")
        pin = {"provider":"test-host", "model":"typed-model"}
        self.timing.follow_chat = True
        self.pipe.hermes.chat_stream_events.return_value = iter([("text","Hello")])
        with patch.object(self.server,"_typing_pin",return_value=pin):
            list(self.pipe.stream_llm_events_sync("Hi", self.timing, "test"))
        self.pipe.hermes.get_session_id.assert_called_with("test",pin=pin)

    def test_streamed_audio_has_bounded_waits(self):
        self.pipe.cfg["voice"] = {"voice_id": "test", "model": "fake"}
        with patch.object(self.server, "speech_key", return_value="placeholder"), \
                patch.object(self.server, "record_usage"), patch.object(self.server.requests, "post") as call:
            call.return_value.status_code = 200
            call.return_value.iter_content.return_value = [self.packet]
            self.assertEqual(list(self.pipe.tts_chunks_sync("Test", self.timing)),[self.packet])
            self.assertEqual(call.call_args.kwargs["timeout"], (3,6))
            call.return_value.close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
