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
            with patch.object(self.server, "_MAC_HOST", True), \
                    patch.object(self.server, "_vault", return_value="fixture"), \
                    patch.object(self.server.life, "snapshot", return_value={"pillars": []}), \
                    patch.object(self.server, "_assistant_name", return_value=""):
                snapshot = json.loads((await self.server.life_snapshot()).body)
        data = json.loads(result.body)
        self.assertEqual(snapshot["chatModels"], {"typing": "typed", "voice": "spoken"})
        self.assertEqual(snapshot["voice"], {"eleven": data["eleven"]})
        for secret in ("private/path", "test-secret", "exampleid1234"):
            self.assertNotIn(secret, json.dumps(snapshot))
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

    def test_career_planning_intent_requires_personal_affirmation(self):
        recognize = self.server._career_opener
        for prompt in ("Okay 2027 I have a career plan", "Please plan my career for 2027.",
                       "I’ve got a 2027 career plan", "Can you help me plan my career in 2027?",
                       "In 2027, let’s plan my career.", "I have a plan for my career in 2027.",
                       "Why isn’t u opening the 2027 career plan pillar for me or?",
                       "Show me my 2027 career plan pillar"):
            year, opener, goal = recognize(prompt)
            self.assertIsNone(goal)
            self.assertEqual(year, 2027, prompt)
            self.assertIn("2027 career plan", opener)
        self.assertIsNone(recognize("I want to plan my career")[0])
        for prompt in ("I don’t have a career plan.", "Don’t plan my career", "No career plan for 2027.",
                       "What is a career plan?", "My friend has a 2027 career plan.", "Plan dinner in 2027",
                       "Tell me about careers", "I have a career", "I have a career plan and send it to Maya",
                       "I have no career plan", "I have a career plan for 2027 or 2028", "2027", "Career"):
            self.assertIsNone(recognize(prompt), prompt)

    def test_career_outcomes_and_relative_dates_are_unambiguous(self):
        recognize = self.server._career_opener
        with patch.object(self.server, "_profile_now", return_value=types.SimpleNamespace(year=2031)):
            for prompt in ("Next year, I want to plan my career and lead a team.",
                           "Plan my career for next year, I want to lead a team."):
                year, question, goal = recognize(prompt)
                self.assertEqual((year, goal), (2032, "lead a team"))
                self.assertIn("starting point", question)
            self.assertEqual(recognize("Career plan this year")[0], 2031)
        for prompt in ("My 2027 career goal is to lead a regional product team.",
                       "I would like a career plan for 2027 to join a new company.",
                       "Plan my career in 2027 so I can launch a design studio."):
            self.assertEqual(recognize(prompt)[0], 2027)
            self.assertTrue(recognize(prompt)[2])
        for prompt in ("I want to plan my career and email my manager.",
                       "My career plan is to switch jobs but not this year.",
                       "My career goal is to lead a team then email Maya.",
                       "Plan my career next year and cancel all my appointments.",
                       "In 2027, I want to plan my career and lead a team and send a message.",
                       "Plan my career in 2027 or next year.", "Not a career plan next year."):
            self.assertIsNone(recognize(prompt), prompt)

    def test_draft_only_accepts_explicit_unambiguous_pillar_goals(self):
        parse = self.server._pillar_draft
        for index, name in enumerate(("Faith", "Identity", "Health", "Time", "People", "Learning",
                                      "Career", "Brand", "Work", "Finance", "Lifestyle", "Legacy")):
            self.assertEqual(parse(f"My {name} goal is to take a short walk."), index)
        for prompt, index in (
            ("Okay, my Learning goal is to learn French.", 5),
            ("Hey Monosapiens, can you please add a new Education goal to learn French?", 5),
            ("Save a Health and Longevity pillar goal of walking at lunch.", 2),
            ("Record my Finance & Wealth goal: start a buffer.", 9),
            ("File a trip to Lisbon under my Lifestyle goals.", 10),
            ("Please put a weekly call in my relationships goals.", 4),
            ("My spiritual goal is to reflect every morning.", 0),
        ):
            self.assertEqual(parse(prompt), index, prompt)
        for prompt in (
            "Learn French", "My new Learning goal?", "My Learning goal is to learn French?",
            "What is my Learning goal?", "His Learning goal is to learn French", "Add a Travel goal to go abroad",
            "I don't want to set my Learning goal to learn French", "My Learning goal is not to learn French.",
            "Maybe my Learning goal is to learn French", "My Learning goal is to learn French and send a message",
            "My Learning goal is to learn French then email my tutor", "My Learning goal is to cancel a lesson",
            "My Learning goal is to learn French and my Health goal is to walk", "My Learning goal is to do a diary",
            "My Learning goal is to replace it", "My Learning goal is to", "Set a Learning goal to this",
            "My Learning goal is to learn French • Go abroad", "My Learning goal is to learn French\nThen send",
            "Set my Learning goal to " + "a" * 901,
        ):
            self.assertIsNone(parse(prompt), prompt)

    async def test_pillar_draft_opt_in_avoids_hermes_and_preserves_career_priority(self):
        app = self.server
        prompt = "My learning goal is to learn French."
        self.pipe.stream_response_audio = AsyncMock()
        with patch.object(app, "share_exchange") as history, patch.object(app, "_MAC_HOST", True), \
                patch.object(app, "_mac_plan", return_value=None) as action, \
                patch.object(app, "_quick_reply", return_value=("Legacy", None)) as ordinary:
            for line, enabled, target in (
                (prompt, True, 5), ("My Faith goal is to reflect.", True, 0),
                ("My career goal is to lead a team.", True, "career"),
                (prompt, False, None), ("Tell me about French lessons", True, None),
            ):
                self.ws.send_json.reset_mock()
                self.pipe.transcribe = AsyncMock(return_value=line)
                timing = app.TurnTiming(1, speak=False, career_planning=enabled)
                await app._run_turn(self.ws, self.pipe, app.ConnState(timing=timing))
                events = self.messages()
                if target == "career":
                    self.assertEqual(events[2]["type"], "career_plan")
                elif target is not None:
                    self.assertEqual(events[2], {"type":"pillar_draft","pillar":target})
                    self.assertEqual(events[3], {"type":"reply_delta","text":"I have a draft. Please review it."})
                    self.assertEqual(events[4]["type"], "done")
                    history.assert_called_with("voice", "", line, events[3]["text"])
                    ordinary.assert_not_called()
                    action.assert_not_called()
                else:
                    self.assertEqual(events[2], {"type":"reply_delta","text":"Legacy"})
            self.assertEqual(ordinary.call_count, 2)
            self.assertEqual(action.call_count, 2)
            self.pipe.stream_response_audio.assert_not_called()

    def test_layout_accepts_only_specific_view_commands(self):
        recognize = self.server._pillar_layout
        for i, name in enumerate(("Faith", "Identity", "Health", "Time", "People", "Learning",
                                  "Career", "Brand", "Work", "Finance", "Lifestyle", "Legacy")):
            self.assertEqual(recognize(f"Put goals first in {name}")[:2], (i, "goals"))
            self.assertEqual(recognize(f"Change the {name} layout to activity first.")[:2], (i, "activity"))
            self.assertEqual(recognize(f"Please restore the {name} layout")[:2], (i, "default"))
        for prompt in ("Don't put goals first in Health", "Change the layer in Health", "Restore my work",
                       "Should I put goals first in Health?", "Restore the Work layout and email me",
                       "Restore the Travel layout", "Change the Time layout to finance first"):
            self.assertIsNone(recognize(prompt), prompt)

    async def test_layout_and_career_goal_emit_before_reply_only_for_opted_in_cockpit(self):
        app = self.server
        with patch.object(app, "share_exchange"), patch.object(app, "_quick_reply", return_value=("Legacy", None)) as quick, \
                patch.object(app, "_MAC_HOST", False):
            for prompt, enabled, event in (
                ("Put goals first in Career", True, {"type":"pillar_layout","pillar":6,"layout":"goals"}),
                ("In 2027 I want to plan my career and lead a team", True,
                 {"type":"career_plan","year":2027,"goal":"lead a team"}),
                ("Put goals first in Career", False, None),
                ("Plan my career", False, None),
            ):
                self.ws.send_json.reset_mock()
                self.pipe.transcribe = AsyncMock(return_value=prompt)
                timing = app.TurnTiming(1, speak=False, career_planning=enabled)
                await app._run_turn(self.ws, self.pipe, app.ConnState(timing=timing))
                messages = self.messages()
                if event:
                    self.assertEqual(messages[2], event)
                    self.assertEqual(messages[3]["type"], "reply_delta")
                else:
                    self.assertEqual(messages[2], {"type":"reply_delta","text":"Legacy"})
            self.assertEqual(quick.call_count, 2)

    async def test_career_opener_is_spoken_once_without_submitting_a_plan(self):
        app = self.server
        prompt = "Okay, 2027, I have a career plan."
        self.timing.career_planning = True
        self.pipe.transcribe = AsyncMock(return_value=prompt)
        self.pipe._send_tts_sentence = AsyncMock()
        self.pipe.stream_response_audio = AsyncMock()
        with patch.object(app, "share_exchange") as history, patch.object(app, "_mac_plan") as action, \
                patch.object(app, "_quick_reply") as quick, patch.object(app, "_MAC_HOST", True):
            await app._run_turn(self.ws, self.pipe, self.conn)
            events = self.messages()
            self.assertEqual([event["type"] for event in events],
                             ["agent_status","transcript","career_plan","reply_delta","agent_status","done"])
            self.assertEqual(events[2]["year"], 2027)
            opener = events[3]["text"]
            self.assertIn("2027 career plan", opener)
            self.assertIn("December?", opener)
            self.assertEqual(opener, events[-1]["spoken_text"])
            self.pipe._send_tts_sentence.assert_awaited_once_with(self.ws, opener, self.timing)
            history.assert_called_once_with("voice", "", prompt, opener)
            action.assert_not_called()
            quick.assert_not_called()
            self.pipe.stream_response_audio.assert_not_called()

    def test_daily_reflection_requires_an_explicit_navigation_request(self):
        accepts = self.server._daily_reflection
        for prompt in ("Open my reflections", "I want to reflect on today.", "let’s reflect",
                       "I want to do my daily reflection", "I want to talk about reflection",
                       "reflection", "Reflect on my day", "My evening reflection", "Time for reflection",
                       "I would like to talk about my reflection", "Monosapiens, open my reflection panel!",
                       "Could you please show me my reflections?", "Okay, take me to today's reflection."):
            self.assertTrue(accepts(prompt), prompt)
        for prompt in ("", " ", "What is reflection?", "I saw my reflection.", "Reflect on my decisions",
                       "I don't want to reflect", "Don't open my reflection", "Open my reflections tomorrow",
                       "Open my reflection and delete yesterday's entry", "Save my reflection",
                       "I want to talk about reflection in physics.", "Reflection: Today I learned to swim",
                       "Email my daily reflection", "Show my reflections from last year",
                       "Open\nmy reflection", "Please " * 22 + "reflect"):
            self.assertFalse(accepts(prompt), prompt)

    async def test_daily_reflection_guidance_is_read_only_and_speaks_once(self):
        app = self.server
        prompt = "I want to reflect on today."
        self.pipe.transcribe = AsyncMock(return_value=prompt)
        self.pipe._send_tts_sentence = AsyncMock()
        self.pipe.stream_response_audio = AsyncMock()
        with patch.object(app, "_MAC_HOST", True), patch.object(app, "share_exchange") as history, \
                patch.object(app, "_mac_plan") as action, patch.object(app, "_quick_reply") as quick:
            for speak in (True, False):
                self.ws.send_json.reset_mock()
                self.pipe._send_tts_sentence.reset_mock()
                timing = app.TurnTiming(1, speak=speak, career_planning=True, strategy_planning=True)
                await app._run_turn(self.ws, self.pipe, app.ConnState(timing=timing))
                events = self.messages()
                self.assertEqual([e["type"] for e in events], [
                    "agent_status", "transcript", "daily_reflection", "reply_delta",
                    *(["agent_status"] if speak else []), "done"])
                self.assertEqual(events[2], {"type": "daily_reflection"})
                self.assertEqual(events[3]["text"], "Let’s reflect on today. What stands out to you?")
                if speak:
                    self.pipe._send_tts_sentence.assert_awaited_once_with(self.ws, events[3]["text"], timing)
                else:
                    self.pipe._send_tts_sentence.assert_not_called()
            history.assert_not_called()
            self.pipe.log_turn.assert_not_called()
            self.assertEqual(list(self.vault.iterdir()), [])
            action.assert_not_called()
            quick.assert_not_called()
            self.pipe.stream_response_audio.assert_not_called()

    async def test_daily_reflection_does_not_intercept_dictation_or_legacy_voice(self):
        app = self.server
        self.pipe.transcribe = AsyncMock(return_value="Open my reflections")
        self.pipe._send_tts_sentence = AsyncMock()
        self.pipe.stream_response_audio = AsyncMock()
        with patch.object(app, "_MAC_HOST", False), patch.object(app, "share_exchange"), \
                patch.object(app, "_quick_reply", return_value=None):
            for guided, private in ((True, True), (False, False)):
                self.ws.send_json.reset_mock()
                self.pipe.stream_response_audio.reset_mock()
                timing = app.TurnTiming(1, speak=False, career_planning=guided, dictation=private)
                await app._run_turn(self.ws, self.pipe, app.ConnState(timing=timing))
                self.assertNotIn("daily_reflection", [m["type"] for m in self.messages()])
                self.assertEqual(self.pipe.stream_response_audio.await_count, int(not private))
                self.pipe._send_tts_sentence.assert_not_called()

    def test_strategy_opener_only_handles_new_positive_requests_and_safe_gaps(self):
        lead = self.server._strategy_opener
        goal = "Build me a 90-day plan to grow monthly net business cash flow from "
        for pair in ("$6,000 to $20,000.", "$6k to $20K while protecting my evenings.",
                     "S$6000 to S$20000", "6 thousand dollars to 20 thousand dollars"):
            self.assertIn("14,000", lead(goal + pair))
        for pair in ("$6k to S$20k", "$6k to $20k per week", "$6k to $20k in total",
                     "$6k to $20k or $30k", "$6k to $20k and from $7k to $20k", "$6k to $20k/yr"):
            self.assertNotIn("14,000", lead(goal + pair))
        for prompt in ("Turn that into a 90-day plan.", "Could you turn this into a three-month roadmap?",
                       "Please turn it into a ninety day plan."):
            self.assertEqual(lead(prompt), self.server._PLAN_OUTCOME)
            self.assertEqual(lead(prompt, {"pillar": "Career"}), self.server._PLAN_OUTCOME)
            self.assertIn("day ninety", lead(prompt, {"topic": "Delegate routine approvals"}))
        self.assertIsNone(lead("Don't turn that into a 90-day plan.", {"topic": "Delegate routine approvals"}))
        self.assertIn("routine", lead("Could you help me build a ninety day fitness plan?"))
        self.assertIn("week one", lead("I want to improve my learning skills in three months"))
        for line in ("How long is a 90-day plan?", "Please review my 90-day plan", "Open my 90-day plan",
                     "I don't want a 90 day plan", "Please cancel my ninety-day plan",
                     "Plan my day", "Journal my goal for 3 months", "Make a private 90-day plan",
                     "Build a 90 day plan and send it", "Build a 90-day plan and delete the old one",
                     "Build a plan based on the last 90 days", "Make me a 90-day plan <invalid>",
                     "Build me a 90-day plan " + "x"*350):
            self.assertIsNone(lead(line), line)

    async def test_strategy_handoff_precedes_speech_and_skips_duplicate_model_response(self):
        app = self.server
        prompt = "Build me a 90-day plan to grow my monthly net business cash flow from $6,000 to $20,000."
        self.timing.strategy_planning = self.timing.career_planning = True
        self.pipe.transcribe = AsyncMock(return_value=prompt)
        self.pipe.stream_response_audio = AsyncMock()
        started, finish = asyncio.Event(), asyncio.Event()

        async def hold_speech(*_):
            started.set()
            await finish.wait()

        self.pipe._send_tts_sentence = AsyncMock(side_effect=hold_speech)
        with patch.object(app, "share_exchange") as history, patch.object(app, "_mac_plan") as mac, \
                patch.object(app, "_quick_reply") as quick, patch.object(app, "_MAC_HOST", True):
            turn = asyncio.create_task(app._run_turn(self.ws, self.pipe, self.conn))
            try:
                await asyncio.wait_for(started.wait(), 2)
                self.assertEqual([e["type"] for e in self.messages()],
                                 ["agent_status", "transcript", "strategy_plan", "reply_delta", "agent_status"])
                self.assertEqual(self.messages()[1]["text"], prompt)
                self.assertIn("14,000", self.messages()[3]["text"])
                self.assertFalse(turn.done())
            finally:
                finish.set()
                await turn
            lead = self.messages()[3]["text"]
            self.assertEqual(self.messages()[-1]["spoken_text"], lead)
            self.pipe._send_tts_sentence.assert_awaited_once_with(self.ws, lead, self.timing)
            history.assert_called_once_with("voice", "", prompt, lead)
            self.pipe.stream_response_audio.assert_not_called()
            quick.assert_not_called()
            mac.assert_not_called()

    async def test_strategy_mute_legacy_and_dictation(self):
        app = self.server
        self.pipe.transcribe = AsyncMock(return_value="Build a 90-day plan to improve my sleep")
        self.pipe._send_tts_sentence = AsyncMock()
        self.pipe.stream_response_audio = AsyncMock()
        with patch.object(app, "share_exchange"), patch.object(app, "_quick_reply", return_value=None), \
                patch.object(app, "_MAC_HOST", False):
            for enabled, private in ((True, False), (False, False), (True, True)):
                self.ws.send_json.reset_mock()
                self.pipe.stream_response_audio.reset_mock()
                timing = app.TurnTiming(1, strategy_planning=enabled, speak=False, dictation=private)
                await app._run_turn(self.ws, self.pipe, app.ConnState(timing=timing))
                self.assertEqual([e["type"] for e in self.messages()].count("strategy_plan"), int(enabled and not private))
                self.assertEqual(self.pipe.stream_response_audio.await_count, int(not enabled and not private))
                self.pipe._send_tts_sentence.assert_not_called()

    async def test_private_draft_uses_only_local_stt_and_never_logs_or_sends(self):
        app = self.server
        self.timing.dictation = self.timing.career_planning = True
        self.pipe.cfg["stt"]["remote"] = {"url":"https://invalid.example"}
        self.pipe.stt_lock = asyncio.Lock()
        self.pipe._remote_stt = MagicMock()
        self.pipe.mac_whisper = MagicMock()
        self.pipe.mac_whisper.decode.return_value = "I have a 2027 career plan."
        self.pipe._send_tts_sentence = AsyncMock()
        self.pipe.stream_response_audio = AsyncMock()
        with patch.object(app, "share_exchange") as history, patch.object(app, "_quick_reply") as quick, \
                patch.object(app, "_mac_plan") as action:
            await app._run_turn(self.ws, self.pipe, self.conn)
            self.assertEqual([event["type"] for event in self.messages()], ["agent_status","transcript","done"])
            self.assertTrue(self.messages()[-1]["dictation"])
            self.assertEqual(self.messages()[-1]["timing"], {"response_text":""})
            self.assertEqual(self.messages()[1]["text"], self.pipe.mac_whisper.decode.return_value)
            self.assertEqual(self.timing.transcript, "")
            self.assertFalse(self.conn.audio_chunks)
            for fn in (action, quick, history, self.pipe.log_turn, self.pipe._remote_stt,
                       self.pipe._send_tts_sentence, self.pipe.stream_response_audio):
                fn.assert_not_called()

    async def test_dictation_revocation_and_errors_do_not_disclose_private_text(self):
        app = self.server
        ws = MagicMock(send_json=AsyncMock(),close=AsyncMock())
        self.conn.companion_id = "paired"
        self.timing.dictation = True
        self.pipe.transcribe = AsyncMock(return_value="private answer")
        with patch.dict(app.PHONE.sockets, {ws:"paired"}), patch.object(app.PHONE, "device", AsyncMock(return_value=None)):
            await app._run_turn(ws, self.pipe, self.conn)
            ws.close.assert_awaited_once_with(code=4401)
            self.assertNotIn("private answer", str(ws.send_json.await_args_list))
        self.pipe.transcribe = AsyncMock(side_effect=RuntimeError("private answer"))
        await app._run_turn(self.ws, self.pipe, app.ConnState(timing=app.TurnTiming(2, dictation=True)))
        self.assertEqual(self.messages()[-1]["type"], "error")
        self.assertNotIn("private answer", str(self.messages()))
        self.pipe.log_turn.assert_not_called()

    async def test_ws_draft_acknowledgement_and_planner_flags_are_per_turn(self):
        app = self.server
        pipe = types.SimpleNamespace(next_turn_id=lambda: 1)
        ws = MagicMock(accept=AsyncMock(),send_json=AsyncMock(),headers={})
        turns, packets = [], []
        context = {"version":1, "pillar":"People", "topic":"Call my sister"}
        for flags in ({"dictation":True,"stream_listening":True,"guidance":context},
                      {"career_planning":True,"strategy_planning":True,"guidance":context},
                      {"career_planning":"true","strategy_planning":"true"},{}):
            packets.extend([{"text":json.dumps({"type":"start", **flags})},{"bytes":self.packet},
                            {"text":'{"type":"stop","speak":true}'}])
        packets.append({"type":"websocket.disconnect"})

        async def receive():
            await asyncio.sleep(0)
            return packets.pop(0)

        async def record(_ws, _pipe, conn):
            turns.append((conn.timing.dictation, conn.timing.career_planning, conn.timing.strategy_planning,
                          conn.timing.guidance_context))
            conn.timing = None

        ws.receive = receive
        with patch.object(app, "_ws_allowed", return_value=True), patch.object(app, "PIPELINE", pipe), \
                patch.object(app, "_start_soniox") as cloud, patch.object(app, "_run_turn", record), \
                patch.object(app, "_maybe_schedule_partial") as partial:
            await app.websocket_endpoint(ws)
        self.assertEqual(turns, [(True,False,False,None),
                                 (False,True,True,{"pillar":"People","topic":"Call my sister"}),
                                 (False,False,False,None),(False,False,False,None)])
        self.assertEqual(cloud.call_count, 3)
        self.assertEqual(partial.call_count, 3)
        ack = [c.args[0] for c in ws.send_json.await_args_list if c.args[0].get("dictation")]
        self.assertEqual(ack, [{"type":"status","dictation":True,"turn_id":1}])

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

    def test_discussion_uses_the_model_and_preserves_custom_voice_preferences(self):
        self.workspace()
        app = self.server
        for line in ("Good morning", "How are you?", "Who are you?", "Challenge me", "What am I missing?"):
            for spoken in (True, False):
                self.assertIsNone(app._quick_reply(line, voice=spoken), line)
        for line in ("Help me think through whether to launch in 90 days",
                     "I want to compare two 90-day growth plans", "Is the 90-day plan realistic?"):
            self.assertIsNone(app._strategy_opener(line), line)
        old = ("You are speaking aloud through a voice pipeline. Replies are converted to speech, "
               "so use plain conversational prose only: no markdown, no lists, no code blocks. "
               "Default to one to three short sentences unless asked for more detail. "
               "Speak numbers, dates, times and phone numbers as natural spoken words. "
               "Never speak secrets, API keys, or passwords aloud.")
        for default in (None, old, "Speak in one to three short plain sentences."):
            self.assertNotIn("one to three", app._voice_brief(default))
        custom = "I prefer one to three short sentences for my commute."
        self.assertIn(custom, app._voice_brief(custom))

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

    async def test_semantic_followup_is_a_single_turn_and_only_the_answer_is_spoken(self):
        app = self.server
        self.workspace()
        ask = "Make that about my role, not the business."
        self.pipe.transcribe = AsyncMock(return_value=ask)
        self.pipe._send_tts_sentence = AsyncMock()
        proposal = {"action":"goal","pillar":"Career","title":"Coach two new managers","explicit":True}
        self.timing.guidance_context = {"pillar":"Work","topic":"Delegate more"}
        line = "Let's focus on you."
        text = line + "\n<ms-next>" + json.dumps(proposal) + "</ms-next>"
        self.pipe.hermes.chat_stream_events.return_value = iter(
            [("text",c) for c in text] + [("final",json.dumps({"content":text}))])
        pin = {"provider":"test-host", "model":"voice"}
        self.pipe.cfg["hermes"].update(voice_brief=True,voice_model=pin["model"],voice_provider=pin["provider"])
        with patch.object(app, "_typing_pin", return_value=None), patch.object(app,"share_exchange") as history, \
                patch.object(app,"_voice_brief",return_value="Keep this brief."), \
                patch.object(app,"_assistant_name",return_value="River"):
            await app._run_turn(self.ws, self.pipe, self.conn)
        self.pipe.hermes.chat_stream_events.assert_called_once()
        _, question, _, extra = self.pipe.hermes.chat_stream_events.call_args.args
        self.assertEqual(question,ask)
        prompt = extra["instructions"]
        self.assertEqual(extra,{**pin, "require_model_lock":True, "instructions":prompt})
        self.assertIn("Delegate more",prompt)
        self.assertIn("Keep this brief.",prompt)
        self.assertIn("River",prompt)
        self.assertNotIn(ask,prompt)
        history.assert_called_once_with("voice","test-session",ask,line)
        self.pipe._send_tts_sentence.assert_awaited_once_with(self.ws,line,self.timing)
        events = self.messages()
        self.assertNotIn("ms-next", str(events))
        self.assertNotIn("Coach two", str(events[:-1]))
        self.assertEqual(events[-1]["guidance"],proposal)
        self.assertEqual(events[-1]["spoken_text"],line)
        self.assertEqual(events[-1]["timing"]["response_text"],line)
        self.assertNotIn("guidance",events[-1]["timing"])

    def test_voice_style_is_ephemeral_and_leaves_typed_prompts_unchanged(self):
        app = self.server
        typed = app._guide_instructions({"pillar": "Work"}, "You are River.")
        spoken = app._guide_instructions({"pillar": "Work"}, "You are River.", "Speak naturally.")
        self.assertIn(typed, spoken)
        self.assertIn("Speak naturally.", spoken)
        for prompt in (typed, spoken):
            self.assertIn("short answers as replies in context", prompt)
            self.assertNotIn("under 16 words", prompt)
            self.assertNotIn("yes/no question", prompt)
        for instruction in ("spoken immediately", "without reading buttons aloud", "more detail when requested",
                            "without asking twice", "without evidence"):
            self.assertIn(instruction, spoken)
            self.assertNotIn(instruction, typed)

    def test_paused_draft_passes_only_its_category(self):
        app = self.server
        context = app._guidance_context({"version": 1, "draftPillar": "Career", "draftText": "unshared"})
        self.assertEqual(context, {"draftPillar": "Career"})
        prompt = app._guide_instructions(context)
        self.assertIn("Resume draft", prompt)
        self.assertNotIn("unshared", prompt)
        for bad in ("run a tool", {"pillar":"Work"}, [], False):
            self.assertEqual(app._guidance_context({"version":1, "draftPillar":bad}), {})

    def test_guided_views_are_bounded_and_growth_matches_supported_pillars(self):
        app = self.server
        for view in ("open", "growth", "reflect", "time", "plan", "goal"):
            ctx = app._guidance_context({"version": 1, "view": view, "offer": view})
            self.assertEqual(ctx, {"view": view, "offer": view})
            self.assertEqual(app._guide_offer_reply(ctx, "Yes.", "monosapiens-main"), "Let’s take a look.")
        for bad in ("approve", "discuss", "clarify", "Growth", "delete", [], False, {}):
            self.assertEqual(app._guidance_context({"version": 1, "view": bad, "offer": bad}), {})
        supported = {"Identity", "Health", "Time", "Learning", "Career", "Finance"}
        for pillar in app._PILLARS:
            for action in ("open", "growth"):
                item = {"action": action, "pillar": pillar, "explicit": True}
                line = "Here is what to review.\n<ms-next>" + json.dumps(item) + "</ms-next>"
                expected = item if action == "open" or pillar in supported else None
                self.assertEqual(app._guided_reply(line, True), ("Here is what to review.", expected))
                self.assertEqual(app._guided_reply(line, False), ("Here is what to review.", None))
        self.assertEqual(app._guide_offer_reply({"view": "growth"}, "Yes.", "monosapiens-main"), "")

    async def test_stop_listening_is_local_only_for_guided_main(self):
        app = self.server
        self.workspace()
        self.pipe.stream_response_audio = AsyncMock()
        self.pipe._send_tts_sentence = AsyncMock()
        with patch.object(app, "share_exchange"):
            for text in ("Stop listening.", "PLEASE stop voice chat!", "End voice chat, please.",
                         "Please, turn off the microphone."):
                self.pipe.transcribe = AsyncMock(return_value=text)
                timing = app.TurnTiming(1, speak=True, guidance_context={},
                                        career_planning=True, strategy_planning=True)
                await app._run_turn(self.ws, self.pipe, app.ConnState(
                    timing=timing, conversation="monosapiens-main", audio_chunks=[self.packet]))
                self.assertEqual(timing.response_text, "Microphone off.")
                self.assertEqual(timing.llm_model, "quick-reply")
                self.assertIsNone(timing.guidance)
        self.pipe.stream_response_audio.assert_not_awaited()
        self.pipe.hermes.chat_stream_events.assert_not_called()
        for text in ("Don't stop listening.", "Should I stop listening?", "stop listening to podcasts"):
            self.assertEqual(app._guide_offer_reply({"offer":"plan"}, text, "monosapiens-main"), "")
        self.assertEqual(app._guide_offer_reply(None, "Stop listening.", "monosapiens-main"), "")
        self.assertEqual(app._guide_offer_reply({}, "Stop listening.", "notes"), "")

    async def test_only_main_live_voice_can_acknowledge_a_preview_locally(self):
        app = self.server
        self.workspace()
        self.pipe.stream_response_audio = AsyncMock()
        self.pipe._send_tts_sentence = AsyncMock()
        approved = [" yes ", "YES PLEASE.", "go ahead !", "show me", "Do that?"]
        declined = ["not now", "NO THANKS."]
        with patch.object(app,"share_exchange") as history:
            for name, text in zip(["open","reflect","time","goal","plan","open","goal"], approved + declined):
                self.ws.send_json.reset_mock()
                self.pipe.transcribe = AsyncMock(return_value=text)
                ctx = app._guidance_context({"version":1,"offer":name})
                self.assertEqual(ctx, {"offer":name})
                timing = app.TurnTiming(1, speak=True, guidance_context=ctx,
                                        career_planning=True, strategy_planning=True)
                conn = app.ConnState(timing=timing, conversation="monosapiens-main", audio_chunks=[self.packet])
                await app._run_turn(self.ws, self.pipe, conn)
                reply = "Let’s take a look." if text in approved else "We can leave it there."
                history.assert_called_with("voice", "", text, reply)
                self.pipe._send_tts_sentence.assert_awaited_with(self.ws,reply,timing)
                self.assertEqual(timing.llm_model,"quick-reply")
                self.assertEqual([m["type"] for m in self.messages()],
                                 ["agent_status","transcript","reply_delta","agent_status","done"])
                self.assertNotIn("guidance", self.messages()[-1])
            self.pipe.stream_response_audio.assert_not_awaited()
            self.pipe.hermes.chat_stream_events.assert_not_called()
            for name in ("save", "discuss", "clarify", "GOAL", None, [], True):
                self.assertEqual(app._guidance_context({"version":1,"offer":name}), {})
            for text, space, context in (
                    ("yes","monosapiens-main",None), ("yes","monosapiens-main",{}),
                    ("yes","notes",ctx), ("yes, save it","monosapiens-main",ctx),
                    ("yes please but later","monosapiens-main",ctx), ("no","monosapiens-main",ctx)):
                self.assertEqual(app._guide_offer_reply(context, text, space), "")
            self.pipe.transcribe = AsyncMock(return_value="yes")
            timed = app.TurnTiming(2, speak=False, guidance_context=ctx, tour_step=1)
            with patch.object(app,"_quick_reply",return_value=None):
                await app._run_turn(self.ws, self.pipe, app.ConnState(
                    timing=timed, conversation="monosapiens-main", audio_chunks=[self.packet]))
            self.pipe.stream_response_audio.assert_awaited_once()

    async def test_guidance_interruption_malformed_and_metadata_only(self):
        app = self.server
        self.pipe._send_tts_sentence = AsyncMock()
        context = {"pillar":"People"}
        tag = '<ms-next>{"action":"open","pillar":"People","explicit":true}</ms-next>'
        for text, interrupted, expected in (
            ("One idea.\n"+tag, True, "One idea."),
            ("One idea.\n"+tag[:-4], False, "One idea."), (tag,False,"")
        ):
            async def answer(*args):
                yield "final",json.dumps({"content":text,"interrupted":interrupted})
            self.pipe._async_llm_events = answer
            timing = app.TurnTiming(1,speak=True,llm_provider="hermes",guidance_context=context)
            await self.pipe.stream_response_audio(self.ws,"Tell me more",timing,self.conn)
            self.assertIsNone(timing.guidance)
            self.assertEqual(timing.response_text,expected)
        self.assertNotIn("ms-next",str(self.messages()))
        self.assertEqual(self.conn.spoken_sentences,["One idea."])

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

    def test_only_guided_main_with_matching_model_shares_the_typed_session(self):
        main, voice = "monosapiens-main", "monosapiens-voice"
        typed = {"provider":"test-host", "model":"typed-model"}
        alt = {"provider":"second-host", "model":"typed-model"}
        for source, space, requested, follow, guidance, target, pin in (
            (main, voice, typed, False, {}, main, typed),
            (main, voice, {}, False, {"pillar":"Time"}, main, typed),
            (main, voice, alt, True, {}, main, typed),
            (main, voice, alt, False, {}, voice, alt),
            (main, None, alt, False, {}, voice, alt),
            (main, voice, typed, True, None, voice, typed),
            (main, "my-voice-space", typed, False, None, "my-voice-space", typed),
            (main, "my-voice-space", typed, True, {}, "my-voice-space", typed),
            ("notes", None, typed, True, {}, "notes", typed),
        ):
            with self.subTest(source=source, space=space, follow=follow, guidance=guidance, pin=pin):
                self.pipe.cfg["hermes"].update(voice_conversation=space,
                    voice_model=requested.get("model"),voice_provider=requested.get("provider"))
                timing = self.server.TurnTiming(1, follow_chat=follow, guidance_context=guidance)
                self.pipe.hermes.chat_stream_events.return_value = iter([("text", "A follow-up.")])
                with patch.object(self.server,"_typing_pin",return_value=typed):
                    list(self.pipe.stream_llm_events_sync("Can we change that?", timing, source))
                self.pipe.hermes.get_session_id.assert_called_with(target, pin=pin)

    def test_guided_main_shares_hermes_defaults_but_not_an_explicit_voice_pin(self):
        main, voice = "monosapiens-main", "monosapiens-voice"
        for follow in (False, True):
            for requested in (None, "voice-model"):
                with self.subTest(follow=follow, requested=requested):
                    self.pipe.cfg["hermes"].update(voice_conversation=voice,
                        voice_model=requested, voice_provider=None)
                    timing = self.server.TurnTiming(1, follow_chat=follow, guidance_context={})
                    self.pipe.hermes.chat_stream_events.return_value = iter([("text", "A follow-up.")])
                    with patch.object(self.server, "_typing_pin", return_value=None):
                        list(self.pipe.stream_llm_events_sync("Can we change that?", timing, main))
                    self.pipe.hermes.get_session_id.assert_called_with(
                        voice if requested else main, pin={"model":requested} if requested else None)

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
