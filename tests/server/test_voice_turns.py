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
