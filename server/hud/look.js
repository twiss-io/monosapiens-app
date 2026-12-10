/* Appearance (Settings → Monosapiens → Appearance) and desktop alerts (→ Notifications & quiet hours).
   Loaded first, so the HUD paints in the chosen look: the last look is kept in localStorage and applied at
   once, then refreshed from the server. */
(function () {
  const root = document.documentElement;
  const KEY = "ms-look";
  function apply(l) {
    window.MS_LOOK = l || {};
    root.dataset.accent = l.accent || "gold";
    root.dataset.text = l.text_size || "normal";
    root.dataset.motion = l.reduce_motion ? "reduce" : "full";
    root.dataset.stars = l.starfield === false ? "off" : "on";
  }
  try { apply(JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { apply({}); }
  window.MS_refreshLook = async function () {
    try {
      const r = await fetch("/api/hud/look");
      if (!r.ok) return;
      const l = await r.json();
      localStorage.setItem(KEY, JSON.stringify(l));
      apply(l);
    } catch {}
  };
  window.MS_refreshLook();

  // 12h / 24h: every time shown with an hour follows the setting.
  const orig = Date.prototype.toLocaleTimeString;
  Date.prototype.toLocaleTimeString = function (loc, opts) {
    const c = (window.MS_LOOK || {}).clock;
    if (c && (!opts || opts.hour || opts.timeStyle)) opts = { ...(opts || {}), hour12: c === "12h" };
    return orig.call(this, loc, opts);
  };

  // Desktop alerts: only when switched on, the browser allows them, and it isn't quiet hours.
  let state = { at: 0, quiet: false, desktop: false, sound: false };
  async function now() {
    if (Date.now() - state.at < 60000) return state;
    try { const r = await fetch("/api/notify/now"); if (r.ok) state = { ...(await r.json()), at: Date.now() }; } catch {}
    return state;
  }
  function chime() {
    try {
      const a = new AudioContext(), o = a.createOscillator(), g = a.createGain();
      o.frequency.value = 880; o.type = "sine"; g.gain.setValueAtTime(.0001, a.currentTime);
      g.gain.exponentialRampToValueAtTime(.12, a.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + .6);
      o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + .65);
    } catch {}
  }
  window.MS_alert = async function (title, body, tag) {
    const s = await now();
    if (!s.desktop || s.quiet || !("Notification" in window) || Notification.permission !== "granted") return false;
    try { new Notification(title, { body, tag: tag || title, icon: "assets/avatar.jpg" }); } catch { return false; }
    if (s.sound) chime();
    return true;
  };
  window.MS_alertPermission = async function () {
    if (!("Notification" in window)) return "unsupported";
    if (Notification.permission === "default") return await Notification.requestPermission();
    return Notification.permission;
  };
  window.MS_alertsChanged = () => { state.at = 0; };
})();
