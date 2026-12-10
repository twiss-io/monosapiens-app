"""Soniox streaming against a fake Soniox server on localhost."""
import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))

import websockets  # noqa: E402

import stt_soniox  # noqa: E402


def run(coro):
    return asyncio.run(coro)


async def _with_fake(behaviour, client):
    got = {"frames": [], "auth": None}

    async def handler(ws):
        got["auth"] = ws.request.headers.get("Authorization")
        async for frame in ws:
            got["frames"].append(frame)
            if frame == "":
                await behaviour(ws, got)
                return

    async with websockets.serve(handler, "127.0.0.1", 0) as srv:
        port = srv.sockets[0].getsockname()[1]
        old = stt_soniox.URL
        stt_soniox.URL = f"ws://127.0.0.1:{port}"
        try:
            return await client(), got
        finally:
            stt_soniox.URL = old


def test_join_tokens_drops_markers():
    toks = [{"text": "Lunch"}, {"text": " with"}, {"text": " Xavier"}, {"text": "<end>"}]
    assert stt_soniox.join_tokens(toks) == "Lunch with Xavier"


def test_config_shape():
    c = stt_soniox.config("", 16000, ["en"], ["Twiss"])
    assert c == {"model": stt_soniox.DEFAULT_MODEL, "audio_format": "pcm_s16le", "sample_rate": 16000,
                 "num_channels": 1, "language_hints": ["en"], "context": {"terms": ["Twiss"]}}


def test_streams_config_then_audio_and_returns_final_text():
    partials = []

    async def behaviour(ws, got):
        await ws.send(json.dumps({"tokens": [{"text": "Hello", "is_final": True}, {"text": " wor", "is_final": False}]}))
        await ws.send(json.dumps({"tokens": [{"text": " world", "is_final": True}]}))
        await ws.send(json.dumps({"tokens": [], "finished": True}))

    async def client():
        async def on_partial(t):
            partials.append(t)
        s = stt_soniox.SonioxStream("k123", on_partial=on_partial)
        await s.feed(b"\x00\x01" * 100)       # may arrive before the socket is open: queued
        await asyncio.sleep(0.2)
        await s.feed(b"\x02\x03" * 100)
        return await s.finish()

    text, got = run(_with_fake(behaviour, client))
    assert text == "Hello world"
    assert got["auth"] == "Bearer k123"
    first = json.loads(got["frames"][0])
    assert first["model"] == stt_soniox.DEFAULT_MODEL and "api_key" not in first
    assert got["frames"][1:3] == [b"\x00\x01" * 100, b"\x02\x03" * 100]
    assert got["frames"][-1] == ""
    assert "Hello wor" in partials


def test_error_reply_means_fallback():
    async def behaviour(ws, got):
        await ws.send(json.dumps({"error_code": 401, "error_type": "unauthenticated", "error_message": "bad key"}))

    async def client():
        s = stt_soniox.SonioxStream("bad")
        await s.feed(b"\x00" * 64)
        return await s.finish()

    text, _ = run(_with_fake(behaviour, client))
    assert text is None


def test_unreachable_means_fallback():
    async def client():
        old = stt_soniox.URL
        stt_soniox.URL = "ws://127.0.0.1:9"     # nothing listens here
        try:
            s = stt_soniox.SonioxStream("k", connect_timeout=1)
            await s.feed(b"\x00" * 64)
            return await s.finish()
        finally:
            stt_soniox.URL = old

    assert run(client()) is None
