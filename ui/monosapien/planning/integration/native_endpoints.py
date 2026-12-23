"""Routes shared by the original HUD and the cockpit, behind LocalAccess."""
import asyncio
import json
import re
import subprocess

from fastapi import APIRouter, Request
from starlette.responses import JSONResponse, RedirectResponse, PlainTextResponse

import native_dashboard
import native_preferences as prefs
import native_settings
import device_pairing

PROVIDERS = "|".join(prefs.PROVIDERS)


def managed(path, method):
    return (native_settings.managed(path, method)
            or (path == "/api/connections/devices" and method in ("GET", "POST"))
            or (path == "/api/connections/subscription" and method in ("GET", "POST"))
            or (method == "GET" and path in ("/_hermes", "/api/connections", "/api/providers"))
            or (method == "POST" and (path in ("/api/connections/models", "/api/connections/open-setup") or
                                      re.fullmatch(rf"/api/providers/({PROVIDERS})/key", path)))
            or (method == "DELETE" and re.fullmatch(rf"/api/providers/({PROVIDERS})/accounts/primary", path))
            or (method == "PUT" and path == "/api/providers/fallbacks"))


def error(message, code=400):
    return JSONResponse({"ok": False, "message": message}, code)


async def payload(request, *, chat_choice=False):
    if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
        raise ValueError("Send settings as JSON.")
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > (1024 if chat_choice else 12000):
            raise ValueError("This settings request is too large.")
        data.extend(chunk)
    if chat_choice:
        return prefs.decode_chat_choice(data)
    try:
        value = json.loads(data)
    except (ValueError, RecursionError):
        value = None
    if not isinstance(value, dict):
        raise ValueError("Enter valid settings.")
    return value


