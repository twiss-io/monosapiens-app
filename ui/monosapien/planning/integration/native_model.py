"""Private loopback chat-completion endpoint for Hermes. Never invokes tools."""
from __future__ import annotations

import argparse
import asyncio
import ctypes
import hashlib
import http.client
import json
import os
import re
import secrets
import socket
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import uuid4

import uvicorn
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import Response, StreamingResponse
from starlette.background import BackgroundTask

sys.path.insert(0, str(Path(__file__).resolve().parent))
from native_inference import forward_cloud
from native_preferences import resolve_model, fallback_models


ROOT = Path(os.environ["LOCALAPPDATA"])
SOURCE = ROOT / "Monosapiens-Cockpit-Trial"
cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument("--port", type=int, default=18644)
cli.add_argument("--cpu", action="store_true", help="CPU-only diagnostic mode, 1.5B model, 32k context")
cli.add_argument("--small", action="store_true", help="Test the smaller 1.5B model on the GPU")
options = cli.parse_args()
PORT = options.port
ENGINE = ROOT / "Monosapiens-Full/llama-b13418-win-vulkan/llama-server.exe"
SMALL = "qwen2.5-1.5b-instruct"
SMALL_FILE = SOURCE / "models/qwen2.5-1.5b-instruct-q4_k_m.gguf"
SMALL_CONTEXT = 32768
SMALL_SHA = "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e"


def verified(path, expected):
    try:
        with path.open("rb") as data:
            return hashlib.file_digest(data, "sha256").hexdigest() == expected
    except OSError:
        return False


small_installed = verified(SMALL_FILE, SMALL_SHA)
if options.cpu or options.small:
    if not small_installed:
        raise RuntimeError("Missing or unverified Qwen 1.5B model")
    MODEL, GGUF, CONTEXT = SMALL, SMALL_FILE, SMALL_CONTEXT
else:
    MODEL = "qwen3.5-4b-instruct"
    CONTEXT = 65536
    # unsloth/Qwen3.5-4B-GGUF, revision e87f176479d0855a907a41277aca2f8ee7a09523
    GGUF = ROOT / "Monosapiens-Full/models/Qwen3.5-4B-Q4_K_M.gguf"
    if not verified(GGUF, "00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4"):
        raise RuntimeError("Unexpected Qwen model fingerprint")
KEY = json.loads((ROOT / "Monosapiens-Full/private.json").read_text("utf-8-sig"))["model"]
if not isinstance(KEY, str) or not KEY.strip():
    raise RuntimeError("Missing local model token")

# Both engines use DLLs from the same isolated runtime as win_model.py.
dlls = SOURCE / "speech/whisper-b5907"
gpu = llm = None


def load_cpu():
    """Allocate the second engine only when chosen. Called on its one worker."""
    global search_path, libs, LlamaGrammar, llm, format_prompt
    search_path = os.add_dll_directory(str(dlls))
    libs = [ctypes.WinDLL(str(dlls / name)) for name in ("vcomp140.dll", "msvcp140.dll")]
    from llama_cpp import Llama, LlamaGrammar
    from llama_cpp.llama_chat_format import Jinja2ChatFormatter

    loaded = Llama(model_path=str(SMALL_FILE), n_ctx=SMALL_CONTEXT, n_threads=6,
                   n_threads_batch=8, n_batch=512, verbose=False)
    # This particular GGUF ships a double opening brace in its tool example.
    template = loaded.metadata["tokenizer.chat_template"].replace('{{"name": <function-name>', '{"name": <function-name>')
    format_prompt = Jinja2ChatFormatter(template=template, bos_token="", eos_token="<|im_end|>")
    llm = loaded


# A single context reuses common system and tool tokens on consecutive turns.
worker = ThreadPoolExecutor(max_workers=1)
generation = asyncio.Lock()


