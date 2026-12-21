"""Fixed HTTPS destinations for cloud models explicitly selected on this PC.

The caller resolves the opaque model ID and credentials from the local profile.
Never accept a host, key, proxy, HTTP headers or tool execution from a request.
"""
from __future__ import annotations

import http.client
import json

from fastapi import HTTPException
from fastapi.responses import JSONResponse, StreamingResponse
from starlette.background import BackgroundTask


ENDPOINTS = {
    "openai": ("api.openai.com", "/v1/chat/completions"),
    "anthropic": ("api.anthropic.com", "/v1/chat/completions"),
    "google": ("generativelanguage.googleapis.com", "/v1beta/openai/chat/completions"),
    "openrouter": ("openrouter.ai", "/api/v1/chat/completions"),
    "deepseek": ("api.deepseek.com", "/chat/completions"),
}
HEADERS = {"Cache-Control": "no-store"}
LIMIT = 8 * 1024 * 1024


def payload(provider, model, body, messages):
    """Use only the chat-completions features needed by Hermes and its filer."""
    if not messages:
        raise ValueError("Empty chat")
    data = dict(model=model, messages=messages, stream=bool(body.get("stream")))
    budget = int(body.get("max_completion_tokens") or body.get("max_tokens") or 1024)
    data["max_completion_tokens" if provider == "openai" else "max_tokens"] = min(65536, max(1, budget))
    if provider == "openai":
        data["store"] = False
    if provider == "deepseek":
        # Enable required tool calls without reasoning tokens in chat history.
        data["thinking"] = {"type": "disabled"}
    if data["stream"] and (body.get("stream_options") or {}).get("include_usage"):
        data["stream_options"] = {"include_usage": True}
    if body.get("tools") and body.get("tool_choice") != "none":
        if not all(t.get("type") == "function" for t in body["tools"]):
            raise ValueError("Only client-side function declarations are permitted")
        data["tools"] = body["tools"]
        if body.get("tool_choice"):
            data["tool_choice"] = body["tool_choice"]
    fmt = body.get("response_format") or {}
    if fmt.get("type") in ("json_schema", "json_object"):
        if provider == "anthropic" and not (fmt["type"] == "json_schema" and
                                             fmt.get("json_schema", {}).get("strict")):
            data["messages"] = [{"role": "system", "content": "Respond with JSON only."}, *messages]
        else:
            data["response_format"] = fmt
    return json.dumps(data, ensure_ascii=False, allow_nan=False).encode("utf-8")


def failure(status=502):
    # Provider errors can quote credentials and prompts. Never forward the body.
    if status in (401, 403):
        return HTTPException(502, "Model access denied. Check this provider's key and permissions.")
    if status == 429:
        return HTTPException(429, "Provider rate or usage limit reached.")
    if status == 400:
        return HTTPException(400, "Provider rejected this request. Check model capabilities and context length.")
    return HTTPException(502, "The selected provider could not complete this request.")


def validate(obj):
    if (not isinstance(obj, dict) or obj.get("error") or not isinstance(obj.get("choices"), list)
            or any(not isinstance(choice, dict) or choice.get("error") or choice.get("finish_reason") == "error"
                   for choice in obj["choices"])):
        raise ValueError("Provider response error")
    return obj["choices"]


def chunks(response):
    """Parse each event before releasing it. Ignore provider keepalive comments."""
    finished = False
    while True:
        line = response.readline(LIMIT + 1)
        if not line and finished:
            return
        if not line or len(line) > LIMIT:
            raise ValueError("Incomplete stream")
        if not line.startswith(b"data:"):
            continue
        data = line[5:].strip()
        if data == b"[DONE]":
            return
        choices = validate(json.loads(data))
        finished = finished or any(c.get("finish_reason") for c in choices)
        yield b"data: " + data + b"\n\n"


def forward_cloud(provider, model, key, body, messages):
    """Return a response only after the first valid chunk, or a complete JSON result.

    A fallback is possible only before returning. A partial turn must never be
    replayed on another service, particularly if a tool call was already visible.
    """
    if provider not in ENDPOINTS or not key:
        raise failure(401)
    host, path = ENDPOINTS[provider]
    content = payload(provider, model, body, messages)
    conn = http.client.HTTPSConnection(host, timeout=90)
    response = None
    streaming = False

    def close():
        if response is not None:
            response.close()
        conn.close()

    try:
        conn.request("POST", path, body=content, headers={
            "Authorization": "Bearer " + key, "Content-Type": "application/json",
        })
        response = conn.getresponse()
        if response.status != 200:
            raise failure(response.status)
        if not body.get("stream"):
            content = response.read(LIMIT + 1)
            if len(content) > LIMIT:
                raise failure()
            obj = json.loads(content)
            choices = validate(obj)
            if not choices or not isinstance(choices[0].get("message"), dict):
                raise failure()
            return JSONResponse(obj, headers=HEADERS)
        events = chunks(response)
        first = next(events, None)
        if not first:
            raise failure()

        def stream():
            try:
                yield first
                yield from events
                yield b"data: [DONE]\n\n"
            except (OSError, http.client.HTTPException, ValueError):
                yield b'data: {"error":{"message":"The provider stream was interrupted."}}\n\n'
            finally:
                close()

        result = StreamingResponse(stream(), media_type="text/event-stream",
                                   headers=HEADERS, background=BackgroundTask(close))
        streaming = True
        return result
    except (OSError, http.client.HTTPException, ValueError, TypeError):
        raise failure() from None
    finally:
        if not streaming:
            close()
