"""Windows speech adapters for Monosapiens' original voice pipeline.

Only the recorder and speech output use Windows implementations. Session
creation, SSE, approvals, transcript sharing and socket events stay upstream.
"""
from __future__ import annotations

import asyncio
import base64
import subprocess
import sys
import time
import types

from fastapi import Request
import numpy as np

import win_speech


class WindowsRecorder:
    """RealtimeSTT's push-to-talk interface, using the installed Whisper.cpp."""
    def __init__(self, *, sample_rate, use_microphone, **kwargs):
        if sample_rate != win_speech.RATE or use_microphone:
            raise ValueError("Use browser audio, 16 kHz mono.")
        if not all(p.is_file() for p in (win_speech.CLI, win_speech.MODEL, win_speech.VAD)):
            raise RuntimeError("Local speech installation missing.")

    def feed_audio(self, samples, original_sample_rate):
        # The caller passes the complete buffer again for final transcription.
        if original_sample_rate != win_speech.RATE:
            raise ValueError("Unsupported audio format.")

    def perform_final_transcription(self, samples, *args):
        pcm = np.clip(samples * 32768.0, -32768, 32767).astype("<i2").tobytes()
        return win_speech.transcribe(pcm)

    def clear_audio_queue(self):
        # No streaming queue is retained.
        pass


def prepare():
    recorder = types.ModuleType("RealtimeSTT")
    recorder.AudioToTextRecorder = WindowsRecorder
    sys.modules["RealtimeSTT"] = recorder


def install(server):
    class WindowsPipeline(server.VoicePipelineServer):
        async def _send_tts_sentence(self, ws, sentence, timing):
            """Use the sanitized sentence already processed by the upstream pipeline."""
            if not sentence or getattr(timing, "tts_failed", False):
                return
            try:
                await self._speak_sentence(ws, sentence, timing)
            except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
                timing.tts_failed = True
                timing.errors.append("Windows speech unavailable.")
                await ws.send_json({"type": "agent_status", "state": "thinking",
                                    "note": "Spoken reply unavailable. Showing text."})

        def tts_chunks_sync(self, text, timing):
            timing.tts_model, timing.voice_id = "Windows local", "Monosapiens"
            timing.tts_request_start_monotonic = timing.tts_request_start_monotonic or time.perf_counter()
            audio = win_speech.synthesize(text[:1800])
            server.record_usage(tts_chars=min(len(text), 1800))
            timing.first_tts_audio_byte_monotonic = timing.first_tts_audio_byte_monotonic or time.perf_counter()
            for i in range(0, len(audio), 8192):
                yield audio[i:i + 8192]

        def log_turn(self, timing):
            # The shared thread is the canonical history. Avoid a second
            # transcript in the terminal, logs or launcher's stdout.
            print("Voice turn completed." if not timing.errors else "Voice turn has warnings.", flush=True)

    server.VoicePipelineServer = WindowsPipeline
    server.PIPELINE = WindowsPipeline(server.CFG)

    # Use the same PC voice for a short daily greeting, without issuing a
    # chat turn, recording a microphone or persisting a transcript.
    narrating = asyncio.Lock()

    @server.app.post("/api/native/narrate")
    async def narrate(request: Request):
        fail = server.pages_api.fail
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            return fail(415, "Expected a short greeting.")
        if int(request.headers.get("content-length", "0")) > 2048:
            return fail(413, "Greeting too long.")
        try:
            prompt = await request.json()
        except ValueError:
            return fail(400, "Invalid greeting.")
        if (not isinstance(prompt, dict) or set(prompt) != {"text"} or
                not isinstance(prompt["text"], str) or not 1 <= len(prompt["text"].strip()) <= 180 or
                not prompt["text"].isprintable()):
            return fail(422, "Use a single short sentence.")
        if narrating.locked():
            return fail(429, "The voice is busy.")
        try:
            async with narrating:
                pcm = await asyncio.to_thread(win_speech.synthesize_neural, prompt["text"])
            return {"ok": True, "rate": 16000, "sound": base64.b64encode(pcm).decode("ascii")}
        except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
            return fail(503, "Spoken greeting unavailable.")

    @server.app.post("/api/trial/transcribe")
    async def transcribe(request: Request):
        """Transcribe the meeting excerpt in RAM without starting a Hermes turn."""
        fail = server.pages_api.fail
        if request.headers.get("content-type") != "application/octet-stream":
            return fail(415, "Expected 16 kHz mono PCM16.")
        buf = bytearray()
        async for part in request.stream():
            if len(buf) + len(part) > 60 * 32000:
                return fail(413, "Limit each clip to 60 seconds.")
            buf.extend(part)
        if not buf or len(buf) % 2:
            return fail(400, "Invalid audio segment.")
        try:
            text = await server.PIPELINE.transcribe(bytes(buf))
            return {"ok": True, "text": text}
        except Exception:
            return fail(422, "Could not transcribe that clip.")
