"""Generate a candidate from a reviewed Windows server revision. Never install it.

Usage: python upgrade-guidance.py LEGACY_SERVER GIT_SERVER NEW_OUTPUT
Accept the original Windows source or its pinned guided upgrade. The Windows
voice adapter and the original authentication and approvals stay in place.
"""
import argparse
import hashlib
from pathlib import Path

LEGACY = "b854abbef015900ca8e623bf124c65caa454c6af3646136753c313ff435e1eb5"
GUIDED = "74c16c6a0be354d608bc9aef0453430ad802f868aad2343af882053d20e03eda"
# Review any changes to the shared helpers and Hermes selection logic
# before using a newer version in the legacy runtime.
HELPERS = "0b16b3c9dc7c53cbef80083464420a143352cb93933f633d903e7e7ee219865b"
SESSION = "44f2d338b70391ad3c514e3877e5da72d7d0b1d82a708cc55247f4f7df2c2cfd"


def generate(legacy: bytes, modern: str) -> bytes:
    revision = hashlib.sha256(legacy).hexdigest()
    if revision not in (LEGACY, GUIDED):
        raise ValueError("Unrecognized Windows server. No changes made.")
    src = legacy.decode("utf-8")
    modern = modern.replace("\r\n", "\n")
    begin = "# BEGIN Monosapiens guided conversation"
    end = "# END Monosapiens guided conversation"
    if modern.count(begin) != 1 or modern.count(end) != 1:
        raise ValueError("Expected a single guidance block.")
    start = modern.rindex("_PILLARS = (", 0, modern.index(begin))
    helpers = modern[start:modern.index(end) + len(end)]
    if hashlib.sha256(helpers.encode()).hexdigest() != HELPERS:
        raise ValueError("Review the changed guidance helpers before generating a server.")
    start = modern.index("                # Only the opted-in main cockpit")
    session = modern[start:modern.index("                first = next(gen)", start)]
    if hashlib.sha256(session.encode()).hexdigest() != SESSION:
        raise ValueError("Review the changed session logic before generating a server.")

    if revision == GUIDED:
        # The installed adapter already has the reviewed session and transport
        # patches below. Replace only its previously pinned helper block.
        start = src.rindex("_PILLARS = (", 0, src.index(begin))
        src = src[:start] + helpers + src[src.index(end) + len(end):]
        compile(src, "<candidate>", "exec")
        return src.encode("utf-8")

    def patch(old, new):
        nonlocal src
        if src.count(old) != 1:
            raise ValueError("Unexpected legacy source at " + old.splitlines()[0])
        src = src.replace(old, new)

    patch("def load_env() -> None:", helpers + "\n\n\ndef load_env() -> None:")
    # The desktop HTTP bridge returns a single JSON object. Keep history
    # keyed to the original input, including when a stale session is retried.
    patch('    used: dict = {"sid": ""}', '''    used: dict = {"sid": ""}
    context = _guidance_context(body.get("guidance")) if not text.startswith("/") else None''')
    patch('            for kind, value in HERMES.chat_stream_events(sid, text, timeout):',
          '''            extra = {"instructions": _guide_instructions(context)} if context is not None else None
            for kind, value in HERMES.chat_stream_events(sid, text, timeout, extra):''')
    patch('''                    if info.get("content"):
                        parts = [info["content"]]
            return parts''', '''                    if info.get("interrupted"):
                        used["interrupted"] = True
                    if info.get("content"):
                        parts = [info["content"]]
            return parts''')
    patch('        out["text"] = "".join(parts).strip()',
          '''        out["text"], guidance = _guided_reply("".join(parts), context is not None and not used.get("interrupted"))
        if guidance:
            out["guidance"] = guidance''')
    patch('        return JSONResponse({"error": str(exc)}, status_code=502)',
          '''        message = "Chat unavailable." if context is not None or _GUIDE_TAG.search(str(exc)) else str(exc)
        return JSONResponse({"error": message}, status_code=502)''')

    # Keep guidance state per turn and out of TurnTiming.summary(). The
    # native strategy opener bypasses Hermes and therefore emits no proposal.
    patch('    response_text: str = ""', '''    response_text: str = ""
    guidance_context: dict | None = None
    guidance: dict | None = None
    follow_chat: bool = False
    preview_speech: bool = True''')
    patch('                    conn.timing = TurnTiming(turn_id=pipeline.next_turn_id())',
          '''                    conn.timing = TurnTiming(turn_id=pipeline.next_turn_id())
                    conn.timing.follow_chat = event.get("follow_chat") is True
                    if not event.get("dictation") and not event.get("tour_step"):
                        conn.timing.guidance_context = _guidance_context(event.get("guidance"))''')
    patch('                    conn.timing.end_of_speech_monotonic = time.perf_counter()',
          '''                    conn.timing.end_of_speech_monotonic = time.perf_counter()
                    conn.timing.preview_speech = event.get("speak") is not False and event.get("output") != "device"''')
    # A user interruption belongs to the transport. Keep the next raw
    # utterance intact rather than storing a prefixed note as user input.
    patch('            await pipeline.stream_response_audio(ws, transcript_sent, timing, conn)',
          '''            if transcript.startswith("/"):
                timing.guidance_context = None
            if timing.guidance_context is not None:
                transcript_sent = transcript
            # Stopping the microphone is always independent of pending approvals.
            # Acknowledging a preview can never submit or approve a change.
            quick = _guide_offer_reply(timing.guidance_context, transcript, conn.conversation)
            if quick == "Microphone off." or (quick and not getattr(conn, "pending_approval", None)
                                                and not CHAT_APPROVALS.pending()):
                timing.response_text = quick
                timing.llm_provider, timing.llm_model = "local", "quick-reply"
                timing.first_sentence_monotonic = time.perf_counter()
                clean = pipeline._clean_for_tts(quick)
                await ws.send_json({"type": "reply_delta", "text": clean})
                if timing.preview_speech:
                    await ws.send_json({"type": "agent_status", "state": "speaking"})
                    conn.spoken_sentences.append(clean)
                    await pipeline._send_tts_sentence(ws, clean, timing)
            else:
                await pipeline.stream_response_audio(ws, transcript_sent, timing, conn)''')
    patch('''                # Voice gets its own Hermes conversation: Hermes locks a conversation to the
                # model of its first turn, and voice runs on a faster model than typed chat.
                conversation = h.get("voice_conversation") or conversation
                session_id = self.hermes.get_session_id(conversation, pin=_voice_pin(h))
                timing.hermes_session = session_id
                gen = self._hermes_turn(session_id, transcript, timing, h, conversation)
''', session)
    patch('''        self, session_id: str, transcript: str, timing: TurnTiming, h: dict, conversation: str,
    ) -> Iterator[tuple[str, str]]:
        timing.llm_provider = "hermes"
        timing.llm_model = h.get("voice_model") or "hermes-agent"
        timeout = float(h.get("timeout", 240))
        pin = _voice_pin(h)
        extra = {**pin, "require_model_lock": True} if pin else None
        if h.get("voice_brief", True):''',
          '''        self, session_id: str, transcript: str, timing: TurnTiming, h: dict, conversation: str,
        pin: dict | None,
    ) -> Iterator[tuple[str, str]]:
        timing.llm_provider = "hermes"
        timing.llm_model = (pin or {}).get("model") or "hermes-agent"
        timeout = float(h.get("timeout", 240))
        extra = {**pin, "require_model_lock": True} if pin else None
        if timing.guidance_context is not None:
            brief = _voice_brief(h.get("instructions")) if h.get("voice_brief", True) else ""
            extra = {**(extra or {}), "instructions": _guide_instructions(timing.guidance_context, voice=brief)}
        elif h.get("voice_brief", True):''')
    patch('                session_id = self.hermes.get_session_id(conversation, force_new=True, pin=pin)',
          '''                session_id = self.hermes.get_session_id(conversation, force_new=True, pin=pin)
                timing.hermes_session = session_id''')
    patch('                print(f"Hermes unavailable ({type(exc).__name__}: {exc}); fallback={fb}", flush=True)\n'
          '                timing.errors.append(f"hermes_fallback: {exc}")',
          '''                message = "Voice unavailable." if timing.guidance_context is not None or _GUIDE_TAG.search(str(exc)) else str(exc)
                print(f"Hermes unavailable ({type(exc).__name__}: {message}); fallback={fb}", flush=True)
                timing.errors.append(f"hermes_fallback: {message}")''')
    patch('                    timing.interrupted = info.get("interrupted", False)',
          '''                    timing.interrupted = timing.interrupted or bool(info.get("interrupted"))
                    content = info.get("content")
                    if isinstance(content, str) and content:
                        if not full_response:
                            pending = content
                        full_response = [content]''')
    # Hold the tail as soon as a tag can begin, even if its JSON strings
    # contain punctuation or the transport splits it across several tokens.
    patch('                pending += value\n                sentences, pending = self._extract_complete_sentences(pending)',
          '''                pending += value
                if any(m in pending for m in ("<", "&", "\x60", "-----BEGIN", "[", "{")):
                    continue
                sentences, pending = self._extract_complete_sentences(pending)''')
    patch('            tail = self._clean_for_tts(pending.strip())',
          '''            tail = "" if timing.interrupted else self._clean_for_tts(_reply_text(pending))''')
    patch('        timing.response_text = "".join(full_response).strip()',
          '''        timing.response_text, timing.guidance = _guided_reply(
            "".join(full_response),
            timing.guidance_context is not None and not timing.interrupted and timing.llm_provider == "hermes",
        )''')
    patch('            await ws.send_json({"type": "done", "turn_id": timing.turn_id, "timing": timing.summary()})',
          '''            done = {"type": "done", "turn_id": timing.turn_id, "timing": timing.summary()}
            if timing.guidance and not timing.interrupted:
                done["guidance"] = timing.guidance
            await ws.send_json(done)''')
    patch('        timing.errors.append(f"{type(exc).__name__}: {exc}")\n'
          '        try:\n            await ws.send_json({"type": "error", "message": str(exc)})',
          '''        message = "Voice unavailable." if timing.guidance_context is not None or _GUIDE_TAG.search(str(exc)) else str(exc)
        timing.errors.append(f"{type(exc).__name__}: {message}")
        try:
            await ws.send_json({"type": "error", "message": message})''')
    compile(src, "<candidate>", "exec")
    return src.encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("legacy", "git_server", "output"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    try:
        result = generate(args.legacy.read_bytes(), args.git_server.read_text("utf-8"))
        with args.output.open("xb") as out:
            out.write(result)
    except (OSError, ValueError, SyntaxError) as exc:
        parser.error(str(exc))
    print(hashlib.sha256(result).hexdigest(), args.output)


if __name__ == "__main__":
    main()
