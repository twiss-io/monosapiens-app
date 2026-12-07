/* People page: one card per person in 05-people/people/, the same cards Monosapiens keeps. */
MS.route("people", {
  mount(el) {
    const esc = MS.esc;
    let people = [];
    const pg = MS.page(el, {
      title: "People", subtitle: "Everyone Monosapiens knows about, from chat or added here", icon: "user", search: true,
      searchPlaceholder: "Search people…", tabs: [{ id: "all", label: "Everyone" }],
      actions: [{ label: "New person", primary: true, icon: "plus", onClick: () => edit(null) }],
    });

    async function load() {
      const r = await MS.api("GET", "/api/vault/people");
      if (!r.ok) return;
      people = r.data.people || [];
      const circles = [...new Set(people.map(p => p.circle).filter(Boolean))].sort();
      const tabs = el.querySelector(".pgTabs");
      const want = ["all", ...circles].join("|");
      if (tabs.dataset.sig !== want) {
        tabs.dataset.sig = want;
        tabs.innerHTML = [`<button data-t="all">Everyone<i></i></button>`, ...circles.map(c => `<button data-t="${esc(c)}">${esc(c[0].toUpperCase() + c.slice(1))}<i></i></button>`)].join("");
        tabs.querySelectorAll("button").forEach(b => (b.onclick = () => pg.setTab(b.dataset.t)));
        if (pg.tab !== "all" && !circles.includes(pg.tab)) pg.tab = "all";
        pg.setTab(pg.tab);
        return;
      }
      draw();
    }

    function draw() {
      pg.setCount("all", people.length);
      const rows = people.filter(p => (pg.tab === "all" || p.circle === pg.tab) &&
        (!pg.q || (p.name + " " + p.circle).toLowerCase().includes(pg.q)));
      pg.body.innerHTML = rows.length
        ? `<div class="pgGrid">${rows.map(p => `<div class="pgCard" data-id="${esc(p.id)}"><span class="pgAv">${esc(MS.initials(p.name))}</span>
            <div><b>${esc(p.name)}</b><small>${esc(p.circle || "No circle yet")}${p.last_met ? ` · met ${esc(MS.when(p.last_met))}` : ""}</small></div></div>`).join("")}</div>`
        : MS.empty(people.length ? { title: "No one matches" }
          : { icon: "user", title: "No one yet", text: "Add someone here, or tell Monosapiens about a person you met.", addLabel: "New person", askText: "I just met " });
      MS.bindEmpty(pg.body, { onAdd: () => edit(null), askText: "I just met " });
      pg.body.querySelectorAll(".pgCard").forEach(c => (c.onclick = () => open(c.dataset.id)));
    }

    async function open(id) {
      const r = await MS.api("GET", `/api/vault/people/${encodeURIComponent(id)}`);
      if (r.ok) edit(r.data); else MS.toast(r.message, true);
    }

    function edit(p) {
      const circles = [...new Set(["family", "friends", "work", ...people.map(x => x.circle).filter(Boolean)])];
      return MS.drawer({
        title: p ? p.name : "New person",
        fields: [
          { id: "name", label: "Name", value: p ? p.name : "", placeholder: "Sarah Lee" },
          { id: "circle", label: "Circle", value: p ? p.circle : "", placeholder: circles.join(", "), help: "Family, friends, work… anything you like." },
          { id: "last_met", label: "Last met", type: "date", value: p ? p.last_met : "" },
          { id: "notes", label: "Notes", type: "textarea", rows: 14, value: p ? p.notes : "## Notes from meetings\n" },
        ],
        onSave: async v => {
          if (!v.name.trim()) { MS.toast("Add a name first.", true); return false; }
          const r = p ? await MS.api("PUT", `/api/vault/people/${encodeURIComponent(p.id)}`, { ...v, version: p.version })
                      : await MS.api("POST", "/api/vault/people", v);
          load();
          if (!r.ok) { if (!r.conflict) MS.toast(r.message, true); return r.conflict ? true : false; }
          MS.toast(p ? "Saved" : `${v.name} added`);
        },
        onDelete: p ? async () => {
          const r = await MS.api("DELETE", `/api/vault/people/${encodeURIComponent(p.id)}?version=${encodeURIComponent(p.version)}`);
          load(); if (r.ok) MS.toast(`${p.name} removed (kept in the vault's .trash)`); else if (!r.conflict) MS.toast(r.message, true);
        } : null,
        deleteConfirm: p ? `Remove ${p.name}? Their card moves to the vault's trash folder.` : "",
      });
    }

    pg.onTab(draw); pg.onSearch(draw);
    load(); MS.poll(load, 5000);
  },
});
