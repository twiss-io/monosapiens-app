/* Business page, laid out as docs/design-refs/business-ecosystem.png ("Ecosystem Command Centre").
   Live: ventures (pillars/00-core/ecosystem.md) around the avatar, active projects with task progress, alerts (starred
   tasks, failing automations), people by circle. Empty until a source is connected: revenue, pipeline. */
MS.route("business", {
  mount(el) {
    const esc = MS.esc, ic = n => MS.icon(n);
    let data = { ventures: [], version: "0" }, open = null, unit = null; const bios = {};
    el.className = "pgCanvas";
    el.innerHTML = `<div class="pgTitleRow"><span class="shIc">${ic("briefcase")}</span><div><h1>Business</h1><p>Ecosystem Command Centre</p></div>
      <div class="ppTop"><button class="mPill gold" data-add>${ic("plus")}Add venture</button></div></div><div class="bzBody"></div>`;
    const body = el.querySelector(".bzBody");

    async function load() { return open == null ? eco() : detail(); }
    async function eco() {
      const [b, pj, tk, au, pp] = await Promise.all([MS.api("GET", "/api/vault/business"), MS.api("GET", "/api/vault/projects"), MS.api("GET", "/api/vault/tasks"),
                                                    MS.api("GET", "/api/automations"), MS.api("GET", "/api/vault/people")]);
      if (b.ok) data = b.data;
      const projects = pj.ok ? pj.data.projects : [], tasks = tk.ok ? tk.data.tasks : [], autos = au.ok ? au.data.automations : [], people = pp.ok ? pp.data.people : [];
      const V = data.ventures, n = V.length;
      // spread over the top three-quarters (from lower-left, over the top, to lower-right); the label owns the bottom
      const pos = i => { const deg = n === 1 ? -90 : -210 + i * 240 / (n - 1), a = deg * Math.PI / 180; return [50 + 40 * Math.cos(a), 44 + 36 * Math.sin(a)]; };
      const prog = p => p.tasks.length ? Math.round(p.tasks.filter(t => t.done).length / p.tasks.length * 100) : (p.status === "done" ? 100 : 0);
      const alerts = [...tasks.filter(t => t.star && !t.done).map(t => ["!", t.text, "Starred", "/tasks"]),
                      ...autos.filter(a => a.last_status && !["ok", "success"].includes(a.last_status)).map(a => ["⚠", `${a.name} failed`, "Review", "/automations"])];
      const circles = {}; people.forEach(p => (circles[p.circle || "other"] = (circles[p.circle || "other"] || 0) + 1));
      body.innerHTML = `<div class="loGrid3">
        <div class="loCol">
          <div class="mCard"><div class="mHead">${ic("bars")}<h3>Business Performance</h3><span class="mTag">YTD</span></div>
            <p class="mEmpty">Connect your accounting (Xero, QuickBooks) in <a data-go="/plugins/connectors">Plugins</a> to see revenue, margins and trends here.</p></div>
          <div class="mCard"><div class="mHead">${ic("target")}<h3>Pipeline &amp; Opportunities</h3></div>
            <p class="mEmpty">Connect your CRM (HubSpot, Attio) to see leads, proposals and deals won.</p></div>
          <div class="mCard"><div class="mHead">${ic("layers")}<h3>Active Projects <small>(${projects.filter(p => p.status !== "done").length})</small></h3><span class="va" data-go="/projects">View All →</span></div>
            <div class="mList">${projects.filter(p => p.status !== "done").slice(0, 5).map(p => `<div class="mRow"><span class="dot on"></span><span class="grow">${esc(p.name)}</span>
              <div class="mBar" style="width:70px"><i style="width:${prog(p)}%"></i></div><small>${prog(p)}%</small></div>`).join("") || `<p class="mEmpty">No active projects. <a data-go="/projects">Start one</a></p>`}</div></div>
        </div>
        <div class="loCenter"><div class="loRing bzRing">
          ${V.map((v, i) => `<div class="mOrb bzOrb" style="left:${pos(i)[0]}%;top:${pos(i)[1]}%" data-id="${v.id}"><div class="bzMono">${esc(v.name.slice(0, 2).toUpperCase())}</div>
            <b>${esc(v.name)}</b><small>${esc(v.subtitle || `${v.items.length} under it`)}</small></div>`).join("")}
          <div class="mRing" style="position:absolute;inset:0"><div class="core"><img src="assets/avatar.jpg" alt=""></div></div>
          <div class="loLabel" style="top:70%"><b>Business</b><small>Ecosystem Command Centre</small></div>
          ${n ? "" : `<div class="ptEmpty" style="bottom:4%">No ventures yet. <a class="mLink" data-add2>Add your first</a>, or tell Monosapiens about your business.</div>`}</div>
          <div class="mCard"><div class="mHead">${ic("layers")}<h3>Ecosystem Synergy</h3></div><div class="bzSyn">
            ${[["stack", n, "Ventures"], ["users", V.reduce((a, v) => a + v.items.length, 0), "Units & brands"], ["clipboard", projects.length, "Projects"], ["user", people.length, "People"]]
              .map(([i, v, l]) => `<div>${ic(i)}<b>${v}</b><small>${l}</small></div>`).join("")}</div></div>
        </div>
        <div class="loCol">
          <div class="mCard"><div class="mHead">${ic("target")}<h3>Strategic Objectives</h3></div>
            <div class="mList">${projects.slice(0, 4).map(p => `<div><div class="mRow" style="background:none;padding:2px 0"><span class="grow">${esc(p.name)}</span><small>${prog(p)}%</small></div><div class="mBar"><i style="width:${prog(p)}%"></i></div></div>`).join("")
              || `<p class="mEmpty">Your projects show here as objectives with progress.</p>`}</div></div>
          <div class="mCard"><div class="mHead">${ic("bell")}<h3>Alerts &amp; Attention <small>(${alerts.length})</small></h3></div>
            <div class="mList">${alerts.slice(0, 4).map(([s, t, b, go]) => `<div class="mRow" data-go="${go}" style="cursor:pointer"><span>${s}</span><span class="grow">${esc(t)}</span><span class="mTag">${b}</span></div>`).join("")
              || `<p class="mEmpty">Nothing needs you right now.</p>`}</div></div>
          <div class="mCard"><div class="mHead">${ic("users")}<h3>Team &amp; People</h3><span class="va" data-go="/people">View All →</span></div>
            <div class="bzTeam"><div><b>${people.length}</b><small>People</small></div><div class="mList" style="flex:1">${Object.entries(circles).map(([c, k]) => `<div class="mRow"><span class="grow">${esc(c)}</span><b>${k}</b></div>`).join("") || `<p class="mEmpty">Add people to see your team.</p>`}</div></div></div>
        </div></div>`;
      body.querySelectorAll("[data-go]").forEach(x => (x.onclick = () => MS.go(x.dataset.go)));
      body.querySelectorAll(".bzOrb").forEach(o => (o.onclick = () => { open = +o.dataset.id; unit = null; detail(); }));
      const a2 = body.querySelector("[data-add2]"); if (a2) a2.onclick = () => edit(null);
    }
    /* ---------- one venture: everything in the vault connected to it ---------- */
    const words = list => list.map(w => w.trim()).filter(w => w.length >= 3).map(w => w.toLowerCase());
    const hits = (text, kw) => { const t = (text || "").toLowerCase().replace(/[-_]/g, " "); return kw.some(k => t.includes(k.replace(/[-_]/g, " "))); };
    // an ecosystem line is "Name: description" or "Name (aka): description"; match on the name, not the whole line
    const nameOf = s => String(s).split(/[:(]/)[0].trim();
    const slugOf = s => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    async function detail() {
      const v = data.ventures[open];
      if (!v) { open = null; return eco(); }
      const [pj, tk, pp, nt] = await Promise.all([MS.api("GET", "/api/vault/projects"), MS.api("GET", "/api/vault/tasks"), MS.api("GET", "/api/vault/people"), MS.api("GET", "/api/vault/notes")]);
      const projects = pj.ok ? pj.data.projects : [], tasks = tk.ok ? tk.data.tasks : [], people = pp.ok ? pp.data.people : [], notes = nt.ok ? nt.data.notes : [];
      // person cards are read once per version, so their meeting notes can be matched too
      await Promise.all(people.filter(p => !bios[p.id] || bios[p.id].v !== p.version).map(async p => {
        const r = await MS.api("GET", `/api/vault/people/${encodeURIComponent(p.id)}`); bios[p.id] = { v: p.version, text: r.ok ? r.data.notes || "" : "" }; }));
      const names = unit ? [nameOf(unit)] : [v.name, ...v.items.map(nameOf)];
      const kw = words(names), ids = names.map(slugOf);
      const P = projects.filter(p => hits(`${p.name} ${p.tag} ${p.notes.join(" ")}`, kw));
      const ptags = P.map(p => p.tag);
      const T = tasks.filter(t => ptags.includes(t.project) || hits(`${t.text} ${t.tags.join(" ")} ${t.project || ""}`, kw));
      // linked through the person's orgs field first; a mention in their card still counts
      const H = people.filter(p => (p.orgs || []).some(o => ids.includes(o)) || hits(`${p.name} ${bios[p.id] && bios[p.id].text}`, kw));
      const N = notes.filter(n => hits(n.title, kw));
      const prog = p => p.tasks.length ? Math.round(p.tasks.filter(t => t.done).length / p.tasks.length * 100) : (p.status === "done" ? 100 : 0);
      const open_ = T.filter(t => !t.done);
      const card = (icon, title, n, inner, empty) => `<div class="mCard bzDCard"><div class="mHead">${ic(icon)}<h3>${title} <small>(${n})</small></h3></div><div class="mList bzDList">${inner || `<p class="mEmpty">${empty}</p>`}</div></div>`;
      body.innerHTML = `<div class="bzDet">
        <div class="mCard bzDHero"><button class="mPill" data-back>← Ecosystem</button>
          <div class="bzDMono">${esc(v.name.slice(0, 2).toUpperCase())}</div><h2>${esc(v.name)}</h2><p>${esc(v.subtitle || "No description yet")}</p>
          <div class="bzSyn bzDStats">${[["clipboard", P.length, "Projects"], ["check", open_.length, "Open tasks"], ["users", H.length, "People"], ["book", N.length, "Notes"]]
            .map(([i, n, l]) => `<div>${ic(i)}<b>${n}</b><small>${l}</small></div>`).join("")}</div>
          <div class="bzDUnits"><small>What's under it</small><div><button class="mPill${unit ? "" : " on"}" data-unit="">All</button>${v.items.map(x => `<button class="mPill${unit === x ? " on" : ""}" data-unit="${esc(x)}">${esc(x)}</button>`).join("")}</div></div>
          <div class="bzDActs"><button class="onbBtn" data-ask>${ic("chat")} Ask about ${esc(unit || v.name)}</button><button class="mPill" data-edit>✎ Edit venture</button></div></div>
        <div class="loCol">${card("clipboard", "Projects", P.length, P.map(p => `<div class="mRow" data-go="/projects/${p.id}"><span class="dot${p.status === "done" ? "" : " on"}"></span><span class="grow">${esc(p.name)}</span>
              <div class="mBar" style="width:70px"><i style="width:${prog(p)}%"></i></div><small>${prog(p)}%</small></div>`).join(""), `No projects mention ${esc(unit || v.name)} yet.`)}
          ${card("check", "Tasks", T.length, [...open_, ...T.filter(t => t.done)].slice(0, 12).map(t => `<div class="mRow" data-go="/tasks"><span class="tkBox${t.done ? " on" : ""}">${t.done ? "✓" : ""}</span><span class="grow"${t.done ? ' style="opacity:.55;text-decoration:line-through"' : ""}>${esc(t.text)}</span>${t.star ? "⭐" : ""}</div>`).join(""), "No tasks linked yet.")}</div>
        <div class="loCol">${card("users", "People", H.length, H.map(p => `<div class="mRow" data-go="${esc("/people/" + encodeURIComponent(p.id))}"><span class="pgAv" style="width:30px;height:30px;font-size:11px">${esc(MS.initials(p.name))}</span><span class="grow">${esc(p.name)}</span><small>${esc(p.circle || "")}</small></div>`).join(""), "Nobody's notes mention it yet.")}
          ${card("book", "Notes & knowledge", N.length, N.map(n => `<div class="mRow" data-go="${esc("/knowledge/note/" + n.id.split("/").map(encodeURIComponent).join("/"))}">${ic("book")}<span class="grow">${esc(n.title)}</span><small>${n.updated ? esc(MS.when(n.updated)) : ""}</small></div>`).join(""), "No notes about it yet.")}</div></div>`;
      body.querySelector("[data-back]").onclick = () => { open = null; eco(); };
      body.querySelectorAll("[data-unit]").forEach(b => (b.onclick = () => { unit = b.dataset.unit || null; detail(); }));
      body.querySelectorAll("[data-go]").forEach(x => (x.onclick = () => MS.go(x.dataset.go)));
      body.querySelector("[data-edit]").onclick = () => edit(v);
      body.querySelector("[data-ask]").onclick = () => MS.ask(`Give me a status update on ${unit || v.name}: projects, open tasks, people involved and what needs my attention.`);
    }
    async function save(ventures, msg, ver) {
      const r = await MS.api("PUT", "/api/vault/business", { ventures, version: ver });
      if (r.ok) MS.toast(msg); else if (!r.conflict) MS.toast(r.message, true);
      await load(); return r.ok || r.conflict;
    }
    function edit(v) {
      const ver = data.version, base = data.ventures.map(x => ({ ...x }));
      return MS.drawer({
        title: v ? `Edit ${v.name}` : "New venture",
        fields: [{ id: "name", label: "Name", value: v ? v.name : "", placeholder: "Twiss" },
                 { id: "subtitle", label: "One line about it", value: v ? v.subtitle : "", placeholder: "Product studio" },
                 { id: "items", label: "What's under it", type: "textarea", rows: 6, value: v ? v.items.join("\n") : "", help: "One per line: brands, products, clients, arms." }],
        onSave: async f => {
          if (!f.name.trim()) { MS.toast("Add a name first.", true); return false; }
          const next = { name: f.name, subtitle: f.subtitle, items: f.items.split("\n").map(x => x.trim()).filter(Boolean) };
          const all = base.map(x => ({ ...x })); if (v) all[v.id] = next; else all.push(next);
          return save(all, v ? "Saved" : "Venture added", ver);
        },
        onDelete: v ? () => save(base.filter(x => x.id !== v.id), "Removed", ver) : null,
        deleteConfirm: v ? `Remove ${v.name} from your ventures?` : "",
      });
    }
    el.querySelector("[data-add]").onclick = () => edit(null);
    load(); MS.poll(load, 15000);
  },
});
