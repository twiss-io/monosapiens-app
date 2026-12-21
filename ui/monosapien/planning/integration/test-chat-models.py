"""Check Windows chat selection using an in-memory app, fake models and fake settings."""
import asyncio
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from fastapi import FastAPI

sys.path.insert(0, str(Path(__file__).resolve().parent))


def offline(event, args):
    if event in {"socket.connect", "socket.getaddrinfo", "subprocess.Popen"}:
        raise AssertionError("This check runs entirely offline.")


with patch.dict(os.environ, {"LOCALAPPDATA": str(Path(__file__).parent / "unused-qa-path")}):
    import native_endpoints as endpoints
    import native_preferences as prefs
    import remote_actions as relay


class Settings:
    """Read-only stand-in. Never read or write the PC's preferences."""
    content = None

    def exists(self):
        return self.content is not None

    def read_text(self, encoding):
        if isinstance(self.content, Exception):
            raise self.content
        return self.content


async def selections(client, server, file):
    path = "/api/chat/models"
    key = "fake-session"
    cloud = "qa-subscription-1"
    connected = [cloud, "<invalid>", "invalid..id"]
    local = {"provider": "local", "model": prefs.BIG}
    subscription = {"provider": prefs.CHATGPT, "model": cloud}
    claude = {"provider": prefs.CLAUDE, "model": "qa-claude-1"}
    options = [{"provider": row["provider"], "models": [row["model"]]} for row in (local, subscription, claude)]
    active = {prefs.CHATGPT: connected, prefs.CLAUDE: [claude["model"]]}
    original = prefs.load()
    writes = []

    def record(data):
        writes.append(data)
        file.content = json.dumps(data)

    def relay_call(method, raw="", native=key, url=path):
        return relay.handle(dict(method=method, path=url, body=raw), 18765 if native else 5198, native=native)

    def through_relay(response, choice=None):
        def forward(port, method, route, payload=None, *, native):
            assert port == 18765 and native == key and route == path
            if choice is None:
                assert method == "GET" and payload is None
            else:
                assert method == "POST" and json.loads(payload) == choice
            return relay._native_response(response.status_code, path, response.text, native)

        with patch.object(relay, "_local", forward):
            result = relay_call("GET") if choice is None else relay_call("POST", json.dumps(choice))
            assert result["status"] == response.status_code == 200
            assert json.loads(result["body"]) == response.json()

    fake_files = {prefs.BIG: SimpleNamespace(is_file=lambda: True),
                  prefs.SMALL: SimpleNamespace(is_file=lambda: False)}
    with patch.object(prefs, "LOCAL", fake_files), patch.object(prefs, "_save", record), \
            patch.object(endpoints.native_dashboard, "account_models", return_value=active):
        before = await client.get(path)
        assert before.json() == {"ok": True, "current": None, "options": options,
                                 "chatModels": {"typing": "studio/test-1", "voice": cloud}}
        through_relay(before)
        with patch.dict(active, codexOffline=True):
            offline = await client.get(path)
            assert offline.json() == {**before.json(), "codexOffline": True}
            through_relay(offline)
            bad = {**before.json(), "codexOffline": "private"}
            assert relay._native_response(200, path, json.dumps(bad), key)["status"] == 502
        leaked = {**before.json(), "accounts": {"openrouter": "private"}}
        assert relay._native_response(200, path, json.dumps(leaked), key)["status"] == 502
        valid = dict(subscription, confirm=True)
        invalid = [subscription, dict(valid, confirm=False), dict(valid, confirm="true"),
                   dict(valid, confirm=1), dict(valid, provider="openai"), dict(valid, model=42),
                   dict(claude, provider="anthropic", confirm=True),
                   dict(valid, provider="openrouter", model="studio/test-1"), dict(valid, model="../unsafe"),
                   *[dict(valid, **{k: "private"}) for k in ("key", "typing", "voice", "extract", "fallbacks")]]
        with patch.object(relay, "_local", side_effect=AssertionError("Unsafe request was forwarded")):
            malformed = ['{}', '[]', 'null', '{', '{"confirm":false,' + json.dumps(valid)[1:]]
            for raw in malformed + [json.dumps(d) for d in invalid]:
                assert (await client.post(path, content=raw, headers={"content-type": "application/json"})).status_code == 400
                assert relay_call("POST", raw)["status"] == 400
            assert relay_call("GET", native=None)["status"] == 403
            assert relay_call("POST", json.dumps(valid), native=None)["status"] == 403
            assert relay_call("PATCH", json.dumps(valid))["status"] == 403
            assert relay_call("GET", "extra")["status"] == 403
            assert relay_call("POST", json.dumps(valid), url="/api/connections/models")["status"] == 403
            assert relay_call("POST", json.dumps(valid), url="/api/connections/open-setup")["status"] == 403
        assert (await client.post(path, content=json.dumps(valid))).status_code == 400
        assert (await client.post(path, json=dict(local, model=prefs.SMALL, confirm=True))).status_code == 400
        assert (await client.post(path, json=dict(valid, model="unknown"))).status_code == 400
        assert writes == [] and prefs.load() == original

        for n, pick in enumerate((subscription, claude, local), 1):
            body = dict(pick, confirm=True)
            response = await client.post(path, json=body)
            assert response.json() == {"ok": True, "chatModels": dict.fromkeys(("typing", "voice"), pick["model"])}
            through_relay(response, body)
            assert len(writes) == n
            assert prefs.load() == {**original, "typing": pick, "voice": {"provider": "", "model": ""}}
            assert server._typing_pin() == server._voice_pin({})
            assert server._typing_pin()["provider"] == prefs.MANAGED.get(pick["provider"], "custom")
            assert server.CFG["hermes"]["voice_model"] == pick["model"]
            current = await client.get(path)
            assert current.json() == {**response.json(), "current": pick, "options": options}
            through_relay(current)

        active.clear()
        assert (await client.get(path)).json()["options"] == options[:1]
        assert (await client.post(path, json=valid)).status_code == 400
        assert (await client.post(path, json=dict(claude, confirm=True))).status_code == 400
        assert len(writes) == 3


