"""Run against either pinned Windows server. No running app needed."""
import ast
import asyncio
import json
import re
import runpy
import sys
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
generate = runpy.run_path(str(HERE / "upgrade-guidance.py"))["generate"]
context = {"version": 1, "pillar": "Learning", "topic": "Negotiation", "signals": ["Private <tag>", "A review is due."]}
action = {"action": "time", "pillar": "Learning", "title": "Practise negotiation tomorrow", "why": "Keep it short.", "explicit": True}
phrase = "How about a short session?"
tag = "<ms-next>" + json.dumps(action) + "</ms-next>"
answer = phrase + "\n" + tag


class Model:
    def __init__(self):
        self.questions = []
        self.options = []
        self.sessions = []
        self.stale = False
        self.events = []

    def get_session_id(self, name, pin, force_new=False):
        self.sessions.append((name, pin, force_new))
        return name + ("-recovered" if force_new else "")

    def chat_stream_events(self, sid, text, timeout, extra=None):
        self.questions.append(text)
        self.options.append(extra or {})
        if self.stale:
            self.stale = False
            raise RuntimeError("404")
        yield from self.events


def sandbox(candidate):
    # Load only the generated endpoint definitions. Never import the installed
    # server, its startup hooks, .env, auth, recorder, ASGI app or real model.
    server = sys.modules["guide_fixture"] = ModuleType("guide_fixture")
    server.__dict__.update(asyncio=asyncio, json=json, re=re, threading=threading, Path=Path, time=time,
                           dataclass=dataclass, field=field, print=lambda *a, **kw: None)
    nodes = []
    for node in ast.parse(candidate).body:
        if isinstance(node, ast.ImportFrom) and node.module == "__future__":
            nodes.append(node)
        if isinstance(node, ast.Assign) and getattr(node.targets[0], "id", "") in {
                "SENTENCE_RE", "THINK_RE", "CODEBLOCK_RE", "SECRET_RES", "_PILLARS", "_GUIDE_TAG",
                "_GROWTH_PILLARS", "_GUIDE_VIEWS", "_GUIDE_RULES", "_GUIDE_ACTIONS"}:
            nodes.append(node)
        if getattr(node, "name", "") in {
                "_guide_label", "_guidance_context", "_guide_instructions", "_guide_offer_reply", "_reply_text",
                "_unique_fields", "_voice_pin",
                "_guided_reply", "VoicePipelineServer", "TurnTiming", "ConnState", "_cancel_active_turn",
                "_run_turn", "hud_chat", "websocket_endpoint"}:
            if isinstance(node, ast.AsyncFunctionDef):
                node.decorator_list.clear()
            nodes.append(node)
    exec(compile(ast.Module(body=nodes, type_ignores=[]), "<test-server>", "exec"), server.__dict__)
    server.HERMES = Model()
    server.CFG = {"hermes": {"fallback_provider": "", "conversation": "monosapiens-main",
                             "voice_conversation": "monosapiens-voice"},
                  "stt": {"model": "stub"}, "llm": {"provider": "hermes"}}
    server.JSONResponse = lambda data, **kw: data
    server._typing_pin = lambda: None
    server._voice_brief = lambda extra: "Speak briefly."
    server.WS_CLIENTS = set()
    server.approvals = []
    server.CHAT_APPROVALS = SimpleNamespace(pending=lambda: server.approvals)
    server.PROFILE_CONFIG = "fixture"
    server._ws_allowed = lambda ws: True
    server._start_soniox = lambda ws, conn: None
    server.get_pipeline = lambda: server.PIPELINE
    server.history = []
    server.share_exchange = lambda via, sid, user, reply: server.history.append((via, user, reply))
    server.app = SimpleNamespace(post=lambda path: lambda fn: fn)

    async def speak(self, ws, sentence, timing):
        ws.audio.append(sentence)

    async def transcribe(self, audio, timing):
        return server.heard

    def init(self, cfg):
        self.cfg, self.hermes = cfg, server.HERMES

    pipeline = server.VoicePipelineServer
    pipeline.__init__ = init
    pipeline.next_turn_id = lambda self: 7
    pipeline._speak_sentence = speak
    pipeline.transcribe = transcribe
    with patch.dict(sys.modules, fastapi=SimpleNamespace(Request=object), numpy=SimpleNamespace(),
                    win_speech=SimpleNamespace()):
        runpy.run_path(str(HERE / "native_voice.py"))["install"](server)
    return server


