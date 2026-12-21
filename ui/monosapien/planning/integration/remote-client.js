// Inline only in the private Windows trial. The host authenticates the
// browser. The relay gets encrypted request/response bytes, never a vault URL.
(() => {
  'use strict';
  const send = window.fetch.bind(window);
  const native = window.monosapiensNative === true;
  const transport = {
    credentials: 'same-origin', mode: 'same-origin', redirect: 'error',
    cache: 'no-store', referrerPolicy: 'no-referrer'
  };
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', {fatal:true});
  const curve = {name:'ECDH', namedCurve:'P-256'};
  const cipher = {name:'AES-GCM', length:256};
  const maxAudio = 90 * 16000 * 2;
  const expired = 'This private link has expired. Open a fresh link to reconnect.';
  const expiredError = () => Object.assign(new Error(expired), {name:'SessionExpired'});
  let session, pending;
  // Each browser profile gets its own random credential. Send it only inside
  // the encrypted request, never as a QR value, URL, header or chat input.
  const storageKey = 'monosapien.companion.v1';
  let browserKey, revoked = false, checking = false, leaving = false;
  const makeKey = () => encode(crypto.getRandomValues(new Uint8Array(32)))
      .replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '');
  function credential() {
    if (!browserKey) {
      try { browserKey = window.localStorage.getItem(storageKey); } catch {}
      if (!/^[a-zA-Z0-9_-]{43}$/.test(browserKey || '')) browserKey = makeKey();
    }
    return browserKey;
  }
  function lockBrowser() {
    if (leaving) return;
    leaving = true;
    document.documentElement.style.visibility = 'hidden';
    window.location.replace('/?open=pair');
  }
  if (native) {
    window.monoPair = async function(action, data) {
      if (action !== 'request' && action !== 'status') throw Error('Unknown pairing action.');
      if (action === 'request') {
        if (revoked) { browserKey = makeKey(); revoked = false; }
        try {
          window.localStorage.setItem(storageKey,credential());
          if (window.localStorage.getItem(storageKey)!==browserKey) throw Error();
        } catch { throw Error('Allow storage in this browser to remember the pairing.'); }
      }
      const res = await job('/api/companion/'+action, action==='status'?'GET':'POST',
        data ? JSON.stringify(data) : '', AbortSignal.timeout(30000));
      const result = await res.json();
      if (!res.ok) throw Error(result.message || 'Could not contact your PC.');
      revoked = result.status === 'revoked';
      return result;
    };
    window.watchCompanion = function() {
      const check = async () => {
        if (document.hidden || checking || leaving) return;
        checking = true;
        try {
          const state = await window.monoPair('status');
          if (state.required && state.status !== 'paired') lockBrowser();
        } catch (err) {
          if (err.name === 'SessionExpired') lockBrowser();
        } finally { checking = false; }
      };
      setInterval(check, 20000);
      document.addEventListener('visibilitychange',check);
      window.addEventListener('pageshow',e=>{ if(e.persisted) void check(); });
    };
  }

  function decode(value) {
    const bytes = atob(value);
    return Uint8Array.from(bytes, c => c.charCodeAt(0));
  }
  function encode(bytes) {
    // Use a multiple of three so only the final piece has base64 padding.
    const result = [];
    for (let i=0; i<bytes.length; i+=24576) {
      result.push(btoa(String.fromCharCode(...bytes.subarray(i, i+24576))));
    }
    return result.join('');
  }
  async function getSession() {
    if (session && session.until > Date.now()) return session;
    if (!pending) {
      pending = (async () => {
        if (!window.crypto?.subtle) throw Error('Open the private HTTPS link in your browser.');
        const res = await send('/session', {...transport, signal:AbortSignal.timeout(10000)});
        if (!res.ok) throw [401,403,410].includes(res.status)?expiredError():Error('The connection is unavailable. Try again.');
        const {key, expires} = await res.json();
        if (!Number.isFinite(expires) || expires <= Date.now()) throw expiredError();
        const bytes = decode(key);
        if (bytes.length !== 65 || bytes[0] !== 4) throw Error('Invalid session key.');
        const peer = await crypto.subtle.importKey('raw', bytes, curve, false, []);
        // One short-lived in-memory public key for parallel dashboard reads.
        return session = {peer, until:Math.min(expires, Date.now()+5000)};
      })().finally(() => {pending = null});
    }
    return pending;
  }

  function response(status, body) {
    return new Response([204,205,304].includes(status) ? null : body, {
      status, headers:{'Content-Type':'application/json',
        ...(native ? {'X-Monosapiens-Native':'windows'} : {'X-Monosapiens-Windows':'trial'})}
    });
  }

  async function job(path, method, body, signal) {
    let request = {path, method, body, native};
    const stop = performance.now() + 180000;
    for (;;) {
      if (native) request.device = credential();
      const result = await exchange(request, signal);
      if (native && result.pairingRequired) {
        lockBrowser();
        throw Error('Pair this browser from the desktop.');
      }
      if (native && result.status === 202 && /^[a-f0-9]{48}$/.test(result.pending)) {
        if (performance.now() >= stop) throw Error('Check your conversation before resending.');
        // A long turn stays on the PC. Retrieve only its receipt using a new
        // encrypted exchange for each poll. Never send the original input twice.
        request = {native, pending:result.pending};
        continue;
      }
      if (!Number.isInteger(result.status) || typeof result.body !== 'string') {
        throw Error('Unexpected response from the PC.');
      }
      return response(result.status, result.body);
    }
  }

  async function exchange(request, signal) {
    signal.throwIfAborted();
    const {peer} = await getSession();
    signal.throwIfAborted();
    const keys = await crypto.subtle.generateKey(curve, false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({name:'ECDH', public:peer}, keys.privateKey,
                                            cipher, false, ['encrypt','decrypt']);
    const pub = await crypto.subtle.exportKey('raw', keys.publicKey);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = encoder.encode(JSON.stringify(request));
    const sealed = await crypto.subtle.encrypt({name:'AES-GCM',iv}, key, data);
    const packet = new Uint8Array(65 + 12 + sealed.byteLength);
    packet.set(new Uint8Array(pub));
    packet.set(iv, 65);
    packet.set(new Uint8Array(sealed), 77);
    signal.throwIfAborted();
    // Never retry a submission. The PC might already have filed it.
    const reply = await send('/jobs', {...transport, signal, method:'POST',
      headers:{'Content-Type':'application/octet-stream'}, body:packet});
    if (reply.status !== 200) {
      session = null;
      throw [401,403,410].includes(reply.status) ? expiredError() :
                  Error('Couldn’t reach the Windows PC. Check the connection.');
    }
    const payload = new Uint8Array(await reply.arrayBuffer());
    if (payload.length < 28) throw Error('Incomplete response from the PC.');
    const plain = await crypto.subtle.decrypt(
      {name:'AES-GCM', iv:payload.subarray(0,12)}, key, payload.subarray(12));
    signal.throwIfAborted();
    return JSON.parse(decoder.decode(plain));
  }

  window.trialFetch = async function trialFetch(path, options={}) {
    if (typeof path !== 'string' || !path.startsWith('/api/') ||
        !new URL(path, location.origin).pathname.startsWith('/api/')) {
      throw Error('Unavailable endpoint.');
    }
    const method = (options.method || 'GET').toUpperCase();
    let body = options.body ?? '';
    if (body instanceof Blob && method === 'POST' && (path.startsWith('/api/vault/upload?name=') || path==='/api/trial/transcribe')) {
      if (body.size > 2097152) return response(413, JSON.stringify({ok:false,message:'Choose a file under 2 MB for remote access.'}));
      body = encode(new Uint8Array(await body.arrayBuffer()));
    }
    if (typeof body !== 'string') {
      return response(415, JSON.stringify({ok:false,
        message:'Unsupported file type.'}));
    }
    return job(path, method, body, options.signal || AbortSignal.timeout(native ? 185000 : 145000));
  };

  // The microphone worklet still produces 16 kHz signed PCM chunks. Keep them
  // in memory only and submit a single encrypted turn when the arrow is tapped.
  class TrialSocket {
    constructor() {
      this.readyState = 0;
      this.binaryType = 'arraybuffer';
      this.bufferedAmount = 0;
      this.parts = [];
      this.length = 0;
      this.controller = new AbortController();
      getSession().then(() => {
        if (this.readyState !== 0) return;
        this.readyState = 1;
        this.onopen?.(new Event('open'));
      }).catch(() => {
        if (this.readyState !== 0) return;
        this.onerror?.(new Event('error'));
        this.close();
      });
    }
    close() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      this.parts.length = this.length = 0;
      this.controller.abort();
      queueMicrotask(() => this.onclose?.(new Event('close')));
    }
    emit(data) {
      if (this.readyState === 1) this.onmessage?.(new MessageEvent('message', {
        data:data instanceof ArrayBuffer ? data : JSON.stringify(data)
      }));
    }
    fail(message) {
      this.emit({type:'error',message});
      this.close();
    }
    send(packet) {
      if (this.readyState !== 1) return;
      if (packet instanceof ArrayBuffer) {
        if (!this.recording || this.length + packet.byteLength > maxAudio) {
          this.fail('Keep the recording under 90 seconds.');
          return;
        }
        this.parts.push(new Uint8Array(packet));
        this.length += packet.byteLength;
        return;
      }
      const cmd = JSON.parse(packet);
      if (cmd.type === 'stop_run') return this.close();
      if (cmd.type === 'start' && !this.started && cmd.sample_rate === 16000 &&
          cmd.format === 'pcm_s16le' && cmd.channels === 1) {
        this.started = this.recording = true;
        return;
      }
      if (cmd.type === 'stop' && this.recording) {
        this.recording = false;
        void this.submit();
        return;
      }
      this.fail('Unsupported voice request.');
    }
    async submit() {
      try {
        if (!this.length) {
          // Let the worklet's stop handler finish before reporting silence.
          await Promise.resolve();
          return this.fail('No transcript detected.');
        }
        const bytes = new Uint8Array(this.length);
        let offset = 0;
        for (const part of this.parts) {
          bytes.set(part, offset);
          offset += part.length;
        }
        this.parts.length = this.length = 0;
        const reply = await job('/voice', 'POST', encode(bytes), this.controller.signal);
        const result = await reply.json();
        if (this.readyState !== 1) return;
        if (!reply.ok || result.ok === false) {
          return this.fail(result.message || result.error || 'Voice unavailable.');
        }
        if (!result.transcript?.trim()) return this.fail('No transcript detected.');
        this.emit({type:'transcript', text:result.transcript});
        if (Array.isArray(result.pillars)) for (const id of result.pillars) {
          if (typeof id==='string' && /^(?:0[1-9]|1[0-2])$/.test(id))
            this.emit({type:'open_view', view:'pillar', id});
        }
        const pcm = decode(result.sound || '');
        for (let i=0; i<pcm.length && this.readyState === 1; i+=16000) {
          this.emit(pcm.slice(i, i+16000).buffer);
        }
        this.emit({type:'done',timing:{response_text:result.text || ''}});
        this.close();
      } catch {
        if (this.readyState === 1) this.fail('Could not finish the voice turn.');
      }
    }
  }
  Object.assign(TrialSocket, {CONNECTING:0, OPEN:1, CLOSING:2, CLOSED:3});
  window.TrialSocket = TrialSocket;
})();