def install(server, base):
    native_settings.install(server, base, provider_keys=prefs.provider_keys, provider_save=prefs.provider_save)
    router = APIRouter()
    # Keep the original session identity for existing Qwen conversations. Hermes starts
    # a separate session per selected model, and resumes it when that model is restored.
    server._typing_pin = lambda: prefs.pin("typing")
    server._voice_pin = lambda h: prefs.pin("voice")

    def mirror_voice():
        pin = prefs.pin("voice")
        server.CFG["hermes"].update(voice_provider=pin["provider"], voice_model=pin["model"])

    mirror_voice()

    # LocalAccess requires a launcher session on this PC, including for reads.
    # Neither a relay credential nor the HUD token grants approval privileges.
    @router.api_route("/api/connections/devices", methods=["GET", "POST"])
    async def companion_devices(request: Request):
        try:
            if request.url.query:
                raise ValueError("Open Paired devices without query parameters.")
            data = await payload(request) if request.method == "POST" else {}
            action = data.pop("action", None) if request.method == "POST" else "list"
            if not isinstance(action, str) or action not in ("list", "start", "cancel", "approve", "deny", "revoke"):
                raise ValueError("Select a device action.")
            if set(data) - {"id"} or not isinstance(data.get("id", ""), str):
                raise ValueError("Check the selected device.")
            return await asyncio.to_thread(device_pairing.desktop, action, data)
        except ValueError as exc:
            return JSONResponse({"detail": str(exc)}, 400)
        except Exception:
            return JSONResponse({"detail": "Could not open paired devices. Reconnect this PC and try again."}, 503)

    @router.get("/api/life")
    async def life_snapshot():
        # The private client already receives this authenticated snapshot.
        # Keep provider lists and account management on the local PC.
        snapshot = await asyncio.to_thread(server.life.snapshot, server._vault())
        if hasattr(server, '_assistant_name'):
            snapshot['assistantName'] = await asyncio.to_thread(server._assistant_name)
        return {**snapshot, "chatModels": await asyncio.to_thread(prefs.chat_models)}

    @router.get("/api/chat/models")
    async def chat_models(request: Request):
        if request.url.query:
            return error("Unexpected model parameters.")
        try:
            return {"ok": True, **await asyncio.to_thread(prefs.chat_choices)}
        except (RuntimeError, OSError, ValueError, KeyError, TypeError):
            return error("Could not load chat models on this PC.", 503)

    @router.post("/api/chat/models")
    async def select_chat_model(request: Request):
        if request.url.query:
            return error("Unexpected model parameters.")
        try:
            choice = await payload(request, chat_choice=True)
        except ValueError as exc:
            return error(str(exc))

        def select():
            # update rechecks the live catalog before replacing the file once.
            # Never pass through extra roles, fallbacks, account data or credentials.
            with prefs.LOCK:
                prefs.update({"typing": {"provider": choice["provider"], "model": choice["model"]},
                              "voice": {"provider": "", "model": ""}})
                mirror_voice()
                return {"ok": True, "chatModels": prefs.chat_models()}

        try:
            return await asyncio.to_thread(select)
        except ValueError:
            return error("This chat model is unavailable. Refresh the list and try again.")
        except (RuntimeError, OSError, KeyError, TypeError):
            return error("Could not save the chat model on this PC.", 503)

    @router.get("/_hermes")
    async def dashboard(path: str = "/env"):
        if not re.fullmatch(r"/[a-zA-Z0-9_-]{1,48}", path):
            return PlainTextResponse("Unknown settings page.", 400)
        try:
            root = await asyncio.to_thread(native_dashboard.ensure_running)
        except Exception:
            return PlainTextResponse("Could not open Hermes Settings. Check dashboard.launch.log on this PC.", 503)
        return RedirectResponse(root + path, 303, {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})

    # The launcher-only management policy also applies to sign-in status.
    # Only the official provider page receives the user's credentials.
    @router.get("/api/connections/subscription")
    async def subscription_status():
        return {"ok": True, "state": await asyncio.to_thread(native_dashboard.subscription_login_status)}

    @router.post("/api/connections/subscription")
    async def subscription_login(request: Request):
        try:
            body = await payload(request)
        except ValueError:
            return error("Choose a sign-in action.")
        if body == {"action": "start"}:
            op = native_dashboard.subscription_login_start
        elif body == {"action": "cancel"}:
            op = native_dashboard.subscription_login_cancel
        else:
            return error("Choose a sign-in action.")
        return {"ok": True, "state": await asyncio.to_thread(op)}

    @router.get("/api/connections")
    async def connections():
        models = await asyncio.to_thread(prefs.connections)
        status = await asyncio.to_thread(server._connections_status, models, {})
        status.update(ok=True, models=models, voice={"provider": server.CFG["voice"]["provider"]},
                      setup_app=False, windows=True)
        return status

    @router.get("/api/providers")
    async def providers():
        return await asyncio.to_thread(prefs.providers)

    @router.post("/api/connections/open-setup")
    async def open_setup(request: Request):
        try:
            if await payload(request) != {"screen": prefs.CLAUDE}:
                return error("Choose Claude via Hermes in the local provider settings.")
            await asyncio.to_thread(native_dashboard.open_claude_terminal)
        except ValueError as exc:
            return error(str(exc))
        except (OSError, subprocess.SubprocessError):
            return error("Could not open the Windows Hermes terminal.", 503)
        return {"ok": True, "message": "Complete sign-in in Hermes on this PC, then refresh your providers."}

    async def save(callback, message):
        try:
            await asyncio.to_thread(callback)
        except ValueError as exc:
            return error(str(exc))
        except (RuntimeError, OSError):
            return error("Could not save these settings on this PC.", 503)
        return {"ok": True, "message": message}

    @router.post("/api/connections/models")
    async def save_models(request: Request):
        try:
            body = await payload(request)
        except ValueError as exc:
            return error(str(exc))
        if set(body) - set(prefs.ROLES):
            return error("Choose a model for typing, voice or background filing.")
        result = await save(lambda: prefs.update(body), "Models saved. Changes apply to the next turn.")
        if isinstance(result, dict):
            mirror_voice()
        return result

    @router.post("/api/providers/{pid}/key")
    async def key(pid: str, request: Request):
        try:
            body = await payload(request)
        except ValueError as exc:
            return error(str(exc))
        return await save(lambda: prefs.change_key(pid, body.get("key"), body.get("label", "")),
                          "Account verified. Choose a model in Models & connections.")

    @router.delete("/api/providers/{pid}/accounts/{target}")
    async def remove(pid: str, target: str):
        return await save(lambda: prefs.remove_key(pid, target), "Account removed.")

    @router.put("/api/providers/fallbacks")
    async def fallbacks(request: Request):
        try:
            body = await payload(request)
        except ValueError as exc:
            return error(str(exc))
        return await save(lambda: prefs.update({"fallbacks": body.get("chain")}), "Fallback order saved.")

    routes = {r.path for r in router.routes}
    server.app.router.routes[:] = list(router.routes) + [
        r for r in server.app.router.routes if getattr(r, "path", None) not in routes]
