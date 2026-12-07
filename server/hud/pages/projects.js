/* Projects page: a To do · Doing · Done board (00-core/projects.md). Tasks join a project with a
   +Project tag, so they show on the card and in Tasks. */
MS.route("projects", {
  mount(el) {
    const esc = MS.esc;
    const COLS = [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]];
    let data = { projects: [], version: "0" };
    const pg = MS.page(el, {
      title: "Projects", subtitle: "Move cards across as they progress; tasks tagged +Project show up inside", icon: "clipboard",
      search: true, searchPlaceholder: "Search projects…",
      actions: [{ label: "New project", primary: true, icon: "plus", onClick: () => edit(null) }],
    });
    async function load() { const r = await MS.api("GET", "/api/vault/projects"); if (r.ok) { data = r.data; draw(); } }
    async function patch(p, fields, msg) {
      const r = await MS.api("PATCH", `/api/vault/projects/${p.id}`, { ...fields, expect: p.name, version: data.version });
      if (r.ok) { if (msg) MS.toast(msg); } else if (!r.conflict) MS.toast(r.message, true);
      await load(); return r.ok || r.conflict;
    }
    function draw() {
      const list = data.projects.filter(p => !pg.q || (p.name + " " + p.notes.join(" ")).toLowerCase().includes(pg.q));
      if (!data.projects.length) {
        pg.body.innerHTML = MS.empty({ icon: "clipboard", title: "No projects yet", text: "Start one here, or tell Monosapiens what you're working on.", addLabel: "New project", askText: "I'm starting a project: " });
        MS.bindEmpty(pg.body, { onAdd: () => edit(null), askText: "I'm starting a project: " });
        return;
      }
      pg.body.innerHTML = `<div class="kb">${COLS.map(([k, label]) => `<div class="kbCol" data-col="${k}"><div class="kbHead">${label}<i>${list.filter(p => p.status === k).length}</i></div>
          ${list.filter(p => p.status === k).map(p => { const open = p.tasks.filter(t => !t.done).length;
            return `<div class="kbCard" draggable="true" data-id="${p.id}"><b>${esc(p.name)}</b>
              ${p.notes[0] ? `<p>${esc(p.notes[0])}</p>` : ""}
              <div class="auMeta">${p.tasks.length ? `<span class="pgChip">${open} open task${open === 1 ? "" : "s"}</span>` : ""}${p.notes.length > 1 ? `<span class="pgChip">${p.notes.length} notes</span>` : ""}</div></div>`; }).join("")}</div>`).join("")}</div>`;
      pg.body.querySelectorAll(".kbCard").forEach(c => {
        c.onclick = () => edit(data.projects[+c.dataset.id]);
        c.ondragstart = e => e.dataTransfer.setData("text/plain", c.dataset.id);
      });
      pg.body.querySelectorAll(".kbCol").forEach(col => {
        col.ondragover = e => { e.preventDefault(); col.classList.add("over"); };
        col.ondragleave = () => col.classList.remove("over");
        col.ondrop = e => { e.preventDefault(); col.classList.remove("over"); const p = data.projects[+e.dataTransfer.getData("text/plain")];
          if (p && p.status !== col.dataset.col) patch(p, { status: col.dataset.col }, `Moved to ${COLS.find(c => c[0] === col.dataset.col)[1]}`); };
      });
    }
    function edit(p) {
      const ver = data.version;
      const taskList = p && p.tasks.length ? `<div class="pgField"><span>Tasks in this project</span>${p.tasks.map(t => `<div class="pgRow${t.done ? " done" : ""}"><span class="pgRowT">${t.done ? "✓ " : ""}${esc(t.text)}</span></div>`).join("")}</div>` : "";
      return MS.drawer({
        title: p ? p.name : "New project",
        fields: [
          { id: "name", label: "Name", value: p ? p.name : "", placeholder: "Website relaunch" },
          { id: "status", label: "Stage", type: "select", value: p ? p.status : "todo", options: COLS },
          { id: "notes", label: "Notes", type: "textarea", rows: 6, value: p ? p.notes.join("\n") : "", help: "One per line. The first line shows on the card." },
          { id: "newtask", label: "Add a task to this project", value: "", placeholder: "Optional" },
        ],
        extra: taskList,
        onSave: async v => {
          if (!v.name.trim()) { MS.toast("Add a name first.", true); return false; }
          const fields = { name: v.name, status: v.status, notes: v.notes.split("\n").map(x => x.trim()).filter(Boolean) };
          const r = p ? await MS.api("PATCH", `/api/vault/projects/${p.id}`, { ...fields, expect: p.name, version: ver })
                      : await MS.api("POST", "/api/vault/projects", { ...fields, version: data.version });
          if (!r.ok) { if (!r.conflict) MS.toast(r.message, true); load(); return r.conflict; }
          if (v.newtask.trim()) {
            const tv = await MS.api("GET", "/api/vault/tasks");
            const tag = v.name.trim().replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "");
            if (tv.ok) await MS.api("POST", "/api/vault/tasks", { title: v.newtask, project: tag, version: tv.data.version });
          }
          MS.toast(p ? "Saved" : "Project created"); load();
        },
        onDelete: p ? async () => {
          const r = await MS.api("DELETE", `/api/vault/projects/${p.id}?version=${encodeURIComponent(ver)}&expect=${encodeURIComponent(p.name)}`);
          MS.toast(r.ok ? "Project deleted (its tasks stay in Tasks)" : r.message, !r.ok); load();
        } : null,
        deleteConfirm: p ? `Delete "${p.name}"? Its tasks stay in your task list, just without the project tag.` : "",
      });
    }
    pg.onSearch(draw); load(); MS.poll(load, 8000);
  },
});
