/* Settings page: models, voice and connections; API keys; your profile; usage; system health. */
(function () {
  const esc = MS.esc;
  MS.route("settings", {
    mount(el, params) {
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
      MS.poll(() => { if (pg.tab === "connections" && document.getElementById("cx")) cxLoad(true, true); }, 8000);
    },
  });
  window.openConnections = () => MS.go("/settings");
})();