class GPU:
    """Local llama.cpp child with a separate, per-launch internal key.

    Only text completions pass through. No UI, external tool execution,
    request-selected URLs, models, server paths, or direct proxying.
    """

    def __init__(self):
        self.slots = 1 if options.small else 2
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        self.key = secrets.token_hex(32)
        allowed = {"WINDIR", "SYSTEMROOT", "PROGRAMDATA", "APPDATA", "LOCALAPPDATA",
                   "TEMP", "TMP", "SYSTEMDRIVE", "USERPROFILE", "HOMEDRIVE", "HOMEPATH"}
        env = {k: v for k, v in os.environ.items() if k in allowed}
        env.update(PATH=str(dlls) + ";" + os.environ["PATH"], LLAMA_API_KEY=self.key)
        cmd = [str(ENGINE), "-m", str(GGUF), "-a", MODEL, "--host", "127.0.0.1",
               "--port", str(self.port), "--no-ui", "--no-ui-mcp-proxy", "--no-slots",
               "--no-chat-input-special", "-np", str(self.slots), "-ngl", "99", "--device", "Vulkan0",
               "-c", str(CONTEXT * self.slots), "-cram", "0", "--jinja", "--log-disable",
               "--no-kv-unified", "--no-cache-idle-slots", "--no-cont-batching", "--cache-prompt",
               "--no-context-shift", "--ctx-checkpoints", "3", "--checkpoint-min-step", "1024",
               "-b", "1024", "-ub", "256",
               "--reasoning", "off", "--chat-template-kwargs", '{"enable_thinking":false}']
        self.proc = subprocess.Popen(cmd, env=env, cwd=ENGINE.parent,
                                     creationflags=subprocess.CREATE_NO_WINDOW,
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(360):
                if self.proc.poll() is not None:
                    break
                conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=1)
                try:
                    conn.request("GET", "/props", headers={"Authorization": "Bearer " + self.key})
                    response = conn.getresponse()
                    if response.status == 200:
                        props = json.load(response)
                        actual = props["default_generation_settings"]["n_ctx"]
                        count = props["total_slots"]
                        if actual != CONTEXT or count != self.slots:
                            raise RuntimeError(f"GPU context mismatch. Requested {self.slots} x {CONTEXT}, got {count} x {actual}.")
                        print(f"Vulkan model {MODEL}, verified {count} slots of {actual} tokens", flush=True)
                        return
                except (OSError, http.client.HTTPException):
                    pass
                finally:
                    conn.close()
                time.sleep(.25)
            raise RuntimeError("Local Vulkan model unavailable.")
        except BaseException:
            self.close()
            raise

    def close(self):
        if self.proc.poll() is None:
            self.proc.terminate()
            self.proc.wait(timeout=5)

    def forward(self, body):
        # Use the standard OpenAI subset only, not llama-server-specific controls.
        allowed = {"model", "tools", "tool_choice", "temperature", "top_p", "stream",
                   "max_tokens", "stop", "seed", "stream_options", "response_format",
                   "presence_penalty", "frequency_penalty", "parallel_tool_calls"}
        data = {k: v for k, v in body.items() if k in allowed and v is not None}
        # Keep chat and filing prefixes resident in separate GPU contexts.
        # Clients cannot select a slot or override the server cache policy.
        tools = data.get("tools") or []
        filing = not tools or any(t.get("function", {}).get("name") == "file_entries" for t in tools)
        data["id_slot"] = int(self.slots > 1 and filing)
        data["cache_prompt"] = True
        data["max_tokens"] = min(CONTEXT, max(1, int(body.get("max_completion_tokens")
                                                       or body.get("max_tokens") or 512)))
        data.setdefault("temperature", .2)
        data["messages"] = messages_for_api(body)
        if self.proc.poll() is not None:
            raise HTTPException(503, "GPU model offline")
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=600)
        try:
            conn.request("POST", "/v1/chat/completions", body=encode(data).encode(),
                         headers={"Authorization": "Bearer " + self.key, "Content-Type": "application/json"})
            response = conn.getresponse()
            headers = {"Cache-Control": "no-store"}
            if data.get("stream") and response.status == 200:
                def finish():
                    response.close()
                    conn.close()
                return StreamingResponse(iter(response.readline, b""), media_type="text/event-stream",
                                         headers=headers, background=BackgroundTask(finish))
            content = response.read()
            conn.close()
            return Response(content, status_code=response.status, media_type="application/json", headers=headers)
        except (OSError, http.client.HTTPException) as exc:
            conn.close()
            raise HTTPException(503, "GPU inference failed") from exc


@asynccontextmanager
async def lifespan(_app):
    # Uvicorn reraises Ctrl+Break after shutdown. Release the GPU before then.
    try:
        yield
    finally:
        if gpu is not None:
            gpu.close()
        if llm is not None:
            await asyncio.get_running_loop().run_in_executor(worker, llm.close)
        worker.shutdown(wait=False)


async def authenticate(request: Request):
    if request.headers.get("host") not in {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}:
        raise HTTPException(403, "Local requests only")
    auth = request.headers.get("authorization", "").encode()
    if not secrets.compare_digest(auth, ("Bearer " + KEY).encode()):
        raise HTTPException(401, "Missing or invalid model key")


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None,
              dependencies=[Depends(authenticate)], lifespan=lifespan)
info = dict(id=MODEL, object="model", created=int(time.time()), owned_by="local",
            context_length=CONTEXT, max_model_len=CONTEXT)
installed = {MODEL: info}
if small_installed:
    installed[SMALL] = dict(info, id=SMALL, context_length=SMALL_CONTEXT, max_model_len=SMALL_CONTEXT)


