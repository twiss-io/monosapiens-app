/* Life OS page: the 12 pillars, your north star, this season's focus, and your journal.
   Everything here is the same vault Monosapiens fills in from conversation. */
(function () {
  const esc = MS.esc;
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  MS.route("lifeos", {
    mount(el, params) {
      let pillars = [], openPillar = params[0] && params[0] !== "north-star" && params[0] !== "season" && params[0] !== "journal" ? params[0] : null;
      const pg = MS.page(el, {
        title: "Life OS", subtitle: "The 12 pillars of your life, and where you're heading", icon: "sun",
        tabs: [{ id: "pillars", label: "Pillars" }, { id: "north-star", label: "North star" }, { id: "season", label: "This season" }, { id: "journal", label: "Journal" }],
      });

      async function drawPillars() {
        if (openPillar) return drawPillar(openPillar);
        const r = await MS.api("GET", "/api/vault/pillars");
        if (!r.ok) { pg.body.innerHTML = MS.empty({ title: "Couldn't read your vault", text: r.message }); return; }
        pillars = r.data.pillars;
        pg.body.innerHTML = `<div class="pgGrid loGrid">${pillars.map(p => `<div class="loCard" data-id="${esc(p.id)}">
            <small>${esc(p.id.slice(0, 2))}</small><b>${esc(p.title)}</b>
            <div class="loBar"><i style="width:${Math.max(0, Math.min(100, +p.pct || 0))}%"></i></div>
            <span>${+p.pct || 0}% known${p.gives ? ` · gives ${esc(p.gives)}` : ""}</span></div>`).join("")}</div>`;
        pg.body.querySelectorAll(".loCard").forEach(c => (c.onclick = () => { openPillar = c.dataset.id; history.replaceState(null, "", `#/lifeos/${c.dataset.id}`); drawPillar(c.dataset.id); }));
      }

      async function drawPillar(id) {
        const r = await MS.api("GET", `/api/vault/pillars/${encodeURIComponent(id)}`);
        if (!r.ok) { openPillar = null; return drawPillars(); }
        const p = r.data;
        pg.body.innerHTML = `<button class="btn loBack">← All pillars</button>
          <div class="loHead"><h3>${esc(p.title)}</h3>${p.gives ? `<span class="pgChip">gives ${esc(p.gives)}</span>` : ""}${p.updated ? `<small>Updated ${esc(MS.when(p.updated))}</small>` : ""}</div>
          <div class="loCols"><div>
            <label class="pgField"><span>Why it matters to you</span><input id="lo_why" value="${esc(p.why)}" placeholder="In your own words"></label>
            <label class="pgField"><span>Goals</span><input id="lo_goals" value="${esc(p.goals)}" placeholder="Separate with ; e.g. Sleep 7h; Run a 10k"></label>
            <label class="pgField"><span>Where you are now</span><input id="lo_state" value="${esc(p.current_state)}" placeholder="An honest snapshot"></label>
            ${p.notes.length ? `<div class="pgField"><span>Notes in this pillar</span>${p.notes.map(n => `<div class="pgRow"><span class="pgRowT" data-note="${esc(n.id)}">${esc(n.title)}</span></div>`).join("")}</div>` : ""}
          </div><div>
            <div class="pgField"><span>Getting to know you (${p.onboarding.filter(q => q.a).length}/${p.onboarding.length} answered)</span></div>
            ${p.onboarding.map((q, i) => `<label class="pgField"><span style="color:var(--txt);font-weight:500">${esc(q.q)}</span><input data-q="${i}" value="${esc(q.a)}" placeholder="Your answer"></label>`).join("") || `<p class="ckNote">No questions for this pillar.</p>`}
          </div></div>
          <div class="loSave"><button class="btn" data-ask>Talk it through with Monosapiens</button><button class="btn gold" data-save>Save</button></div>`;
        pg.body.querySelector(".loBack").onclick = () => { openPillar = null; history.replaceState(null, "", "#/lifeos"); drawPillars(); };
        pg.body.querySelector("[data-ask]").onclick = () => MS.ask(`Coach me on my ${p.title} pillar`);
        pg.body.querySelectorAll("[data-note]").forEach(n => (n.onclick = () => MS.go(`/knowledge/note/${n.dataset.note}`)));
        pg.body.querySelector("[data-save]").onclick = async () => {
          const answers = p.onboarding.map((_, i) => pg.body.querySelector(`[data-q="${i}"]`).value);
          const res = await MS.api("PUT", `/api/vault/pillars/${encodeURIComponent(id)}`, {
            why: pg.body.querySelector("#lo_why").value, goals: pg.body.querySelector("#lo_goals").value,
            current_state: pg.body.querySelector("#lo_state").value, answers, version: p.version, onboarding_version: p.onboarding_version });
          if (res.ok) MS.toast("Saved"); else if (!res.conflict) MS.toast(res.message, true);
          drawPillar(id);
        };
      }

      async function drawDoc(name, title, hint) {
        const r = await MS.api("GET", `/api/vault/doc/${name}`);
        if (!r.ok) { pg.body.innerHTML = MS.empty({ title: "Couldn't read it", text: r.message }); return; }
        pg.body.innerHTML = `<p class="ckNote" style="margin-bottom:10px">${esc(hint)}</p>
          <textarea class="loDoc">${esc(r.data.body)}</textarea>
          <div class="loSave"><button class="btn" data-ask>Work on it with Monosapiens</button><button class="btn gold" data-save>Save</button></div>`;
        pg.body.querySelector("[data-ask]").onclick = () => MS.ask(`Help me write my ${title.toLowerCase()}`);
        pg.body.querySelector("[data-save]").onclick = async () => {
          const res = await MS.api("PUT", `/api/vault/doc/${name}`, { body: pg.body.querySelector(".loDoc").value, version: r.data.version });
          MS.toast(res.ok ? "Saved" : res.message, !res.ok); if (!res.ok && res.conflict) drawDoc(name, title, hint);
        };
      }

      async function drawJournal(day) {
        day = day || today();
        const [list, entry] = await Promise.all([MS.api("GET", "/api/vault/journal"), MS.api("GET", `/api/vault/journal/${day}`)]);
        const days = list.ok ? list.data.days : [];
        if (!days.includes(today())) days.unshift(today());
        pg.body.innerHTML = `<div class="loJournal"><aside>${days.map(d => `<button class="ckItem${d === day ? " on" : ""}" data-day="${esc(d)}">${d === today() ? "Today" : esc(MS.when(d))}</button>`).join("")}</aside>
          <section><h3>${day === today() ? "Today" : esc(new Date(day).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" }))}</h3>
          <textarea class="loDoc" placeholder="How did today go? What mattered?">${esc(entry.ok ? entry.data.body : "")}</textarea>
          <div class="loSave"><button class="btn" data-ask>Do my check-in with Monosapiens</button><button class="btn gold" data-save>Save</button></div></section></div>`;
        pg.body.querySelectorAll("[data-day]").forEach(b => (b.onclick = () => drawJournal(b.dataset.day)));
        pg.body.querySelector("[data-ask]").onclick = () => MS.ask("Let's do my evening check-in");
        pg.body.querySelector("[data-save]").onclick = async () => {
          const res = await MS.api("PUT", `/api/vault/journal/${day}`, { body: pg.body.querySelector(".loDoc").value, version: entry.ok ? entry.data.version : "0" });
          MS.toast(res.ok ? "Journal saved" : res.message, !res.ok); drawJournal(day);
        };
      }

      function show(t) {
        if (t === "pillars") return drawPillars();
        if (t === "north-star") return drawDoc("north-star", "North star", "Where you're ultimately heading. One page Monosapiens reads before helping you decide anything big.");
        if (t === "season") return drawDoc("current-season", "Current season", "What this season of life is about: the 1 to 3 things you're focusing on now.");
        return drawJournal();
      }
      pg.onTab(t => { openPillar = null; show(t); });
      const start = ["north-star", "season", "journal"].includes(params[0]) ? params[0] : "pillars";
      pg.setTab(start);
    },
  });
  window.openLifeOS = id => MS.go("/lifeos" + (id ? "/" + id : ""));
})();
