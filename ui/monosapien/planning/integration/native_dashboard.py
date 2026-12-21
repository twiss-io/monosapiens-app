"""Open the installed Hermes dashboard only on this PC and only for this profile."""
from __future__ import annotations

import json
import os
from pathlib import Path
import socket
import subprocess
import threading
import time

import psutil
import requests

BASE = Path(os.environ["LOCALAPPDATA"]) / "Monosapiens-Full"
HOME = BASE / "home"
PROFILE = HOME / ".hermes/profiles/monosapiens"
EXE = BASE / "agent314/Scripts/python.exe"
PORT = 18766
ROOT = f"http://127.0.0.1:{PORT}"
_lock = threading.Lock()
_account_lock = threading.Lock()
_account_cache = (None, 0, {})
_login_lock = threading.Lock()
_login = None


def environment():
    keep = {"SYSTEMROOT", "SYSTEMDRIVE", "WINDIR", "PROGRAMDATA", "TEMP", "TMP",
            "APPDATA", "LOCALAPPDATA", "COMSPEC", "PATH", "PATHEXT", "PROGRAMFILES",
            "PROGRAMFILES(X86)", "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE"}
    env = {k: v for k, v in os.environ.items() if k.upper() in keep}
    env.update(USERPROFILE=str(HOME), HOME=str(HOME), HERMES_HOME=str(PROFILE),
               MONOSAPIENS_VAULT=str(BASE / "Vault"), MONOSAPIENS_HOME=str(HOME / ".monosapiens"),
               HERMES_NO_TELEMETRY="1", HERMES_SKIP_UPDATE_CHECK="1",
               HERMES_WEB_DIST=str(BASE / "hermes-agent/hermes_cli/web_dist"),
               NO_PROXY="127.0.0.1,localhost", VIRTUAL_ENV=str(EXE.parents[1]),
               PATH=str(EXE.parent) + os.pathsep + os.environ["PATH"])
    return env


def account_models():
    """Ask Hermes for model IDs only. Auth is owned by the isolated Hermes profile."""
    global _account_cache
    auth = PROFILE / "auth.json"
    with _account_lock:
        try:
            version = auth.stat().st_mtime_ns
        except FileNotFoundError:
            _account_cache = (None, 0, {})
            return {}
        if _account_cache[0] == version and time.monotonic() < _account_cache[1]:
            return dict(_account_cache[2])
        code = """import json, hermes_bootstrap
from hermes_cli.auth import get_codex_auth_status
from hermes_cli.models import static_catalog
from hermes_cli.web_server_oauth import _anthropic_pool_status
catalog = {}
offline = False
try:
    if get_codex_auth_status().get('logged_in'):
        # Let Hermes discover the subscriptions using its own credential routing.
        # Its offline list deliberately omits newer account-specific models.
        try:
            from hermes_cli.models import provider_model_ids
            from hermes_cli.models_catalog_static import CuratedFallbackModels
            rows = provider_model_ids('openai-codex', force_refresh=True)
            offline = not rows or isinstance(rows, CuratedFallbackModels)
        except Exception:
            rows = None
            offline = True
        catalog['openai-codex'] = rows or static_catalog('openai-codex')
except Exception:
    pass
try:
    state = _anthropic_pool_status() or {}
    if state.get('logged_in') and not state.get('inherited'):
        catalog['hermes-anthropic'] = static_catalog('anthropic')
except Exception:
    pass
print(json.dumps([catalog, offline]))
"""
        try:
            r = subprocess.run([EXE, "-I", "-B", "-X", "utf8", "-c", code],
                               capture_output=True, stdin=subprocess.DEVNULL, cwd=PROFILE, env=environment(), timeout=15,
                               creationflags=subprocess.CREATE_NO_WINDOW, check=True)
            items, offline = json.loads(r.stdout.splitlines()[-1])
            if (type(offline) is not bool or not isinstance(items, dict) or set(items) - {"openai-codex", "hermes-anthropic"}
                    or not all(isinstance(v, list) and all(isinstance(x, str) for x in v)
                               for v in items.values())):
                return {}
        except (OSError, IndexError, ValueError, subprocess.SubprocessError):
            return {}
        if offline:
            items["codexOffline"] = True
        _account_cache = (version, time.monotonic() + (5 if offline else 45), items)
        return dict(items)


def codex_models():
    return account_models().get("openai-codex", [])


def claude_models():
    return account_models().get("hermes-anthropic", [])


def open_claude_terminal():
    """Only the owner can invoke this fixed, interactive Hermes command.

    Its console belongs to Hermes. No stdin, output, codes, callbacks, browser
    URLs or tokens pass between the CLI and the HTTP server.
    """
    global _login
    with _login_lock:
        if _login is not None and _login.poll() is None:
            raise ValueError("Hermes is already open. Finish in its terminal, then refresh.")
        if account_models().get("hermes-anthropic"):
            raise ValueError("Claude is already connected. Manage your account under Keys in the Hermes dashboard.")
        _login = subprocess.Popen(
            [str(EXE), "-I", "-B", "-X", "utf8", "-m", "hermes_cli.main",
             "auth", "add", "anthropic", "--type", "oauth"],
            cwd=PROFILE, env=environment(), close_fds=True,
            creationflags=subprocess.CREATE_NEW_CONSOLE)