class Socket:
    headers = {}

    def __init__(self, guidance, strategy, options):
        stop = options.pop("stop_options", {})
        self.packets = iter([{"type": "start", "guidance": guidance, **options}, {"type": "stop", **stop}])
        self.scope = {"monosapien.strategy": {"enabled": strategy, "stream": True}}
        self.audio, self.sent, self.done = [], [], asyncio.Event()

    async def accept(self):
        pass

    async def receive(self):
        packet = next(self.packets, None)
        if packet:
            return {"text": json.dumps(packet)}
        await self.done.wait()
        return {"type": "websocket.disconnect"}

    async def send_json(self, packet):
        self.sent.append(packet)
        if packet["type"] in ("done", "error"):
            self.done.set()


async def exercise(server):
    model = server.HERMES
    text = "Can we do that tomorrow instead?"

    async def chat(guidance, message=text):
        async def body():
            return {"input": message, "guidance": guidance}
        return await server.hud_chat(SimpleNamespace(json=body))

    async def voice(guidance=context, message=text, strategy=False, **options):
        server.heard = message
        ws = Socket(guidance, strategy, options)
        await asyncio.wait_for(server.websocket_endpoint(ws), 3)
        assert ws.sent[-1]["type"] == "done", ws.sent
        assert "ms-next" not in json.dumps(ws.sent + ws.audio)
        assert "Keep it short" not in str(ws.audio)
        return ws.sent[-1], ws.audio

    # Split the opening tag and its JSON across individual SSE events.
    model.events = [("text", ch) for ch in answer]
    response = await chat(context)
    assert response["text"] == phrase and response["guidance"] == action
    done, audio = await voice()
    assert done["guidance"] == action and audio == [phrase]
    assert done["timing"]["response_text"] == phrase
    assert server.history == [("hud", text, phrase), ("voice", text, phrase)]
    assert model.questions == [text, text]
    assert model.sessions == [("monosapiens-main", None, False)] * 2
    for extra in model.options:
        instructions = extra["instructions"]
        assert "Negotiation" in instructions and "review is due" in instructions and "Private" not in instructions
    assert "Speak briefly." in model.options[-1]["instructions"]
    assert "Speak briefly." not in model.options[-2]["instructions"]
    h = server.CFG["hermes"]
    typed = {"model": "alpha", "provider": "p"}
    server._typing_pin = lambda: typed
    await chat(context)
    assert model.sessions[-1] == ("monosapiens-main", typed, False)
    for provider, name, follow, expected in [
        ("p", "alpha", False, True), ("q", "alpha", False, False), ("p", "beta", False, False),
        ("p", "beta", True, True), ("q", "alpha", "true", False),
    ]:
        h.update(voice_model=name, voice_provider=provider)
        model.stale = True
        await voice(follow_chat=follow)
        pin = typed if expected else {"provider": provider, "model": name}
        session = "monosapiens-main" if expected else "monosapiens-voice"
        assert model.sessions[-2:] == [(session, pin, False), (session, pin, True)]
        assert model.questions[-2:] == [text, text] and model.options[-1] == model.options[-2]
        assert model.options[-1] == {**pin, "require_model_lock": True, "instructions": model.options[1]["instructions"]}
    h.update(voice_provider="p", voice_conversation="dedicated-voice")
    await voice()
    assert model.sessions[-1] == ("dedicated-voice", typed, False)
    h["voice_conversation"] = "monosapiens-voice"
    await voice(conversation="private-chat")
    assert model.sessions[-1] == ("monosapiens-voice", typed, False)
    model.stale = True
    await chat(context)
    assert model.sessions[-2:] == [("monosapiens-main", typed, False), ("monosapiens-main", typed, True)]
    assert model.options[-2:] == [model.options[0]] * 2 and model.questions[-2:] == [text] * 2
    print("PASS ephemeral instructions, matched and mismatched pins, follow chat, named spaces, stale session retry")
    for value, msg in [(None, text), ({"version": True}, text), (context, "/status")]:
        assert "guidance" not in await chat(value, msg)
        done, audio = await voice(value, msg)
        assert "guidance" not in done and audio == [phrase]
        assert model.questions[-2] == msg and "<ms-next>" not in model.questions[-1]
        assert model.sessions[-1][0] == "monosapiens-voice"
        assert all("instructions" not in options for options in model.options[-2:])
    for raw in [answer[:-5], answer.replace('"time"', '"execute"'), answer.replace('"time"', '"time", "action":"open"'),
                answer.replace("<ms-next>", "&lt;ms-next&gt;"), answer + "\nExtra."]:
        model.events = [("text", ch) for ch in raw]
        assert "guidance" not in await chat(context)
        done, audio = await voice()
        assert "guidance" not in done and audio == [phrase]
    for interrupted in (False, True):
        model.events = [("final", json.dumps({"content": answer, "interrupted": interrupted}))]
        assert ("guidance" in await chat(context)) is not interrupted
        done, audio = await voice()
        assert ("guidance" in done) is not interrupted and audio == ([] if interrupted else [phrase])
    assert all(reply == phrase and "ms-next" not in user for _, user, reply in server.history)
    calls = len(model.questions)
    done, audio = await voice(message="Build a 90-day plan to grow my business", strategy=True)
    assert done["timing"]["llm_provider"] == "local" and audio
    assert len(model.questions) == calls and "guidance" not in done
    print("PASS typed and streamed voice, opt-in, split and invalid metadata, final-only, interruption, history, native planner")
    shown = {**context, "offer": "time"}
    model.events = [("text", phrase)]
    for stop in [{}, {"speak": False}, {"output": "device"}]:
        done, audio = await voice(shown, "Go ahead.", strategy=True, stop_options=stop)
        assert done["timing"]["llm_provider"] == "local" and done["timing"]["llm_model"] == "quick-reply"
        assert done["timing"]["response_text"] and "guidance" not in done
        assert bool(audio) == (not stop) and len(model.questions) == calls
    for data, msg, kwargs in [
        (context, "Go ahead.", {}), (shown, "Do not go ahead.", {}),
        (shown, "Go ahead.", {"conversation": "other"}), (shown, "Go ahead.", {"tour_step": "intro"}),
        (shown, "Go ahead.", {"dictation": True}), ({**context, "offer": "approve"}, "Go ahead.", {}),
    ]:
        done, _ = await voice(data, msg, **kwargs)
        assert done["timing"]["llm_provider"] == "hermes"
    server.approvals.append({"id": "must-use-approval-path"})
    done, _ = await voice(shown, "Go ahead.")
    assert done["timing"]["llm_provider"] == "hermes" and len(server.approvals) == 1
    calls = len(model.questions)
    done, _ = await voice({"version": 1}, "Stop listening.")
    assert done["timing"]["response_text"] == "Microphone off."
    assert done["timing"]["llm_provider"] == "local" and len(model.questions) == calls
    assert len(server.approvals) == 1
    server.approvals.clear()
    for subject in (None, "Finance"):
        growth = {"action": "growth", "explicit": True}
        if subject:
            growth["pillar"] = subject
        raw = 'Let’s look at the evidence.\n<ms-next>' + json.dumps(growth) + '</ms-next>'
        model.events = [("text", ch) for ch in raw]
        ctx = {"version": 1, "view": "growth"}
        question = "How have I been progressing?"
        calls = len(model.questions)
        response = await chat(ctx, question)
        done, audio = await voice(ctx, question)
        assert response["guidance"] == done["guidance"] == growth
        assert model.questions[calls:] == [question, question]
        assert all('"view": "growth"' in x["instructions"] for x in model.options[-2:])
        assert "ms-next" not in str(audio)
    print("PASS read-only growth previews through Windows chat and voice")
    print("PASS local microphone stop, spoken preview, muted and device output, no accidental approvals")


if __name__ == "__main__":
    legacy = Path(sys.argv[1]).read_bytes()
    modern = (HERE.parents[3] / "server/server.py").read_text("utf-8")
    for old, new in [(legacy + b" ", modern), (legacy, modern.replace("_GUIDE_ACTIONS", "_changed")),
                     (legacy, modern.replace("if pin != typing:", "if False:"))]:
        try:
            generate(old, new)
        except ValueError:
            pass
        else:
            raise AssertionError("Accepted unrecognized source")
    asyncio.run(exercise(sandbox(generate(legacy, modern))))
