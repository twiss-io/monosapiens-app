"""Preview the HUD against a vault without the voice stack (no Whisper, Hermes or TLS).

    python3 server/scripts/dev_hud.py --vault /tmp/ms-sample-vault --port 8800

Serves server/hud/ plus /api/life and /api/sources from the given vault.
POST /api/dev/event {"kind":"checkin","pillars":["03"],"note":"..."} appends to
the ledger, so you can watch XP and level-up animations happen. Voice and chat
need the real server.py.
"""
import argparse
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
import life  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--vault", required=True)
ap.add_argument("--port", type=int, default=8800)
args = ap.parse_args()


class H(SimpleHTTPRequestHandler):
    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.startswith("/api/life"):
            return self._json(life.snapshot(args.vault))
        if self.path.startswith("/api/sources"):
            s = life.snapshot(args.vault)
            return self._json({"vault": s.get("ok", False), "calendar": bool(s.get("calendar", {}).get("synced")),
                               "hermes": False, "voice": False})
        if self.path.startswith("/api/"):
            return self._json({"error": "not in dev server"}, 404)
        return super().do_GET()

    def do_POST(self):
        if self.path == "/api/dev/event":
            n = int(self.headers.get("Content-Length") or 0)
            e = json.loads(self.rfile.read(n) or b"{}")
            return self._json(life.log_event(e.get("kind", "capture"), e.get("pillars", []), e.get("note", ""), args.vault))
        return self._json({"error": "not in dev server"}, 404)

    def log_message(self, *a):
        pass


srv = ThreadingHTTPServer(("127.0.0.1", args.port), partial(H, directory=str(HERE / "hud")))
print(f"HUD preview on http://127.0.0.1:{args.port}/index.html  (vault {args.vault})", flush=True)
srv.serve_forever()