@app.get("/v1/models")
async def models():
    return dict(object="list", data=list(installed.values()))


def selected(name):
    if not isinstance(name, str):
        raise HTTPException(404, "Unknown model")
    if options.small or options.cpu:
        if name != MODEL:
            raise HTTPException(404, "Unknown model")
        return "local", MODEL, ""
    try:
        return resolve_model(name)
    except ValueError:
        raise HTTPException(404, "Model not selected or no longer available") from None
    except (OSError, RuntimeError):
        raise HTTPException(503, "Unable to load model settings") from None


@app.get("/v1/models/{name}")
async def model(name: str):
    provider, choice, _ = selected(name)
    if provider == "local":
        if choice not in installed:
            raise HTTPException(404, "Local model unavailable")
        return dict(installed[choice], id=name)
    return dict(info, id=name, owned_by=provider)


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def normalize(row):
    role = row["role"]
    content = row.get("content") or ""
    if isinstance(content, list):
        if not all(x.get("type") in ("text", "input_text") for x in content):
            raise ValueError("Text input only")
        content = "\n".join(x["text"] for x in content)
    if not isinstance(content, str) or role not in ("system", "developer", "assistant", "user", "tool"):
        raise ValueError("Invalid message")
    # Do not allow message text to supply ChatML role boundaries.
    message = {"role": "system" if role == "developer" else role,
               "content": content.replace("<|im_start|>", "").replace("<|im_end|>", "")}
    if role == "assistant" and row.get("tool_calls"):
        calls = []
        for tool in row["tool_calls"]:
            fn = tool["function"]
            args = fn["arguments"]
            calls.append(dict(name=fn["name"], arguments=json.loads(args) if isinstance(args, str) else args))
        message["tool_calls"] = calls
    return message


def messages_for_api(body):
    messages = []
    for row in body["messages"]:
        m = normalize(row)
        if m.get("tool_calls"):
            m["tool_calls"] = row["tool_calls"]
        if m["role"] == "tool":
            m["tool_call_id"] = row.get("tool_call_id", "")
        messages.append(m)
    return messages


def prepare(body):
    if llm is None:
        try:
            load_cpu()
        except (OSError, ImportError, ValueError, RuntimeError):
            raise HTTPException(503, "CPU model failed to load") from None
    messages = [normalize(m) for m in body["messages"]]
    if not messages:
        raise ValueError("Empty chat")
    choice = body.get("tool_choice", "auto")
    tools = [] if choice == "none" else (body.get("tools") or [])
    names = {t["function"]["name"]: t["function"] for t in tools if t["type"] == "function"}
    prompt = format_prompt(messages=messages, tools=tools).prompt
    forced, grammar = None, None
    if isinstance(choice, dict) or choice == "required":
        if isinstance(choice, dict) or len(names) == 1:
            forced = choice["function"]["name"] if isinstance(choice, dict) else next(iter(names))
            schema = names[forced].get("parameters") or {"type": "object"}
            prompt += '<tool_call>\n{"name": ' + encode(forced) + ', "arguments": '
            grammar = LlamaGrammar.from_json_schema(encode(schema), verbose=False)
        else:
            if not names:
                raise ValueError("No tools supplied")
            prompt += "<tool_call>\n"
    fmt = body.get("response_format") or {}
    if not tools and fmt.get("type") in ("json_object", "json_schema"):
        schema = (fmt.get("json_schema") or {}).get("schema") or fmt.get("schema") or {"type": "object"}
        grammar = LlamaGrammar.from_json_schema(encode(schema), verbose=False)
    tokens = llm.tokenize(prompt.encode(), add_bos=False, special=True)
    if len(tokens) >= SMALL_CONTEXT:
        raise HTTPException(400, f"Context length exceeded ({SMALL_CONTEXT} tokens)")
    stop = body.get("stop") or []
    stop = [stop] if isinstance(stop, str) else stop
    limit = int(body.get("max_completion_tokens") or body.get("max_tokens") or 512)
    params = dict(prompt=tokens, grammar=grammar, stream=True, stop=["<|im_end|>", "<|im_start|>", *stop],
                  temperature=float(body.get("temperature", .2)), top_p=float(body.get("top_p", .95)),
                  max_tokens=min(max(1, limit), SMALL_CONTEXT - len(tokens)), seed=body.get("seed"))
    return params, names, forced, choice == "required"


def call_delta(raw, names, forced):
    try:
        if raw.lstrip().startswith('{{"name"'):
            raw = raw.lstrip()[1:]
        value = json.loads(raw)
        name, args = (forced, value) if forced else (value["name"], value["arguments"])
        if isinstance(args, str):
            args = json.loads(args)
        if name in names and isinstance(args, dict):
            return dict(id="call_" + uuid4().hex, type="function",
                        function=dict(name=name, arguments=encode(args)))
    except (ValueError, KeyError, TypeError):
        pass
    return None


