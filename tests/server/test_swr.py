"""server/swr.py: serve the last answer at once, refresh slow Hermes lookups in the background."""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "server"))
from swr import Stale  # noqa: E402


def run(coro):
    return asyncio.run(coro)


def test_first_get_fetches_then_reuses():
    calls = []
    s = Stale(lambda: calls.append(1) or len(calls), ttl=60)
    async def go():
        return await s.get(), await s.get()
    assert run(go()) == (1, 1) and len(calls) == 1


def test_stale_answer_is_instant_and_refreshes_in_background():
    calls = []
    s = Stale(lambda: calls.append(1) or len(calls), ttl=0)
    async def go():
        a = await s.get()          # fresh fetch: 1
        b = await s.get()          # expired: still 1 at once, refresh starts
        await asyncio.sleep(0.05)
        c = await s.get()          # the background refresh landed: 2
        return a, b, c
    a, b, c = run(go())
    assert (a, b) == (1, 1) and c >= 2


def test_a_failing_refresh_keeps_the_old_answer():
    n = {"i": 0}
    def fetch():
        n["i"] += 1
        if n["i"] > 1:
            raise RuntimeError("Hermes busy")
        return "ok"
    s = Stale(fetch, ttl=0)
    async def go():
        await s.get(); await s.get(); await asyncio.sleep(0.05)
        return await s.get()
    assert run(go()) == "ok"


def test_invalidate_makes_the_next_get_fetch_fresh():
    calls = []
    s = Stale(lambda: calls.append(1) or len(calls), ttl=60)
    async def go():
        await s.get(); s.invalidate()
        return await s.get()
    assert run(go()) == 2


def test_bad_answers_are_not_cached():
    vals = iter([{"ok": False}, {"ok": True}])
    s = Stale(lambda: next(vals), ttl=60, good=lambda d: d.get("ok") is not False)
    async def go():
        return await s.get(), await s.get()
    assert run(go()) == ({"ok": False}, {"ok": True})
