/* Knowledge page. Opens on the Knowledge Fog (docs/design-refs/knowledge-fog.png + missing-pieces.png): what
   Monosapiens knows about each pillar, and where it needs you. Tabs: Notes · Inbox · Memory · Files · Inventory. */
(function () {
  const esc = MS.esc, ic = n => MS.icon(n);
  const FOLDER = id => id === "inbox" ? "Inbox" : id.replace(/^\d{2}-/, "").replace(/-/g, " ").replace(/^./, c => c.toUpperCase());
  const PICON = { "01": "compass", "02": "eye", "03": "heart", "04": "clock", "05": "users", "06": "bookopen", "07": "briefcase", "08": "award", "09": "trend", "10": "stack", "11": "leaf", "12": "tree" };
  const NAMES = { "01": "Faith", "02": "Identity", "03": "Health", "04": "Time", "05": "People", "06": "Learning", "07": "Career", "08": "Brand", "09": "Work", "10": "Finance", "11": "Lifestyle", "12": "Legacy" };
  const lvOf = id => { const L = (typeof LIFE !== "undefined" && LIFE) || {}; const q = (L.pillars || []).find(x => x.folder === id || x.id === id.slice(0, 2)); return (q && q.level) || 1; };
  const POS = [[50, 12], [70, 18], [84, 34], [88, 54], [80, 74], [64, 87], [44, 90], [26, 80], [13, 62], [11, 42], [20, 24], [34, 13]];

  MS.route("knowledge", {
    mount(el, params) {
      let tab = ["notes", "inbox", "memory", "files", "inventory"].includes(params[0]) ? params[0] : (params[0] === "note" ? "notes" : "fog");
      let notes = [], pillars = [], mem = { memory: [], user: [] }, dir = "", gap = null, q = "";
      el.className = "pgCanvas";
      el.innerHTML = `<div class="mCard knTop"><span class="shIc">${ic("layers")}</span><div><h1>Knowledge Fog</h1><p>A living map of what Monosapiens knows, understands and can help you with.</p></div>
        <div class="ppTop">${[["fog", "Knowledge Map", "compass"], ["notes", "Notes", "book"], ["inbox", "Inbox", "mail"], ["memory", "Memory", "brain"], ["files", "Files", "folder"], ["inventory", "Inventory", "cube"]]
          .map(([k, l, i]) => `<button class="mPill" data-t="${k}">${ic(i)}${l}</button>`).join("")}</div></div><div class="knBody"></div>`;
      const body = el.querySelector(".knBody");

      async function loadBase() {
        const [n, p] = await Promise.all([MS.api("GET", "/api/vault/notes"), MS.api("GET", "/api/vault/pillars")]);
        notes = n.ok ? n.data.notes : []; pillars = p.ok ? p.data.pillars : [];
      }

      /* ---------- the fog map ---------- */
      async function fog() {
        await loadBase();
        if (!pillars.length) { body.innerHTML = MS.empty({ title: "Your vault isn't connected", text: "Install the Monosapiens profile, then come back." }); return; }
        const sorted = [...pillars].sort((a, b) => a.pct - b.pct);
        gap = gap && pillars.find(p => p.id === gap.id) || sorted[0];
        const avg = Math.round(pillars.reduce((a, p) => a + p.pct, 0) / pillars.length);
        const well = pillars.filter(p => p.pct >= 50).length, needs = pillars.filter(p => p.pct < 50).length;
        const det = await MS.api("GET", `/api/vault/pillars/${encodeURIComponent(gap.id)}`);
        const open = det.ok ? det.data.onboarding.filter(x => !x.a) : [];
        const name = p => NAMES[p.id.slice(0, 2)] || p.title;
        body.innerHTML = `<div class="kfGrid"><div class="kfLeft"><div class="kfMap">
            <svg class="lines">${pillars.map((p, i) => `<line x1="50%" y1="50%" x2="${POS[i][0]}%" y2="${POS[i][1]}%" stroke="${p.pct >= 25 ? "rgba(255,200,120,.45)" : "rgba(201,179,255,.18)"}" stroke-width="${p.pct >= 25 ? 2 : 1}" stroke-dasharray="${p.pct >= 25 ? "0" : "4 5"}"/>`).join("")}</svg>
            <div class="kfCore"><img src="assets/avatar.jpg" alt=""><b>Monosapiens</b><small>Your Knowledge Core</small></div>
            ${pillars.map((p, i) => p.pct >= 25
              ? `<div class="kfIsle${gap.id === p.id ? " sel" : ""}" style="left:${POS[i][0]}%;top:${POS[i][1]}%" data-id="${esc(p.id)}">${ic(PICON[p.id.slice(0, 2)] || "star")}<div><b>${esc(name(p))}</b><small>Lv.${lvOf(p.id)}</small></div><span class="kfPct">${p.pct}%</span></div>`
              : `<div class="kfFog${gap.id === p.id ? " sel" : ""}" style="left:${POS[i][0]}%;top:${POS[i][1]}%" data-id="${esc(p.id)}">🔒<b>${esc(name(p))}</b><span>${p.pct}%</span></div>`).join("")}</div>
            <div class="mCard kfCover"><div class="tkRing" style="width:96px;height:96px"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" stroke="rgba(255,255,255,.08)" stroke-width="11" fill="none"/>
              <circle cx="60" cy="60" r="50" stroke="url(#goldGrad)" stroke-width="11" fill="none" stroke-linecap="round" stroke-dasharray="${avg * 3.14} 314" transform="rotate(-90 60 60)"/></svg><div><b style="font-size:22px">${avg}%</b></div></div>
              <div style="flex:1.4"><b class="kfH">Overall Knowledge Coverage</b><small>${well} of ${pillars.length} areas are well understood.</small></div>
              <div class="kfSt">${ic("layers")}<b>${well}</b><small>Well Covered</small></div><div class="kfSt">${ic("tree")}<b>${needs}</b><small>Needs Context</small></div>
              <div class="kfSt">${ic("book")}<b>${notes.length}</b><small>Notes</small></div></div></div>
          <aside class="mCard kfGap"><span class="mTag kfBadge">● KNOWLEDGE GAP</span>
            <h2>${ic(PICON[gap.id.slice(0, 2)] || "star")} ${esc(name(gap))}</h2>
            <p class="kfKnow">I know <b>${gap.pct}%</b> about this area.</p><div class="mBar kfBar"><i style="width:${gap.pct}%"></i></div>
            <p class="mEmpty" style="color:#e1d5cc">${gap.pct < 25 ? `My understanding of your ${esc(name(gap).toLowerCase())} is still limited. Teach me more so I can give better recommendations.` : `I have a good start here. A few more answers will sharpen my advice.`}</p>
            <div class="mCard kfWhy"><div class="mHead">${ic("star")}<h3>What I'd like to know</h3></div>
              ${open.length ? open.slice(0, 5).map(x => `<div class="mRow" style="background:none;padding:4px 0"><span style="color:#3fae6a">●</span><span class="grow" style="white-space:normal">${esc(x.q)}</span></div>`).join("")
                : `<p class="mEmpty">All of this pillar's questions are answered. Notes and conversation keep adding to it.</p>`}</div>
            <button class="onbBtn kfTeach" data-teach>${ic("book")} Teach Monosapiens More →</button>
            <div class="kfWays"><small>${ic("users")} Suggested ways to add context</small><div>
              <button data-w="chat">${ic("chat")}Chat &amp; Share</button><button data-w="upload">${ic("folder")}Upload Files</button><button data-w="connect">${ic("compass")}Connect Sources</button></div></div></aside></div>`;
        body.querySelectorAll("[data-id]").forEach(x => (x.onclick = () => { gap = pillars.find(p => p.id === x.dataset.id); fog(); }));
        body.querySelector("[data-teach]").onclick = () => MS.ask(open.length ? `Ask me about my ${name(gap).toLowerCase()}. Start with: ${open[0].q}` : `Help me deepen my ${name(gap)} pillar.`);
        body.querySelectorAll("[data-w]").forEach(b => (b.onclick = () => b.dataset.w === "chat" ? MS.ask(`Here's something about my ${name(gap).toLowerCase()}: `)
          : b.dataset.w === "upload" ? show("files") : MS.go("/plugins/connectors")));
      }

      /* ---------- notes + inbox ---------- */
      async function drawNotes(inbox) {
        await loadBase();
        const list = notes.filter(n => (inbox ? n.folder === "inbox" : n.folder !== "inbox") && (!q || n.title.toLowerCase().includes(q)));
        const wrap = c => `<div class="mCard knList"><div class="knBar"><input class="ckSearch" placeholder="Search notes…" value="${esc(q)}" style="flex:1"><button class="mPill gold" data-new>${ic("plus")}${inbox ? "New capture" : "New note"}</button></div>${c}</div>`;
        if (!list.length) {
          body.innerHTML = wrap(MS.empty(inbox ? { icon: "mail", title: "Inbox is empty", text: "Quick captures land here until they're filed into a pillar.", askText: "Remember this: " }
            : { icon: "book", title: notes.length ? "Nothing matches" : "No notes yet", text: "Notes live inside your pillars. Write one, or tell Monosapiens something worth keeping.", askText: "Make a note: " }));
          MS.bindEmpty(body, { askText: inbox ? "Remember this: " : "Make a note: " });
        } else {
          const groups = {}; list.forEach(n => (groups[n.folder] = groups[n.folder] || []).push(n));
          body.innerHTML = wrap(`<div class="knScroll">${Object.keys(groups).sort().map(f => `<div class="chGroup">${esc(FOLDER(f))}</div>` + groups[f].map(n => `<div class="mRow knNote" data-id="${esc(n.id)}">${ic("book")}
            <span class="grow">${esc(n.title)}</span><small>${n.updated ? esc(MS.when(n.updated)) : ""}</small>
            ${inbox ? `<select class="knFile"><option value="">File to…</option>${pillars.map(p => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join("")}</select>` : ""}</div>`).join("")).join("")}</div>`);
        }
        body.querySelector("[data-new]").onclick = () => newNote(inbox ? "inbox" : null);
        const s = body.querySelector(".ckSearch"); s.oninput = () => { q = s.value.trim().toLowerCase(); drawNotes(inbox).then(() => { const n2 = body.querySelector(".ckSearch"); n2.focus(); n2.setSelectionRange(n2.value.length, n2.value.length); }); };
        body.querySelectorAll(".knNote").forEach(row => {
          row.querySelector(".grow").onclick = () => openNote(row.dataset.id);
          const sel = row.querySelector(".knFile");
          if (sel) sel.onchange = async () => { const [folder, nm] = row.dataset.id.split("/"); const cur = await MS.api("GET", `/api/vault/notes/${folder}/${nm}`); if (!cur.ok) return;
            const r = await MS.api("POST", `/api/vault/notes/${folder}/${nm}/move`, { to: sel.value, version: cur.data.version }); MS.toast(r.ok ? `Filed into ${FOLDER(sel.value)}` : r.message, !r.ok); drawNotes(true); };
        });
      }
      async function openNote(id) {
        const [folder, name] = id.split("/");
        const r = await MS.api("GET", `/api/vault/notes/${encodeURIComponent(folder)}/${encodeURIComponent(name)}`);
        if (!r.ok) return MS.toast(r.message, true);
        const n = r.data;
        return MS.drawer({ title: FOLDER(folder), fields: [{ id: "title", label: "Title", value: n.title }, { id: "body", label: "Note", type: "textarea", rows: 18, value: n.body }],
          onSave: async v => { const res = await MS.api("PUT", `/api/vault/notes/${folder}/${name}`, { title: v.title, body: v.body, version: n.version }); if (!res.ok) { if (!res.conflict) MS.toast(res.message, true); return res.conflict; } MS.toast("Saved"); show(tab); },
          onDelete: async () => { const res = await MS.api("DELETE", `/api/vault/notes/${folder}/${name}?version=${encodeURIComponent(n.version)}`); MS.toast(res.ok ? "Moved to the vault's trash" : res.message, !res.ok); show(tab); },
          deleteConfirm: "Delete this note? It moves to the vault's .trash folder." });
      }
      async function newNote(folder) {
        if (!pillars.length) await loadBase();
        return MS.drawer({ title: "New note", fields: [{ id: "folder", label: "Where", type: "select", value: folder || "inbox", options: [["inbox", "Inbox (file it later)"], ...pillars.map(p => [p.id, p.title])] },
          { id: "title", label: "Title", value: "", placeholder: "Sleep experiment" }, { id: "body", label: "Note", type: "textarea", rows: 14, value: "" }],
          onSave: async v => { const r = await MS.api("POST", "/api/vault/notes", v); if (!r.ok) { MS.toast(r.message, true); return false; } MS.toast("Note saved"); show(tab); } });
      }

      /* ---------- memory ---------- */
      async function drawMemory() {
        const r = await MS.api("GET", "/api/memory");
        if (!r.ok) { body.innerHTML = MS.empty({ title: "Couldn't read Monosapiens's memory", text: r.message }); return; }
        mem = r.data;
        const block = (t, title, hint) => `<div class="mCard knList"><div class="mHead">${ic(t === "user" ? "user" : "brain")}<h3>${title}</h3><button class="mPill" data-add="${t}">${ic("plus")}Add</button></div>
          <p class="mEmpty">${hint}</p><div class="knScroll">${mem[t].map((m, i) => `<div class="mRow" data-t="${t}" data-i="${i}" style="cursor:pointer"><span class="grow" style="white-space:normal">${esc(m)}</span></div>`).join("") || `<p class="mEmpty">Nothing yet.</p>`}</div></div>`;
        body.innerHTML = `<div class="knTwo">${block("user", "About you", "What Monosapiens keeps in mind about you in every conversation.")}${block("memory", "Monosapiens's own notes", "Things it noted to work better with you.")}</div>`;
        body.querySelectorAll("[data-i]").forEach(x => (x.onclick = () => editMem(x.dataset.t, mem[x.dataset.t][+x.dataset.i])));
        body.querySelectorAll("[data-add]").forEach(b => (b.onclick = () => editMem(b.dataset.add, null)));
      }
      function editMem(target, old) {
        return MS.drawer({ title: old ? "Edit memory" : "Add to memory", fields: [{ id: "content", label: target === "user" ? "About you" : "Note for Monosapiens", type: "textarea", rows: 5, value: old || "" }],
          onSave: async v => { const r = old ? await MS.api("PUT", "/api/memory", { target, old, content: v.content }) : await MS.api("POST", "/api/memory", { target, content: v.content });
            if (!r.ok) { if (!r.conflict) MS.toast(r.message, true); drawMemory(); return r.conflict; } MS.toast("Memory updated"); drawMemory(); },
          onDelete: old ? async () => { const r = await MS.api("DELETE", "/api/memory", { target, old }); MS.toast(r.ok ? "Forgotten" : r.message, !r.ok); drawMemory(); } : null,
          deleteLabel: "Forget", deleteConfirm: "Make Monosapiens forget this?" });
      }

      /* ---------- files ---------- */
      async function drawFiles() {
        const r = await MS.api("GET", `/api/vault/files?dir=${encodeURIComponent(dir)}`);
        if (!r.ok) { dir = ""; body.innerHTML = MS.empty({ title: "Couldn't open that folder", text: r.message }); return; }
        const crumbs = ["Vault", ...(r.data.dir ? r.data.dir.split("/") : [])];
        body.innerHTML = `<div class="mCard knList"><div class="knBar"><div class="knCrumbs">${crumbs.map((c, i) => `<button class="mPill" data-up="${esc(crumbs.slice(1, i + 1).join("/"))}">${esc(c)}</button>`).join(" / ")}</div>
            <label class="mPill gold knUp">${ic("plus")}Upload<input type="file" hidden multiple></label></div><div class="knScroll">
          ${r.data.files.map(f => `<div class="mRow" ${f.dir ? `data-dir="${esc(f.path)}" style="cursor:pointer"` : ""}>${ic(f.dir ? "folder" : "book")}<span class="grow">${esc(f.name)}</span>${f.size != null ? `<small>${(f.size / 1024).toFixed(f.size < 10240 ? 1 : 0)} KB</small>` : ""}</div>`).join("") || `<p class="mEmpty">Empty folder.</p>`}</div>
          <p class="mEmpty">Uploads go to inbox/files, where Monosapiens can read them.</p></div>`;
        body.querySelectorAll("[data-dir]").forEach(x => (x.onclick = () => { dir = x.dataset.dir; drawFiles(); }));
        body.querySelectorAll("[data-up]").forEach(x => (x.onclick = () => { dir = x.dataset.up; drawFiles(); }));
        body.querySelector(".knUp input").onchange = async e => {
          for (const file of e.target.files) {
            try { const res = await fetch(`/api/vault/upload?name=${encodeURIComponent(file.name)}`, { method: "POST", body: file }); const d = await res.json(); MS.toast(d.ok ? `Uploaded ${file.name}` : d.message, !d.ok); }
            catch (err) { MS.toast("Upload failed.", true); }
          }
          dir = "inbox/files"; drawFiles();
        };
      }

      /* ---------- inventory (game-moments: real counts) ---------- */
      async function drawInventory() {
        await loadBase();
        const [pl, au, fi] = await Promise.all([MS.api("GET", "/api/plugins"), MS.api("GET", "/api/automations"), MS.api("GET", "/api/vault/files?dir=inbox/files")]);
        const skills = pl.ok ? pl.data.skills.filter(s => s.enabled).length : 0, tools = pl.ok ? pl.data.tools.filter(s => s.enabled).length : 0;
        const files = fi.ok ? fi.data.files.length : 0, autos = au.ok ? au.data.automations.length : 0;
        const tiles = [["book", "Notes", notes.length, "notes"], ["folder", "Documents", files, "files"], ["tool", "Tools", tools, "/plugins/tools"], ["zap", "Skills", skills, "/plugins/skills"],
                       ["clock", "Automations", autos, "/automations"], ["users", "People", 0, "/people"]];
        const pp = await MS.api("GET", "/api/vault/people"); tiles[5][2] = pp.ok ? pp.data.people.length : 0;
        body.innerHTML = `<div class="ivGrid"><div class="mCard ivHero"><div class="ivBook">📖</div><b>Monosapiens Knowledge Library</b><small>${notes.length + files} items</small>
            <button class="onbBtn" data-t2="notes">Open →</button></div>
          <div class="ivTiles">${tiles.map(([i, l, n, go]) => `<div class="mCard ivTile" data-go="${go}">${ic(i)}<b>${l}</b><small>${n}</small></div>`).join("")}</div>
          <div class="mCard ivRecent"><div class="mHead"><h3>Recent Acquisition</h3></div>${notes.length ? (n => `<div class="ivBook" style="font-size:54px">📄</div><b>${esc(n.title)}</b><small>${esc(FOLDER(n.folder))}${n.updated ? " · " + esc(MS.when(n.updated)) : ""}</small>
              <button class="mPill" data-open="${esc(n.id)}">View →</button>`)([...notes].sort((a, b) => (b.updated || "").localeCompare(a.updated || ""))[0]) : `<p class="mEmpty">Your newest note shows here.</p>`}</div></div>`;
        body.querySelectorAll("[data-go]").forEach(x => (x.onclick = () => x.dataset.go.startsWith("/") ? MS.go(x.dataset.go) : show(x.dataset.go)));
        body.querySelectorAll("[data-t2]").forEach(x => (x.onclick = () => show(x.dataset.t2)));
        const o = body.querySelector("[data-open]"); if (o) o.onclick = () => openNote(o.dataset.open);
      }

      function show(t) {
        tab = t; el.querySelectorAll("[data-t]").forEach(b => b.classList.toggle("on", b.dataset.t === t));
        return t === "fog" ? fog() : t === "notes" ? drawNotes(false) : t === "inbox" ? drawNotes(true) : t === "memory" ? drawMemory() : t === "files" ? drawFiles() : drawInventory();
      }
      el.querySelectorAll("[data-t]").forEach(b => (b.onclick = () => show(b.dataset.t)));
      show(tab);
      if (params[0] === "note" && params[1] && params[2]) openNote(`${params[1]}/${params[2]}`);
    },
  });
})();
