"""Windows speech adapters for Monosapiens' original voice pipeline.

Only the recorder and speech output use Windows implementations. Session
creation, SSE, approvals, transcript sharing and socket events stay upstream.
"""
from __future__ import annotations

import asyncio
import base64
import re
import subprocess
import sys
import threading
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


# This offline engine produces a whole utterance before yielding any audio.
# Prepare short, public lines in RAM. No recording, network or personal text.
_PLAN_INTRO = "I’ll break the next ninety days into three stages."
_plan_audio = b""


_FOLLOW_UP = "I’ll check the follow-up details."
_TASKS = "Let me check your open tasks."
_cues = {}
# Exact model-generated sentences only. This cache never selects content,
# calls tools or stores user text. It is separate from speculative cues.
_answer_audio = {}
_TASK_SAVED = "Task saved."


def _cached_answer(phrase):
    if phrase == _TASK_SAVED:
        return _answer_audio.get(phrase)
    return None


def _voice_cue(text):
    """Acknowledge a narrow intent. Never announce a result before a tool returns."""
    text = " ".join(str(text or "").casefold().replace("’", "'").split()).strip(" .!?")
    if re.fullmatch(r"(?:what (?:open )?tasks do i have|(?:show|list|read)(?: me)? my (?:open |pending )?tasks)",text):
        return _TASKS
    if (re.search(r"\b(?:please (?:set (?:up )?a )?|remind me to |can you )follow[ -]up\b",text)
            and not re.search(r"\b(?:don't|not|never|avoid|cancel|no|stop|if|unless|instead|said|example|forget)\b",text)):
        return _FOLLOW_UP


async def _send_cue(ws, timing, prefs):
    # The awaited answer still goes through Hermes. Keep this cue out of the
    # transcript, usage and first-answer metrics. Never use device TTS twice.
    if (not prefs.get("stream") or not prefs.get("enabled") or getattr(timing,"speak",True) is False
            or getattr(timing,"output",None)=="device" or getattr(timing,"interrupted",False)):
        return
    line = _voice_cue(timing.transcript)
    audio = _cues.get(line)
    if audio:
        await ws.send_json({"type":"agent_status","state":"thinking","note":line,"cue_bytes":len(audio)})
        for offset in range(0,len(audio),8192):
            if getattr(timing,"interrupted",False):
                return
            await ws.send_bytes(audio[offset:offset+8192])


def _warm_plan_voice():
    global _plan_audio
    try:
        _plan_audio = win_speech.synthesize_neural(_PLAN_INTRO)
        _answer_audio[_TASK_SAVED] = win_speech.synthesize_neural(_TASK_SAVED)
        for line in (_FOLLOW_UP, _TASKS):
            _cues[line] = win_speech.synthesize_neural(line)
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
        pass  # A cold or unavailable worker still has the normal speech path.


def prepare():
    recorder = types.ModuleType("RealtimeSTT")
    recorder.AudioToTextRecorder = WindowsRecorder
    sys.modules["RealtimeSTT"] = recorder
    threading.Thread(target=_warm_plan_voice, name="plan-voice", daemon=True).start()


_PLAN_OUTCOME = "What would you like to be different in 90 days?"


