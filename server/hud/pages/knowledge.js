/* Knowledge page: your notes, the inbox of captures, what Monosapiens remembers, and your files. */
(function () {
  const esc = MS.esc;
  const FOLDER = id => id === "inbox" ? "Inbox" : id.replace(/^\d{2}-/, "").replace(/-/g, " ").replace(/^./, c => c.toUpperCase());

  MS.route("knowledge", {
    mount(el, params) {
      let notes = [], pillars = [], mem = { memory: [], user: [] }, dir = "";
      const pg = MS.page(el, {
        title: "Knowledge", subtitle: "Notes, captures, Monosapiens's memory and your files", icon: "book", search: true, searchPlaceholder: "Search notes…",
        tabs: [{ id: "notes", label: "Notes" }, { id: "inbox", label: "Inbox" }, { id: "memory", label: "Memory" }, { id: "files", label: "Files" }],
        actions: [{ label: "New note", primary: true, icon: "plus", onClick: () => newNote() }],
      });

      async function loadNotes() {
        const [n, p] = await Promise.all([MS.api("GET", "/api/vault/notes"), MS.api("GET", "/api/vault/pillars")]);
        notes = n.ok ? n.data.notes : []; pillars = p.ok ? p.data.pillars : [];
        pg.setCount("inbox", notes.filter(x => x.folder === "inbox").length || null);
      }

      async function drawNotes(inbox) {
        await loadNotes();
        const list = notes.filter(n => (inbox ? n.folder === "inbox" : n.folder !== "inbox") && (!pg.q || n.title.toLowerCase().includes(pg.q)));
        if (!list.length) {
          pg.body.innerHTML = MS.empty(inbox ? { icon: "book", title: "Inbox is empty", text: "Quick captures land here until they're filed into a pillar.", addLabel: "New capture", askText: "Remember this: " }
            : { icon: "book", title: notes.length ? "Nothing matches" : "No notes yet", text: "Notes live inside your pillars. Write one here, or tell Monosapiens something worth keeping.", addLabel: "New note", askText: "Make a note: " });
          MS.bindEmpty(pg.body, { onAdd: () => newNote(inbox ? "inbox" : null), askText: inbox ? "Remember this: " : "Make a note: " });
          return;
        }
        const groups = {};
        list.forEach(n => (groups[n.folder] = groups[n.folder] || []).push(n));
        pg.body.innerHTML = Object.keys(groups).sort().map(f => `<div class="ppGroup">${esc(FOLDER(f))}</div>` + groups[f].map(n => `<div class="pgRow" data-id="${esc(n.id)}">
            <span class="pgRowT">${esc(n.title)}${n.updated ? ` <small>· ${esc(MS.when(n.updated))}</small>` : ""}</span>
            ${inbox ? `<select class="knFile" title="File into a pillar"><option value="">File to…</option>${pillars.map(p => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join("")}</select>` : ""}</div>`).join("")).join("");
        pg.body.querySelectorAll(".pgRow").forEach(row => {
          row.querySelector(".pgRowT").onclick = () => openNote(row.dataset.id);
          const sel = row.querySelector(".knFile");
          if (sel) sel.onchange = async () => {
            const [folder, name] = row.dataset.id.split("/");
            const cur = await MS.api("GET", `/api/vault/notes/${folder}/${name}`);
            if (!cur.ok) return;
            const r = await MS.api("POST", `/api/vault/notes/${folder}/${name}/move`, { to: sel.value, version: cur.data.version });
            MS.toast(r.ok ? `Filed into ${FOLDER(sel.value)}` : r.message, !r.ok); drawNotes(true);
          };
        });
      }

      async function openNote(id) {
        const [folder, name] = id.split("/");
        const r = await MS.api("GET", `/api/vault/notes/${encodeURIComponent(folder)}/${encodeURIComponent(name)}`);
        if (!r.ok) return MS.toast(r.message, true);
        const n = r.data;
        return MS.drawer({
          title: FOLDER(folder),
          fields: [{ id: "title", label: "Title", value: n.title }, { id: "body", label: "Note", type: "textarea", rows: 18, value: n.body }],
          onSave: async v => {
            const res = await MS.api("PUT", `/api/vault/notes/${folder}/${name}`, { title: v.title, body: v.body, version: n.version });
            if (!res.ok) { if (!res.conflict) MS.toast(res.message, true); return res.conflict; }
            MS.toast("Saved"); show(pg.tab);
          },
          onDelete: async () => {
            const res = await MS.api("DELETE", `/api/vault/notes/${folder}/${name}?version=${encodeURIComponent(n.version)}`);
            MS.toast(res.ok ? "Moved to the vault's trash" : res.message, !res.ok); show(pg.tab);
          },
          deleteConfirm: "Delete this note? It moves to the vault's .trash folder.",
        });
      }

      async function newNote(folder) {
        if (!pillars.length) await loadNotes();
        return MS.drawer({
          title: "New note",
          fields: [
            { id: "folder", label: "Where", type: "select", value: folder || (pg.tab === "inbox" ? "inbox" : "inbox"), options: [["inbox", "Inbox (file it later)"], ...pillars.map(p => [p.id, p.title])] },
            { id: "title", label: "Title", value: "", placeholder: "Sleep experiment" },
            { id: "body", label: "Note", type: "textarea", rows: 14, value: "" },
          ],
          onSave: async v => {
            const r = await MS.api("POST", "/api/vault/notes", v);
            if (!r.ok) { MS.toast(r.message, true); return false; }
            MS.toast("Note saved"); show(pg.tab);
          },
        });
      }

      async function drawMemory() {
        const r = await MS.api("GET", "/api/memory");
        if (!r.ok) { pg.body.innerHTML = MS.empty({ title: "Couldn't read Monosapiens's memory", text: r.message }); return; }
        mem = r.data;
        const block = (t, title, hint) => `<div class="ppGroup">${title}</div><p class="ckNote">${hint}</p>
          ${mem[t].map((m, i) => `<div class="pgRow"><span class="pgRowT" data-t="${t}" data-i="${i}">${esc(m)}</span></div>`).join("") || `<p class="ckNote">Nothing yet.</p>`}
          <button class="btn" data-add="${t}">${MS.icon("plus")}Add</button>`;
        pg.body.innerHTML = block("user", "About you", "What Monosapiens keeps in mind about you in every conversation.") +
          `<div style="height:14px"></div>` + block("memory", "Monosapiens's own notes", "Things it noted to work better with you.");
        pg.body.querySelectorAll("[data-i]").forEach(x => (x.onclick = () => editMem(x.dataset.t, mem[x.dataset.t][+x.dataset.i])));
        pg.body.querySelectorAll("[data-add]").forEach(b => (b.onclick = () => editMem(b.dataset.add, null)));
      }

      function editMem(target, old) {
        return MS.drawer({
          title: old ? "Edit memory" : "Add to memory",
          fields: [{ id: "content", label: target === "user" ? "About you" : "Note for Monosapiens", type: "textarea", rows: 5, value: old || "" }],
          onSave: async v => {
            const r = old ? await MS.api("PUT", "/api/memory", { target, old, content: v.content }) : await MS.api("POST", "/api/memory", { target, content: v.content });
            if (!r.ok) { MS.toast(r.message, true); return false; }
            MS.toast("Memory updated"); drawMemory();
          },
          onDelete: old ? async () => { const r = await MS.api("DELETE", "/api/memory", { target, old }); MS.toast(r.ok ? "Forgotten" : r.message, !r.ok); drawMemory(); } : null,
          deleteLabel: "Forget", deleteConfirm: "Make Monosapiens forget this?",
        });
      }

      async function drawFiles() {
        const r = await MS.api("GET", `/api/vault/files?dir=${encodeURIComponent(dir)}`);
        if (!r.ok) { dir = ""; pg.body.innerHTML = MS.empty({ title: "Couldn't open that folder", text: r.message }); return; }
        const crumbs = ["Vault", ...(r.data.dir ? r.data.dir.split("/") : [])];
        pg.body.innerHTML = `<div class="knBar"><div class="knCrumbs">${crumbs.map((c, i) => `<button class="btn" data-up="${esc(crumbs.slice(1, i + 1).join("/"))}">${esc(c)}</button>`).join(" / ")}</div>
            <label class="btn gold knUp">${MS.icon("plus")}Upload<input type="file" hidden multiple></label></div>
          ${r.data.files.map(f => `<div class="pgRow" ${f.dir ? `data-dir="${esc(f.path)}"` : ""}><span class="pgRowT">${f.dir ? "📁 " : "📄 "}${esc(f.name)}${f.size != null ? ` <small>· ${(f.size / 1024).toFixed(f.size < 10240 ? 1 : 0)} KB</small>` : ""}</span></div>`).join("") || `<p class="ckNote">Empty folder.</p>`}
          <p class="ckNote">Uploads go to inbox/files, where Monosapiens can read them.</p>`;
        pg.body.querySelectorAll("[data-dir]").forEach(x => (x.onclick = () => { dir = x.dataset.dir; drawFiles(); }));
        pg.body.querySelectorAll("[data-up]").forEach(x => (x.onclick = () => { dir = x.dataset.up; drawFiles(); }));
        pg.body.querySelector(".knUp input").onchange = async e => {
          for (const file of e.target.files) {
            try {
              const res = await fetch(`/api/vault/upload?name=${encodeURIComponent(file.name)}`, { method: "POST", body: file });
              const d = await res.json(); MS.toast(d.ok ? `Uploaded ${file.name}` : d.message, !d.ok);
            } catch (err) { MS.toast("Upload failed.", true); }
          }
          dir = "inbox/files"; drawFiles();
        };
      }

      function show(t) { return t === "notes" ? drawNotes(false) : t === "inbox" ? drawNotes(true) : t === "memory" ? drawMemory() : drawFiles(); }
      pg.onTab(show); pg.onSearch(() => show(pg.tab));
      if (params[0] === "note" && params[1] && params[2]) { pg.setTab("notes"); openNote(`${params[1]}/${params[2]}`); }
      else pg.setTab(["inbox", "memory", "files"].includes(params[0]) ? params[0] : "notes");
      MS.poll(() => { if (pg.tab === "notes" || pg.tab === "inbox") show(pg.tab); }, 10000);
    },
  });
})();
