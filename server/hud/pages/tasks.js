/* Tasks page: 00-core/tasks.md, the same list Monosapiens adds to from chat. */
MS.route("tasks", {
  mount(el) {
    const esc = MS.esc;
    let data = { tasks: [], version: "0" }, tagFilter = "", projects = [];
    const pg = MS.page(el, {
      title: "Tasks", subtitle: "Add, tick and edit here, or just tell Monosapiens", icon: "checksq", search: true,
      searchPlaceholder: "Search tasks…",
      tabs: [{ id: "open", label: "To do" }, { id: "today", label: "Today" }, { id: "starred", label: "Starred" }, { id: "done", label: "Done" }, { id: "all", label: "All" }],
      actions: [{ label: "New task", primary: true, icon: "plus", onClick: () => edit(null) }],
    });

    async function load() {
      const r = await MS.api("GET", "/api/vault/tasks");
      if (r.ok) data = r.data;
      const p = await MS.api("GET", "/api/vault/projects");
      projects = p.ok ? (p.data.projects || []).map(x => x.name) : [];
      draw();
    }

    function visible() {
      const q = pg.q;
      return data.tasks.filter(t => {
        if (pg.tab === "open" && t.done) return false;
        if (pg.tab === "done" && !t.done) return false;
        if (pg.tab === "starred" && !t.star) return false;
        if (pg.tab === "today" && (t.done || !(t.star || t.tags.some(g => g.toLowerCase() === "today")))) return false;
        if (tagFilter && !t.tags.includes(tagFilter)) return false;
        return !q || (t.text + " " + t.tags.join(" ") + " " + t.project).toLowerCase().includes(q);
      });
    }

    function draw() {
      const open = data.tasks.filter(t => !t.done);
      pg.setCount("open", open.length); pg.setCount("done", data.tasks.length - open.length);
      pg.setCount("starred", data.tasks.filter(t => t.star && !t.done).length);
      const badge = document.getElementById("taskBadge"); if (badge) badge.textContent = open.length;
      const tags = [...new Set(data.tasks.flatMap(t => t.tags))].sort();
      const rows = visible();
      pg.body.innerHTML =
        (tags.length ? `<div class="pgFilters">${tags.map(g => `<span class="pgChip${g === tagFilter ? " on" : ""}" data-tag="${esc(g)}">#${esc(g)}</span>`).join("")}</div>` : "") +
        (rows.length ? rows.map(t => `<div class="pgRow${t.done ? " done" : ""}" data-id="${t.id}">
            <button class="pgCheck${t.done ? " on" : ""}" data-act="done" title="${t.done ? "Mark not done" : "Mark done"}">${t.done ? "✓" : ""}</button>
            <span class="pgRowT" data-act="edit">${esc(t.text)}${t.project ? `<span class="pgChip">+${esc(t.project)}</span>` : ""}${t.tags.map(g => `<span class="pgChip">#${esc(g)}</span>`).join("")}</span>
            <button class="pgStar${t.star ? " on" : ""}" data-act="star" title="Star">⭐</button></div>`).join("")
          : MS.empty(data.tasks.length
              ? { title: "Nothing here", text: "No tasks match this view." }
              : { icon: "checksq", title: "No tasks yet", text: "Add one here, or say \"remind me to…\" to Monosapiens.", addLabel: "New task", askText: "Remind me to " }));
      MS.bindEmpty(pg.body, { onAdd: () => edit(null), askText: "Remind me to " });
      pg.body.querySelectorAll("[data-tag]").forEach(c => (c.onclick = () => { tagFilter = tagFilter === c.dataset.tag ? "" : c.dataset.tag; draw(); }));
      pg.body.querySelectorAll(".pgRow").forEach(row => {
        const t = data.tasks.find(x => String(x.id) === row.dataset.id);
        row.querySelectorAll("[data-act]").forEach(b => (b.onclick = () => {
          if (b.dataset.act === "edit") return edit(t);
          return patch(t, b.dataset.act === "done" ? { done: !t.done } : { star: !t.star });
        }));
      });
    }

    async function patch(t, fields) {
      const r = await MS.api("PATCH", `/api/vault/tasks/${t.id}`, { ...fields, expect: t.text, version: data.version });
      if (r.ok) { if (fields.done) MS.toast("Done ✓"); } else if (!r.conflict) MS.toast(r.message, true);
      load();
    }

    function edit(t) {
      const ver = data.version;   // what the drawer was opened against; a refresh mustn't change it
      return MS.drawer({
        title: t ? "Edit task" : "New task",
        fields: [
          { id: "title", label: "Task", value: t ? t.text : "", placeholder: "Call the bank" },
          { id: "tags", label: "Tags", type: "tags", value: t ? t.tags : [], placeholder: "Finance, Today", help: "Separate with commas. \"Today\" puts it on the Today tab." },
          projects.length
            ? { id: "project", label: "Project", type: "select", value: t ? t.project : "", options: [["", "None"], ...projects.map(p => [p, p])] }
            : { id: "project", label: "Project", value: t ? t.project : "", placeholder: "Optional" },
          { id: "star", label: "Starred", type: "check", value: t ? t.star : false },
        ],
        onSave: async v => {
          if (!v.title.trim()) { MS.toast("Write the task first.", true); return false; }
          const body = { title: v.title, tags: v.tags, project: (v.project || "").replace(/^\+/, "").replace(/\s+/g, "-"), star: v.star, version: t ? ver : data.version };
          const r = t ? await MS.api("PATCH", `/api/vault/tasks/${t.id}`, { ...body, expect: t.text }) : await MS.api("POST", "/api/vault/tasks", body);
          load();
          if (!r.ok) { if (!r.conflict) MS.toast(r.message, true); return !r.conflict ? false : true; }
          MS.toast(t ? "Saved" : "Added");
        },
        onDelete: t ? async () => {
          const r = await MS.api("DELETE", `/api/vault/tasks/${t.id}?version=${encodeURIComponent(ver)}&expect=${encodeURIComponent(t.text)}`);
          load(); if (r.ok) MS.toast("Deleted"); else if (!r.conflict) MS.toast(r.message, true);
        } : null,
        deleteConfirm: "Delete this task?",
      });
    }

    pg.onTab(draw); pg.onSearch(draw);
    load(); MS.poll(load, 5000);
  },
});