def _strategy_opener(text: str, guidance: dict | None = None) -> str | None:
    """Opted-in spoken drafts only. Keep in sync with the cockpit's strategyIntent."""
    if not text or len(text) > 350 or not text.isprintable() or re.search(r"[<>]", text):
        return None
    line = " ".join(text.lower().replace("’", "'").split()).rstrip(".!?")
    horizon = r"\b(?:(?:90|ninety)[ -]days?|(?:3|three)[ -]months?)\b"
    if not re.search(horizon, line) or re.search(
        r"\b(?:cancel|stop|delete|forget|erase|remove|discard|undo|private|journal|diary|never|no|not|"
        r"don'?t|won'?t|can'?t|shouldn'?t|wouldn'?t|didn'?t|last|past|previous|avoid|instead|"
        r"open|review|revisit|show|remind|email|send|publish|book|schedule|save|file|record)\b", line
    ):
        return None
    request = re.sub(r"^(?:(?:hey|hello|hi|ok(?:ay)?|so|monosapiens?|please)[ ,.!]+)+", "", line)
    request = re.sub(r"^(?:can|could|would|will) you (?:please )?", "", request)
    request = re.sub(r"^(?:in|over|for) (?:the )?(?:next )?" + horizon + r"[, ]+", "", request)
    # Requests to discuss a plan stay in the current conversation.
    if re.search(r"\b(?:what if|whether|pros and cons|thinking (?:aloud|out loud)|"
                 r"talk (?:about|through)|think (?:about|through)|weigh up|challenge|critique|"
                 r"understand|explain|compare|brainstorm|is (?:it|this|that) realistic)\b", request):
        return None
    if not re.match(r"^(?:help me|i want|i need|my goal|plan|give me|make|build|create|prepare|draft|"
                    r"turn (?:that|this|it|my goal|my priority|the goal) into|"
                    r"design|grow|increase|reduce|improve|reach|launch|let's plan)\b", request):
        return None
    if not re.search(r"\b(?:plan|roadmap|strategy|goal|grow|increase|build|reach|improve|achieve|"
                     r"go from|raise|reduce|launch)\b", request):
        return None
    # Don't announce a draft for a reference that has no active goal. The
    # planner only sends the request when the cockpit can resolve this topic.
    words = re.sub(r"[-.,!?]", " ", request).split()
    general = ("please can could would will you i want need help me give make build draft create prepare "
               "design plan my a the for next over 90 ninety days day three 3 month months roadmap strategy "
               "turn that this it into same goal priority").split()
    linked = (guidance or {}).get("topic") and re.search(
        r"\b(?:that|it|this|the same|my goal|my priority|the goal)\b", request)
    if not linked and all(word in general for word in words):
        return _PLAN_OUTCOME
    if re.search(r"\bcash[ -]?flow\b", line):
        # Do arithmetic only for an explicit pair in the same monthly units.
        amount = r"((?:s?\$)?)(\d{1,3}(?:,\d{3})+|\d{1,10})(k| thousand)?( dollars)?"
        pair = re.search(r"\bfrom " + amount + " to " + amount + r"(?![\w%]|[.,]\d)", line)
        if (pair and len(re.findall(r"\bfrom\b", line)) == 1
                and re.search(r"\b(?:monthly|per month|a month|each month)\b", line)
                and not re.search(r"\b(?:or|either|per week|weekly|annual\w*|year\w*|quarter\w*|in total|"
                                  r"cumulative|usd|sgd|eur|myr|gbp|million|billion|percent)\b|[/%]", line)):
            a, start, k1, unit1, b, target, k2, unit2 = pair.groups()
            base = int(start.replace(",", "")) * (1000 if k1 else 1)
            goal = int(target.replace(",", "")) * (1000 if k2 else 1)
            if a == b and unit1 == unit2 and (a or unit1) and goal > base > 0:
                return f"That’s a monthly gap of {goal - base:,} dollars. Let’s check when the cash actually arrives."
        return "Let’s start with the cash you actually keep after expenses and when it reaches you."
    if re.search(r"\b(?:learn|learning|study|practise|practice|skills?)\b", line):
        return "Let’s pick something you can demonstrate in week one, then build on it."
    if re.search(r"\b(?:health|fitness|exercise|running|sleep|workout)\b", line):
        return "Let’s start with a routine that still fits on your busiest day."
    return "Let’s work back from day ninety and pick one step you can test this week."


