"""Stale-while-refresh cache for slow lookups (each Hermes CLI call takes seconds to start).

The first request waits for a real answer. After that, requests get the last answer at once;
when it's older than `ttl` a single background refresh replaces it. A refresh that fails (or
returns something `good()` rejects) keeps the previous answer. `invalidate()` forces the next
request to wait for a fresh answer, e.g. right after the person changes something.
"""
import asyncio
import time
from typing import Any, Callable, Optional


class Stale:
    def __init__(self, fetch: Callable[[], Any], ttl: float, good: Callable[[Any], bool] = lambda d: d is not None):
        self.fetch, self.ttl, self.good = fetch, ttl, good
        self.data: Any = None
        self.ts = 0.0
        self._task: Optional[asyncio.Task] = None

    async def _load(self) -> Any:
        data = await asyncio.to_thread(self.fetch)
        if self.good(data):
            self.data, self.ts = data, time.time()
        return data

    async def _bg(self) -> None:
        try:
            await self._load()
        except Exception:  # keep serving the last good answer
            pass
        finally:
            self._task = None

    async def get(self) -> Any:
        if self.data is None:
            return await self._load()
        if time.time() - self.ts >= self.ttl and self._task is None:
            self._task = asyncio.create_task(self._bg())
        return self.data

    def warm(self) -> None:
        """Start a background load now (call at server startup)."""
        if self._task is None:
            self._task = asyncio.create_task(self._bg())

    def invalidate(self) -> None:
        self.data, self.ts = None, 0.0
