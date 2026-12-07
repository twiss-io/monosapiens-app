/* Plugins page: everything Monosapiens can use. Skills, tools and add-ons come from the existing
   panel; this file adds Connectors (Hermes's app connectors via Nous Portal), the Skill catalogue
   and MCP servers. Connections (models, voice, Google, Telegram) live in Settings. */
(function () {
  const esc = MS.esc;
  const nice = id => id.replace(/_mcp$/, "").replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());

  let connCache = null, connAt = 0;
  PP_EXTRA.connectors = async body => {
    if (!connCache || Date.now() - connAt > 30000) {
      body.innerHTML = `<div class="ckNote">Checking connectors…</div>`;
      connCache = await MS.api("GET", "/api/connectors"); connAt = Date.now();
    }
    const r = connCache;
    if (!r.ok) { body.innerHTML = MS.empty({ title: "Couldn't list connectors", text: r.message }); return; }
    const { nous, connectors } = r.data;
    const q = (PP.q || "").toLowerCase();
    const list = connectors.filter(c => !q || c.id.includes(q.replace(/\s+/g, "_")) || nice(c.id).toLowerCase().includes(q));
    body.innerHTML = (nous ? "" : `<div class="cxCard" style="margin-bottom:14px"><div class="cxTop"><span class="di" style="background:#7a5cff">${MS.icon("zap")}</span>
        <div><b>Sign in to Nous Portal to use connectors</b><small>These ${connectors.length} app connectors run through Nous Portal, from the makers of Hermes. Sign in once, then connect any app below.</small></div></div>
        <div class="cxBtns"><button class="btn gold" data-nous>Sign in to Nous Portal</button></div></div>`)
      + `<div class="ppGrid">${list.map(c => `<div class="ppItem${c.connected ? "" : " off"}"><div><b>${esc(nice(c.id))}</b>
          <span class="chip">${c.connected ? "Connected" : "Not connected"}</span></div>
          <button class="btn${c.connected ? "" : " gold"}" data-app="${esc(c.id)}" data-on="${c.connected ? 1 : 0}" style="margin-left:auto">${c.connected ? "Manage" : "Connect"}</button></div>`).join("")}</div>`;
    const nb = body.querySelector("[data-nous]");
    if (nb) nb.onclick = () => MS.api("POST", "/api/connections/open-setup", { screen: "models" }).then(x => MS.toast(x.ok ? "Monosapiens Setup opened: choose Nous Portal." : x.message, !x.ok));
    body.querySelectorAll("[data-app]").forEach(b => (b.onclick = async () => {
      const app = b.dataset.app;
      if (b.dataset.on === "1") return manage(app);
      const res = await MS.api("POST", `/api/connectors/${app}/connect`, {});
      if (res.ok) { connAt = 0; MS.toast(`Sign in to ${nice(app)} in the browser window that just opened. This page updates when you're done.`); }
      else MS.toast(res.data && res.data.needs === "nous" ? "Sign in to Nous Portal first (button at the top)." : res.message, true);
    }));
  };

  function manage(app) {
    return MS.drawer({
      title: nice(app),
      fields: [{ id: "alias", label: "Account name (leave empty for the main one)", value: "" },
               { id: "to", label: "Rename it to", value: "", placeholder: "work" }],
      saveLabel: "Rename",
      extra: `<p class="ckNote">Add another account: press Connect again with a different name. Disconnect removes the named account (or the main one).</p>
        <button class="btn" data-add>Connect another account</button>`,
      onReady(d) {
        d.querySelector("[data-add]").onclick = async () => {
          const alias = d.querySelector("#f_alias").value.trim() || "second";
          const r = await MS.api("POST", `/api/connectors/${app}/connect`, { alias });
          MS.toast(r.ok ? "Finish signing in in your browser." : r.message, !r.ok);
        };
      },
      onSave: async v => {
        const r = await MS.api("POST", `/api/connectors/${app}/rename`, { name: v.alias || "default", to: v.to });
        if (!r.ok) { MS.toast(r.message, true); return false; }
        MS.toast("Renamed"); ppRender();
      },
      onDelete: async () => {
        const v = document.querySelector("#f_alias").value.trim();
        const r = await MS.api("POST", `/api/connectors/${app}/disconnect`, { alias: v });
        MS.toast(r.ok ? `${nice(app)} disconnected` : r.message, !r.ok); ppRender();
      },
      deleteLabel: "Disconnect", deleteConfirm: `Disconnect ${nice(app)}? Monosapiens loses access to it.`,
    });
  }

  PP_EXTRA.hub = body => {
    body.innerHTML = `<div class="knBar"><input class="pgSearch" style="margin:0;flex:1" placeholder="Search the skill catalogue: notion, invoices, travel…" id="hubQ">
      <button class="btn gold" id="hubGo">Search</button></div><div id="hubRes"><p class="ckNote">Skills teach Monosapiens new abilities. Search thousands from skills.sh, GitHub and other catalogues; Hermes scans each one before installing.</p></div>`;
    const go = async () => {
      const q = body.querySelector("#hubQ").value.trim(); if (q.length < 2) return;
      body.querySelector("#hubRes").innerHTML = `<p class="ckNote">Searching…</p>`;
      const r = await MS.api("GET", `/api/skills/hub?q=${encodeURIComponent(q)}`);
      if (!r.ok) { body.querySelector("#hubRes").innerHTML = MS.empty({ title: "Search failed", text: r.message }); return; }
      body.querySelector("#hubRes").innerHTML = r.data.results.length ? `<div class="ppGrid">${r.data.results.map(x => `<div class="ppItem"><div><b>${esc(x.name)}</b>
          <p>${esc(x.description)}</p><span class="chip">${esc(x.source)}${x.trust ? " · " + esc(x.trust) : ""}</span></div>
          <button class="btn gold" data-id="${esc(x.id)}" style="margin-left:auto">Install</button></div>`).join("")}</div>` : `<p class="ckNote">No skills found.</p>`;
      body.querySelectorAll("[data-id]").forEach(b => (b.onclick = async () => {
        if (!(await MS.confirm(`Install "${b.dataset.id}"? Skills can run code. Hermes scans it first.`))) return;
        b.disabled = true; b.textContent = "Installing…";
        const res = await MS.api("POST", "/api/skills/hub/install", { id: b.dataset.id });
        b.disabled = false; b.textContent = res.ok ? "Installed ✓" : "Install";
        MS.toast(res.ok ? "Installed. It shows under Skills." : res.message, !res.ok);
        if (res.ok) ppLoad(true);
      }));
    };
    body.querySelector("#hubGo").onclick = go;
    body.querySelector("#hubQ").onkeydown = e => { if (e.key === "Enter") go(); };
  };

  PP_EXTRA.mcp = async body => {
    const r = await MS.api("GET", "/api/mcp");
    const rows = r.ok ? r.data.servers : [];
    body.innerHTML = `<p class="ckNote" style="margin-bottom:10px">MCP servers plug outside tools into Monosapiens (a database, GitHub, your own service). Add one by its web address.</p>
      ${rows.length ? `<div class="ppGrid">${rows.map(x => `<div class="ppItem"><div><b>${esc(x.name)}</b><p>${esc(x.target)}</p>
          <span class="chip">${x.kind === "url" ? "web" : "command"}</span></div><button class="btn" data-rm="${esc(x.name)}" style="margin-left:auto">Remove</button></div>`).join("")}</div>`
        : `<p class="ckNote">No MCP servers yet.</p>`}
      <div class="knBar" style="margin-top:14px"><input class="pgSearch" style="margin:0;width:180px" id="mcpName" placeholder="Name (e.g. github)">
        <input class="pgSearch" style="margin:0;flex:1" id="mcpUrl" placeholder="https://…/mcp"><button class="btn gold" id="mcpAdd">Add server</button></div>`;
    body.querySelector("#mcpAdd").onclick = async () => {
      const res = await MS.api("POST", "/api/mcp", { name: body.querySelector("#mcpName").value.trim(), url: body.querySelector("#mcpUrl").value.trim() });
      MS.toast(res.ok ? "Added. Restart Hermes (Settings → System) to load it." : res.message, !res.ok); if (res.ok) PP_EXTRA.mcp(body);
    };
    body.querySelectorAll("[data-rm]").forEach(b => (b.onclick = async () => {
      if (!(await MS.confirm(`Remove the MCP server "${b.dataset.rm}"?`))) return;
      const res = await MS.api("DELETE", `/api/mcp/${encodeURIComponent(b.dataset.rm)}`);
      MS.toast(res.ok ? "Removed" : res.message, !res.ok); PP_EXTRA.mcp(body);
    }));
  };

  MS.route("plugins", {
    mount(el, params) {
      const pp = document.querySelector("#plugPage .pp");
      el.className = "pgBare";
      el.appendChild(pp);
      const x = pp.querySelector(".shX"); if (x) x.style.display = "none";
      PP.tab = PP_TABS.some(t => t[0] === params[0]) ? params[0] : "connectors";
      if (typeof hydrateIcons === "function") hydrateIcons(pp);
      ppRender(); ppLoad(false);
    },
    unmount() {
      clearInterval(cxPoll);
      const pp = document.querySelector("#page .pp");
      if (pp) { const x = pp.querySelector(".shX"); if (x) x.style.display = ""; document.getElementById("plugPage").appendChild(pp); }
    },
  });
  window.openPlugins = tab => (tab === "connections" ? MS.go("/settings") : MS.go("/plugins" + (tab ? "/" + tab : "")));
  window.closePlugins = () => MS.go("/");
})();
