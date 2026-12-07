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
      ["brain", "AI model", model, c.models && c.models.voice && c.models.voice.model ? `Voice: ${c.models.voice.model}` : "Typing and voice", "connections", !!(c.models && c.models.typing && c.models.typing.model)],
      ["mic", "Voice", c.elevenlabs && c.elevenlabs.key ? (c.elevenlabs.voice_name || "ElevenLabs") : "Not set", "Spoken replies", "connections", !!(c.elevenlabs && c.elevenlabs.key)],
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
      if (!["connections", "keys", "profile", "usage", "system"].includes(params[0])) return overview(el);
      const pg = MS.page(el, {
        title: "Settings", subtitle: "Models, voice, connections, keys and system", icon: "gear",
        tabs: [{ id: "connections", label: "Models & connections" }, { id: "keys", label: "API keys" }, { id: "profile", label: "Profile" },
               { id: "usage", label: "Usage" }, { id: "system", label: "System" }],
      });

      function connectionsTab() {
        pg.body.innerHTML = `<div class="cx" id="cx"><div class="empty">Checking your connections…</div></div>`;
        cxLoad(false);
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
          <div class="ppGroup" style="margin-top:16px">Recent warnings and errors</div>
          ${s.errors.length ? `<pre class="sysLog">${s.errors.map(esc).join("\n")}</pre>` : `<p class="ckNote">Nothing recent.</p>`}</div>`;
        pg.body.querySelectorAll("[data-r]").forEach(b => (b.onclick = async () => {
          if (await MS.confirm(b.dataset.r === "hermes" ? "Restart Hermes? Telegram pauses for about 20 seconds." : "Restart the voice server? The HUD reconnects by itself.")) restart(b.dataset.r);
        }));
      }

      async function restart(what) {
        const res = await MS.api("POST", "/api/system/restart", { what });
        MS.toast(res.ok ? res.data.message : res.message, !res.ok);
        if (res.ok && what === "voice") setTimeout(() => location.reload(), 16000);
      }

      const TABS = { connections: connectionsTab, keys: keysTab, profile: profileTab, usage: usageTab, system: systemTab };
      pg.onTab(t => TABS[t]());
      pg.setTab(TABS[params[0]] ? params[0] : "connections");
      const back = document.createElement("button"); back.className = "mPill stBack"; back.textContent = "← Settings"; back.onclick = () => MS.go("/settings");
      el.style.position = "relative"; el.appendChild(back);
      MS.poll(() => { if (pg.tab === "connections" && document.getElementById("cx")) cxLoad(true, true); }, 8000);
    },
  });
  window.openConnections = () => MS.go("/settings");
})();
