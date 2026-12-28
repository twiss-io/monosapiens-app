"""Exercise the Windows adapter and opt-in on an in-memory WebSocket only."""
import asyncio
import json
from pathlib import Path
import sys
import time
from types import SimpleNamespace

from fastapi import FastAPI, WebSocket

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.modules["win_speech"] = SimpleNamespace()
sys.modules["focus_activity"] = SimpleNamespace(FocusActivity=lambda _: None)
import native_host as host
import native_voice


class Pipeline:
    def __init__(self, _):
        self.model_calls = []

    @staticmethod
    def _clean_for_tts(text):
        return text

    async def stream_response_audio(self, ws, transcript, timing, conn):
        self.model_calls.append(transcript)
        timing.response_text = "From the original model"

    async def _speak_sentence(self, ws, text, timing):
        await ws.send_bytes(text.encode())


goal = "Build me a 90-day plan to grow monthly net cash flow from $6,000 to $20,000."
app = FastAPI()
server = SimpleNamespace(app=app, VoicePipelineServer=Pipeline, CFG={})
native_voice.install(server)
gate = host.LocalAccess(app, "fake")
gate.sessions["local"] = time.time() + 60


@app.websocket("/ws")
async def legacy(ws: WebSocket):
    await ws.accept()
    while True:
        event = await ws.receive()
        if event["type"] == "websocket.disconnect":
            return
        start = json.loads(event["text"])
        assert start["type"] == "start"
        assert json.loads((await ws.receive())["text"])["type"] == "stop"
        # The legacy handler forwards raw final speech in timing.transcript.
        heard = start["fixture"]
        timing = SimpleNamespace(transcript=heard, response_text="")
        conn = SimpleNamespace(spoken_sentences=[])
        await ws.send_json({"type": "transcript", "text": heard})
        await server.PIPELINE.stream_response_audio(ws, "interruption prefix " + heard, timing, conn)
        await ws.send_json({"type": "done", "answer": timing.response_text,
                            "spoken": conn.spoken_sentences})


async def drive(turns, sid="local"):
    headers = [(b"origin", host.ORIGIN.encode()), (b"host", host.AUTHORITY.encode()),
               (b"cookie", f"{host.COOKIE}={sid}".encode())]
    scope = {"type": "websocket", "path": "/ws", "scheme": "ws", "client": (host.HOST, 30001),
             "headers": headers, "query_string": b"", "root_path": ""}
    queue = [{"type": "websocket.connect"}]
    for text, start, stop in turns:
        for event in (dict(type="start", fixture=text, **start), dict(type="stop", **stop)):
            queue.append({"type": "websocket.receive", "text": json.dumps(event)})
    queue.append({"type": "websocket.disconnect", "code": 1000})
    replies = []

    async def receive():
        return queue.pop(0)

    async def send(msg):
        if "text" in msg:
            replies.append(json.loads(msg["text"]))
        elif "bytes" in msg:
            replies.append({"type": "sound", "text": msg["bytes"].decode()})

    await gate(scope, receive, send)
    assert not queue
    return replies


async def run():
    flag = {"strategy_planning": True}
    opener = native_voice._strategy_opener(goal)
    assert "14,000" in opener
    for opts, audio in [({}, True), ({"speak": False}, False), ({"output": "device"}, False)]:
        replies = await drive([(goal, flag, opts)])
        assert [r["type"] for r in replies] == ["transcript", "strategy_plan", "reply_delta",
                                                 *(["agent_status", "sound"] if audio else []), "done"]
        assert replies[2]["text"] == replies[-1]["answer"] == opener
        assert replies[-1]["spoken"] == ([opener] if audio else [])
        if audio:
            assert replies[-2]["text"] == opener
    assert not server.PIPELINE.model_calls
    native_voice._plan_audio = b"ready audio"
    warmed = await drive([(goal, flag, {})])
    sounds = [event["text"] for event in warmed if event["type"] == "sound"]
    assert sounds[0] == "ready audio" and "14,000" in sounds[1] and len(sounds) == 2
    assert warmed[2]["text"] == warmed[-1]["answer"] == " ".join(warmed[-1]["spoken"])
    assert warmed[1]["type"] == "strategy_plan"
    assert not server.PIPELINE.model_calls
    ordinary = [(goal, {}, {}), (goal, dict(flag, dictation=True), {}),
                (goal, {"strategy_planning": "true"}, {}), ("Plan my day.", flag, {}),
                ("Review my 90-day plan.", flag, {}), ("Don't create a 90-day plan.", flag, {})]
    messages = await drive([(goal, flag, {"speak": False}), *ordinary])
    assert sum(m["type"] == "strategy_plan" for m in messages) == 1
    assert not any(m["type"] == "sound" for m in messages)
    assert server.PIPELINE.model_calls == ["interruption prefix " + t for t, _, _ in ordinary]
    remote = await drive([(goal, flag, {})], sid="unknown")
    assert remote[-1]["answer"] == "From the original model"
    assert len(server.PIPELINE.model_calls) == len(ordinary) + 1
    print("PASS Windows opt-in, spoken opener, mute, device speech, no second model, session and turn isolation")


asyncio.run(run())
