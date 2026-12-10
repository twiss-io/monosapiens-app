"""Soniox real-time speech-to-text: audio streams to Soniox while you speak.

One SonioxStream per voice turn. Open it when recording starts, feed it the same
16 kHz PCM chunks the HUD sends, and call finish() when recording stops: it ends the
stream and returns the final transcript. Captions arrive through on_partial as you speak.

Any failure (no key, network, an error reply) makes finish() return None, and the
caller falls back to local Whisper on the audio it kept. The key is sent as a header
and never logged.
"""
from __future__ import annotations

import asyncio
import json
from typing import Awaitable, Callable

import websockets

URL = "wss://stt-rt.soniox.com/transcribe-websocket"
DEFAULT_MODEL = "stt-rt-v6"


def join_tokens(tokens: list[dict]) -> str:
    """Soniox tokens carry their own spacing; markers such as <end> are dropped."""
    return "".join(t.get("text", "") for t in tokens
                   if not (t.get("text", "").startswith("<") and t.get("text", "").endswith(">"))).strip()


def config(model: str, sample_rate: int, languages: list[str], terms: list[str]) -> dict:
    cfg = {"model": model or DEFAULT_MODEL, "audio_format": "pcm_s16le",
           "sample_rate": int(sample_rate), "num_channels": 1}
    if languages:
        cfg["language_hints"] = languages
    if terms:
        cfg["context"] = {"terms": terms[:200]}
    return cfg


class SonioxStream:
    def __init__(self, key: str, model: str = DEFAULT_MODEL, sample_rate: int = 16000,
                 languages: list[str] | None = None, terms: list[str] | None = None,
                 on_partial: Callable[[str], Awaitable[None]] | None = None, connect_timeout: float = 4.0):
        self.key, self.on_partial, self.connect_timeout = key, on_partial, connect_timeout
        self.cfg = config(model, sample_rate, languages or [], terms or [])
        self.final: list[dict] = []
        self.pending: list[bytes] = []          # audio that arrived before the socket opened
        self.ws = None
        self.failed: str | None = None
        self.finished = asyncio.Event()
        self._open_task = asyncio.create_task(self._open())
        self._reader: asyncio.Task | None = None

    async def _open(self) -> None:
        try:
            ws = await asyncio.wait_for(websockets.connect(
                URL, additional_headers={"Authorization": f"Bearer {self.key}"},
                max_size=2**22, open_timeout=self.connect_timeout), self.connect_timeout + 1)
            await ws.send(json.dumps(self.cfg))
            while self.pending:                  # feed() keeps queueing until self.ws is set
                await ws.send(self.pending.pop(0))
            self.ws = ws
            self._reader = asyncio.create_task(self._read())
        except Exception as exc:
            self._fail(f"connect: {type(exc).__name__}")

    def _fail(self, why: str) -> None:
        if not self.failed:
            self.failed = why
            print(f"Soniox STT unavailable ({why}); using local Whisper.", flush=True)
        self.finished.set()

    async def _read(self) -> None:
        try:
            async for raw in self.ws:
                msg = json.loads(raw)
                if msg.get("error_code"):
                    self._fail(f"{msg.get('error_code')} {msg.get('error_type', '')}")
                    return
                tokens = msg.get("tokens") or []
                self.final += [t for t in tokens if t.get("is_final")]
                if self.on_partial and tokens:
                    live = join_tokens(self.final + [t for t in tokens if not t.get("is_final")])
                    if live:
                        try:
                            await self.on_partial(live)
                        except Exception:
                            pass
                if msg.get("finished"):
                    self.finished.set()
                    return
            self.finished.set()                  # closed without "finished": keep what we have
        except Exception as exc:
            self._fail(f"read: {type(exc).__name__}")

    async def feed(self, chunk: bytes) -> None:
        if self.failed:
            return
        if self.ws is None:
            self.pending.append(chunk)
            return
        try:
            await self.ws.send(chunk)
        except Exception as exc:
            self._fail(f"send: {type(exc).__name__}")

    async def finish(self, timeout: float = 6.0) -> str | None:
        """End the stream and return the transcript, or None if Soniox failed."""
        try:
            await asyncio.wait_for(self._open_task, self.connect_timeout + 2)
            if self.ws is not None and not self.failed:
                await self.ws.send("")           # an empty text frame ends the stream
                await asyncio.wait_for(self.finished.wait(), timeout)
        except Exception as exc:
            self._fail(f"finish: {type(exc).__name__}")
        finally:
            await self.close()
        return None if self.failed else join_tokens(self.final)

    async def close(self) -> None:
        if self._reader and not self._reader.done():
            self._reader.cancel()
        if self.ws is not None:
            try:
                await self.ws.close()
            except Exception:
                pass
