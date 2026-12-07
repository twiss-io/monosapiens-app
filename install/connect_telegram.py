"""Give the Monosapiens profile its own Telegram bot by QR code, using Hermes's managed-bot pairing.

Run with Hermes's own Python (connect-telegram.sh finds it). The person scans the QR, taps
"Create Bot" in Telegram, and the new bot's token comes back once from the Hermes onboarding
service. We save it to the monosapiens profile with an allowlist of just that person, then
restart the gateway so the bot comes online.

--json prints one JSON object per line for the Setup app:
  {"event": "qr", "link": ..., "qr": ...}   show this
  {"event": "done", "bot": "@name"}          connected
  {"event": "error", "message": ...}         stopped; nothing was saved
Without --json it prints a terminal QR instead.

`token` mode uses a bot the person already made in @BotFather: the key arrives on stdin (never
the command line), we check it with Telegram, then wait for the owner to send the bot /start so
we learn their Telegram ID and lock the bot to them.
  {"event": "waiting_start", "bot": "@name", "link": "https://t.me/name"}   ask them to send /start
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

AS_JSON = "--json" in sys.argv
PROFILE = Path(os.path.expanduser(os.environ.get("MS_PROFILE_HOME", "~/.hermes/profiles/monosapiens")))
HERMES = os.path.expanduser("~/.local/bin/hermes")


def restart_gateway(run=None) -> str | None:
    """Restart Hermes so the new bot comes online. None if it worked, else a warning to show."""
    run = run or (lambda: subprocess.run([HERMES, "gateway", "restart"], capture_output=True, timeout=120))
    try:
        ok = run().returncode == 0
    except (OSError, subprocess.SubprocessError):
        ok = False
    return None if ok else ("The bot is saved, but Hermes didn't restart, so it may be offline. "
                            "Restart Hermes (or log out and in) to bring it online.")


def find_start_sender(updates: list) -> int | None:
    """Telegram ID of whoever first sent /start to the bot in a private chat."""
    for u in updates:
        m = u.get("message") or {}
        if (m.get("chat") or {}).get("type") == "private" and (m.get("text") or "").startswith("/start"):
            sender = (m.get("from") or {}).get("id")
            if sender:
                return sender
    return None


def api_problem(resp: dict) -> str | None:
    """Plain words for a failed Telegram API answer (None if it worked)."""
    if resp.get("ok"):
        return None
    code, desc = resp.get("error_code"), (resp.get("description") or "").lower()
    if code in (401, 404):
        return "Telegram didn't accept that bot key. Copy it again from @BotFather."
    if code == 409 and "webhook" in desc:
        return ("This bot is connected to a webhook (another service uses it). Remove that, "
                "or make a new bot, then try again.")
    if code == 409:
        return "Another program is already running this bot. Stop it, or make a new bot, then try again."
    return f"Telegram said: {resp.get('description') or 'unknown error'}"


def tg(token: str, method: str, **params) -> dict:
    url = f"https://api.telegram.org/bot{token}/{method}"
    data = urllib.parse.urlencode(params).encode() if params else None
    try:
        with urllib.request.urlopen(url, data=data, timeout=40) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:          # Telegram puts the reason in the error body
        try:
            return json.loads(e.read())
        except ValueError:
            return {"ok": False, "description": f"HTTP {e.code}"}
    except (OSError, ValueError):
        return {"ok": False, "description": "Couldn't reach Telegram. Check your internet."}


def say(event, **kw):
    if AS_JSON:
        print(json.dumps({"event": event, **kw}), flush=True)
    elif event == "error":
        print(f"✗ {kw['message']}", flush=True)
    elif event == "waiting_start":
        print(f"Now open {kw['link']} in Telegram and send /start (waiting…)", flush=True)
    elif event == "done":
        print(f"✓ Connected. Message {kw['bot']} on Telegram to talk to Monosapiens.", flush=True)
        if kw.get("warning"):
            print(f"  ! {kw['warning']}", flush=True)


def main():
    os.environ["HERMES_HOME"] = str(PROFILE)     # every Hermes helper below now writes to this profile only
    sys.path.insert(0, sys.argv[1])              # Hermes install, e.g. ~/.hermes/hermes-agent
    try:
        import hermes_bootstrap  # noqa: F401  (puts Hermes's own libraries on the path, as its launcher does)
        from hermes_cli.config import save_env_value
        from hermes_cli.telegram_managed_bot import (
            create_pairing, poll_for_setup_result, render_qr_terminal, is_valid_telegram_bot_token)
    except ImportError as e:
        return say("error", message=f"This Hermes is too old for QR setup ({e}). Update Hermes and try again.")
    if not PROFILE.is_dir():
        return say("error", message="The Monosapiens profile isn't installed yet.")

    pairing = create_pairing(bot_name="Monosapiens")
    if not pairing:
        return say("error", message="Couldn't reach the Telegram pairing service. Check your internet and try again.")
    if AS_JSON:
        say("qr", link=pairing.deep_link, qr=pairing.qr_payload)
    else:
        print("\nScan with your phone's camera, then tap 'Create Bot' in Telegram:\n")
        print(render_qr_terminal(pairing.qr_payload) or "")
        print(f"Or open: {pairing.deep_link}\n", flush=True)

    result = poll_for_setup_result(None, pairing, timeout=float(os.environ.get("MS_TELEGRAM_TIMEOUT", "300")))
    if not result or not is_valid_telegram_bot_token(result.token):
        return say("error", message="No bot was created in time. Press Connect again to get a fresh code.")
    if not result.owner_user_id:
        # Without the owner's ID the bot would answer anyone who finds it: don't switch it on.
        return say("error", message="Telegram didn't tell us who owns the bot, so it wasn't switched on. Try again.")

    env_path = PROFILE / ".env"
    save_env_value("TELEGRAM_BOT_TOKEN", result.token, env_path=env_path)
    save_env_value("TELEGRAM_ALLOWED_USERS", str(result.owner_user_id), env_path=env_path)
    # Your chat is the home chat from the start: briefs and check-ins land here without /sethome.
    save_env_value("TELEGRAM_HOME_CHANNEL", str(result.owner_user_id), env_path=env_path)

    # The shared gateway reads each profile's .env at start: restart it so the bot comes online.
    warning = restart_gateway()
    time.sleep(1)
    bot = f"@{result.bot_username}" if result.bot_username else "your new bot"
    say("done", bot=bot, **({"warning": warning} if warning else {}))


def use_existing_bot():
    """Connect a bot the person already has. Nothing is saved until the owner sends /start."""
    os.environ["HERMES_HOME"] = str(PROFILE)
    sys.path.insert(0, sys.argv[1])
    try:
        import hermes_bootstrap  # noqa: F401
        from hermes_cli.config import save_env_value
    except ImportError as e:
        return say("error", message=f"Hermes couldn't be loaded ({e}).")
    if not PROFILE.is_dir():
        return say("error", message="The Monosapiens profile isn't installed yet.")
    if AS_JSON:
        token = sys.stdin.readline().strip()
    else:
        import getpass
        token = getpass.getpass("Bot key from @BotFather (hidden): ").strip()
    if not token:
        return say("error", message="No bot key was given.")

    me = tg(token, "getMe")
    if api_problem(me):
        return say("error", message=api_problem(me))
    name = me["result"].get("username") or ""
    # Skip anything sent to the bot before now, so an old /start from someone else can't claim it.
    old = tg(token, "getUpdates", timeout=0, offset=-1)
    if api_problem(old):
        return say("error", message=api_problem(old))
    offset = (old["result"][-1]["update_id"] + 1) if old["result"] else 0
    say("waiting_start", bot=f"@{name}", link=f"https://t.me/{name}")

    deadline = time.time() + float(os.environ.get("MS_TELEGRAM_TIMEOUT", "300"))
    owner = None
    while owner is None and time.time() < deadline:
        resp = tg(token, "getUpdates", timeout=25, offset=offset, allowed_updates='["message"]')
        if api_problem(resp):
            return say("error", message=api_problem(resp))
        if resp["result"]:
            owner = find_start_sender(resp["result"])
            offset = resp["result"][-1]["update_id"] + 1
    if owner is None:
        return say("error", message=f"No /start reached @{name} in time. Press Connect to try again.")
    tg(token, "getUpdates", timeout=0, offset=offset)     # mark what we read as handled
    tg(token, "sendMessage", chat_id=owner,
       text="Connected to Monosapiens. Only you can talk to this bot now.")

    env_path = PROFILE / ".env"
    save_env_value("TELEGRAM_BOT_TOKEN", token, env_path=env_path)
    save_env_value("TELEGRAM_ALLOWED_USERS", str(owner), env_path=env_path)
    save_env_value("TELEGRAM_HOME_CHANNEL", str(owner), env_path=env_path)
    warning = restart_gateway()
    say("done", bot=f"@{name}", **({"warning": warning} if warning else {}))


if __name__ == "__main__":
    use_existing_bot() if "token" in sys.argv[2:] else main()
