"""Connect a person's own Google account to Monosapiens through Hermes's google-workspace add-on.

Hermes does the Google work: its setup.py stores the client file, makes the sign-in link,
exchanges the code and keeps the token (all inside the monosapiens profile). This helper only
drives it, and catches Google's answer so nobody copies an address. Browsers refuse Hermes's
default return address (http://localhost:1: port 1 is on every browser's blocked list), so we
keep Hermes's session (state, PKCE) and only point its return address at a free local port,
using the redirect_uri field Hermes's pending-session file already carries.

Usage (run by connect-google.sh with Hermes's own Python; argv[1] is the Hermes agent dir):
  status | find-file | store PATH | sign-in      add --json for one JSON object per line
Events: status{state}, file{path}, stored, open{url}, paste_needed, done{today}, error{message, step}
The client file, auth code and token are never printed.
"""
from __future__ import annotations

import json
import os
import re
import runpy
import select
import socket
import subprocess
import sys
import time
import webbrowser
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

LOOPBACK = {"127.0.0.1", "::1", "::ffff:127.0.0.1"}
WAIT_SECONDS = 300
DONE_PAGE = (b"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\n\r\n"
             b"<!doctype html><meta charset=utf-8><title>Monosapiens</title>"
             b"<body style='font:18px -apple-system;background:#17111b;color:#f2ebe3;text-align:center;padding-top:20vh'>"
             b"<h1 style='color:#ffc36b'>Got it</h1><p>Go back to Monosapiens Setup to finish. You can close this tab.</p>")
NOT_FOUND = b"HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"


# ---- pure helpers (unit-tested) ----
def newest_client_file(folder: Path) -> Path | None:
    """Newest client_secret*.json in *folder* that is a Desktop ("installed") Google client."""
    found = []
    for p in Path(folder).glob("client_secret*.json"):
        try:
            if "installed" in json.loads(p.read_text(encoding="utf-8")):
                found.append(p)
        except (OSError, ValueError):
            continue
    return max(found, key=lambda p: p.stat().st_mtime, default=None)


def callback_url(request_line: str, peer_ip: str, expected_state: str, port: int) -> str | None:
    """The redirect URL Hermes's --auth-code expects, if this request is Google's answer from this Mac."""
    if peer_ip not in LOOPBACK:
        return None
    parts = request_line.split()
    if len(parts) < 2 or parts[0] != "GET":
        return None
    query = parse_qs(urlparse(parts[1]).query)
    if "code" not in query or query.get("state", [None])[0] != expected_state:
        return None
    return f"http://localhost:{port}{parts[1]}"


def error_step(message: str) -> int | None:
    """Which guide step fixes this Google error (None: no specific step)."""
    m = message.lower()
    if "has not been used" in m or "is disabled" in m or "accessnotconfigured" in m:
        return 2
    if "access_denied" in m or "blocked" in m:
        return 4
    if "invalid_client" in m or "not a google oauth client" in m:
        return 5
    return None


def with_redirect(auth_url: str, redirect: str) -> str:
    """Hermes's sign-in link with only its return address changed."""
    u = urlparse(auth_url)
    q = parse_qs(u.query, keep_blank_values=True)
    q["redirect_uri"] = [redirect]
    return urlunparse(u._replace(query=urlencode(q, doseq=True)))


