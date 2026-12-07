/* Business page: your ventures (00-core/ecosystem.md), the same list Home's Ecosystem card shows. */
MS.route("business", {
  mount(el) {
    const esc = MS.esc;
    let data = { ventures: [], version: "0" };
    const pg = MS.page(el, {
      title: "Business", subtitle: "Your ventures and what's under each", icon: "briefcase", search: true, searchPlaceholder: "Search ventures…",
      actions: [{ label: "New venture", primary: true, icon: "plus", onClick: () => edit(null) }],
    });
    async function load() { const r = await MS.api("GET", "/api/vault/business"); if (r.ok) { data = r.data; draw(); } }
    async function save(ventures, msg, ver) {
      const r = await MS.api("PUT", "/api/vault/business", { ventures, version: ver });
      if (r.ok) MS.toast(msg); else if (!r.conflict) MS.toast(r.message, true);
      await load(); return r.ok || r.conflict;
    }
    function draw() {
      const list = data.ventures.filter(v => !pg.q || (v.name + " " + v.subtitle + " " + v.items.join(" ")).toLowerCase().includes(pg.q));
      pg.body.innerHTML = list.length ? `<div class="pgGrid bizGrid">${list.map(v => `<div class="bizCard" data-id="${v.id}">
          <div class="auTop"><b>${esc(v.name)}</b><button class="btn" data-act="edit">Edit</button></div>
          ${v.subtitle ? `<p>${esc(v.subtitle)}</p>` : ""}
          <div class="auMeta">${v.items.map(i => `<span class="pgChip">${esc(i)}</span>`).join("") || `<small class="ckNote">No items yet</small>`}</div></div>`).join("")}</div>`
        : MS.empty(data.ventures.length ? { title: "Nothing matches" } : { icon: "briefcase", title: "No ventures yet",
            text: "Add a business or side project, or tell Monosapiens about it.", addLabel: "New venture", askText: "I run a business called " });
      MS.bindEmpty(pg.body, { onAdd: () => edit(null), askText: "I run a business called " });
      pg.body.querySelectorAll(".bizCard [data-act=edit]").forEach(b => (b.onclick = () => edit(data.ventures[+b.closest(".bizCard").dataset.id])));
    }
    function edit(v) {
      const ver = data.version, base = data.ventures.map(x => ({ ...x }));   // as they were when the drawer opened
      return MS.drawer({
        title: v ? `Edit ${v.name}` : "New venture",
        fields: [
          { id: "name", label: "Name", value: v ? v.name : "", placeholder: "Twiss" },
          { id: "subtitle", label: "One line about it", value: v ? v.subtitle : "", placeholder: "Product studio" },
          { id: "items", label: "What's under it", type: "textarea", rows: 6, value: v ? v.items.join("\n") : "", help: "One per line: brands, products, clients, arms." },
        ],
        onSave: async f => {
          if (!f.name.trim()) { MS.toast("Add a name first.", true); return false; }
          const next = { name: f.name, subtitle: f.subtitle, items: f.items.split("\n").map(x => x.trim()).filter(Boolean) };
          const all = base.map(x => ({ ...x }));
          if (v) all[v.id] = next; else all.push(next);
          return save(all, v ? "Saved" : "Venture added", ver);
        },
        onDelete: v ? () => save(base.filter(x => x.id !== v.id), "Removed", ver) : null,
        deleteConfirm: v ? `Remove ${v.name} from your ventures?` : "",
      });
    }
    pg.onSearch(draw); load(); MS.poll(load, 8000);
  },
});