def generate(params, names, forced, required):
    """Keep partial function syntax out of visible text. Emit declared calls only."""
    pending = "<tool_call>\n" if required and not forced else ""
    tag = "<tool_call>"
    reason = "stop"
    output = []
    for result in llm.create_completion(**params):
        choice = result["choices"][0]
        reason = choice.get("finish_reason") or reason
        piece = choice["text"]
        if not piece:
            continue
        output.append(piece)
        pending += piece
        if forced or (names and tag in pending):
            continue
        if names and "<" in pending and tag.startswith(pending[pending.rindex("<"):]):
            continue
        yield {"content": pending}
        pending = ""
    calls = []
    if names and pending:
        if forced:
            calls = [call_delta(pending, names, forced)]
        else:
            matches = re.findall(r"<tool_call>(.*?)</tool_call>", pending, re.S)
            calls = [call_delta(v, names, None) for v in matches]
        if calls and all(calls):
            yield {"tool_calls": calls}
            reason = "tool_calls"
            pending = ""
    if pending:
        yield {"content": pending}
    n = len(params["prompt"])
    count = len(llm.tokenize("".join(output).encode(), add_bos=False))
    yield {"finish": reason, "usage": dict(prompt_tokens=n, completion_tokens=count, total_tokens=n+count)}


@app.post("/v1/chat/completions")
async def complete(request: Request):
    body = await request.json()
    if not isinstance(body, dict):
        raise HTTPException(400, "Invalid request")
    name = body.get("model")
    provider, choice, key = selected(name)
    try:
        if provider != "local":
            messages = messages_for_api(body)
            try:
                return await asyncio.to_thread(forward_cloud, provider, choice, key, body, messages)
            except HTTPException as primary:
                # Only an explicit cloud selection may use the owner's fallbacks.
                try:
                    backups = fallback_models(name)
                except (OSError, RuntimeError, ValueError):
                    raise primary from None
                for provider, choice, key in backups:
                    if provider == "local":
                        return await local_completion(choice, body)
                    try:
                        return await asyncio.to_thread(forward_cloud, provider, choice, key, body, messages)
                    except HTTPException:
                        continue
                raise
        return await local_completion(choice, body)
    except (ValueError, KeyError, TypeError, AttributeError) as exc:
        raise HTTPException(400, "Invalid messages, tools or generation parameters") from exc


async def local_completion(choice, body):
    if choice not in installed:
        raise HTTPException(404, "Local model unavailable")
    body = dict(body, model=choice)
    if choice == MODEL and gpu is not None:
        return await asyncio.to_thread(gpu.forward, body)
    if choice != SMALL:
        raise HTTPException(503, "GPU model offline")
    loop = asyncio.get_running_loop()
    async with generation:
        args = await loop.run_in_executor(worker, prepare, body)
    common = dict(id="chatcmpl-" + uuid4().hex, created=int(time.time()), model=choice)

    async def events():
        async with generation:
            result = generate(*args)
            while True:
                delta = await loop.run_in_executor(worker, next, result, None)
                if delta is None:
                    break
                yield delta

    async def stream():
        def frame(delta, reason=None, usage=None):
            choices = [] if usage else [dict(index=0, delta=delta, finish_reason=reason)]
            obj = dict(common, object="chat.completion.chunk", choices=choices)
            if usage:
                obj["usage"] = usage
            return "data: " + encode(obj) + "\n\n"
        yield frame({"role": "assistant"})
        async for delta in events():
            if "finish" in delta:
                yield frame({}, delta["finish"])
                if (body.get("stream_options") or {}).get("include_usage"):
                    yield frame({}, usage=delta["usage"])
            else:
                for i, tool in enumerate(delta.get("tool_calls", [])):
                    tool["index"] = i
                yield frame(delta)
        yield "data: [DONE]\n\n"

    if body.get("stream"):
        return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control":"no-store"})
    message = {"role": "assistant", "content": ""}
    async for delta in events():
        if "finish" in delta:
            choice = dict(index=0, message=message, finish_reason=delta["finish"])
            return dict(common, object="chat.completion", choices=[choice], usage=delta["usage"])
        if "tool_calls" in delta:
            message.update(tool_calls=delta["tool_calls"], content=message["content"] or None)
        else:
            message["content"] += delta["content"]


if __name__ == "__main__":
    if not options.cpu:
        gpu = GPU()
    try:
        uvicorn.run(app, host="127.0.0.1", port=PORT, access_log=False, proxy_headers=False)
    finally:
        if gpu:
            gpu.close()