def client_file_problem(path: Path) -> str | None:
    """Why this file can't be used (None if it's a Desktop app client)."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return "That file wasn't found."
    except (OSError, ValueError):
        return "That isn't a Google client file."
    if not isinstance(data, dict) or "installed" not in data:
        if isinstance(data, dict) and "web" in data:
            return "This is a Web client. In step 5 choose the type Desktop app, then download that file."
        return "That isn't a Google client file."
    return None


def clean_path(text: str) -> str:
    """A path as typed or dragged into Terminal: quotes, backslash-escaped spaces and ~ handled."""
    t = text.strip()
    if len(t) >= 2 and t[0] == t[-1] and t[0] in "'\"":
        t = t[1:-1]
    else:
        t = re.sub(r"\\(.)", r"\1", t)
    return os.path.expanduser(t)


def pasted_callback(text: str) -> tuple[str | None, str | None]:
    """(address for Hermes, None) or (None, why not) for an address pasted from the browser."""
    text = text.strip()
    q = parse_qs(urlparse(text).query)
    if "error" in q:
        return None, f"Google said: {q['error'][0]}"
    if "code" not in q:
        return None, "No sign-in address was pasted. Press Sign in again."
    return text, None


# ---- talking to the app ----
AS_JSON = "--json" in sys.argv
FAILED = False                             # any error event makes the process exit 1


def say(event: str, **kw) -> None:
    global FAILED
    FAILED = FAILED or event == "error"
    if AS_JSON:
        print(json.dumps({"event": event, **kw}), flush=True)
        return
    text = {
        "status": lambda: f"Google: {kw.get('state')}",
        "file": lambda: f"Found: {kw['path']}" if kw.get("path") else "No client file found in Downloads.",
        "stored": lambda: "✓ Client file saved.",
        "open": lambda: f"Opening Google sign-in in your browser:\n{kw['url']}",
        "paste_needed": lambda: "Paste the address from your browser's address bar:",
        "done": lambda: f"✓ Connected. {kw.get('today', 0)} events today.",
        "error": lambda: f"✗ {kw.get('message')}",
    }[event]()
    print(text, flush=True)


# ---- Hermes ----
PROFILE = Path(os.path.expanduser(os.environ.get("MS_PROFILE_HOME", "~/.hermes/profiles/monosapiens")))
SETUP = PROFILE / "skills/productivity/google-workspace/scripts/setup.py"
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else None


def run_setup(*args: str) -> tuple[int, str]:
    """Run Hermes's setup.py in this process; return (exit code, what it printed)."""
    buf, saved = StringIO(), sys.argv
    sys.argv = [str(SETUP), *args]
    code = 0
    try:
        with redirect_stdout(buf), redirect_stderr(buf):
            runpy.run_path(str(SETUP), run_name="__main__")
    except SystemExit as e:
        code = e.code if isinstance(e.code, int) else (0 if e.code is None else 1)
    except Exception as e:  # noqa: BLE001  (report Hermes's failure, never crash the app's screen)
        buf.write(f"ERROR: {e}\n")
        code = 1
    finally:
        sys.argv = saved
    return code, buf.getvalue()


def first_line(out: str, *prefixes: str) -> str:
    """The first safe status line from setup.py's output (never tokens or codes)."""
    for line in out.splitlines():
        if line.strip().startswith(prefixes):
            return line.strip()
    return ""


def fail(message: str) -> None:
    say("error", message=message, step=error_step(message))


def status() -> None:
    if (PROFILE / "google_token.json").exists() and run_setup("--check")[0] == 0:
        say("status", state="connected")
    elif (PROFILE / "google_client_secret.json").exists():
        say("status", state="has_client")
    else:
        say("status", state="new")


def find_file() -> None:
    p = newest_client_file(Path.home() / "Downloads")
    say("file", path=str(p) if p else None)


def store(path: str) -> None:
    path = clean_path(path)
    problem = client_file_problem(Path(path))
    if problem:
        return say("error", message=problem, step=5)
    code, out = run_setup("--client-secret", path)
    if code == 0 and first_line(out, "OK:"):
        say("stored")
    else:
        msg = first_line(out, "ERROR:").removeprefix("ERROR:").strip() or "That file couldn't be used."
        say("error", message=msg, step=error_step(msg) or 5)


def listen() -> tuple[list[socket.socket], int]:
    """Sockets on one free port, on this Mac's own addresses only (127.0.0.1 and ::1, since
    browsers may resolve "localhost" to either). ([], 0) if none could be opened."""
    if os.environ.get("MS_GOOGLE_NO_LISTEN") == "1":
        return [], 0
    socks, port = [], 0
    for fam, host in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")):
        s = socket.socket(fam, socket.SOCK_STREAM)
        try:
            if fam == socket.AF_INET6:
                s.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
            s.bind((host, port))
            s.listen(4)
            port = s.getsockname()[1]
            socks.append(s)
        except OSError:
            s.close()
    return socks, (port if socks else 0)


def wait_for_google(socks: list[socket.socket], state: str, port: int) -> tuple[str | None, str | None]:
    """(callback URL, None) on success, (None, error) if Google refused or time ran out."""
    deadline = time.monotonic() + WAIT_SECONDS
    try:
        while time.monotonic() < deadline:
            ready, _, _ = select.select(socks, [], [], 1.0)
            for s in ready:
                try:
                    conn, addr = s.accept()
                    with conn:
                        conn.settimeout(5)
                        line = conn.recv(8192).decode("latin-1").split("\r\n", 1)[0]
                        url = callback_url(line, addr[0], state, port)
                        if url:
                            conn.sendall(DONE_PAGE)
                            return url, None
                        q = parse_qs(urlparse(line.split()[1] if len(line.split()) > 1 else "").query)
                        if addr[0] in LOOPBACK and q.get("state", [None])[0] == state and "error" in q:
                            conn.sendall(DONE_PAGE.replace(b"Got it", b"Google said no").replace(b"to finish", b"to try again"))
                            return None, f"Google said: {q['error'][0]}"
                        conn.sendall(NOT_FOUND)
                except OSError:      # a dropped or half-open connection: keep waiting
                    continue
        return None, "No answer from Google in 5 minutes. Press Sign in again."
    finally:
        for s in socks:
            s.close()


