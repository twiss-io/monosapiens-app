"""Which AI model Monosapiens uses for typing and for voice, chosen from the person's sign-ins.

Run with Hermes's own Python (models.sh finds it). Typing is the Monosapiens profile's own model
(Hermes config model.provider / model.default). Voice is pinned in the voice server's settings
(hermes.voice_provider / voice_model in server/config/server.yaml); empty means "same as typing".

  models.sh list --json                     signed-in subscriptions, each with its models, plus
                                            the current typing and voice choice
  models.sh set typing PROVIDER MODEL       switch typing
  models.sh set voice PROVIDER MODEL        switch voice ("" "" = same as typing), restarts voice
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

PROFILE_NAME = "monosapiens"
PROFILE = Path(os.path.expanduser(os.environ.get("MS_PROFILE_HOME", f"~/.hermes/profiles/{PROFILE_NAME}")))
SERVER_YAML = Path(os.path.expanduser(os.environ.get(
    "MS_SERVER_YAML", "~/.monosapiens/app/server/config/server.yaml")))
HERMES = os.path.expanduser("~/.local/bin/hermes")
LABELS = {"openai-codex": "ChatGPT", "anthropic": "Claude", "nous": "Nous Portal",
          "openrouter": "OpenRouter", "openai-api": "OpenAI API"}


# ---- pure helpers (tested) ----

def model_choices(live: list[str], static: list[str], current: str) -> list[str]:
    """The current model first, then the live list, then Hermes's built-in list, no repeats."""
    out: list[str] = []
    for m in ([current] if current else []) + list(live) + list(static):
        if m and m not in out:
            out.append(m)
    return out


def _voice_line(key: str, value: str) -> str:
    return f"  voice_{key}: {value if value else chr(34) * 2}"


def set_voice(yaml_text: str, provider: str, model: str) -> str:
    """server.yaml with only hermes.voice_provider / voice_model changed."""
    for key, value in (("provider", provider), ("model", model)):
        yaml_text = re.sub(rf"(?m)^  voice_{key}:.*$", _voice_line(key, value), yaml_text)
    return yaml_text


def get_voice(yaml_text: str) -> tuple[str, str]:
    def one(key):
        m = re.search(rf"(?m)^  voice_{key}:\s*(.*)$", yaml_text)
        return (m.group(1).strip().strip('"').strip("'") if m else "")
    return one("provider"), one("model")


# ---- talking to Hermes ----

def hermes(*args: str) -> str:
    r = subprocess.run([HERMES, "-p", PROFILE_NAME, *args], capture_output=True, text=True, timeout=60)
    return r.stdout


def signed_in() -> list[str]:
    return re.findall(r"(?m)^([a-z0-9-]+) \(\d+ credentials?\)", hermes("auth", "list"))


def config_get(key: str) -> str:
    lines = [l.strip() for l in hermes("config", "get", key).splitlines() if l.strip()]
    return lines[-1] if lines else ""


def list_models() -> dict:
    os.environ["HERMES_HOME"] = str(PROFILE)
    sys.path.insert(0, sys.argv[1])
    import hermes_bootstrap  # noqa: F401
    from hermes_cli.models import curated_models_for_provider, static_catalog

    typing = {"provider": config_get("model.provider"), "model": config_get("model.default")}
    vp, vm = get_voice(SERVER_YAML.read_text()) if SERVER_YAML.exists() else ("", "")
    subs = []
    for pid in signed_in():
        try:
            live = [m for m, _ in curated_models_for_provider(pid)]
        except Exception:          # offline or the provider's list failed: built-in list still works
            live = []
        current = typing["model"] if pid == typing["provider"] else (vm if pid == vp else "")
        subs.append({"provider": pid, "label": LABELS.get(pid, pid),
                     "models": model_choices(live, static_catalog(pid), current)[:40]})
    return {"subscriptions": subs, "typing": typing, "voice": {"provider": vp, "model": vm}}


def set_typing(provider: str, model: str) -> None:
    for key, value in (("model.provider", provider), ("model.default", model)):
        subprocess.run([HERMES, "-p", PROFILE_NAME, "config", "set", key, value],
                       capture_output=True, timeout=60, check=True)


def set_voice_choice(provider: str, model: str) -> None:
    SERVER_YAML.write_text(set_voice(SERVER_YAML.read_text(), provider, model))
    subprocess.run(["/bin/launchctl", "kickstart", "-k", f"gui/{os.getuid()}/com.monosapiens.voice"],
                   capture_output=True, timeout=30)


def main() -> None:
    args = [a for a in sys.argv[2:] if a != "--json"]
    try:
        if args[:1] == ["list"]:
            print(json.dumps(list_models()), flush=True)
        elif args[:2] == ["set", "typing"] and len(args) == 4:
            set_typing(args[2], args[3]); print(json.dumps({"ok": True}))
        elif args[:2] == ["set", "voice"] and len(args) == 4:
            set_voice_choice(args[2], args[3]); print(json.dumps({"ok": True}))
        else:
            print(json.dumps({"ok": False, "message": "usage: list | set typing|voice PROVIDER MODEL"}))
            sys.exit(2)
    except Exception as e:  # one plain line for the app, never a traceback
        print(json.dumps({"ok": False, "message": f"{type(e).__name__}: {e}"}))
        sys.exit(1)


if __name__ == "__main__":
    main()