async def exercise(file):
    # Windows asyncio needs its own internal socketpair to create the event loop.
    sys.addaudithook(offline)
    app = FastAPI()
    snapshot = {"ok": True, "pillars": [], "vault": "PRIVATE_FIXTURE_PATH"}
    server = SimpleNamespace(app=app, CFG={"hermes": {}}, _vault=lambda: "fake",
                             life=SimpleNamespace(snapshot=lambda _: snapshot))

    @app.get("/api/life")
    async def old():
        raise AssertionError("The original route should have been replaced")

    with patch.object(endpoints.native_settings, "install"):
        endpoints.install(server, Path("unused-qa-path"))
    assert sum(r.path == "/api/life" for r in app.routes) == 1
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="https://qa.invalid") as client:
        async def check(expected):
            response = await client.get("/api/life")
            assert response.status_code == 200
            assert response.json() == {**snapshot, "chatModels": expected}
            assert "chatModels" not in snapshot

            def local(port, method, path, *, native):
                assert method == "GET" and path == "/api/life"
                return relay._native_response(response.status_code, path, response.text, native)

            with patch.object(relay, "_local", local):
                def read(path):
                    return relay.handle(dict(method="GET", path=path, body=""), 18765, native="fake-session")
                received = read("/api/life")
                assert received["status"] == 200
                assert json.loads(received["body"]) == {"ok": True, "pillars": [], "chatModels": expected}
                assert read("/api/connections")["status"] == 403
                assert read("/api/providers")["status"] == 403

        await check({"typing": prefs.BIG, "voice": prefs.BIG})
        data = prefs.load()
        data["voice"] = {"provider": "local", "model": prefs.SMALL}
        file.content = json.dumps(data)
        await check({"typing": prefs.BIG, "voice": prefs.SMALL})
        data["accounts"]["openrouter"] = {"models": ["studio/test-1", "private-alternative"],
                                            "key": "fake-secret", "label": "private-address"}
        data["typing"] = {"provider": "openrouter", "model": "studio/test-1"}
        data["voice"] = {"provider": "", "model": ""}
        data["extract"] = {"provider": "local", "model": "private-extractor"}
        data["fallbacks"] = [{"provider": "openrouter", "model": "private-alternative"}]
        file.content = json.dumps(data)
        assert server._typing_pin()["model"].startswith("ms-")
        assert server._typing_pin() == server._voice_pin({})
        await check({"typing": "studio/test-1", "voice": "studio/test-1"})
        data["voice"] = {"provider": prefs.CHATGPT, "model": "qa-subscription-1"}
        file.content = json.dumps(data)
        await check({"typing": "studio/test-1", "voice": "qa-subscription-1"})
        await selections(client, server, file)
        data["voice"]["model"] = "<b>unsafe</b>"
        data["typing"]["model"] = "absent-from-provider-catalog"
        file.content = json.dumps(data)
        await check({})
        for invalid in ("{", "[]", '{"typing":null}', PermissionError("Unavailable")):
            file.content = invalid
            await check({})
            assert (await client.get("/api/chat/models")).status_code == 503


if __name__ == "__main__":
    with patch.object(prefs, "FILE", Settings()) as file, \
            patch.object(prefs, "_save", side_effect=AssertionError("Unexpected write")), \
            patch.object(prefs, "unprotect", side_effect=AssertionError("Unexpected credential access")):
        asyncio.run(exercise(file))
    print("PASS Windows and remote chat model labels, confirmed selection, voice, restricted settings and invalid files")
