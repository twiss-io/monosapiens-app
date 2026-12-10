/* Chronicle page (docs/design-refs/chronicle.png): the story of your journey, built from the vault.
   Career eras come from a note in 07-career whose lines look like
     - 2014 – 2017 · TWISS — Brand and technology studio founded #brand #technology
   Recent months come from activity, the journal, projects and achievements. Nothing is invented. */
(function () {
  const esc = MS.esc, ic = n => MS.icon(n);
  const MONTH = d => new Date(d).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const LINE = /^[-*]\s*(\d{4})(?:\s*[–-]\s*(\d{4}|now))?\s*[·:|]\s*(.+?)(?:\s+[—–-]\s+(.+?))?((?:\s+#[\w-]+)*)\s*$/i;
  const KIND_IC = { meeting: "users", task_done: "check", capture: "clip", checkin: "heart", weekly_review: "calendar", pillar_review: "layers", onboarding_complete: "award" };

  function careerEras(body) {
    return body.split("\n").map(l => l.trim().match(LINE)).filter(Boolean).map(m => ({
      from: +m[1], to: m[2] ? (/now/i.test(m[2]) ? "Now" : m[2]) : null, title: m[3].trim(), desc: (m[4] || "").trim(),
      tags: (m[5] || "").trim().split(/\s+/).filter(Boolean).map(t => t.slice(1)),
    }));
  }

  MS.route("chronicle", {
    mount(el, params) {
      let tab = ["milestones", "projects", "people", "discoveries"].includes(params[0]) ? params[0] : "chronicle";
      el.className = "pgCanvas";
      el.innerHTML = `<div class="pgTitleRow"><span class="shIc">${ic("bookopen")}</span><div><h1>Timeline / Chronicle</h1><p>A living story of your journey: life, work, people and purpose.</p></div>
        <div class="ppTop">${[["chronicle", "My Chronicle"], ["milestones", "Milestones"], ["projects", "Projects"], ["people", "People"], ["discoveries", "Discoveries"]]
          .map(([k, l]) => `<button class="mPill" data-t="${k}">${l}</button>`).join("")}</div></div><div class="crGrid"></div>`;
      const grid = el.querySelector(".crGrid");
      let D = null;

      async function load() {
        const [life, prof, ns, pj, pp, nt, jr, bz] = await Promise.all(["/api/life", "/api/vault/doc/profile", "/api/vault/doc/north-star", "/api/vault/projects",
          "/api/vault/people", "/api/vault/notes", "/api/vault/journal", "/api/vault/business"].map(u => MS.api("GET", u)));
        const notes = nt.ok ? nt.data.notes : [];
        const careerNotes = notes.filter(n => n.folder === "07-career");
        const bodies = await Promise.all(careerNotes.map(n => MS.api("GET", `/api/vault/notes/${n.id.split("/").map(encodeURIComponent).join("/")}`)));
        const days = jr.ok ? jr.data.days.slice(0, 31) : [];
        const entries = await Promise.all(days.map(d => MS.api("GET", `/api/vault/journal/${d}`)));
        D = { life: life.ok ? life.data : {}, prof: prof.ok ? prof.data : { meta: {}, body: "" }, ns: ns.ok ? ns.data.body : "",
          projects: pj.ok ? pj.data.projects : [], people: pp.ok ? pp.data.people : [], notes, ventures: bz.ok ? bz.data.ventures : [],
          eras: bodies.flatMap(r => r.ok ? careerEras(r.data.body) : []).sort((a, b) => b.from - a.from),
          journal: entries.filter(r => r.ok).map(r => ({ day: r.data.day, text: r.data.body.split("\n").map(x => x.trim()).filter(x => x && !x.startsWith("#") && !/^Check-in:/i.test(x)) })),
          journalCount: jr.ok ? jr.data.days.length : 0 };
        draw();
      }

      // one timeline item: { era, sub, when, title, desc, tags, icon, go }
      function items() {
        const L = D.life, M = D.prof.meta || {};
        if (tab === "projects") return D.projects.map(p => ({ era: p.status === "done" ? "Shipped" : p.status === "doing" ? "In progress" : "Planned", when: `${p.tasks.filter(t => t.done).length}/${p.tasks.length} tasks`,
          title: p.name, desc: p.notes[0] || "", tags: [p.status], icon: "clipboard", go: `/projects/${p.id}` }));
        if (tab === "people") return [...D.people].sort((a, b) => (b.last_met || "").localeCompare(a.last_met || "")).map(p => ({
          era: p.last_met ? MONTH(p.last_met) : "Not met yet", when: p.last_met ? `Last met ${MS.when(p.last_met)}` : "", title: p.name, desc: "", tags: [p.circle || "other"], icon: "user", go: `/people/${encodeURIComponent(p.id)}` }));
        if (tab === "discoveries") return [...D.notes].filter(n => n.folder !== "inbox").sort((a, b) => (b.updated || "").localeCompare(a.updated || "")).slice(0, 30).map(n => ({
          era: n.updated ? MONTH(n.updated) : "", when: n.updated ? MS.when(n.updated) : "", title: n.title, desc: "", tags: [n.folder.replace(/^\d+-/, "")], icon: "bulb", go: `/knowledge/note/${n.id.split("/").map(encodeURIComponent).join("/")}` }));
        const earned = String(M.achievements || "").split(",").map(s => s.trim()).filter(Boolean);
        const achs = (MS.achievements ? MS.achievements({}) : []).filter(a => earned.includes(a.id));
        const milestones = [
          ...achs.map(a => ({ era: "Achievement", when: "", title: a.name, desc: a.sub || "", tags: ["achievement"], icon: a.icon || "award" })),
          ...D.projects.filter(p => p.status === "done").map(p => ({ era: "Shipped", when: "", title: p.name, desc: p.notes[0] || "", tags: ["project"], icon: "clipboard", go: `/projects/${p.id}` })),
          ...(L.activity || []).filter(e => e.kind === "onboarding_complete").map(e => ({ era: MONTH(e.ts), when: MS.when(e.ts), title: e.note || "Pillar onboarding finished", desc: "", tags: e.pillars, icon: "award" })),
          ...(M.onboarded ? [{ era: MONTH(M.onboarded), when: MS.when(M.onboarded), title: "Started with Monosapiens", desc: M.focus ? `Focus: ${M.focus}` : "", tags: ["start"], icon: "star" }] : []),
        ];
        if (tab === "milestones") return milestones;
        // My Chronicle: this month and the ones before (from activity + journal), then career eras
        const months = {};
        (L.activity || []).forEach(e => { const k = e.ts.slice(0, 7); (months[k] = months[k] || { acts: [], journal: [] }).acts.push(e); });
        D.journal.forEach(j => { const k = j.day.slice(0, 7); (months[k] = months[k] || { acts: [], journal: [] }).journal.push(j); });
        const recent = Object.keys(months).sort().reverse().map(k => {
          const m = months[k], notes = m.acts.map(e => e.note).filter(Boolean);
          const pcount = {}; m.acts.forEach(e => (e.pillars || []).forEach(p => (pcount[p] = (pcount[p] || 0) + 1)));
          const top = Object.entries(pcount).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p]) => ((L.pillars || []).find(x => x.id === p) || {}).title || p);
          const lines = [...notes.slice(0, 2), ...m.journal.flatMap(j => j.text).slice(0, 2)];
          return { era: MONTH(k + "-01"), sub: `${m.acts.length + m.journal.length} moments`, when: k === (L.today || "").slice(0, 7) ? "Now" : "",
            title: lines[0] || "A quiet month", desc: lines.slice(1, 3).join(" · "), tags: top.map(t => t.split(" ")[0]), icon: "pin" };
        });
        const eras = D.eras.map(e => ({ era: e.to ? `${e.from} – ${e.to}` : `${e.from}`, when: "", title: e.title, desc: e.desc, tags: e.tags, icon: "trend" }));
        return [...recent, ...eras];
      }

      function draw() {
        el.querySelectorAll("[data-t]").forEach(b => b.classList.toggle("on", b.dataset.t === tab));
        const L = D.life, M = D.prof.meta || {}, name = (L.person && L.person.name) || M.alias || "Your";
        const since = M.onboarded ? Math.max(1, Math.round((Date.now() - new Date(M.onboarded)) / 864e5)) : null;
        const firstYear = D.eras.length ? Math.min(...D.eras.map(e => e.from)) : null;
        const stats = [firstYear && ["award", `${new Date().getFullYear() - firstYear}+ years`, "Professional journey"],
          since && ["star", `${since} day${since === 1 ? "" : "s"}`, "With Monosapiens"],
          ["layers", `${D.ventures.reduce((a, v) => a + v.items.length, 0) || D.ventures.length}`, "Ventures & units"],
          ["users", `${D.people.length}`, "People in your network"], ["clipboard", `${D.projects.length}`, "Projects"], ["book", `${D.journalCount}`, "Journal entries"]].filter(Boolean);
        const themes = [...(L.pillars || [])].sort((a, b) => b.xp - a.xp).slice(0, 5);
        const list = items();
        const nsText = (D.ns || "").split("\n").map(x => x.trim()).filter(x => x && !x.startsWith("#")).join(" ");
        grid.innerHTML = `<div class="mCard crHero"><img class="crAv" src="assets/avatar.jpg" alt=""><h2>${esc(name === "Your" ? "Your" : name + "'s")} Chronicle</h2>
            <p>${esc((D.prof.body || "").split("\n").map(x => x.trim()).filter(x => x && !x.startsWith("#"))[0] || "A journey of growth, creation and impact.")}</p>
            <div class="crStats">${stats.map(([i, b, s]) => `<div>${ic(i)}<span><b>${esc(b)}</b><small>${esc(s)}</small></span></div>`).join("")}</div><div class="crHill">🏔️</div></div>
          <div class="crLine">${list.length ? list.map((x, i) => `<div class="crItem"${x.go ? ` data-go="${esc(x.go)}"` : ""}><div class="crEra"><b>${esc(x.era)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</div>
              <div class="crDot${i === 0 ? " now" : ""}"></div><div class="crNode">${ic(x.icon || "dot")}</div>
              <div class="mCard crCard"><small class="crWhen">${esc(x.when || "")}</small><b>${esc(x.title)}</b>${x.desc ? `<p>${esc(x.desc)}</p>` : ""}
                <div class="crTags">${(x.tags || []).filter(Boolean).map(t => `<span class="mTag">${esc(t)}</span>`).join("")}</div></div></div>`).join("")
            : MS.empty({ icon: "bookopen", title: "Nothing here yet", text: tab === "chronicle" ? "Your chronicle fills in as you use Monosapiens. For earlier years, add a note in Career called Career milestones with lines like \"- 2014 · TWISS — Founded a brand studio #brand\"." : "This fills in as your vault grows." })}</div>
          <div class="loCol crSide"><div class="mCard"><div class="mHead">${ic("star")}<h3>AI Insights</h3></div>
              <p class="mEmpty">Monosapiens can read your whole chronicle and tell you the pattern it sees.</p><button class="mPill gold" data-ask="insight">Read my chronicle →</button></div>
            <div class="mCard"><div class="mHead">${ic("layers")}<h3>Key Themes</h3></div><div class="mList">${themes.map(p => `<div class="mRow"><span class="grow">${esc(p.title)}</span><small>Lv.${p.level}</small><span class="crChk${p.pct >= 60 ? " on" : ""}">${p.pct >= 60 ? "✓" : ""}</span></div>`).join("")
              || `<p class="mEmpty">Your strongest pillars show here.</p>`}</div></div>
            <div class="mCard crNext"><div class="mHead">${ic("target")}<h3>Next Chapter</h3></div>${nsText ? `<p>${esc(nsText)}</p>` : `<p class="mEmpty">Write your north star and it becomes your next chapter.</p>`}
              <button class="onbBtn" data-ask="next">Define next chapter →</button></div></div>`;
        grid.querySelectorAll("[data-go]").forEach(x => (x.onclick = () => MS.go(x.dataset.go)));
        grid.querySelector('[data-ask="insight"]').onclick = () => MS.ask("Read my chronicle (career milestones, projects, journal and activity) and tell me the pattern you see in my journey.");
        grid.querySelector('[data-ask="next"]').onclick = () => MS.ask("Help me define my next chapter: where I want to be in 2–3 years, based on my north star and chronicle.");
      }

      el.querySelectorAll("[data-t]").forEach(b => (b.onclick = () => { tab = b.dataset.t; if (D) draw(); }));
      grid.innerHTML = `<p class="mEmpty">Reading your story…</p>`;
      load();
    },
  });
})();
