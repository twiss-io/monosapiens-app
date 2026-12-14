/* Tasks page, laid out as the Tasks tile in docs/design-refs/all-pages-grid.png: a Today ring with counts on the
   left, the list with tabs on the right. Same file and safety checks as before (pillars/00-core/tasks.md, version + text). */
MS.route("tasks", {
  mount(el) {
    const esc = MS.esc, ic = n => MS.icon(n);
    let data = { tasks: [], version: "0" }, projects = [], tab = "open", tagFilter = "", q = "";
    el.className = "pgCanvas";
    el.innerHTML = `<div class="pgTitleRow"><span class="shIc">${ic("checksq")}</span><div><h1>Tasks</h1><p>Turn plans into action. Add here, or just tell Monosapiens.</p></div></div>
      <div class="tkGrid"><section class="mCard tkToday"><div class="mHead"><h3>Today</h3></div><div class="tkRing"></div><div class="tkCounts"></div>
        <button class="mPill" data-ask>${ic("chat")}Plan my day with Monosapiens</button></section>
      <section class="mCard tkList"><div class="tkBar"><div class="tkTabs">${[["open", "My Tasks"], ["today", "Today"], ["starred", "Starred"], ["done", "Done"], ["all", "All"]]
        .map(([k, l]) => `<button class="mPill${k === tab ? " on" : ""}" data-t="${k}">${l}<i></i></button>`).join("")}</div>
        <input class="ckSearch tkSearch" placeholder="Search…"><button class="mPill gold" data-add>${ic("plus")}Add Task</button></div>
        <div class="tkFilters"></div><div class="tkRows"></div></section></div>`;
    const $q = s => el.querySelector(s);

    async function load() {
      const r = await MS.api("GET", "/api/vault/tasks"); if (r.ok) data = r.data;
      const p = await MS.api("GET", "/api/vault/projects"); projects = p.ok ? (p.data.projects || []).map(x => x.name) : [];
      draw();
    }
    const isToday = t => t.star || t.tags.some(g => g.toLowerCase() === "today");
    function draw() {
      const open = data.tasks.filter(t => !t.done), today = data.tasks.filter(isToday), todayDone = today.filter(t => t.done).length;
      const pct = today.length ? Math.round(todayDone / today.length * 100) : 0;
      $q(".tkRing").innerHTML = `<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" stroke="rgba(255,255,255,.08)" stroke-width="10" fill="none"/>
        <circle cx="60" cy="60" r="50" stroke="url(#goldGrad)" stroke-width="10" fill="none" stroke-linecap="round" stroke-dasharray="${pct * 3.14} 314" transform="rotate(-90 60 60)"/></svg>
        <div><b>${pct}%</b><small>${todayDone} of ${today.length} today</small></div>`;
      const star = open.filter(t => t.star).length;
      $q(".tkCounts").innerHTML = [["#ef4d55", "Starred", star], ["#f0b44e", "Other open", open.length - star], ["#4cc77f", "Done", data.tasks.length - open.length]]
        .map(([c, l, n]) => `<div class="mRow"><span style="width:10px;height:10px;border-radius:50%;background:${c}"></span><span class="grow">${l}</span><b>${n}</b></div>`).join("");
      const badge = document.getElementById("taskBadge"); if (badge) badge.textContent = open.length;
      el.querySelectorAll("[data-t]").forEach(b => { const k = b.dataset.t; b.querySelector("i").textContent = { open: open.length, today: today.filter(t => !t.done).length }[k] ?? ""; });
      const tags = [...new Set(data.tasks.flatMap(t => t.tags))].sort();
      $q(".tkFilters").innerHTML = tags.map(g => `<span class="pgChip${g === tagFilter ? " on" : ""}" data-tag="${esc(g)}">#${esc(g)}</span>`).join("");
      $q(".tkFilters").querySelectorAll("[data-tag]").forEach(c => (c.onclick = () => { tagFilter = tagFilter === c.dataset.tag ? "" : c.dataset.tag; draw(); }));
      const rows = data.tasks.filter(t => (tab === "open" ? !t.done : tab === "done" ? t.done : tab === "starred" ? t.star && !t.done : tab === "today" ? isToday(t) && !t.done : true)
        && (!tagFilter || t.tags.includes(tagFilter)) && (!q || (t.text + " " + t.tags.join(" ") + " " + t.project).toLowerCase().includes(q)));
      $q(".tkRows").innerHTML = rows.length ? rows.map(t => `<div class="tkRow${t.done ? " done" : ""}" data-id="${t.id}">
          <button class="tkBox${t.done ? " on" : ""}" data-act="done">${t.done ? "✓" : ""}</button>
          <span class="grow" data-act="edit">${esc(t.text)}</span>
          ${t.project ? `<span class="mTag">${esc(t.project)}</span>` : ""}${t.tags.filter(g => g.toLowerCase() !== "today").slice(0, 2).map(g => `<span class="mTag" style="background:rgba(255,195,107,.15);color:#ffd9a0">#${esc(g)}</span>`).join("")}
          <small>${isToday(t) ? "Today" : ""}</small><button class="pgStar${t.star ? " on" : ""}" data-act="star">⭐</button></div>`).join("")
        : MS.empty(data.tasks.length ? { title: "Nothing here" } : { icon: "checksq", title: "No tasks yet", text: "Add one, or say \"remind me to…\" to Monosapiens.", addLabel: "Add Task", askText: "Remind me to " });
      MS.bindEmpty($q(".tkRows"), { onAdd: () => edit(null), askText: "Remind me to " });
      $q(".tkRows").querySelectorAll(".tkRow").forEach(row => {
        const t = data.tasks.find(x => String(x.id) === row.dataset.id);
        row.querySelectorAll("[data-act]").forEach(b => (b.onclick = () => b.dataset.act === "edit" ? edit(t) : patch(t, b.dataset.act === "done" ? { done: !t.done } : { star: !t.star })));
      });
    }
    async function patch(t, fields) {
      const r = await MS.api("PATCH", `/api/vault/tasks/${t.id}`, { ...fields, expect: t.text, version: data.version });
      if (r.ok) { if (fields.done) MS.toast("Done ✓"); } else if (!r.conflict) MS.toast(r.message, true);
      load();
    }
    function edit(t) {
      const ver = data.version;
      return MS.drawer({
        title: t ? "Edit task" : "New task",
        fields: [
          { id: "title", label: "Task", value: t ? t.text : "", placeholder: "Call the bank" },
          { id: "tags", label: "Tags", type: "tags", value: t ? t.tags : [], placeholder: "Finance, Today", help: "Separate with commas. \"Today\" puts it on the Today list." },
          projects.length ? { id: "project", label: "Project", type: "select", value: t ? t.project : "", options: [["", "None"], ...projects.map(p => [p.replace(/\s+/g, "-"), p])] }
                          : { id: "project", label: "Project", value: t ? t.project : "", placeholder: "Optional" },
          { id: "star", label: "Starred (high priority)", type: "check", value: t ? t.star : false },
        ],
        onSave: async v => {
          if (!v.title.trim()) { MS.toast("Write the task first.", true); return false; }
          const body = { title: v.title, tags: v.tags, project: (v.project || "").replace(/^\+/, "").replace(/\s+/g, "-"), star: v.star, version: t ? ver : data.version };
          const r = t ? await MS.api("PATCH", `/api/vault/tasks/${t.id}`, { ...body, expect: t.text }) : await MS.api("POST", "/api/vault/tasks", body);
          load();
          if (!r.ok) { if (!r.conflict) MS.toast(r.message, true); return r.conflict; }
          MS.toast(t ? "Saved" : "Added");
        },
        onDelete: t ? async () => {
          const r = await MS.api("DELETE", `/api/vault/tasks/${t.id}?version=${encodeURIComponent(ver)}&expect=${encodeURIComponent(t.text)}`);
          load(); if (r.ok) MS.toast("Deleted"); else if (!r.conflict) MS.toast(r.message, true);
        } : null,
        deleteConfirm: "Delete this task?",
      });
    }
    el.querySelectorAll("[data-t]").forEach(b => (b.onclick = () => { tab = b.dataset.t; el.querySelectorAll("[data-t]").forEach(x => x.classList.toggle("on", x === b)); draw(); }));
    $q("[data-add]").onclick = () => edit(null);
    $q("[data-ask]").onclick = () => MS.ask("Plan my day: ");
    $q(".tkSearch").oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); };
    load(); MS.poll(load, 5000);
  },
});
