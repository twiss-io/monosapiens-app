/* Monosapiens HUD: app shell + page kit.
   The sidebar, header, chat bar and dock stay; the main area switches between Home (the HUD) and
   full pages registered with MS.route(). Pages talk to the server through MS.api(), which handles
   "Updated elsewhere" (409) and offline errors the same way everywhere. */
(function () {
  const MS = (window.MS = {});
  const routes = {};
  let current = null, currentEl = null, pollers = [];

  MS.esc = s => String(s ?? "").replace(/[<>&"']/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = n => (typeof ic === "function" ? ic(n) : "");
  MS.icon = icon;

  /* ---------------------------------------------------------- rewards */
  // A small "+10 XP" (or any text) that floats up from an element and fades: the game's feedback for an action.
  MS.reward = (from, text = "+10 XP") => {
    const b = from && from.getBoundingClientRect ? from.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0 };
    const d = document.createElement("div"); d.className = "gFloat"; d.textContent = text;
    d.style.left = (b.left + b.width / 2) + "px"; d.style.top = b.top + "px";
    document.body.appendChild(d); setTimeout(() => d.remove(), 1600);
  };

  /* ---------------------------------------------------------- router */
  MS.route = (name, page) => { routes[name] = page; };
  MS.go = path => { const h = "#" + (path || "/"); if (location.hash !== h) location.hash = h; else render(); };

  function parse() {
    const parts = (location.hash.replace(/^#\/?/, "") || "").split("/").filter(Boolean).map(decodeURIComponent);
    return { name: parts[0] || "", params: parts.slice(1) };
  }

  function render() {
    const { name, params } = parse();
    const page = routes[name];
    if (current && current.unmount) try { current.unmount(); } catch (e) { console.error(e); }
    pollers.forEach(clearInterval); pollers = [];
    current = null;
    MS.closeDrawer(); MS.closeConfirm();   // a stray modal must not float over the new page (e.g. after browser back/forward)
    const host = document.getElementById("page");
    document.body.dataset.realm = name || "home";
    if (window.setRealm) try { window.setRealm(name || "home"); } catch (e) {}
    document.querySelectorAll("#side .nav").forEach(b => b.classList.toggle("on", (b.dataset.go || "") === "/" + name || (!name && b.dataset.go === "/")));
    if (!name || !page) {
      document.body.classList.remove("paged"); host.innerHTML = "";
      if (name && !page) MS.toast("That page is coming soon.");
      return;
    }
    document.body.classList.add("paged");
    host.innerHTML = "";
    currentEl = document.createElement("div"); currentEl.className = "pg"; host.appendChild(currentEl);
    current = page;
    try { page.mount(currentEl, params); } catch (e) { console.error(e); currentEl.innerHTML = `<div class="pgEmpty"><b>This page hit a problem.</b><p>${MS.esc(e.message)}</p></div>`; }
    if (typeof hydrateIcons === "function") hydrateIcons(host);
  }
  addEventListener("hashchange", render);
  MS.start = () => {
    document.querySelectorAll("#side .nav[data-go]").forEach(b => (b.onclick = () => MS.go(b.dataset.go)));
    render();
  };
  MS.poll = (fn, ms) => { const id = setInterval(() => { if (!document.hidden) fn(); }, ms); pollers.push(id); return id; };

  /* ---------------------------------------------------------- server */
  MS.api = async (method, url, body) => {
    try {
      const r = await fetch(url, { method, cache: "no-store", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
      let data = {}; try { data = await r.json(); } catch (e) {}
      if (r.status === 409) { MS.toast(data.message || "Updated elsewhere; reloaded.", true); return { ok: false, conflict: true, status: 409, data }; }
      if (!r.ok || data.ok === false) return { ok: false, status: r.status, data, message: data.message || `Something went wrong (${r.status}).` };
      return { ok: true, status: r.status, data };
    } catch (e) {
      MS.toast("Monosapiens isn't reachable. Is the voice server running?", true);
      return { ok: false, status: 0, data: {}, message: "offline" };
    }
  };

  /* ---------------------------------------------------------- page frame */
  MS.page = (el, o) => {
    el.innerHTML = `
      <div class="pgHead">${o.icon ? `<span class="shIc">${icon(o.icon)}</span>` : ""}
        <div class="pgTitle">${o.subtitle ? `<small>${MS.esc(o.subtitle)}</small>` : ""}<h2>${MS.esc(o.title)}</h2></div>
        ${o.search ? `<input class="pgSearch" placeholder="${MS.esc(o.searchPlaceholder || "Search…")}" autocomplete="off">` : ""}
        <div class="pgActions">${(o.actions || []).map((a, i) => `<button class="btn${a.primary ? " gold" : ""}" data-a="${i}">${a.icon ? icon(a.icon) : ""}${MS.esc(a.label)}</button>`).join("")}</div>
      </div>
      ${o.tabs ? `<div class="pgTabs">${o.tabs.map(t => `<button data-t="${MS.esc(t.id)}">${MS.esc(t.label)}<i></i></button>`).join("")}</div>` : ""}
      <div class="pgBody"></div>`;
    const api = { body: el.querySelector(".pgBody"), tab: o.tabs ? o.tabs[0].id : null, q: "" };
    const tabCb = [], searchCb = [];
    el.querySelectorAll("[data-a]").forEach(b => (b.onclick = () => o.actions[+b.dataset.a].onClick()));
    const mark = () => el.querySelectorAll(".pgTabs button").forEach(b => b.classList.toggle("on", b.dataset.t === api.tab));
    el.querySelectorAll(".pgTabs button").forEach(b => (b.onclick = () => { api.tab = b.dataset.t; mark(); tabCb.forEach(f => f(api.tab)); }));
    mark();
    const s = el.querySelector(".pgSearch");
    if (s) s.oninput = () => { api.q = s.value.trim().toLowerCase(); searchCb.forEach(f => f(api.q)); };
    api.onTab = f => tabCb.push(f);
    api.onSearch = f => searchCb.push(f);
    api.setTab = id => { api.tab = id; mark(); tabCb.forEach(f => f(id)); };
    api.setCount = (id, n) => { const b = el.querySelector(`.pgTabs button[data-t="${CSS.escape(id)}"] i`); if (b) b.textContent = n == null ? "" : n; };
    return api;
  };

  /* empty state with both ways in: do it here, or ask Monosapiens */
  MS.empty = o => `<div class="pgEmpty">${o.icon ? `<span class="shIc">${icon(o.icon)}</span>` : ""}<b>${MS.esc(o.title)}</b>
      ${o.text ? `<p>${MS.esc(o.text)}</p>` : ""}
      <div class="pgEmptyBtns">${o.addLabel ? `<button class="btn gold" data-empty="add">${MS.esc(o.addLabel)}</button>` : ""}
      ${o.askText ? `<button class="btn" data-empty="ask">${icon("chat")}Ask Monosapiens</button>` : ""}</div></div>`;
  MS.bindEmpty = (el, o) => {
    const a = el.querySelector('[data-empty="add"]'); if (a && o.onAdd) a.onclick = o.onAdd;
    const k = el.querySelector('[data-empty="ask"]'); if (k) k.onclick = () => MS.ask(o.askText);
  };
  MS.ask = text => { const i = document.getElementById("chatInput"); if (!i) return; i.value = text; i.focus(); i.setSelectionRange(text.length, text.length); };

  /* ---------------------------------------------------------- drawer form */
  MS.drawer = o => new Promise(resolve => {
    MS.closeDrawer();
    const d = document.createElement("div"); d.id = "pgDrawer";
    const field = f => {
      const v = f.value ?? "";
      const inp = f.type === "textarea" ? `<textarea id="f_${f.id}" rows="${f.rows || 8}">${MS.esc(v)}</textarea>`
        : f.type === "select" ? `<select id="f_${f.id}">${(f.options || []).map(op => { const [val, lab] = Array.isArray(op) ? op : [op, op]; return `<option value="${MS.esc(val)}"${String(val) === String(v) ? " selected" : ""}>${MS.esc(lab)}</option>`; }).join("")}</select>`
        : f.type === "check" ? `<input type="checkbox" id="f_${f.id}"${v ? " checked" : ""}>`
        : `<input id="f_${f.id}" type="${f.type === "date" ? "date" : f.type === "time" ? "time" : f.type === "number" ? "number" : "text"}" value="${MS.esc(Array.isArray(v) ? v.join(", ") : v)}" placeholder="${MS.esc(f.placeholder || "")}" autocomplete="off">`;
      return `<label class="pgField${f.type === "check" ? " chk" : ""}" data-f="${f.id}"${f.hidden ? ' style="display:none"' : ""}><span>${MS.esc(f.label)}</span>${inp}${f.help ? `<small>${MS.esc(f.help)}</small>` : ""}</label>`;
    };
    d.innerHTML = `<div class="pgDrawerBox"><div class="pgDrawerHead"><h3>${MS.esc(o.title)}</h3><button class="shX" data-x>✕</button></div>
      <div class="pgDrawerBody">${(o.fields || []).map(field).join("")}${o.extra || ""}</div>
      <div class="pgDrawerFoot">${o.onDelete ? `<button class="btn danger" data-del>${MS.esc(o.deleteLabel || "Delete")}</button>` : ""}<span style="flex:1"></span>
        <button class="btn" data-x>Cancel</button><button class="btn gold" data-save>${MS.esc(o.saveLabel || "Save")}</button></div></div>`;
    document.body.appendChild(d);
    const values = () => Object.fromEntries((o.fields || []).map(f => {
      const e = d.querySelector(`#f_${f.id}`); if (!e) return [f.id, null];
      if (f.type === "check") return [f.id, e.checked];
      if (f.type === "tags") return [f.id, e.value.split(/[,\s]+/).map(t => t.replace(/^#/, "").trim()).filter(Boolean)];
      return [f.id, e.value];
    }));
    const close = r => { d.remove(); resolve(r); };
    d.querySelectorAll("[data-x]").forEach(b => (b.onclick = () => close(false)));
    d.onclick = e => { if (e.target === d) close(false); };
    d.querySelector("[data-save]").onclick = async () => {
      const b = d.querySelector("[data-save]"); b.disabled = true;
      const good = await o.onSave(values(), d); b.disabled = false;
      if (good !== false) close(true);
    };
    const del = d.querySelector("[data-del]");
    if (del) del.onclick = async () => { if (await MS.confirm(o.deleteConfirm || "Delete this? You can't undo it here.")) { if ((await o.onDelete()) !== false) close(true); } };
    if (o.onReady) o.onReady(d, values);
    setTimeout(() => { if (d.contains(document.activeElement)) return; const f = d.querySelector("input,textarea,select"); if (f) f.focus(); }, 30);
  });
  MS.closeDrawer = () => { const d = document.getElementById("pgDrawer"); if (d) d.remove(); };

  MS.confirm = text => new Promise(resolve => {
    MS.closeConfirm();
    const d = document.createElement("div"); d.id = "pgConfirm";
    d.innerHTML = `<div class="pgConfirmBox"><p>${MS.esc(text)}</p><div><button class="btn" data-n>Cancel</button><button class="btn danger" data-y>Yes, do it</button></div></div>`;
    document.body.appendChild(d);
    const close = r => { d.remove(); MS._confirmResolve = null; resolve(r); };
    MS._confirmResolve = close;
    d.querySelector("[data-n]").onclick = () => close(false);
    d.querySelector("[data-y]").onclick = () => close(true);
  });
  MS.closeConfirm = () => { if (MS._confirmResolve) MS._confirmResolve(false); };

  MS.toast = (text, bad) => {
    let t = document.getElementById("pgToast");
    if (!t) { t = document.createElement("div"); t.id = "pgToast"; document.body.appendChild(t); }
    t.textContent = text; t.className = bad ? "bad" : ""; t.style.display = "block";
    clearTimeout(t._h); t._h = setTimeout(() => (t.style.display = "none"), 3400);
  };

  MS.when = iso => {
    if (!iso) return "";
    const d = new Date(typeof iso === "number" ? iso * 1000 : iso); if (isNaN(d)) return String(iso);
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    return days === 0 ? "Today" : days === 1 ? "Yesterday" : days === -1 ? "Tomorrow" : d.toLocaleDateString([], { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
  };
  /* Choices the agent offers: a last line "Options: A | B | None | Other" becomes tappable chips (sent through the
     chat bar, so they work on Home and the Chat page). "Other…" just focuses the bar to type. */
  MS.splitOptions = t => {
    const s = String(t || "").replace(/\s+$/, ""), i = s.lastIndexOf("\n"), last = s.slice(i + 1);
    const m = last.match(/^\s*\**Options\**\s*:\s*\**\s*(.+?)\**\s*$/i);
    if (!m) return { text: s, options: [] };
    return { text: s.slice(0, Math.max(0, i)).trim(), options: m[1].split("|").map(x => x.trim()).filter(Boolean).slice(0, 14) };
  };
  /* The onboarding questions (choices + example) the HUD adds under the agent's question when it asks one. */
  MS.onbQ = [];
  const words = t => String(t || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(w => w.length > 3);
  MS.loadOnbQ = async () => { try { const r = await fetch("/api/onboarding/questions", { cache: "no-store" }); if (r.ok) MS.onbQ = (await r.json()).questions || []; } catch (e) {} };
  MS.matchQuestion = text => {          // the onboarding question this message asks, by shared words (paraphrase-proof)
    const tail = String(text || "").split(/\n\s*\n/).slice(-2).join(" "), have = new Set(words(tail));
    if (!have.size) return null;
    const asks = /\?/.test(tail);           // "Describe the person you want to be…" asks without a question mark
    let best = null, score = 0;
    for (const q of MS.onbQ) {
      const w = words(q.q); if (!w.length) continue;
      const s = w.filter(x => have.has(x)).length / w.length;
      if (s > score) { score = s; best = q; }
    }
    return score >= (asks ? 0.6 : 0.8) ? best : null;
  };
  /** Text + choices for an agent message: the agent's own "Options:" line, else the matched question's. */
  MS.aiParts = (text, isLast) => {
    const o = MS.splitOptions(text);
    if (!isLast) return { text: o.text, options: [], hint: "" };
    const q = MS.matchQuestion(o.text);
    const hint = q && q.example && !/for example|e\.g\./i.test(o.text) ? q.example : "";
    return { text: o.text, options: o.options.length ? o.options : (q ? q.options : []), hint };
  };
  MS.optHint = h => h ? `<div class="optHint">For example: ${MS.esc(h)}</div>` : "";
  MS.loadOnbQ(); setInterval(MS.loadOnbQ, 120000);
  MS.optChips = opts => opts && opts.length
    ? `<div class="optChips">${opts.map(o => `<button class="mPill optChip" data-opt="${MS.esc(o)}">${MS.esc(o)}</button>`).join("")}</div>` : "";
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest(".optChip"); if (!b) return;
    const inp = document.getElementById("chatInput"), send = document.getElementById("sendBtn"); if (!inp) return;
    if (/^other\b/i.test(b.dataset.opt)) { inp.value = ""; inp.placeholder = "Type your answer…"; inp.focus(); return; }
    inp.value = b.dataset.opt; if (send) send.click();
    document.querySelectorAll(".optChips").forEach(c => c.remove());      // answered: the choices go away
  });
  MS.initials = n => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("");
})();