def sign_in() -> None:
    code, out = run_setup("--auth-url")
    url = next((l.strip() for l in out.splitlines() if l.strip().startswith("https://")), "")
    if code != 0 or not url:
        return fail(first_line(out, "ERROR:").removeprefix("ERROR:").strip() or "Couldn't start Google sign-in.")
    pending_path = PROFILE / "google_oauth_pending.json"
    try:
        pending = json.loads(pending_path.read_text())
        state = pending["state"]
    except (OSError, ValueError, KeyError):
        return fail("Couldn't start Google sign-in (no pending session).")

    socks, port = listen()
    if socks:
        # Same Hermes session, only the return address moved to our port (Hermes reads it back).
        redirect = f"http://localhost:{port}/"
        pending["redirect_uri"] = redirect
        fd = os.open(pending_path, os.O_WRONLY | os.O_TRUNC | os.O_CREAT, 0o600)   # stays private, as Hermes writes it
        with os.fdopen(fd, "w") as f:
            json.dump(pending, f)
        url = with_redirect(url, redirect)
    say("open", url=url)
    if not AS_JSON:
        webbrowser.open(url)
    if socks:
        callback, err = wait_for_google(socks, state, port)
    else:
        say("paste_needed")
        callback, err = pasted_callback(sys.stdin.readline())
    if err:
        return fail(err)

    code, out = run_setup("--auth-code", callback)
    if code != 0:
        return fail(first_line(out, "ERROR:").removeprefix("ERROR:").strip() or "Google sign-in didn't finish.")
    code, out = run_setup("--check-live")
    if code != 0:
        return fail(first_line(out, "LIVE_CHECK_FAILED:").removeprefix("LIVE_CHECK_FAILED:").strip()
                    or "Signed in, but Google didn't answer a test request.")
    say("done", today=sync_calendar())


def sync_calendar() -> int:
    """Run the profile's calendar sync once (as Hermes cron would) and count today's events."""
    try:
        from pm.environments import project_python   # the Python Hermes cron uses: it has Google's libraries
        py = str(project_python(ROOT))
    except Exception:  # noqa: BLE001
        py = sys.executable
    script = PROFILE / "scripts/ms_calendar_sync.py"
    env = {**os.environ, "HERMES_HOME": str(PROFILE)}
    env.pop("PYTHONPATH", None)
    try:
        subprocess.run([py, str(script)], env=env, capture_output=True, timeout=90)
    except (OSError, subprocess.SubprocessError):
        return 0      # connected anyway; the 15-minute sync job will fill the calendar
    vault = Path(os.path.expanduser(os.environ.get("MONOSAPIENS_VAULT", "~/monosapiens")))
    try:
        return len(json.loads((vault / ".cache/calendar-today.json").read_text()).get("events", []))
    except (OSError, ValueError, AttributeError):
        return 0


def main() -> None:
    args = [a for a in sys.argv[2:] if a != "--json"]
    if ROOT is None or not args:
        sys.exit("usage: connect_google.py <hermes-agent dir> status|find-file|store PATH|sign-in [--json]")
    os.environ["HERMES_HOME"] = str(PROFILE)     # every Hermes call below writes to this profile only
    sys.path.insert(0, str(ROOT))
    try:
        import hermes_bootstrap  # noqa: F401  (puts Hermes's own libraries on the path, as its launcher does)
    except ImportError as e:
        return fail(f"Hermes isn't ready ({e}).")
    if not SETUP.exists():
        return fail("Hermes's Google add-on isn't in the Monosapiens profile. Run the installer again.")
    cmd = args[0]
    if cmd == "status":
        status()
    elif cmd == "find-file":
        find_file()
    elif cmd == "store" and len(args) > 1:
        store(args[1])
    elif cmd == "sign-in":
        sign_in()
    else:
        fail(f"Unknown command: {cmd}")


if __name__ == "__main__":
    main()
    sys.exit(1 if FAILED else 0)
