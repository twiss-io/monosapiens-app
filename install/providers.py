"""AI providers for the HUD's Settings → AI providers: Hermes's provider catalog, the accounts signed in per
provider, and the fallback chain. Runs with Hermes's own Python (providers.sh) so it can read Hermes's registry.

  providers.sh list                      everything the page shows, as JSON
  providers.sh add-key PROVIDER [LABEL]  API key on stdin (never on a command line)
  providers.sh remove PROVIDER TARGET    TARGET: credential index, id or label (from `list`)
  providers.sh fallbacks                 JSON list of {provider, model} on stdin; replaces the chain
"""
import json
import os
import re
import subprocess
import sys

PROFILE = os.environ.get("MS_PROFILE", "monosapiens")
# read and write THIS profile's config (load_config/save_config follow HERMES_HOME), not the default profile's
os.environ["HERMES_HOME"] = os.path.expanduser(f"~/.hermes/profiles/{PROFILE}")
sys.path.insert(0, sys.argv[1])
import hermes_bootstrap  # noqa: E402,F401
FEATURED = ["anthropic", "openai-codex", "openai-api", "gemini", "openrouter", "xai", "deepseek", "nous", "lmstudio",
            "ollama-cloud", "bedrock", "vertex", "azure-foundry", "huggingface", "fireworks", "deepinfra", "nvidia"]
# Subscriptions signed in with a browser (no key): the Setup app's sign-in handles these.
OAUTH = {"anthropic": "Claude Pro / Max", "openai-codex": "ChatGPT Plus / Pro", "nous": "Nous Portal",
         "qwen-oauth": "Qwen", "xai-oauth": "xAI (Grok)", "minimax-oauth": "MiniMax", "solstice-oauth": "Solstice"}
EXTRA = {"openrouter": {"name": "OpenRouter", "key_env": "OPENROUTER_API_KEY", "base_url": "https://openrouter.ai/api/v1"}}


def hermes(*args, stdin=None, timeout=90):
    return subprocess.run(["hermes", "-p", PROFILE, *args], input=stdin, capture_output=True, text=True, timeout=timeout)


def catalog() -> list:
    from hermes_cli.auth import PROVIDER_REGISTRY as R
    seen = {}
    for cfg in R.values():
        if cfg.id in seen:
            continue
        base = cfg.inference_base_url or ""
        seen[cfg.id] = {"id": cfg.id, "name": cfg.name or cfg.id, "key_env": (cfg.api_key_env_vars or [""])[0],
                        "base_url": base, "local": bool(re.match(r"https?://(127\.0\.0\.1|localhost)", base)),
                        "oauth": OAUTH.get(cfg.id, ""), "auth": "oauth" if cfg.id in OAUTH else "api_key"}
    for pid, e in EXTRA.items():
        seen.setdefault(pid, {"id": pid, "name": e["name"], "key_env": e["key_env"], "base_url": e["base_url"],
                              "local": False, "oauth": "", "auth": "api_key"})
    order = {p: i for i, p in enumerate(FEATURED)}
    return sorted(seen.values(), key=lambda p: (order.get(p["id"], 99), p["name"].lower()))


def accounts() -> dict:
    """`hermes auth list` → {provider: [{index, label, type, id, priority}]}."""
    out, cur = {}, None
    for line in hermes("auth", "list").stdout.splitlines():
        m = re.match(r"^([a-z0-9-]+) \((\d+) credentials?\):", line)
        if m:
            cur = out.setdefault(m.group(1), [])
            continue
        m = re.match(r"^\s+#(\d+)\s+(\S+)\s+(\S+)\s+id=(\S+)\s+priority=(\d+)", line)
        if m and cur is not None:
            cur.append({"index": int(m.group(1)), "label": m.group(2), "type": m.group(3), "id": m.group(4),
                        "priority": int(m.group(5)), "active": "←" in line})
    return out


def current() -> dict:
    from hermes_cli.config import load_config
    from hermes_cli.fallback_config import get_fallback_chain
    cfg = load_config() or {}
    model = cfg.get("model") or {}
    return {"typing": {"provider": model.get("provider", ""), "model": model.get("default", "")},
            "fallbacks": [{"provider": e["provider"], "model": e["model"]} for e in get_fallback_chain(cfg)]}


def set_fallbacks(chain: list) -> None:
    from hermes_cli.config import load_config, save_config
    clean = []
    for e in chain:
        p, m = str(e.get("provider", "")).strip(), str(e.get("model", "")).strip()
        if not re.fullmatch(r"[a-z0-9-]{2,40}", p) or not m or len(m) > 120 or "\n" in m:
            raise ValueError(f"bad fallback entry {e!r}")
        clean.append({"provider": p, "model": m})
    cfg = load_config() or {}
    cfg["fallback_providers"] = clean
    cfg.pop("fallback_model", None)
    save_config(cfg)


def main() -> None:
    cmd = sys.argv[2] if len(sys.argv) > 2 else "list"
    try:
        if cmd == "list":
            print(json.dumps({"ok": True, "providers": catalog(), "accounts": accounts(), **current()}))
        elif cmd == "add-key":
            provider, label = sys.argv[3], (sys.argv[4] if len(sys.argv) > 4 else "")
            key = sys.stdin.read().strip()
            if not re.fullmatch(r"[a-z0-9-]{2,40}", provider) or not key or "\n" in key or len(key) > 500:
                raise ValueError("a provider id and one API key are needed")
            args = ["auth", "add", provider, "--type", "api-key", "--api-key", key] + (["--label", label] if label else [])
            r = hermes(*args)
            if r.returncode:
                raise ValueError((r.stderr or r.stdout).strip().splitlines()[-1][:200] if (r.stderr or r.stdout).strip() else "Hermes refused the key")
            print(json.dumps({"ok": True}))
        elif cmd == "remove":
            r = hermes("auth", "remove", sys.argv[3], sys.argv[4])
            if r.returncode:
                raise ValueError((r.stderr or r.stdout).strip()[-200:] or "couldn't remove it")
            print(json.dumps({"ok": True}))
        elif cmd == "fallbacks":
            set_fallbacks(json.loads(sys.stdin.read() or "[]"))
            print(json.dumps({"ok": True}))
        else:
            raise ValueError(f"unknown command {cmd}")
    except (ValueError, IndexError, subprocess.SubprocessError) as e:
        print(json.dumps({"ok": False, "message": str(e)}))


if __name__ == "__main__":
    main()
