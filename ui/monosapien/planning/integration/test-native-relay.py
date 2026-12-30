"""Local test with a throwaway HTTP service, in-memory Site and Node WebCrypto.

Run with the Windows trial interpreter. No account, vault or running service required.
"""
import base64
from concurrent.futures import ThreadPoolExecutor, wait
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import secrets
import subprocess
import sys
import threading
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import trial_pc
from trial_pc import remote_actions

SAMPLE_KEY = secrets.token_hex(32)
STUDY = "/api/vault/study-image?name=study-" + "a" * 32 + ".jpg"


class LocalAPI(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    visits = []
    marker = "windows"

    def log_message(self, *args):
        pass

    def do_GET(self):
        key = self.headers.get("X-Jarvis-Token")
        code = 200
        if key is None:
            assert self.path == "/api/native/health"
            code = 401
            data = {"ok": False}
        else:
            assert key == SAMPLE_KEY
            self.visits.append((self.command, self.path))
            data = {
                "/api/native/health": {"ok": True, "platform": "windows", "native": True},
                "/api/life": {"ok": True, "vault": "private directory", "today": "2026-12-18"},
                "/api/chat": {"ok": True, "text": "Recorded once."},
                "/api/chats/ms_20261218-a/messages": {"ok": True, "messages": []},
                "/api/sources": {"vault": True, "hermes": True, "credentials": "do not forward"},
                "/api/thread": {"ok": True, "unexpected": SAMPLE_KEY},
                STUDY: {"ok": True, "image": "data:image/jpeg;base64,/9j/2Q=="},
            }[self.path]
        body = json.dumps(data).encode()
        self.send_response(code)
        if self.marker != "windows":
            self.send_header("Connection", "close")
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Monosapiens-Native", self.marker)
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        assert self.path == "/api/chat"
        assert json.loads(self.rfile.read(int(self.headers["Content-Length"]))) == {"input": "Sample"}
        self.do_GET()


# The JS side sees a mock fetch. Only encrypted packets cross the local pipes.
CLIENT = r"""
const assert = require('node:assert/strict');
const input = require('node:readline').createInterface({input:process.stdin});
const lines = input[Symbol.asyncIterator]();
global.location = {origin:'https://unit.invalid'};
global.window = {
  crypto:global.crypto,
  monosapiensNative:true,
  async fetch(path, options) {
    if (path === '/session') return Response.json({key: process.argv[1], expires:Date.now()+60000});
    assert.equal(path,'/jobs');
    console.log(Buffer.from(options.body).toString('base64'));
    return new Response(Buffer.from((await lines.next()).value, 'base64'));
  }
};
require('./remote-client.js');
(async ()=>{
  const life = await window.trialFetch('/api/life');
  assert.equal(life.headers.get('X-Monosapiens-Native'), 'windows');
  assert.equal(life.headers.get('X-Monosapiens-Windows'), null);
  assert.deepEqual(await life.json(), {ok:true, today:'2026-12-18'});
  const chat = await window.trialFetch('/api/chat',{method:'POST', body:JSON.stringify({input:'Sample'})});
  assert.deepEqual(await chat.json(), {ok:true, text:'Recorded once.'});
  assert.equal((await window.trialFetch('/api/chat/approvals')).status,403);
  const socket = new window.TrialSocket();
  const ids = [];
  await new Promise((resolve,reject)=>{
    socket.onopen=()=>{
      socket.send(JSON.stringify({type:'start',format:'pcm_s16le',channels:1,sample_rate:16000}));
      socket.send(new ArrayBuffer(640));
      socket.send(JSON.stringify({type:'stop'}));
    };
    socket.onmessage=({data})=>{
      if(typeof data!=='string')return;
      const e=JSON.parse(data);
      if(e.type==='error')reject(Error('Voice failure'));
      if(e.type==='open_view'){assert.equal(e.view,'pillar');ids.push(e.id)}
      if(e.type==='done')resolve();
    };
  });
  assert.deepEqual(ids,['03','12']);
})().catch(err=>{console.error(err.message); process.exitCode=1}).finally(()=>input.close());
"""


def checks(port):
    conn = trial_pc.Connection({"host": "localhost", "pc": "offline", "token": "offline"}, True, native=SAMPLE_KEY)
    conn.port = port

    def execute(path, method="GET", body=""):
        return conn.dispatch({"native": True, "method": method, "path": path, "body": body})

    # Fail closed on port reuse, wrong transport or administrative requests.
    LocalAPI.marker = "other"
    assert execute("/api/life")["status"] == 503 and not LocalAPI.visits
    LocalAPI.marker = "windows"
    assert conn.dispatch({"path": "/api/life", "method": "GET", "body": ""})["status"] == 409
    for path in ["/api/chat/approvals", "/api/system", "/api/settings/app", "/api/settings/keys",
                 "/api/connections", "/api/machines", "/api/plugins", "/api/chats/../messages",
                 "/hud/cockpit/memory-lane.html", "/api/vault/boards"]:
        assert execute(path)["status"] == 403
    assert execute("/api/vault/boards", "PUT", "{}")["status"] == 403
    for path in ["/api/chat/approvals/abc", "/api/automations", "/api/calendar", "/api/settings/app"]:
        assert execute(path, "POST", "{}")["status"] == 403
    for path in [STUDY + "&name=other", STUDY.replace("study-a", "study-A"),
                 STUDY.replace(".jpg", ".png"), STUDY.replace("=study-", "=../study-")]:
        assert execute(path)["status"] == 403
    assert execute(STUDY, "POST", "{}")["status"] == 403
    assert not LocalAPI.visits
    assert execute(STUDY)["status"] == 200
    assert execute("/api/native/health")["status"] == 200
    assert execute("/api/chats/ms_20261218-a/messages")["status"] == 200
    assert execute("/api/thread")["status"] == 502
    assert "credentials" not in execute("/api/sources")["body"]

    public = conn.key.public_key().public_bytes(trial_pc.Encoding.X962, trial_pc.PublicFormat.UncompressedPoint)
    args = ["node", "-e", CLIENT, base64.b64encode(public).decode()]
    # Simulate a turn taking longer than one worker request, without actually waiting 18s.
    pending = [True]

    def simulated_wait(futures, timeout):
        if pending:
            pending.pop()
            return set(), futures
        return wait(futures, timeout=timeout)

    class Voice:
        def __init__(self, *args, **kw):
            def view(number, **values):
                return dict(type='open_view', view='pillar', id=number, **values)
            self.messages = iter([
                dict(type='transcript', text='Sample question'), dict(type='run_started',run_id='run'),
                view('03'), view(3), view('11',source='chat'), view('07',conversation='elsewhere'),
                view('rec-person-any'), view('99'), view('01',run_id='wrong'), view('12',run_id='run'),
                dict(type='done',timing={'response_text':'Sample reply'})
            ])
        def __enter__(self):
            return self
        def __exit__(self, *args):
            pass
        def send(self, data):
            pass
        def recv(self, **args):
            return json.dumps(next(self.messages))

    with ThreadPoolExecutor(max_workers=1) as conn.turn_pool, patch.object(trial_pc, "wait", simulated_wait), patch.object(remote_actions, "connect", Voice):
        with subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, cwd=HERE) as browser:
            def site(path, body=None):
                if body is None:
                    return packet
                browser.stdin.write(base64.b64encode(body) + b"\n")
                browser.stdin.flush()
            conn.site = site
            for line in browser.stdout:
                packet = base64.b64decode(line, validate=False)
                assert b"Sample" not in packet
                conn.job(secrets.token_hex(16))
            assert browser.wait(timeout=5) == 0
    assert len(conn.seen) == 5 and not conn.turns
    assert LocalAPI.visits.count(("POST", "/api/chat")) == 1
    print("Native identity, redaction, encrypted client, long turn, single submission and voice pillar routing passed.")


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), LocalAPI) as service:
        threading.Thread(target=service.serve_forever, daemon=True).start()
        try:
            with patch.object(remote_actions, "_NATIVE_PORT", service.server_port):
                checks(service.server_port)
        finally:
            service.shutdown()