def _speech_phrases(text: str):
    """Start playing at a natural pause while Kokoro renders the remainder."""
    # Keep names, amounts, dates and units together. Split once, so a long
    # reply does not build up a sequence of unnatural starts and stops.
    if len(text) > 64:
        for boundary in re.finditer(r"(?<=[,;:])\s+|\s+(?=(?:and|or|but|so|while|because|before|without|instead of|unless|rather than|even if)\s)", text, re.I):
            if 26 <= boundary.start() <= min(86, len(text) - 18):
                yield text[:boundary.start()]
                text = text[boundary.end():]
                break
    yield text


def install(server):
    class WindowsPipeline(server.VoicePipelineServer):
        async def stream_response_audio(self, ws, transcript, timing, conn):
            # Only the final transcript can claim a guided turn. Keep the
            # normal server responsible for done, sharing and cleanup.
            prefs = getattr(ws, "scope", {}).get("monosapien.strategy", {})
            opener = (_strategy_opener(timing.transcript, getattr(timing, "guidance_context", None))
                      if prefs.get("enabled") and "stream" in prefs else None)
            if not opener:
                await _send_cue(ws, timing, prefs)
                return await super().stream_response_audio(ws, transcript, timing, conn)
            # Play the first sentence immediately and render the user's
            # specific follow-up concurrently with its playback.
            intro = _plan_audio if prefs["stream"] and opener != _PLAN_OUTCOME else b""
            if intro and opener.startswith("That’s a monthly gap"):
                opener = opener.split(". ", 1)[0] + "."
            timing.response_text = (_PLAN_INTRO + " " if intro else "") + opener
            timing.llm_provider, timing.llm_model = "local", "quick-reply"
            timing.first_sentence_monotonic = time.perf_counter()
            await ws.send_json({"type": "strategy_plan"})
            clean = self._clean_for_tts(opener)
            await ws.send_json({"type": "reply_delta", "text": timing.response_text})
            if prefs["stream"]:
                await ws.send_json({"type": "agent_status", "state": "speaking"})
                if intro:
                    timing.tts_request_start_monotonic = time.perf_counter()
                    timing.first_tts_audio_byte_monotonic = timing.tts_request_start_monotonic
                    conn.spoken_sentences.append(_PLAN_INTRO)
                    for offset in range(0, len(intro), 8192):
                        await ws.send_bytes(intro[offset:offset + 8192])
                conn.spoken_sentences.append(clean)
                await self._send_tts_sentence(ws, clean, timing)

        async def _send_tts_sentence(self, ws, sentence, timing):
            """Use the sanitized sentence already processed by the upstream pipeline."""
            if (not sentence or getattr(timing, "tts_failed", False) or getattr(timing, "speak", True) is False
                    or getattr(timing, "output", None) == "device" or getattr(timing, "interrupted", False)):
                return
            try:
                # The older Windows host has no per-turn speak field and
                # publishes no Hermes text until playback finishes. Newer
                # hosts already stream these captions in their base class.
                if (not hasattr(timing, "speak") and getattr(timing, "llm_provider", "") == "hermes"
                        and getattr(timing, "guidance_context", None) is not None):
                    await ws.send_json({"type": "reply_delta", "text": sentence})
                await self._speak_sentence(ws, getattr(self, "_spoken_dates", str)(sentence), timing)
            except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
                timing.tts_failed = True
                timing.errors.append("Windows speech unavailable.")
                await ws.send_json({"type": "agent_status", "state": "thinking",
                                    "note": "Spoken reply unavailable. Showing text."})

        def tts_chunks_sync(self, text, timing):
            timing.tts_model, timing.voice_id = "Windows local", "Monosapiens"
            timing.tts_request_start_monotonic = timing.tts_request_start_monotonic or time.perf_counter()
            for phrase in _speech_phrases(text[:1800]):
                if getattr(timing, "interrupted", False):
                    break
                audio = _cached_answer(phrase) or win_speech.synthesize(phrase)
                server.record_usage(tts_chars=len(phrase))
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