_subscription_lock = threading.Lock()
_subscription_worker = None
_subscription_started = 0.0
_subscription_result = "idle"
_subscription_timeout = 300
_subscription_script = Path(__file__).resolve().with_name("subscription_login.py")


def _callback_available():
    # The registered Codex callback is fixed. Avoid the CLI's interactive
    # device-code fallback when a different login is already using this port.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            probe.bind(("127.0.0.1", 1455))
        return True
    except OSError:
        return False


def _subscription_state():
    """Called under _subscription_lock. Hermes owns the grant and callback."""
    global _subscription_worker, _subscription_result, _account_cache
    if _subscription_worker is not None:
        elapsed = time.monotonic() - _subscription_started
        if _subscription_worker.poll() is None:
            if elapsed > _subscription_timeout + 30 and not _subscription_worker.stdin.closed:
                _subscription_result = "expired"
                _subscription_worker.stdin.close()
            return "pending"
        _subscription_worker.stdin.close()
        _subscription_worker = None
        if _subscription_result == "pending":
            _subscription_result = "expired" if elapsed >= _subscription_timeout else "failed"
        with _account_lock:
            _account_cache = (None, 0, {})
    # An exit code alone does not prove a grant was saved. Ask the profile.
    if account_models().get("openai-codex"):
        _subscription_result = "idle"
        return "connected"
    return _subscription_result


def subscription_login_status() -> str:
    with _subscription_lock:
        try:
            return _subscription_state()
        except (OSError, subprocess.SubprocessError):
            return "failed"


def subscription_login_start() -> str:
    """Start one user-requested, PC-local browser sign-in. No URL crosses the API."""
    global _subscription_worker, _subscription_started, _subscription_result
    with _subscription_lock:
        try:
            state = _subscription_state()
            if state in ("connected", "pending"):
                return state
            if not _callback_available():
                return "busy"
            # The CLI prints a one-time authorization URL. Discard all its
            # output including errors, which may contain account details.
            _subscription_worker = subprocess.Popen(
                [EXE, "-I", "-B", "-X", "utf8", _subscription_script, str(_subscription_timeout)],
                cwd=PROFILE, env=environment(), creationflags=subprocess.CREATE_NO_WINDOW,
                stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            _subscription_started = time.monotonic()
            _subscription_result = "pending"
            _subscription_worker.stdin.write(b"1")
            _subscription_worker.stdin.flush()
            return "pending"
        except (OSError, subprocess.SubprocessError):
            _subscription_result = "failed"
            return _subscription_result


def subscription_login_cancel() -> str:
    global _subscription_result
    with _subscription_lock:
        try:
            if _subscription_worker is not None and _subscription_worker.poll() is None:
                _subscription_result = "cancelled"
                # Only close this worker's control pipe. The existing browser,
                # any other login and the Hermes gateway are never terminated.
                _subscription_worker.stdin.close()
                try:
                    _subscription_worker.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    return "pending"
            return _subscription_state()
        except (OSError, subprocess.SubprocessError):
            return "failed"


ARGS = ["-I", "-B", "-X", "utf8", "-m", "hermes_cli.main", "dashboard",
        "--isolated", "--skip-build", "--no-open", "--host", "127.0.0.1", "--port", str(PORT)]


def _owner():
    for conn in psutil.net_connections(kind="tcp"):
        if conn.status != "LISTEN" or conn.laddr.port != PORT:
            continue
        if conn.laddr.ip == "127.0.0.1" and conn.pid:
            proc = psutil.Process(conn.pid)
            # The Windows venv redirector spawns its base interpreter.
            parent = proc.parent()
            launched = (Path(proc.cmdline()[0]).resolve() == EXE.resolve() or
                        (parent and Path(parent.exe()).resolve() == EXE.resolve() and
                         parent.cmdline()[1:] == ARGS))
            if launched and proc.cmdline()[1:] == ARGS and Path(proc.cwd()) == PROFILE:
                return proc.pid
        raise RuntimeError("The dashboard port is already in use by another application.")
    return None


def ensure_running():
    with _lock:
        child = None
        if not _owner():
            with (BASE / "dashboard.launch.log").open("ab") as log:
                child = subprocess.Popen([EXE, *ARGS], cwd=PROFILE, env=environment(),
                                         stdin=subprocess.DEVNULL, stdout=log, stderr=log,
                                         creationflags=subprocess.CREATE_NO_WINDOW)
        with requests.Session() as http:
            http.trust_env = False
            for _ in range(75):
                if child and child.poll() is not None:
                    break
                if _owner():
                    try:
                        res = http.get(ROOT + "/env", timeout=2, allow_redirects=False)
                        if res.status_code == 200 and "text/html" in res.headers.get("Content-Type", ""):
                            return ROOT
                    except requests.RequestException:
                        pass
                time.sleep(.3)
        raise RuntimeError("Hermes Settings could not start. Check dashboard.launch.log on this PC.")
