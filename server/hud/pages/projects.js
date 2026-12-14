/* Projects page, laid out as docs/design-refs/projects-portfolio.png: portfolio strip, My Projects, project graph,
   detail panel; plus the To do / Doing / Done board. Data: pillars/00-core/projects.md + tasks tagged +Project. */
MS.route("projects", {
  mount(el, params) {
    const esc = MS.esc, ic = n => MS.icon(n);
    const STAGE = { todo: "Planning", doing: "In progress", done: "Done" }, COLS = [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]];
    let data = { projects: [], version: "0" }, sel = /^\d+$/.test(params[0] || "") ? +params[0] : null, view = params[0] === "board" ? "board" : "overview", filter = "all", q = "";
    el.className = "pgCanvas";
    el.innerHTML = `<div class="pgTitleRow"><span class="shIc">${ic("folder")}</span><div><h1>Projects</h1><p>Plan · Execute · Deliver · Scale</p></div>
      <div class="ppTop"><div class="tkTabs">${[["overview", "Overview"], ["board", "Board"]].map(([k, l]) => `<button class="mPill" data-v="${k}">${l}</button>`).join("")}</div>
      <input class="ckSearch" placeholder="Search projects…" style="width:200px"><button class="mPill gold" data-add>${ic("plus")}New Project</button></div></div><div class="pjBody"></div>`;
    const body = el.querySelector(".pjBody");
    const prog = p => p.tasks.length ? Math.round(p.tasks.filter(t => t.done).length / p.tasks.length * 100) : (p.status === "done" ? 100 : 0);
    const ring = (pct, size) => `<svg viewBox="0 0 120 120" width="${size}" height="${size}"><circle cx="60" cy="60" r="50" stroke="rgba(255,255,255,.08)" stroke-width="11" fill="none"/>
      <circle cx="60" cy="60" r="50" stroke="url(#goldGrad)" stroke-width="11" fill="none" stroke-linecap="round" stroke-dasharray="${pct * 3.14} 314" transform="rotate(-90 60 60)"/></svg>`;

    async function load() {
      const r = await MS.api("GET", "/api/vault/projects"); if (r.ok) data = r.data;
      if (sel != null && !data.projects[sel]) sel = null;
      if (sel == null && data.projects.length) sel = 0;
      draw();
    }
    function draw() {
      el.querySelectorAll("[data-v]").forEach(b => b.classList.toggle("on", b.dataset.v === view));
      const P = data.projects.filter(p => !q || (p.name + " " + p.notes.join(" ")).toLowerCase().includes(q));
      if (!data.projects.length) {
        body.innerHTML = MS.empty({ icon: "clipboard", title: "No projects yet", text: "Start one here, or tell Monosapiens what you're working on.", addLabel: "New Project", askText: "I'm starting a project: " });
        MS.bindEmpty(body, { onAdd: () => edit(null), askText: "I'm starting a project: " }); return;
      }
      if (view === "board") return board(P);
      const all = data.projects, overall = all.length ? Math.round(all.reduce((a, p) => a + prog(p), 0) / all.length) : 0;
      const p = data.projects[sel], tasks = p ? p.tasks : [], open = tasks.filter(t => !t.done);
      const list = P.filter(x => filter === "all" || x.status === filter);
      const nodes = tasks.slice(0, 8), pos = i => { const a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(nodes.length, 1); return [50 + 36 * Math.cos(a), 50 + 36 * Math.sin(a)]; };
      body.innerHTML = `<div class="mCard pjStrip"><div class="pjSum">${ic("folder")}<div><b>Portfolio Overview</b><small>Across your ventures</small></div></div>
          ${[["briefcase", all.filter(x => x.status !== "done").length, "Active Projects"], ["layers", all.filter(x => x.status === "todo").length, "In Planning"],
             ["trend", all.filter(x => x.status === "doing").length, "In Progress"], ["checksq", all.filter(x => x.status === "done").length, "Completed"]]
            .map(([i, n, l]) => `<div class="pjStat">${ic(i)}<div><b>${n}</b><small>${l}</small></div></div>`).join("")}
          <div class="pjStat">${ring(overall, 54)}<div><b>${overall}%</b><small>Overall Progress</small></div></div></div>
        <div class="pjGrid">
          <section class="mCard pjList"><div class="mHead">${ic("folder")}<h3>My Projects <small>(${all.length})</small></h3></div>
            <div class="chFilters">${[["all", "All"], ["todo", "Planning"], ["doing", "Doing"], ["done", "Done"]].map(([k, l]) => `<button class="mPill${k === filter ? " on" : ""}" data-f="${k}">${l}</button>`).join("")}</div>
            <div class="pjItems">${list.map(x => `<div class="pjItem${x.id === sel ? " on" : ""}" data-id="${x.id}"><div class="grow"><b>${esc(x.name)}</b><small>${STAGE[x.status]}</small>
              <div class="mBar"><i style="width:${prog(x)}%"></i></div></div><b class="pjPct">${prog(x)}%</b></div>`).join("") || `<p class="mEmpty">Nothing here.</p>`}</div></section>
          <section class="pjMid"><div class="mCard pjGraph"><div class="mHead">${ic("compass")}<h3>Project Graph <small>tasks and links</small></h3></div>
              <div class="pjCanvas"><svg class="lines">${nodes.map((_, i) => `<line x1="50%" y1="50%" x2="${pos(i)[0]}%" y2="${pos(i)[1]}%" stroke="rgba(255,200,120,.35)" stroke-width="1.5"/>`).join("")}</svg>
                ${p ? `<div class="pjHub">${ic("clipboard")}<b>${esc(p.name)}</b><small>${STAGE[p.status]}</small></div>` : ""}
                ${nodes.map((t, i) => `<div class="pjNode${t.done ? " done" : ""}" style="left:${pos(i)[0]}%;top:${pos(i)[1]}%">${t.done ? "✓ " : ""}${esc(t.text)}</div>`).join("")}
                ${p && !nodes.length ? `<div class="ptEmpty">Add tasks to ${esc(p.name)} and they connect here.</div>` : ""}</div></div>
            <div class="pjDuo"><div class="mCard"><div class="mHead">${ic("trend")}<h3>Milestone Timeline</h3></div><p class="mEmpty">Milestones per project are coming. Until then, use notes on the project for phases.</p></div>
              <div class="mCard"><div class="mHead">${ic("layers")}<h3>Dependencies</h3></div><p class="mEmpty">Link projects that depend on each other: coming with milestones.</p></div></div></section>
          <aside class="mCard pjDetail">${p ? `<div class="mHead">${ic("clipboard")}<h3>${esc(p.name)}</h3><span class="va" data-edit>Edit</span></div>
              <div class="pjTop">${ring(prog(p), 110)}<div class="pjMeta"><div><small>Status</small><select data-stage>${COLS.map(([k, l]) => `<option value="${k}"${k === p.status ? " selected" : ""}>${l}</option>`).join("")}</select></div>
                <div><small>Open tasks</small><b>${open.length}</b></div><div><small>Done</small><b>${tasks.length - open.length}</b></div></div></div>
              <div class="mHead" style="margin-top:12px"><h3 style="font-size:15px">Key Deliverables <small>(${tasks.length})</small></h3><span class="va" data-addtask>+ Add</span></div>
              <div class="mList pjTasks">${tasks.map(t => `<div class="mRow"><span class="tkBox${t.done ? " on" : ""}" style="width:18px;height:18px">${t.done ? "✓" : ""}</span><span class="grow">${esc(t.text)}</span></div>`).join("") || `<p class="mEmpty">No tasks yet.</p>`}</div>
              ${p.notes.length ? `<div class="mHead" style="margin-top:12px"><h3 style="font-size:15px">Project Update</h3></div><p class="pjNote">${esc(p.notes[0])}</p>` : ""}
              <button class="mPill" style="margin-top:12px" data-ask>${ic("chat")}Plan the next step with Monosapiens</button>` : ""}</aside></div>`;
      body.querySelectorAll(".pjItem").forEach(x => (x.onclick = () => { sel = +x.dataset.id; draw(); }));
      body.querySelectorAll("[data-f]").forEach(b => (b.onclick = () => { filter = b.dataset.f; draw(); }));
      const pr = p;
      if (pr) {
        body.querySelector("[data-edit]").onclick = () => edit(pr);
        body.querySelector("[data-stage]").onchange = e => patch(pr, { status: e.target.value }, "Stage updated");
        body.querySelector("[data-addtask]").onclick = () => edit(pr, true);
        body.querySelector("[data-ask]").onclick = () => MS.ask(`Plan the next milestone for ${pr.name}: `);
      }
    }
    function board(P) {
      body.innerHTML = `<div class="kb" style="flex:1">${COLS.map(([k, label]) => `<div class="kbCol" data-col="${k}"><div class="kbHead">${label}<i>${P.filter(p => p.status === k).length}</i></div>
        ${P.filter(p => p.status === k).map(p => `<div class="kbCard" draggable="true" data-id="${p.id}"><b>${esc(p.name)}</b>${p.notes[0] ? `<p>${esc(p.notes[0])}</p>` : ""}
          <div class="mBar"><i style="width:${prog(p)}%"></i></div></div>`).join("")}</div>`).join("")}</div>`;
      body.querySelectorAll(".kbCard").forEach(c => { c.onclick = () => edit(data.projects[+c.dataset.id]); c.ondragstart = e => e.dataTransfer.setData("text/plain", c.dataset.id); });
      body.querySelectorAll(".kbCol").forEach(col => {
        col.ondragover = e => { e.preventDefault(); col.classList.add("over"); };
        col.ondragleave = () => col.classList.remove("over");
        col.ondrop = e => { e.preventDefault(); col.classList.remove("over"); const p = data.projects[+e.dataTransfer.getData("text/plain")];
          if (p && p.status !== col.dataset.col) patch(p, { status: col.dataset.col }, `Moved to ${COLS.find(c => c[0] === col.dataset.col)[1]}`); };
      });
    }
    async function patch(p, fields, msg) {
      const r = await MS.api("PATCH", `/api/vault/projects/${p.id}`, { ...fields, expect: p.name, version: data.version });
      if (r.ok) { if (msg) MS.toast(msg); } else if (!r.conflict) MS.toast(r.message, true);
      await load(); return r.ok || r.conflict;
    }
    function edit(p, taskFocus) {
      const ver = data.version;
      return MS.drawer({
        title: p ? p.name : "New project",
        fields: [{ id: "name", label: "Name", value: p ? p.name : "", placeholder: "Website relaunch" },
                 { id: "status", label: "Stage", type: "select", value: p ? p.status : "todo", options: COLS },
                 { id: "notes", label: "Notes", type: "textarea", rows: 6, value: p ? p.notes.join("\n") : "", help: "One per line. The first shows as the project update." },
                 { id: "newtask", label: "Add a task to this project", value: "", placeholder: "Optional" }],
        onReady(d) { if (taskFocus) setTimeout(() => d.querySelector("#f_newtask").focus(), 60); },
        onSave: async v => {
          if (!v.name.trim()) { MS.toast("Add a name first.", true); return false; }
          const fields = { name: v.name, status: v.status, notes: v.notes.split("\n").map(x => x.trim()).filter(Boolean) };
          const r = p ? await MS.api("PATCH", `/api/vault/projects/${p.id}`, { ...fields, expect: p.name, version: ver }) : await MS.api("POST", "/api/vault/projects", { ...fields, version: data.version });
          if (!r.ok) { if (!r.conflict) MS.toast(r.message, true); load(); return r.conflict; }
          if (v.newtask.trim()) { const tv = await MS.api("GET", "/api/vault/tasks"); if (tv.ok) await MS.api("POST", "/api/vault/tasks", { title: v.newtask, project: v.name, version: tv.data.version }); }
          MS.toast(p ? "Saved" : "Project created"); load();
        },
        onDelete: p ? async () => { const r = await MS.api("DELETE", `/api/vault/projects/${p.id}?version=${encodeURIComponent(ver)}&expect=${encodeURIComponent(p.name)}`);
          MS.toast(r.ok ? "Project deleted (its tasks stay in Tasks)" : r.message, !r.ok); load(); } : null,
        deleteConfirm: p ? `Delete "${p.name}"? Its tasks stay in your task list.` : "",
      });
    }
    el.querySelectorAll("[data-v]").forEach(b => (b.onclick = () => { view = b.dataset.v; draw(); }));
    el.querySelector("[data-add]").onclick = () => edit(null);
    el.querySelector(".ckSearch").oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); };
    load(); MS.poll(() => { if (!body.contains(document.activeElement)) load(); }, 10000);
  },
});
