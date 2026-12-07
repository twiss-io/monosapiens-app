/* People page: "Your Party" (docs/design-refs/game-moments.png) with Relationship Insights, and the contact
   list (all-pages-grid.png People tile). Cards live in 05-people/people/, the same ones Monosapiens keeps. */
MS.route("people", {
  mount(el, params) {
    const esc = MS.esc, ic = n => MS.icon(n);
    let people = [], view = "party", circle = "all", q = "";
    el.className = "pgCanvas";
    el.innerHTML = `<div class="pgTitleRow"><span class="shIc">${ic("user")}</span><div><h1>People</h1><p>Your network, teams and relationships.</p></div>
        <div class="ppTop"><div class="tkTabs ppViews"></div><input class="ckSearch" placeholder="Search people…" style="width:220px"><button class="mPill gold" data-add>${ic("plus")}Add</button></div></div>
      <div class="ppBodyR"></div>`;
    const $q = s => el.querySelector(s);
    const lv = () => { const L = (typeof LIFE !== "undefined" && LIFE) || {}; return (L.overall && L.overall.level) || 1; };
    const daysSince = d => d ? Math.floor((Date.now() - new Date(d)) / 864e5) : null;

    async function load() { const r = await MS.api("GET", "/api/vault/people"); if (r.ok) { people = r.data.people || []; draw(); } }
    function views() {
      const circles = [...new Set(people.map(p => p.circle).filter(Boolean))].sort();
      $q(".ppViews").innerHTML = [["party", "Your Party"], ["all", `All Contacts`], ...circles.map(c => [`c:${c}`, c[0].toUpperCase() + c.slice(1)])]
        .map(([k, l]) => `<button class="mPill${(view === "party" ? k === "party" : view === "list" && (k === "all" ? circle === "all" : k === "c:" + circle)) ? " on" : ""}" data-v="${esc(k)}">${esc(l)}</button>`).join("");
      $q(".ppViews").querySelectorAll("[data-v]").forEach(b => (b.onclick = () => {
        const k = b.dataset.v; if (k === "party") view = "party"; else { view = "list"; circle = k === "all" ? "all" : k.slice(2); } draw();
      }));
    }
    function draw() {
      views();
      const body = $q(".ppBodyR"), list = people.filter(p => !q || (p.name + " " + p.circle).toLowerCase().includes(q));
      if (view === "party") {
        const ring = list.slice(0, 6), more = Math.max(0, list.length - 6);
        const pos = [[24, 18], [76, 18], [12, 50], [88, 50], [24, 82], [76, 82]];
        const recent = [...people].filter(p => p.last_met).sort((a, b) => b.last_met.localeCompare(a.last_met));
        const stale = [...people].filter(p => p.last_met && daysSince(p.last_met) > 30);
        body.innerHTML = `<div class="ptGrid"><section class="mCard ptParty"><div class="mHead"><h3>Your Party</h3></div>
            <div class="ptRing"><div class="ptYou"><img src="assets/avatar.jpg" alt=""><span>You<br><b>Lv. ${lv()}</b></span></div>
            ${ring.map((p, i) => `<div class="ptMate" style="left:${pos[i][0]}%;top:${pos[i][1]}%" data-id="${esc(p.id)}"><span class="pgAv">${esc(MS.initials(p.name))}</span>
              <div><b>${esc(p.name)}</b><small>${esc(p.circle || "")}</small></div></div>`).join("")}
            ${more ? `<div class="ptMore" data-v2="all">+${more}<small>More</small></div>` : ""}
            ${ring.length ? "" : `<div class="ptEmpty">Your party is empty. Add someone, or tell Monosapiens about a person you met.</div>`}</div></section>
          <section class="mCard ptIns"><div class="mHead"><h3>Relationship Insights</h3></div><div class="mList">
            ${recent[0] ? `<div class="ptI">❤️<div><b>Most recent</b><small>with ${esc(recent[0].name)} · ${esc(MS.when(recent[0].last_met))}</small></div></div>` : ""}
            ${stale[0] ? `<div class="ptI">📅<div><b>Time to catch up</b><small>with ${esc(stale[0].name)}: ${daysSince(stale[0].last_met)} days since you met</small></div></div>` : ""}
            ${people.length ? `<div class="ptI">💡<div><b>${people.length} ${people.length === 1 ? "person" : "people"} in your network</b><small>${new Set(people.map(p => p.circle).filter(Boolean)).size} circles</small></div></div>`
              : `<p class="mEmpty">Insights appear as you add people and log when you meet them.</p>`}</div>
            <button class="onbBtn" style="width:100%;justify-content:center;margin-top:14px" data-v2="all">View Network →</button></section></div>`;
        body.querySelectorAll(".ptMate").forEach(m => (m.onclick = () => open(m.dataset.id)));
        body.querySelectorAll("[data-v2]").forEach(b => (b.onclick = () => { view = "list"; circle = "all"; draw(); }));
        return;
      }
      const rows = list.filter(p => circle === "all" || p.circle === circle);
      const circles = new Set(people.map(p => p.circle).filter(Boolean)).size;
      body.innerHTML = `<div class="plGrid"><aside class="plStats">${[["users", people.length, "Contacts"], ["layers", circles, "Circles"],
          ["calendar", people.filter(p => p.last_met && daysSince(p.last_met) <= 30).length, "Met this month"], ["clock", people.filter(p => p.last_met && daysSince(p.last_met) > 30).length, "To catch up"]]
          .map(([i, n, l]) => `<div class="mCard plStat">${ic(i)}<div><b>${n}</b><small>${l}</small></div></div>`).join("")}</aside>
        <section class="mCard plList">${rows.length ? rows.map(p => `<div class="plRow" data-id="${esc(p.id)}"><span class="pgAv">${esc(MS.initials(p.name))}</span>
            <div class="grow"><b>${esc(p.name)}</b><small>${p.last_met ? "Met " + esc(MS.when(p.last_met)) : "Not met yet"}</small></div>
            ${p.circle ? `<span class="mTag">${esc(p.circle)}</span>` : ""}<span class="plIc" data-ask="${esc(p.name)}" title="Ask about">${ic("chat")}</span></div>`).join("")
          : MS.empty({ icon: "user", title: people.length ? "No one matches" : "No one yet", text: "Add someone, or tell Monosapiens about a person you met.", addLabel: "Add", askText: "I just met " })}</section></div>`;
      MS.bindEmpty(body, { onAdd: () => edit(null), askText: "I just met " });
      body.querySelectorAll(".plRow").forEach(r => (r.onclick = e => { if (e.target.closest("[data-ask]")) return MS.ask(`What do I know about ${e.target.closest("[data-ask]").dataset.ask}?`); open(r.dataset.id); }));
    }
    async function open(id) { const r = await MS.api("GET", `/api/vault/people/${encodeURIComponent(id)}`); if (r.ok) edit(r.data); else MS.toast(r.message, true); }
    function edit(p) {
      return MS.drawer({
        title: p ? p.name : "New person",
        fields: [{ id: "name", label: "Name", value: p ? p.name : "", placeholder: "Sarah Lee" },
                 { id: "circle", label: "Circle", value: p ? p.circle : "", placeholder: "family, friends, work…" },
                 { id: "last_met", label: "Last met", type: "date", value: p ? p.last_met : "" },
                 { id: "notes", label: "Notes", type: "textarea", rows: 14, value: p ? p.notes : "## Notes from meetings\n" }],
        onSave: async v => {
          if (!v.name.trim()) { MS.toast("Add a name first.", true); return false; }
          const r = p ? await MS.api("PUT", `/api/vault/people/${encodeURIComponent(p.id)}`, { ...v, version: p.version }) : await MS.api("POST", "/api/vault/people", v);
          load(); if (!r.ok) { if (!r.conflict) MS.toast(r.message, true); return r.conflict; }
          MS.toast(p ? "Saved" : `${v.name} joined your party`);
        },
        onDelete: p ? async () => { const r = await MS.api("DELETE", `/api/vault/people/${encodeURIComponent(p.id)}?version=${encodeURIComponent(p.version)}`); load();
          MS.toast(r.ok ? `${p.name} removed (kept in the vault's .trash)` : r.message, !r.ok); } : null,
        deleteConfirm: p ? `Remove ${p.name}? Their card moves to the vault's trash folder.` : "",
      });
    }
    $q("[data-add]").onclick = () => edit(null);
    $q(".ckSearch").oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); };
    load(); MS.poll(load, 8000);
    if (params && params[0]) open(params[0]);
  },
});
