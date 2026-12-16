/* Settings page: models, voice and connections; API keys; your profile; usage; system health. */
(function () {
  const esc = MS.esc;
  /* Overview: a profile card, a control panel with the live state of each connection, and system health.
     Each tile opens the matching tab below (the detailed forms are unchanged). */
  const ic = n => MS.icon(n);
  async function overview(el) {
    el.className = "pgCanvas";
    el.innerHTML = `<div class="pgTitleRow"><span class="shIc">${ic("gear")}</span><div><h1>Settings</h1><p>Your profile, connections and the engine room.</p></div></div>
      <div class="stGrid"><p class="mEmpty">Checking everything…</p></div>`;
    const grid = el.querySelector(".stGrid");
    const [pf, cx, sy, ky, us] = await Promise.all(["/api/vault/doc/profile", "/api/connections", "/api/system", "/api/settings/keys", "/api/usage"].map(u => MS.api("GET", u)));
    if (!el.isConnected) return;
    const m = pf.ok ? pf.data.meta || {} : {}, c = cx.ok ? cx.data : {}, S = sy.ok ? sy.data : null, keys = ky.ok ? ky.data.keys : [];
    const L = (typeof LIFE !== "undefined" && LIFE) || {}, lv = (L.overall && L.overall.level) || 1;
    const model = c.models && c.models.typing && c.models.typing.model ? `${c.models.typing.model}` : "Not chosen";
    const tot = us.ok && us.data.llm ? us.data.llm.total || {} : {};
    const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n || 0);
    const google = c.google && c.google.state, gOn = google && !["new", "none", "missing"].includes(google);
    const tiles = [
      ["sliders", "Everything in Hermes", "Models, keys, MCP, channels, skills…", "Every Hermes setting", "hermes", true],
      ["gear", "Monosapiens", "Voice, speech, vault, HUD", "The app's own settings", "app", true],
      ["cube", "AI providers", "Claude, Gemini, OpenRouter…", "Accounts, keys, fallbacks", "providers", true],
      ["brain", "AI model", model, c.models && c.models.voice && c.models.voice.model ? `Voice: ${c.models.voice.model}` : "Typing and voice", "connections", !!(c.models && c.models.typing && c.models.typing.model)],
      ["mic", "Voice", c.elevenlabs && c.elevenlabs.key ? (c.elevenlabs.voice_name || "ElevenLabs") : "Not set", "Spoken replies", "connections", !!(c.elevenlabs && c.elevenlabs.key)],
      ["mic", "Speech", c.stt && c.stt.provider === "soniox" ? (c.stt.soniox_key ? "Soniox" : "Soniox · key missing") : "Whisper on this Mac", "Recognising your voice", c.stt && c.stt.provider === "soniox" && !c.stt.soniox_key ? "keys" : "app", !(c.stt && c.stt.provider === "soniox" && !c.stt.soniox_key)],
      ["mail", "Google", gOn ? "Connected" : "Not linked", "Calendar, Gmail, Drive", "connections", gOn],
      ["send", "Telegram", c.telegram && c.telegram.connected ? "Connected" : "Not connected", "Talk from your phone", "connections", !!(c.telegram && c.telegram.connected)],
      ["tool", "API keys", `${keys.filter(k => k.set).length} of ${keys.length} saved`, "Extra services", "keys", keys.some(k => k.set)],
      ["bars", "Usage", `${fmt(tot.turns)} turns`, `${fmt((tot.llm_in || 0) + (tot.llm_out || 0))} tokens so far`, "usage", true]];
    const svc = S ? [["Hermes", S.hermes.running, S.hermes.running ? "Running" : "Not running"], ["Voice server", S.voice.running, `Up ${Math.round(S.voice.uptime_s / 60)} min`],
                     ["Telegram", S.telegram.connected, S.telegram.connected ? "Bot connected" : "Not connected"], ["Your vault", S.vault.ok, S.vault.ok ? "Readable" : "Missing"]] : [];
    const healthy = svc.filter(x => x[1]).length, pct = svc.length ? Math.round(healthy / svc.length * 100) : 0;
    const demo = S && /-demo\/?$/.test(S.vault.path);
    grid.innerHTML = `<div class="mCard stProfile"><img src="assets/avatar.jpg" alt=""><h2>${esc(m.alias || "You")}</h2><span class="mTag gold">Lv. ${lv} · ${lv >= 10 ? "Strategist" : lv >= 5 ? "Pathfinder" : "Explorer"}</span>
        <div class="stChips">${String(m.focus || "").split(",").map(x => x.trim()).filter(Boolean).map(x => `<span class="mPill">${esc(x)}</span>`).join("") || `<span class="mEmpty">No focus areas yet</span>`}</div>
        <div class="stRows">${[["Initials", m.initials || "—"], ["Time zone", m.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone], ["With Monosapiens since", m.onboarded ? MS.when(m.onboarded) : "—"]]
          .map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join("")}</div>
        <button class="onbBtn" data-go="/settings/profile">Edit profile →</button><button class="mPill" data-onb>Run onboarding again</button></div>
      <div class="stMid"><div class="mHead stH">${ic("sliders")}<h3>Control Panel</h3></div><div class="stTiles">${tiles.map(([i, t, v, sub, go, on]) => `<div class="mCard stTile${on ? " on" : ""}" data-go="/settings/${go}">
          <span class="stLed"></span>${ic(i)}<b>${t}</b><em>${esc(v)}</em><small>${esc(sub)}</small></div>`).join("")}</div>
        <div class="mCard stVault"><div class="mHead">${ic("folder")}<h3>Your vault</h3>${demo ? `<span class="mTag gold" style="margin-left:auto">Demo data</span>` : ""}</div>
          <p class="stPath">${esc(S ? S.vault.path : "—")}</p><p class="mEmpty">${demo ? "The HUD is showing the demo vault. To go back to yours, run install/demo-vault.sh off." : "Everything Monosapiens knows lives here as plain files you own."}</p></div></div>
      <div class="mCard stHealth"><div class="mHead">${ic("heartpulse")}<h3>System Health</h3></div>
        <div class="tkRing stRing"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" stroke="rgba(255,255,255,.08)" stroke-width="11" fill="none"/>
          <circle cx="60" cy="60" r="50" stroke="${pct === 100 ? "#3fae6a" : "url(#goldGrad)"}" stroke-width="11" fill="none" stroke-linecap="round" stroke-dasharray="${pct * 3.14} 314" transform="rotate(-90 60 60)"/></svg>
          <div><b>${healthy}/${svc.length}</b><small>running</small></div></div>
        <div class="mList">${svc.map(([n, ok, d]) => `<div class="mRow"><span class="crChk${ok ? " on" : ""}">${ok ? "✓" : "✕"}</span><span class="grow">${n}</span><small>${esc(d)}</small></div>`).join("") || `<p class="mEmpty">${esc(sy.message || "Couldn't check.")}</p>`}</div>
        <div class="stBtns"><button class="mPill" data-r="hermes">Restart Hermes</button><button class="mPill" data-r="voice">Restart voice</button></div>
        <div class="mRow" data-go="/settings/system" style="cursor:pointer">${ic("bell")}<span class="grow">Recent warnings</span><b>${S ? S.errors.length : 0}</b></div></div>`;
    grid.querySelectorAll("[data-go]").forEach(x => (x.onclick = () => MS.go(x.dataset.go)));
    grid.querySelector("[data-onb]").onclick = () => MS.onboarding();
    grid.querySelectorAll("[data-r]").forEach(b => (b.onclick = async () => {
      if (!await MS.confirm(b.dataset.r === "hermes" ? "Restart Hermes? Telegram pauses for about 20 seconds." : "Restart the voice server? The HUD reconnects by itself.")) return;
      const res = await MS.api("POST", "/api/system/restart", { what: b.dataset.r });
      MS.toast(res.ok ? res.data.message : res.message, !res.ok);
      if (res.ok && b.dataset.r === "voice") setTimeout(() => location.reload(), 16000);
    }));
  }

  MS.route("settings", {
    mount(el, params) {
      if (!["app", "hermes", "providers", "connections", "keys", "profile", "usage", "system"].includes(params[0])) return overview(el);
      const pg = MS.page(el, {
        title: "Settings", subtitle: "Models, voice, connections, keys and system", icon: "gear",
        tabs: [{ id: "hermes", label: "Everything in Hermes" }, { id: "app", label: "Monosapiens" }, { id: "providers", label: "AI providers" }, { id: "connections", label: "Models & connections" }, { id: "keys", label: "API keys" }, { id: "profile", label: "Profile" },
               { id: "usage", label: "Usage" }, { id: "system", label: "System" }],
      });

      function connectionsTab() {
        pg.body.innerHTML = `<div class="cx" id="cx"><div class="empty">Checking your connections…</div></div>`;
        cxLoad(false);
      }

      /* AI providers: Hermes's catalog (~50), the accounts signed in per provider, and the fallback chain.
         Subscriptions (Claude, ChatGPT, Nous…) sign in through the Setup app; others take an API key here. */
      async function providersTab(filter = "") {
        pg.body.innerHTML = `<div class="cx"><div class="empty">Asking Hermes…</div></div>`;
        const r = await MS.api("GET", "/api/providers");
        if (!r.ok) { pg.body.innerHTML = MS.empty({ title: "Couldn't read your AI providers", text: r.message }); return; }
        const d = r.data, acc = d.accounts || {}, P = d.providers || [], byId = Object.fromEntries(P.map(p => [p.id, p]));
        const signed = Object.keys(acc).filter(k => acc[k].length);
        const kind = p => p.local ? "On this Mac" : p.oauth ? `Sign in · ${p.oauth}` : "API key";
        const card = p => { const a = acc[p.id] || [];
          return `<div class="cxCard" data-pc="${esc(p.id)}"><div class="cxTop"><div><b>${esc(p.name)}</b><br><small style="color:var(--dim)">${esc(kind(p))}</small></div>
            <span class="cxState ${a.length ? "on" : ""}">${a.length ? `${a.length} account${a.length > 1 ? "s" : ""}` : "Not connected"}</span></div>
            <div class="pvMore" hidden style="margin-top:8px">
              ${p.oauth ? `<p class="ckNote">Uses your ${esc(p.oauth)} subscription: no key needed.</p><button class="btn gold" data-signin="${esc(p.id)}">Sign in with ${esc(p.name)}</button>` : ""}
              ${!p.oauth || p.id === "anthropic" ? `<p class="ckNote">${p.local ? `Runs on this Mac at ${esc(p.base_url)}. Start it first; a key is only needed if you set one.` : `Paste an API key${p.key_env ? ` (the one usually called ${esc(p.key_env)})` : ""}. It's stored by Hermes on this Mac and never shown again.`}</p>
              <div class="knBar" style="margin:6px 0 0"><input type="password" class="pgSearch" style="margin:0;flex:2" data-key="${esc(p.id)}" placeholder="API key" autocomplete="off">
              <input class="pgSearch" style="margin:0;flex:1" data-label="${esc(p.id)}" placeholder="Label (optional)"><button class="btn gold" data-savekey="${esc(p.id)}">Add</button></div>` : ""}
            </div></div>`; };
        const shown = P.filter(p => !filter || (p.name + " " + p.id).toLowerCase().includes(filter.toLowerCase()));
        pg.body.innerHTML = `<div class="cx">
          <div class="cxCard"><div class="cxTop"><div><b>Thinking with</b><br><small style="color:var(--dim)">Typing: ${esc((d.typing || {}).provider || "—")} · ${esc((d.typing || {}).model || "—")}</small></div>
            <button class="mPill" data-go="/settings/connections">Change model →</button></div></div>
          <div class="ppGroup" style="margin-top:14px">Your accounts</div>
          ${signed.length ? signed.map(pid => `<div class="cxCard"><div class="cxTop"><b>${esc((byId[pid] || {}).name || pid)}</b></div>
            ${acc[pid].map(a => `<div class="pgRow"><span class="pgRowT">${esc(a.label)} <small style="color:var(--dim)">${esc(a.type)}${a.active ? " · in use" : ""}${a.priority ? ` · backup ${a.priority}` : ""}</small></span>
              <button class="mPill" data-rm="${esc(pid)}/${esc(a.id)}">Remove</button></div>`).join("")}</div>`).join("") : `<p class="ckNote">No accounts yet. Add one below.</p>`}
          <div class="ppGroup" style="margin-top:14px">If the main model fails, try these in order</div>
          <div class="cxCard" id="fb">${(d.fallbacks || []).map((f, i) => `<div class="pgRow"><span class="pgRowT">${i + 1}. ${esc((byId[f.provider] || {}).name || f.provider)} · ${esc(f.model)}</span>
              <button class="mPill" data-fbup="${i}" ${i ? "" : "disabled"}>↑</button><button class="mPill" data-fbrm="${i}">Remove</button></div>`).join("") || `<p class="ckNote">No fallbacks. Add one so a provider outage doesn't stop Monosapiens.</p>`}
            <div class="knBar" style="margin-top:8px"><select class="pgSearch" style="margin:0;flex:1" id="fbP">${signed.map(pid => `<option value="${esc(pid)}">${esc((byId[pid] || {}).name || pid)}</option>`).join("") || `<option value="">Connect a provider first</option>`}</select>
              <input class="pgSearch" style="margin:0;flex:2" id="fbM" placeholder="Model, e.g. claude-sonnet-5-5"><button class="btn" id="fbAdd" ${signed.length ? "" : "disabled"}>Add fallback</button></div></div>
          <div class="ppGroup" style="margin-top:14px">Add a provider (${P.length} available through Hermes)</div>
          <input class="pgSearch" id="pvQ" placeholder="Search: Claude, Gemini, DeepSeek, OpenRouter, LM Studio…" value="${esc(filter)}">
          ${shown.map(card).join("") || `<p class="ckNote">No provider matches “${esc(filter)}”.</p>`}</div>`;
        const save = async chain => { const res = await MS.api("PUT", "/api/providers/fallbacks", { chain }); MS.toast(res.ok ? res.data.message : res.message, !res.ok); providersTab(filter); };
        const fbs = d.fallbacks || [];
        pg.body.querySelector("[data-go]").onclick = () => MS.go("/settings/connections");
        const q = pg.body.querySelector("#pvQ"); q.oninput = () => { clearTimeout(q._t); q._t = setTimeout(() => providersTab(q.value), 250); };
        if (filter) { q.focus(); q.setSelectionRange(filter.length, filter.length); }
        pg.body.querySelectorAll("[data-pc] .cxTop").forEach(t => (t.style.cursor = "pointer", t.onclick = () => { const m = t.parentElement.querySelector(".pvMore"); m.hidden = !m.hidden; }));
        pg.body.querySelectorAll("[data-signin]").forEach(b => (b.onclick = async () => {
          const res = await MS.api("POST", "/api/connections/open-setup", { screen: "models" });
          MS.toast(res.ok && res.data.ok !== false ? "The Setup app is open: finish signing in there, then come back." : (res.data && res.data.message) || res.message, !(res.ok && res.data.ok !== false)); }));
        pg.body.querySelectorAll("[data-savekey]").forEach(b => (b.onclick = async () => { const id = b.dataset.savekey;
          const k = pg.body.querySelector(`[data-key="${id}"]`), l = pg.body.querySelector(`[data-label="${id}"]`);
          if (!k.value.trim()) return MS.toast("Paste the API key first.", true);
          b.disabled = true; const res = await MS.api("POST", `/api/providers/${id}/key`, { key: k.value.trim(), label: l.value.trim() });
          k.value = ""; MS.toast(res.ok ? res.data.message : res.message, !res.ok); providersTab(filter); }));
        pg.body.querySelectorAll("[data-rm]").forEach(b => (b.onclick = async () => { const [pid, id] = b.dataset.rm.split("/");
          if (!await MS.confirm(`Remove this ${(byId[pid] || {}).name || pid} account from Monosapiens?`)) return;
          const res = await MS.api("DELETE", `/api/providers/${pid}/accounts/${encodeURIComponent(id)}`); MS.toast(res.ok ? res.data.message : res.message, !res.ok); providersTab(filter); }));
        pg.body.querySelectorAll("[data-fbup]").forEach(b => (b.onclick = () => { const i = +b.dataset.fbup, c = fbs.slice(); [c[i - 1], c[i]] = [c[i], c[i - 1]]; save(c); }));
        pg.body.querySelectorAll("[data-fbrm]").forEach(b => (b.onclick = () => save(fbs.filter((_, i) => i !== +b.dataset.fbrm))));
        const add = pg.body.querySelector("#fbAdd");
        if (add) add.onclick = () => { const p = pg.body.querySelector("#fbP").value, m = pg.body.querySelector("#fbM").value.trim();
          if (!p || !m) return MS.toast("Pick a provider and type a model.", true); save([...fbs, { provider: p, model: m }]); };
      }

      /* Every Hermes setting, in Hermes's own dashboard (kept current by Hermes), proxied by the HUD on :9443. */
      function hermesTab() {
        const base = typeof DASH_PROXY === "string" ? DASH_PROXY : `https://${location.hostname}:${location.port === "8443" ? 9444 : 9443}`;
        const P = [["models", "Models", "Main, voice-free, background and mixture-of-agents models; reasoning; cost"], ["env", "Keys & logins", "Every provider's API key and OAuth sign-in, secrets"],
          ["mcp", "MCP servers", "Add by URL or command, OAuth, test connection, per-server tools"], ["channels", "Channels", "Telegram, WhatsApp, Slack, Discord, Signal, email… live status"],
          ["pairing", "Pairing", "Approve who can message your agent on each channel"], ["webhooks", "Webhooks", "Let other apps trigger your agent"],
          ["skills", "Skills", "Installed skills, the hub, safety ratings, edit and lock"], ["plugins", "Plugins", "Install, update, enable and configure plugins"],
          ["config", "All configuration", "Agent, terminal, display, delegation, memory, compression, security, browser, voice, speech, logging, auxiliary"],
          ["cron", "Scheduled jobs", "Every job, schedule, delivery and run history"], ["sessions", "Sessions", "Every conversation: search, rename, export, import"],
          ["analytics", "Analytics", "Tokens, cost and activity over time"], ["logs", "Logs", "Gateway, agent and error logs"],
          ["system", "System", "Update Hermes, backup and restore, memory reset, hooks, debug report"], ["profiles", "Profiles", "The monosapiens profile and any others"], ["files", "Files", "Files your agent can see"]];
        pg.body.innerHTML = `<div class="cx"><p class="ckNote" style="margin-bottom:10px">Every Hermes setting, in Hermes's own dashboard (profile <b>monosapiens</b> is preselected). It opens in a new tab through the HUD's secure proxy; accept the certificate the first time.</p>
          ${P.map(([r, t, d]) => `<div class="cxCard"><div class="cxTop"><div><b>${esc(t)}</b><br><small style="color:var(--dim)">${esc(d)}</small></div><a class="mPill" data-dash="/${r}" href="${base}/${r}" target="_blank" rel="noopener">Open →</a></div></div>`).join("")}</div>`;
        if (typeof dashURL === "function") pg.body.querySelectorAll("[data-dash]").forEach(a => a.onclick = e => {
          e.preventDefault(); const w = window.open("", "_blank"); if (w) w.opener = null;   // opened now, so it is not blocked as a pop-up
          dashURL(a.dataset.dash).then(u => { if (w) w.location = u; else location.href = u; });
        });
      }

      /* Monosapiens's own settings (voice server, HUD, vault): server.yaml through /api/settings/app. */
      async function appTab() {
        const [r, au] = await Promise.all([MS.api("GET", "/api/settings/app"), MS.api("GET", "/api/automations")]);
        if (!r.ok) { pg.body.innerHTML = MS.empty({ title: "Couldn't read the settings", text: r.message }); return; }
        const field = s => { const id = `as_${s.key.replace(/\W/g, "_")}`, v = s.value;
          const input = s.type === "bool" ? `<select class="pgSearch" style="margin:0" id="${id}"><option value="true" ${v ? "selected" : ""}>On</option><option value="false" ${v ? "" : "selected"}>Off</option></select>`
            : s.type === "enum" ? `<select class="pgSearch" style="margin:0" id="${id}">${s.options.map(o => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
            : s.type === "longtext" ? `<textarea class="pgSearch" style="margin:0;width:100%" rows="5" id="${id}">${esc(v || "")}</textarea>`
            : s.type === "time" ? `<input type="time" class="pgSearch" style="margin:0" id="${id}" value="${esc(v || "")}">`
            : `<input class="pgSearch" style="margin:0;flex:1" id="${id}" value="${esc(Array.isArray(v) ? v.join(", ") : v ?? "")}">`;
          return `<div class="cxCard"><div class="cxTop"><div><b>${esc(s.label)}</b>${s.restart ? ` <small style="color:var(--gold1)">needs a restart</small>` : ""}<br><small style="color:var(--dim)">${esc(s.help)}</small></div></div>
            <div class="knBar" style="margin:8px 0 0">${input}<button class="btn gold" data-set="${esc(s.key)}" data-id="${id}">Save</button></div></div>`; };
        const val = k => (r.data.settings.find(x => x.key === k) || {}).value;
        const mins = t => { const [h, m] = String(t || "0:0").split(":").map(Number); return h * 60 + m; };
        const quiet = t => { if (!val("notify.quiet_hours")) return false; const a = mins(val("notify.quiet_start")), b = mins(val("notify.quiet_end")), x = mins(t);
          return a <= b ? a <= x && x < b : x >= a || x < b; };
        // Scheduled messages: the morning brief and evening check-in are Hermes jobs (also on the Automations page)
        const jobs = au.ok ? au.data.automations : [];
        const RHYTHMS = [["ms-morning-brief", "Morning brief", "Your day ahead: calendar, tasks, what needs attention."],
                         ["ms-evening-checkin", "Evening check-in", "A short look back at the day, filed into your pillars."]];
        const hm = expr => { const p = String(expr || "").split(" "); return p.length === 5 && /^\d+$/.test(p[0]) && /^\d+$/.test(p[1]) ? `${p[1].padStart(2, "0")}:${p[0].padStart(2, "0")}` : ""; };
        const rhythms = RHYTHMS.map(([name, label, help]) => { const j = jobs.find(x => x.name === name); if (!j) return "";
          const t = hm(j.schedule), clash = t && j.enabled && quiet(t);
          return `<div class="cxCard" data-job="${esc(j.id)}"><div class="cxTop"><div><b>${label}</b><br><small style="color:var(--dim)">${help}</small>
              ${clash ? `<br><small style="color:var(--red)">This is inside your quiet hours, so it won't reach your phone.</small>` : ""}</div>
              <span class="cxState ${j.enabled ? "on" : ""}">${j.enabled ? "On" : "Off"}</span></div>
            <div class="knBar" style="margin:8px 0 0"><select class="pgSearch" style="margin:0" data-f="on"><option value="1" ${j.enabled ? "selected" : ""}>On</option><option value="0" ${j.enabled ? "" : "selected"}>Off</option></select>
              <input type="time" class="pgSearch" style="margin:0" data-f="time" value="${esc(t)}">
              <select class="pgSearch" style="margin:0" data-f="deliver"><option value="telegram" ${j.deliver === "telegram" ? "selected" : ""}>Telegram</option><option value="local" ${j.deliver === "telegram" ? "" : "selected"}>HUD only</option></select>
              <button class="btn gold" data-job-save="${esc(j.id)}">Save</button></div></div>`; }).join("");
        const extra = {
          "Notifications & quiet hours": `<div class="ppGroup" style="margin-top:6px">Scheduled messages</div>${rhythms || `<p class="ckNote">The brief and check-in jobs aren't installed.</p>`}
            <p class="ckNote" style="margin:6px 0 0">Every other scheduled job is on the <a href="#/automations" style="color:var(--gold1)">Automations</a> page.</p>`,
          "Backup": `<div class="cxCard" id="bkCard"><p class="ckNote">Checking the vault's backups…</p></div>`,
        };
        const groups = [...new Set(r.data.settings.map(x => x.group || "Other"))];
        pg.body.innerHTML = `<div class="cx"><p class="ckNote" style="margin-bottom:10px">Settings that belong to Monosapiens itself: the voice server, the HUD and your vault. Everything Hermes does is under <a href="#/settings/hermes" style="color:var(--gold1)">Everything in Hermes</a>.</p>
          <div class="knBar" style="margin:0 0 12px;flex-wrap:wrap">${groups.map(g => `<button class="mPill" data-jump="${esc(g)}">${esc(g)}</button>`).join("")}</div>
          ${groups.map(g => `<div class="ppGroup" style="margin-top:18px" data-group="${esc(g)}">${esc(g)}</div>${r.data.settings.filter(x => (x.group || "Other") === g).map(field).join("")}${extra[g] || ""}`).join("")}</div>`;
        pg.body.querySelectorAll("[data-jump]").forEach(a => (a.onclick = e => { e.preventDefault(); pg.body.querySelector(`[data-group="${a.dataset.jump}"]`).scrollIntoView({ behavior: "smooth" }); }));
        pg.body.querySelectorAll("[data-set]").forEach(b => (b.onclick = async () => {
          const key = b.dataset.set, value = pg.body.querySelector(`#${b.dataset.id}`).value;
          if (key === "notify.desktop" && value === "true" && window.MS_alertPermission) {
            const perm = await MS_alertPermission();
            if (perm !== "granted") MS.toast("Your browser is blocking notifications for this page; allow them in its site settings.", true);
          }
          const res = await MS.api("PUT", "/api/settings/app", { key, value });
          MS.toast(res.ok ? res.data.message : res.message, !res.ok);
          if (res.ok && key.startsWith("hud.") && window.MS_refreshLook) MS_refreshLook();
          if (res.ok && key.startsWith("notify.") && window.MS_alertsChanged) MS_alertsChanged();
          if (res.ok && key.startsWith("notify.")) appTab();
          if (res.ok && res.data.restart === "voice" && await MS.confirm("Restart the voice server now to apply it?")) restart("voice");
        }));
        pg.body.querySelectorAll("[data-job-save]").forEach(b => (b.onclick = async () => {
          const card = b.closest("[data-job]"), id = b.dataset.jobSave, f = n => card.querySelector(`[data-f="${n}"]`).value;
          if (!f("time")) return MS.toast("Pick a time.", true);
          const res = await MS.api("PATCH", `/api/automations/${id}`, { preset: { kind: "daily", time: f("time") }, deliver: f("deliver") });
          if (!res.ok) return MS.toast(res.message, true);
          const res2 = await MS.api("POST", `/api/automations/${id}/${f("on") === "1" ? "resume" : "pause"}`);
          MS.toast(res2.ok ? "Saved." : res2.message, !res2.ok); appTab();
        }));
        backupCard();
      }

      async function backupCard() {
        const box = pg.body.querySelector("#bkCard"); if (!box) return;
        const b = await MS.api("GET", "/api/backup");
        if (!b.ok) { box.innerHTML = `<p class="ckNote">${esc(b.message)}</p>`; return; }
        const d = b.data, last = d.last;
        box.innerHTML = `<div class="cxTop"><div><b>Your vault's backups</b><br><small style="color:var(--dim)">${
            last ? `Last backup ${MS.when(last.at)} ${new Date(last.at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}: ${esc(last.message)}` : "No backup yet."}
            ${d.uncommitted ? ` · ${d.uncommitted} file${d.uncommitted === 1 ? "" : "s"} changed since` : ""}${d.remote ? "" : " · no GitHub remote"}</small></div>
            <span class="cxState ${last && last.ok ? "on" : ""}">${last && last.ok ? "OK" : "—"}</span></div>
          <div class="knBar" style="margin:8px 0 0"><button class="btn gold" id="bkNow">Back up now</button><a class="btn" style="text-decoration:none;color:inherit" href="/api/vault/export" download>Download a copy (.zip)</a></div>
          <p class="ckNote" style="margin:6px 0 0">The download has every note plus <code>entities.json</code>: every entry with its links and pillars, for other tools.</p>`;
        box.querySelector("#bkNow").onclick = async e => { e.target.disabled = true; e.target.textContent = "Backing up…";
          const res = await MS.api("POST", "/api/backup"); MS.toast(res.ok ? res.data.message : res.message, !res.ok); backupCard(); };
      }

      async function keysTab() {
        const r = await MS.api("GET", "/api/settings/keys");
        if (!r.ok) { pg.body.innerHTML = MS.empty({ title: "Couldn't read keys", text: r.message }); return; }
        pg.body.innerHTML = `<div class="cx"><p class="ckNote" style="margin-bottom:10px">Keys for extra services. They're saved on this Mac only and never shown again. Your Claude and ChatGPT sign-ins don't need keys.</p>
          ${r.data.keys.map(k => `<div class="cxCard"><div class="cxTop"><div><b>${esc(k.name)}</b></div><span class="cxState ${k.set ? "on" : ""}">${k.set ? "Saved" : "Not set"}</span></div>
            <div class="knBar" style="margin:8px 0 0"><input type="password" class="pgSearch" style="margin:0;flex:1" data-k="${esc(k.name)}" placeholder="${k.set ? "Paste to replace" : "Paste key"}" autocomplete="off">
            <button class="btn gold" data-save="${esc(k.name)}">Save</button></div></div>`).join("")}</div>`;
        pg.body.querySelectorAll("[data-save]").forEach(b => (b.onclick = async () => {
          const inp = pg.body.querySelector(`[data-k="${b.dataset.save}"]`);
          if (!inp.value.trim()) return MS.toast("Paste the key first.", true);
          const res = await MS.api("PUT", "/api/settings/keys", { name: b.dataset.save, value: inp.value.trim() });
          inp.value = ""; MS.toast(res.ok ? res.data.message : res.message, !res.ok);
          if (res.ok && res.data.restart === "hermes" && await MS.confirm("Restart Hermes now so Monosapiens can use the new key?")) restart("hermes");
          keysTab();
        }));
      }

      async function profileTab() {
        const r = await MS.api("GET", "/api/vault/doc/profile");
        if (!r.ok) { pg.body.innerHTML = MS.empty({ title: "Couldn't read your profile", text: r.message }); return; }
        const m = r.data.meta || {};
        pg.body.innerHTML = `<div class="cx">
          <label class="pgField"><span>What Monosapiens calls you</span><input id="pf_alias" value="${esc(m.alias || "")}" placeholder="First name or nickname"></label>
          <label class="pgField"><span>Initials (top-right badge)</span><input id="pf_initials" value="${esc(m.initials || "")}" maxlength="3"></label>
          <label class="pgField"><span>Time zone</span><input id="pf_tz" value="${esc(m.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone)}"></label>
          <label class="pgField"><span>About you</span><textarea id="pf_body" rows="10">${esc(r.data.body)}</textarea></label>
          <div class="loSave"><button class="btn" id="pf_onb">Run onboarding again</button><button class="btn gold" id="pf_save">Save</button></div></div>`;
        pg.body.querySelector("#pf_onb").onclick = () => MS.onboarding();
        pg.body.querySelector("#pf_save").onclick = async () => {
          const res = await MS.api("PUT", "/api/vault/doc/profile", { body: pg.body.querySelector("#pf_body").value, version: r.data.version,
            meta: { alias: pg.body.querySelector("#pf_alias").value, initials: pg.body.querySelector("#pf_initials").value.toUpperCase(), timezone: pg.body.querySelector("#pf_tz").value } });
          MS.toast(res.ok ? "Profile saved" : res.message, !res.ok); profileTab();
        };
      }

      async function usageTab() {
        const r = await MS.api("GET", "/api/usage");
        const d = r.ok ? r.data : {};
        const row = (k, v) => `<div class="pgRow"><span class="pgRowT">${esc(k)}</span><b>${esc(v)}</b></div>`;
        const flat = (o, pre = "") => Object.entries(o || {}).flatMap(([k, v]) => v && typeof v === "object" && !Array.isArray(v) ? flat(v, pre + k + " · ") : [[pre + k, v]]);
        pg.body.innerHTML = `<div class="cx">${r.ok ? flat(d).filter(([k]) => k !== "ok").map(([k, v]) => row(k.replace(/_/g, " "), String(v))).join("") : MS.empty({ title: "Usage isn't available", text: r.message })}</div>`;
      }

      async function systemTab() {
        const r = await MS.api("GET", "/api/system");
        if (!r.ok) { pg.body.innerHTML = MS.empty({ title: "Couldn't check the system", text: r.message }); return; }
        const s = r.data;
        const line = (ok, name, detail) => `<div class="pgRow"><span class="auStat ${ok ? "ok" : "bad"}">${ok ? "✓" : "✕"}</span><span class="pgRowT"><b>${esc(name)}</b><br><small>${esc(detail)}</small></span></div>`;
        pg.body.innerHTML = `<div class="cx">
          ${line(s.hermes.running, "Hermes", s.hermes.running ? `Running (process ${s.hermes.pid})` : "Not running")}
          ${line(s.telegram.connected, "Telegram", s.telegram.connected ? "Bot connected" : "Not connected")}
          ${line(s.voice.running, "Voice server", `Up for ${Math.round(s.voice.uptime_s / 60)} minutes`)}
          ${line(s.vault.ok, "Your vault", s.vault.path)}
          <div class="loSave" style="justify-content:flex-start"><button class="btn" data-r="hermes">Restart Hermes</button><button class="btn" data-r="voice">Restart voice server</button></div>
          <div class="ppGroup" style="margin-top:16px">Updates</div><div class="cxCard" id="upCard"><p class="ckNote">Checking for updates…</p></div>
          <div class="ppGroup" style="margin-top:16px">Recent warnings and errors</div>
          ${s.errors.length ? `<pre class="sysLog">${s.errors.map(esc).join("\n")}</pre>` : `<p class="ckNote">Nothing recent.</p>`}</div>`;
        updateCard();
        pg.body.querySelectorAll("[data-r]").forEach(b => (b.onclick = async () => {
          if (await MS.confirm(b.dataset.r === "hermes" ? "Restart Hermes? Telegram pauses for about 20 seconds." : "Restart the voice server? The HUD reconnects by itself.")) restart(b.dataset.r);
        }));
      }

      async function updateCard(refresh) {
        const box = pg.body.querySelector("#upCard"); if (!box) return;
        const u = await MS.api("GET", "/api/update" + (refresh ? "?refresh=1" : ""));
        if (!u.ok) { box.innerHTML = `<p class="ckNote">${esc(u.message)}</p>`; return; }
        const m = u.data.monosapiens || {}, h = u.data.hermes || {}, run = u.data.run || {};
        const running = run.status === "running" && Date.now() / 1000 - (run.updated || 0) < 900;
        const hermesNote = h.latest && h.latest !== h.tested && h.latest !== h.installed
          ? `Hermes ${esc(h.latest)} is out; Monosapiens moves to it once it's been tested with it.` : "";
        const avail = (m.behind || 0) > 0 || (h.installed && h.tested && h.installed !== h.tested);
        box.innerHTML = `<div class="cxTop"><div><b>Monosapiens ${esc(m.commit || "")}</b> <small style="color:var(--dim)">${esc(m.date || "")}</small><br>
            <small style="color:var(--dim)">Hermes ${esc(h.installed || "?")} · tested with ${esc(h.tested || "?")}${hermesNote ? " · " + hermesNote : ""}</small></div>
            <span class="cxState ${avail ? "" : "on"}">${running ? "Updating…" : avail ? `${m.behind || 0} new change${m.behind === 1 ? "" : "s"}` : "Up to date"}</span></div>
          ${running || run.status === "failed" || run.status === "done" ? `<p class="ckNote" style="margin:8px 0 0;${run.status === "failed" ? "color:var(--red)" : ""}">${esc(run.message || "")}</p>` : ""}
          ${m.dirty ? `<p class="ckNote" style="margin:8px 0 0">The code folder has changes that aren't saved to git, so updating is paused until they are.</p>` : ""}
          <div class="knBar" style="margin:8px 0 0"><button class="btn gold" id="upNow" ${running || !avail || m.dirty ? "disabled" : ""}>Update now</button><button class="btn" id="upCheck">Check again</button></div>
          <p class="ckNote" style="margin:6px 0 0">Updating gets the new Monosapiens, moves Hermes to the version it was tested with (Hermes backs up first), restarts, and checks everything answers.</p>`;
        box.querySelector("#upCheck").onclick = () => updateCard(true);
        box.querySelector("#upNow").onclick = async () => {
          if (!await MS.confirm("Update now? Monosapiens restarts near the end (about a minute).")) return;
          const res = await MS.api("POST", "/api/update"); MS.toast(res.ok ? res.data.message : res.message, !res.ok);
          if (res.ok) { const t = setInterval(async () => { if (!pg.body.querySelector("#upCard")) return clearInterval(t);
            const s = await fetch("/api/update").then(r => r.json()).catch(() => null);
            if (s && s.run && s.run.status !== "running") { clearInterval(t); updateCard(true); } else if (s) updateCard(); }, 4000); }
        };
      }

      async function restart(what) {
        const res = await MS.api("POST", "/api/system/restart", { what });
        MS.toast(res.ok ? res.data.message : res.message, !res.ok);
        if (res.ok && what === "voice") setTimeout(() => location.reload(), 16000);
      }

      const TABS = { hermes: hermesTab, app: appTab, providers: () => providersTab(), connections: connectionsTab, keys: keysTab, profile: profileTab, usage: usageTab, system: systemTab };
      pg.onTab(t => TABS[t]());
      pg.setTab(TABS[params[0]] ? params[0] : "connections");
      const back = document.createElement("button"); back.className = "mPill stBack"; back.textContent = "← Settings"; back.onclick = () => MS.go("/settings");
      el.style.position = "relative"; el.appendChild(back);
      MS.poll(() => { if (pg.tab === "connections" && document.getElementById("cx")) cxLoad(true, true); }, 8000);
    },
  });
  window.openConnections = () => MS.go("/settings");
})();
