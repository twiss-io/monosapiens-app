/* Life OS page, laid out as docs/design-refs/lifeos.png, plus Quests (achievements, weekly boss, campaigns from
   game-moments.png) and the North star / Season / Journal editors. Live: pillars, levels, tasks, season goals,
   journal check-in, routines (automations). Empty until a source exists: energy/health, habits, boss, campaigns. */
(function () {
  const esc = MS.esc, ic = n => MS.icon(n);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const PICON = { "01": "compass", "02": "eye", "03": "heart", "04": "clock", "05": "users", "06": "bookopen", "07": "briefcase", "08": "award", "09": "trend", "10": "stack", "11": "leaf", "12": "tree" };
  const NAMES = { "01": "Faith", "02": "Identity", "03": "Health", "04": "Time", "05": "People", "06": "Learning", "07": "Career", "08": "Brand", "09": "Work", "10": "Finance", "11": "Lifestyle", "12": "Legacy" };

  // achievements, worked out from real data (spec: game moments)
  MS.achievements = ctx => [
    { id: "first-steps", name: "First Steps", sub: "Lv.1", icon: "star", got: !!ctx.onboarded },
    { id: "consistent", name: "Consistent Learner", sub: "7-day streak", icon: "zap", got: ctx.streak >= 7 },
    { id: "catalyst", name: "Project Catalyst", sub: "3 projects", icon: "cube", got: ctx.projects >= 3 },
    { id: "explorer", name: "Knowledge Explorer", sub: "5 notes in a week", icon: "compass", got: ctx.notesWeek >= 5 },
    { id: "thinker", name: "Strategic Thinker", sub: "10 journal entries", icon: "bulb", got: ctx.journal >= 10 },
  ];

  MS.route("lifeos", {
    mount(el, params) {
      let tab = ["north-star", "season", "journal", "quests"].includes(params[0]) ? params[0] : "overview", openPillar = null;
      if (params[0] && !["north-star", "season", "journal", "quests"].includes(params[0])) openPillar = params[0];
      el.className = "pgCanvas";
      el.innerHTML = `<div class="pgTitleRow"><span class="shIc">${ic("sun")}</span><div><h1>Life OS</h1><p>Your personal operating system for a balanced life.</p></div>
        <div class="ppTop">${[["overview", "Overview"], ["quests", "Quests"], ["north-star", "North star"], ["season", "This season"], ["journal", "Journal"]]
          .map(([k, l]) => `<button class="mPill" data-t="${k}">${l}</button>`).join("")}</div></div><div class="loBody"></div>`;
      const body = el.querySelector(".loBody");
      const L = () => (typeof LIFE !== "undefined" && LIFE && LIFE.ok) ? LIFE : null;

      async function overview() {
        const [pl, tk, se, au, en] = await Promise.all([MS.api("GET", "/api/vault/pillars"), MS.api("GET", "/api/vault/tasks"), MS.api("GET", "/api/vault/doc/current-season"), MS.api("GET", "/api/automations"), MS.api("GET", "/api/entities")]);
        const habits = en.ok ? en.data.entities.filter(e => e.type === "habit") : [];
        const life = L() || {}, pillars = (life.pillars || []), byId = Object.fromEntries(pillars.map(p => [p.id, p]));
        const plist = pl.ok ? pl.data.pillars : [];
        const score = plist.length ? Math.round(plist.reduce((a, p) => a + (+p.pct || 0), 0) / plist.length) : 0;
        const pct = id => (plist.find(p => p.id.startsWith(id)) || {}).pct || 0;
        const tasks = tk.ok ? tk.data.tasks.filter(t => t.star || t.tags.some(g => g.toLowerCase() === "today")) : [];
        const goals = se.ok ? [...(se.data.body || "").matchAll(/^- \[( |x)\] (.+)$/gm)].map(m => ({ done: m[1] === "x", text: m[2] })) : [];
        const routines = au.ok ? au.data.automations.filter(a => /^Every day at|^Weekdays at/.test(a.schedule_words)) : [];
        const weekAgo = Date.now() - 7 * 864e5, wk = (life.activity || []).filter(e => new Date(e.ts) > weekAgo);
        const ringPos = [[50, 8], [72, 14], [87, 30], [92, 52], [86, 73], [70, 88], [50, 94], [30, 88], [14, 73], [8, 52], [13, 30], [28, 14]];
        body.innerHTML = `<div class="loGrid3">
          <div class="loCol">
            <div class="mCard"><div class="mHead">${ic("star")}<h3>Personal Overview</h3></div>
              <div class="loScore"><img src="assets/avatar.jpg" alt=""><div style="flex:1"><div class="mRow" style="background:none;padding:0"><span class="grow">Life Score</span><b>${score}<small>/100</small></b></div>
              <div class="mBar"><i style="width:${score}%"></i></div></div></div>
              <div class="loMini">${[["heart", "Health", pct("03")], ["brain", "Mind", pct("02")], ["zap", "Energy", pct("04")], ["leaf", "Balance", pct("11")]].map(([i, l, v]) => `<div>${ic(i)}<small>${l}</small><b>${v}</b></div>`).join("")}</div></div>
            <div class="mCard"><div class="mHead">${ic("calendar")}<h3>Today's Focus</h3></div><div class="mList">
              ${tasks.length ? tasks.slice(0, 4).map(t => `<div class="mRow"><span class="tkBox${t.done ? " on" : ""}" style="width:18px;height:18px">${t.done ? "✓" : ""}</span><span class="grow">${esc(t.text)}</span></div>`).join("")
                : `<p class="mEmpty">Star a task or tag it #Today to focus on it here. <a data-go="/tasks">Open Tasks</a></p>`}</div></div>
            <div class="mCard"><div class="mHead">${ic("target")}<h3>Goals &amp; Progress</h3><span class="va" data-t2="season">View All →</span></div><div class="mList">
              ${goals.length ? goals.slice(0, 4).map(g => `<div><div class="mRow" style="background:none;padding:2px 0"><span class="grow">${esc(g.text)}</span><small>${g.done ? "Done" : ""}</small></div><div class="mBar"><i style="width:${g.done ? 100 : 8}%"></i></div></div>`).join("")
                : `<p class="mEmpty">Set your 30/90-day goals in <a data-t2="season">This season</a> or during onboarding.</p>`}</div></div>
          </div>
          <div class="loCenter"><div class="loRing">
            ${pillars.map((p, i) => `<div class="mOrb" style="left:${ringPos[i][0]}%;top:${ringPos[i][1]}%" data-p="${esc(p.folder || p.id)}"><div class="t">${ic(PICON[String(p.id).slice(0, 2)] || "star")}${esc(NAMES[String(p.id).slice(0, 2)] || p.title)}</div>
              <small><span class="lv">Lv.${p.level || 1}</span> · ${p.pct || 0}%</small><div class="mBar"><i style="width:${p.pct || 0}%"></i></div></div>`).join("")}
            <div class="mRing" style="position:absolute;inset:0"><div class="core"><img src="assets/avatar.jpg" alt=""></div></div>
            <div class="loLabel"><b>${ic("star")} Life OS</b><small>Your Personal Operating System</small><div class="lvRow">Lv.${(life.overall || {}).level || 1}<div class="mBar"><i style="width:${life.overall ? Math.round(life.overall.into / life.overall.need * 100) : 0}%"></i></div><small>${(life.overall || {}).into || 0} / ${(life.overall || {}).need || 300} XP</small></div></div></div>
            <div class="loBottom"><div class="mCard"><div class="mHead">${ic("heartpulse")}<h3>Energy &amp; Recovery</h3></div>
                <p class="mEmpty">Connect a health source (Apple Health, Oura, Whoop) to see energy, sleep and recovery here.</p></div>
              <div class="mCard"><div class="mHead">${ic("star")}<h3>This Week</h3><span class="mTag" style="background:rgba(255,195,107,.2);color:#ffd9a0">+${wk.reduce((a, e) => a + (e.xp || 0), 0)} XP</span></div>
                <div class="mList"><div class="mRow"><span class="grow">Things logged</span><b>${wk.length}</b></div><div class="mRow"><span class="grow">Goals done</span><b>${goals.filter(g => g.done).length} / ${goals.length}</b></div></div></div></div>
          </div>
          <div class="loCol">
            <div class="mCard"><div class="mHead">${ic("star")}<h3>Daily Check-in</h3></div>
              <div class="loSteps">${["Check-in", "Reflect", "Plan", "Commit"].map((s, i) => `<span class="${i === 0 ? "on" : ""}"><i></i>${s}</span>`).join("")}</div>
              <p style="font-size:13.5px;margin:8px 0">How are you feeling today?</p>
              <div class="loMood">${[["😄", "Great"], ["🙂", "Good"], ["😐", "Okay"], ["😮‍💨", "Tired"], ["😣", "Stressed"]].map(([e, l]) => `<button data-mood="${l}"><span>${e}</span>${l}</button>`).join("")}</div>
              <button class="onbBtn" style="width:100%;justify-content:center;margin-top:10px" data-checkin>✓ Complete Check-in</button></div>
            <div class="mCard"><div class="mHead">${ic("calendar")}<h3>Habits &amp; Streaks</h3></div>
              ${habits.length ? habits.map(h => `<div class="mRow"><span class="grow">${esc(h.name)}</span>${h.pillars.map(p => `<span class="mTag" style="font-size:11px;padding:1px 7px">${esc(NAMES[p] || p)}</span>`).join("")}</div>`).join("")
                : `<p class="mEmpty">No habits yet. Tell Monosapiens one to track ("I want to work out 4 times a week") and it shows here.</p>`}
              <div class="mRow"><span class="grow">🔥 Check-in streak</span><b>${(life.streak || {}).days || 0}d</b></div></div>
            <div class="mCard"><div class="mHead">${ic("clock")}<h3>Routines</h3><span class="va" data-go="/automations">Manage →</span></div><div class="mList">
              ${routines.length ? routines.map(r => `<div class="mRow">${ic("sun")}<span class="grow">${esc(r.name.replace(/^ms-/, "").replace(/-/g, " "))}</span><small>${esc(r.schedule_words.replace(/^Every day at |^Weekdays at /, ""))}</small><span class="chPlay" style="opacity:${r.enabled ? 1 : .35}">▶</span></div>`).join("")
                : `<p class="mEmpty">Daily automations appear here as routines.</p>`}</div></div>
          </div></div>`;
        let mood = "";
        body.querySelectorAll("[data-mood]").forEach(b => (b.onclick = () => { mood = b.dataset.mood; body.querySelectorAll("[data-mood]").forEach(x => x.classList.toggle("on", x === b)); }));
        body.querySelector("[data-checkin]").onclick = async () => {
          if (!mood) return MS.toast("Pick how you're feeling first.", true);
          const cur = await MS.api("GET", `/api/vault/journal/${today()}`);
          const prev = cur.ok ? cur.data.body : "";
          const r = await MS.api("PUT", `/api/vault/journal/${today()}`, { body: (prev ? prev.replace(/\s*$/, "\n\n") : "") + `Check-in: feeling ${mood.toLowerCase()}.\n`, version: cur.ok ? cur.data.version : "0" });
          MS.toast(r.ok ? "Checked in. Today counts toward your streak." : r.message, !r.ok);
          if (r.ok) MS.ask(`I just checked in feeling ${mood.toLowerCase()}. `);
        };
        body.querySelectorAll(".mOrb").forEach(o => (o.onclick = () => { openPillar = o.dataset.p; history.replaceState(null, "", `#/lifeos/${openPillar}`); pillar(openPillar); }));
        bindNav();
      }

      async function pillar(id) {
        // A pillar is a lens over the vault's entries (server/entities.py): the model says what it is and keeps,
        // the index says which entries land in it and why, and what it reaches. The card and questions stay editable.
        if (/^\d{1,2}$/.test(String(id))) {             // "#/lifeos/1" or "/01": find the pillar's folder name
          const all = await MS.api("GET", "/api/vault/pillars");
          const hit = all.ok && all.data.pillars.find(p => p.id.startsWith(String(id).padStart(2, "0")));
          if (hit) { id = hit.id; openPillar = id; history.replaceState(null, "", `#/lifeos/${id}`); }
        }
        const pid = String(id).slice(0, 2);
        const [r, mr] = await Promise.all([MS.api("GET", `/api/vault/pillars/${encodeURIComponent(id)}`), MS.api("GET", `/api/pillars/${pid}`)]);
        if (!r.ok) { openPillar = null; return overview(); }
        const p = r.data, m = mr.ok ? mr.data : null, meas = m ? m.numbers || {} : {};
        const TL = { person: "People", org: "Organisations", role: "Roles", value: "Values", assessment: "Assessments", chapter: "Life story",
          goal: "Goals", project: "Projects", opportunity: "Opportunities", habit: "Habits", event: "Events", time_budget: "Time budgets",
          metric: "Numbers", condition: "Health conditions", skill: "Skills", credential: "Credentials", resource: "Books & courses", content: "Content", money: "Money" };
        const groups = m ? Object.keys(TL).map(t => [t, m.entities.filter(e => e.type === t)]).filter(([, l]) => l.length) : [];
        const whyTag = w => `<span class="mTag" style="font-size:11px;padding:1px 7px;${w.startsWith("via") ? "color:var(--lav)" : ""}">${esc(w)}</span>`;
        const entRow = e => `<div class="mRow" data-ent="${esc(e.type)}:${esc(e.id)}" style="cursor:pointer;flex-wrap:wrap;gap:6px"><span class="grow">${esc(e.name)}</span>${(e.why || []).map(whyTag).join("")}${e.unconfirmed
          ? `<span class="mTag" style="font-size:11px;padding:1px 7px;color:var(--gold1)">Monosapiens' guess: is this right?</span><button class="mPill" data-ok="${esc(e.type)}/${esc(e.id)}" title="Yes, keep it">✓</button><button class="mPill" data-no="${esc(e.name)}" title="No, correct it">✗</button>` : ""}<button class="mPill" data-forget="${esc(e.type)}/${esc(e.id)}" data-fname="${esc(e.name)}" title="Forget this: delete it and don't file it again">Forget</button></div>`;
        const measCard = () => {
          if (!m) return "";
          let h = `<div class="mRow"><span class="grow">Hours this week</span><b>${+meas.hours_this_week || 0} h</b></div>`;
          if (pid === "04") h += meas.budget ? `<div class="pgField"><span>${esc(meas.budget.name)}: actual vs budget per week</span></div>` +
            Object.entries(meas.budget.hours).map(([c, b]) => { const a = (meas.hours_by_category || {})[c] || 0; return `<div class="mRow"><span style="width:9em">${esc(c.replace(/_/g, " "))}</span><span class="mBar grow"><i style="width:${Math.min(100, b ? a / b * 100 : 0)}%"></i></span><small>${a} / ${b} h</small></div>`; }).join("")
            : `<p class="mEmpty">No 168-hour budget yet. Ask Monosapiens to build one with you.</p>`;
          if (pid === "05") h += (meas.people_overdue || []).length ? `<div class="pgField"><span>Overdue for a catch-up</span></div>` + meas.people_overdue.map(o => `<div class="mRow"><span class="grow">${esc(o.name)}</span><small>${esc(o.cadence)}${o.days != null ? ` · ${o.days} days` : " · never"}</small></div>`).join("")
            : `<p class="mEmpty">Nobody overdue (set a catch-up rhythm on people to track this).</p>`;
          if (pid === "10") { const f = meas.money_per_month || {}; h += Object.keys(f).length ? Object.entries(f).map(([k, v]) => `<div class="mRow"><span class="grow">${esc(k)} per month</span><b>${Math.round(v).toLocaleString()}</b></div>`).join("") : `<p class="mEmpty">No regular income or costs recorded yet.</p>`; }
          return h + `<div class="pgField" style="margin-top:8px"><span>What this pillar measures</span></div>${(m.measures || []).map(x => `<div class="mRow">${ic("check")}<span class="grow">${esc(x)}</span></div>`).join("")}`;
        };
        body.innerHTML = `<div class="loPillar"><button class="mPill" data-back>← All pillars</button>
          <div class="loHead"><h3>${esc(m ? m.title : p.title)}</h3>
            ${m ? `<span class="mTag">receives ${esc(m.receives.gives)} from ${esc(m.receives.name)}</span><span class="mTag gold">gives ${esc(m.gives)} to ${esc(m.gives_to.name)}</span>` : (p.gives ? `<span class="mTag">gives ${esc(p.gives)}</span>` : "")}
            <span class="loPStat"><b>Lv.${+p.level || 1}</b><span class="mBar" style="width:120px"><i style="width:${p.need ? Math.round(p.into / p.need * 100) : 0}%"></i></span><small>${+p.into || 0} / ${+p.need || 0} XP</small><span class="mTag gold">${+p.pct || 0}% known</span></span></div>
          ${m ? `<p style="color:var(--dim);margin:6px 0 12px;max-width:80ch">${esc(m.purpose)}</p>
          <div class="loCols"><div class="mCard"><div class="mHead">${ic("compass")}<h3>Its five domains</h3></div>
              ${m.domains.map(d => `<div class="mRow" style="flex-wrap:wrap;gap:6px"><b style="width:9.5em;flex-shrink:0">${esc(d.name)}</b>${d.skills.map(k => `<span class="mTag" style="font-size:11px;padding:1px 7px">${esc(k)}</span>`).join("")}</div>`).join("")}
            </div><div class="mCard"><div class="mHead">${ic("trend")}<h3>Measures</h3></div>${measCard()}</div></div>
          <div class="loCols"><div class="mCard"><div class="mHead">${ic("cube")}<h3>In this pillar (${m.entities.length})</h3></div>
              ${groups.length ? groups.map(([t, l]) => `<div class="pgField"><span>${esc(TL[t])}</span></div>${l.map(entRow).join("")}`).join("") : `<p class="mEmpty">Nothing here yet. It fills as you tell Monosapiens about ${esc(m.name.toLowerCase())}: start with the questions below.</p>`}
              <p style="color:var(--dim);font-size:12px;margin-top:8px">Tags say why each entry is here: its type, its domain, a time or cost, or <span style="color:var(--lav)">via</span> something it links to.</p>
            </div><div class="mCard"><div class="mHead">${ic("users")}<h3>Connected pillars (${m.links.length} of 11)</h3></div>
              ${m.links.length ? m.links.map(l => `<div class="mRow" data-pl="${esc(l.pillar)}" style="cursor:pointer;flex-wrap:wrap;gap:6px"><b style="width:6.5em">${esc(l.name)}</b><small class="grow" style="color:var(--dim)">${l.via.slice(0, 5).map(esc).join(" · ")}${l.via.length > 5 ? ` · +${l.via.length - 5}` : ""}</small></div>`).join("")
                : `<p class="mEmpty">Not connected yet. By design it reaches every other pillar: the first real entry links it.</p>`}
            </div></div>` : ""}
          <div class="loCols"><div class="mCard"><div class="mHead">${ic("edit")}<h3>The pillar's card</h3></div>
            <label class="pgField"><span>Why it matters to you</span><input id="lo_why" value="${esc(p.why)}" placeholder="In your own words"></label>
            <label class="pgField"><span>Goals</span><input id="lo_goals" value="${esc(p.goals)}" placeholder="Separate with ; e.g. Sleep 7h; Run a 10k"></label>
            <label class="pgField"><span>Where you are now</span><input id="lo_state" value="${esc(p.current_state)}" placeholder="An honest snapshot"></label>
            ${p.notes.length ? `<div class="pgField"><span>Notes in this pillar</span>${p.notes.map(n => `<div class="mRow" data-note="${esc(n.id)}" style="cursor:pointer">${ic("book")}<span class="grow">${esc(n.title === "_overview" ? "Overview (written by Monosapiens)" : n.title)}</span></div>`).join("")}</div>` : ""}
          </div><div class="mCard"><div class="pgField"><span>Getting to know you (${p.onboarding.filter(q => q.a).length}/${p.onboarding.length} answered)</span></div>
            ${p.onboarding.map((q, i) => { const mq = m && m.questions ? (m.questions.find(x => x[0] === q.q) || m.questions[i]) : null;
              return `<label class="pgField"><span style="color:var(--txt);font-weight:500">${esc(q.q)}${mq ? ` <small style="color:var(--lav);font-weight:400">→ ${esc(mq[1])}</small>` : ""}</span><input data-q="${i}" value="${esc(q.a)}" placeholder="${q.example ? esc("e.g. " + q.example) : "Your answer"}">${(q.options || []).length ? `<span class="optChips">${q.options.map(o =>
                `<button type="button" class="mPill" data-fill="${i}" data-val="${esc(o)}">${esc(o)}</button>`).join("")}</span>` : ""}</label>`; }).join("") || `<p class="mEmpty">No questions for this pillar.</p>`}
          </div></div>
          <div class="loSave"><button class="mPill" data-ask>${ic("chat")}Talk it through with Monosapiens</button><button class="onbBtn" data-save>Save</button></div></div>`;
        body.querySelector("[data-back]").onclick = () => { openPillar = null; history.replaceState(null, "", "#/lifeos"); overview(); };
        body.querySelectorAll("[data-fill]").forEach(c => (c.onclick = e => { e.preventDefault();      // a choice fills the answer; "Other" clears it to type
          const inp = body.querySelector(`[data-q="${c.dataset.fill}"]`); inp.value = /^other\b/i.test(c.dataset.val) ? "" : c.dataset.val; inp.focus(); }));
        body.querySelector("[data-ask]").onclick = () => MS.ask(`Coach me on my ${m ? m.title : p.title} pillar`);
        body.querySelectorAll("[data-note]").forEach(n => (n.onclick = () => MS.go(`/knowledge/note/${n.dataset.note}`)));
        body.querySelectorAll("[data-pl]").forEach(n => (n.onclick = () => { const f = Object.keys(NAMES).includes(n.dataset.pl) ? n.dataset.pl : null; if (f) { const folder = ((L() || {}).pillars || []).find(x => x.id === f); MS.go(`/lifeos/${folder ? folder.folder : f}`); } }));
        body.querySelectorAll("[data-ok]").forEach(bn => (bn.onclick = async ev => { ev.stopPropagation();
          const res = await MS.api("POST", `/api/entities/${bn.dataset.ok}/confirm`); if (res.ok) { MS.toast("Confirmed"); pillar(id); } else MS.toast(res.message || "Couldn't confirm", true); }));
        body.querySelectorAll("[data-forget]").forEach(bn => (bn.onclick = async ev => { ev.stopPropagation();
          if (!await MS.confirm(`Forget "${bn.dataset.fname}"? It's deleted from your vault, unlinked from everything, and Monosapiens won't file it again unless you say it again.`)) return;
          const res = await MS.api("POST", `/api/entities/${bn.dataset.forget}/forget`);
          MS.toast(res.ok ? `Forgot ${bn.dataset.fname}.` : res.message, !res.ok); if (res.ok) pillar(openPillar); }));
        body.querySelectorAll("[data-no]").forEach(bn => (bn.onclick = ev => { ev.stopPropagation(); MS.ask(`"${bn.dataset.no}" isn't right: `); }));
        body.querySelectorAll("[data-ent]").forEach(n => (n.onclick = () => { const [t, eid] = n.dataset.ent.split(":");
          if (t === "person") MS.go(`/people/${eid}`); else MS.ask(`What do you know about ${n.querySelector(".grow").textContent}, and how does it connect to the rest of my life?`); }));
        body.querySelector("[data-save]").onclick = async () => {
          const answers = p.onboarding.map((_, i) => body.querySelector(`[data-q="${i}"]`).value);
          const res = await MS.api("PUT", `/api/vault/pillars/${encodeURIComponent(id)}`, { why: body.querySelector("#lo_why").value, goals: body.querySelector("#lo_goals").value,
            current_state: body.querySelector("#lo_state").value, answers, version: p.version, onboarding_version: p.onboarding_version });
          if (res.ok) MS.toast("Saved"); else if (!res.conflict) MS.toast(res.message, true);
          pillar(id);
        };
      }

      async function quests() {
        const ctx = await MS.questContext();
        const ach = MS.achievements(ctx);
        body.innerHTML = `<div class="qsGrid">
          <div class="mCard qsBoss"><div class="mHead">💀<h3>Weekly Boss <small>A bigger challenge awaits…</small></h3></div>
            <div class="qsBossArt">⛰️</div><p class="mEmpty" style="text-align:center">No boss this week. Ask Monosapiens to set one from your goals: a stretch challenge with 3 objectives and a reward.</p>
            <div style="text-align:center"><button class="onbBtn" data-ask-boss>Set this week's boss →</button></div></div>
          <div class="mCard qsCamp"><div class="mHead">🏆<h3>Campaigns <small>Embark on longer journeys</small></h3></div>
            <p class="mEmpty">Campaigns are long journeys (a quarter, a year): "Scale my business", "Improve fitness". Ask Monosapiens to start one from your goals.</p>
            <button class="mPill" data-ask-camp>${ic("plus")}Start a campaign</button></div>
          <div class="mCard qsAch"><div class="mHead">${ic("award")}<h3>Your Achievements <small>${ach.filter(a => a.got).length} of ${ach.length}</small></h3></div>
            <div class="qsAchRow">${ach.map(a => `<div class="qsA${a.got ? " got" : ""}"><span class="hex">${ic(a.icon)}</span><b>${esc(a.name)}</b><small>${esc(a.sub)}</small></div>`).join("")}</div></div></div>`;
        body.querySelector("[data-ask-boss]").onclick = () => MS.ask("Set my weekly boss: a stretch challenge from my goals with 3 objectives.");
        body.querySelector("[data-ask-camp]").onclick = () => MS.ask("Start a campaign for me: ");
      }

      async function doc(name, title, hint) {
        const r = await MS.api("GET", `/api/vault/doc/${name}`);
        if (!r.ok) { body.innerHTML = MS.empty({ title: "Couldn't read it", text: r.message }); return; }
        body.innerHTML = `<div class="mCard" style="height:100%;display:flex;flex-direction:column"><p class="mEmpty" style="margin-bottom:10px">${esc(hint)}</p>
          <textarea class="loDoc" style="flex:1">${esc(r.data.body)}</textarea>
          <div class="loSave"><button class="mPill" data-ask>${ic("chat")}Work on it with Monosapiens</button><button class="onbBtn" data-save>Save</button></div></div>`;
        body.querySelector("[data-ask]").onclick = () => MS.ask(`Help me write my ${title.toLowerCase()}`);
        body.querySelector("[data-save]").onclick = async () => {
          const res = await MS.api("PUT", `/api/vault/doc/${name}`, { body: body.querySelector(".loDoc").value, version: r.data.version });
          MS.toast(res.ok ? "Saved" : res.message, !res.ok);
        };
      }

      async function journal(day) {
        day = day || today();
        const [list, entry] = await Promise.all([MS.api("GET", "/api/vault/journal"), MS.api("GET", `/api/vault/journal/${day}`)]);
        const days = list.ok ? list.data.days : [];
        if (!days.includes(today())) days.unshift(today());
        body.innerHTML = `<div class="loJournal"><aside class="mCard">${days.map(d => `<button class="chItem${d === day ? " on" : ""}" data-day="${esc(d)}">${d === today() ? "Today" : esc(MS.when(d))}</button>`).join("")}</aside>
          <section class="mCard" style="display:flex;flex-direction:column"><h3 style="font:600 18px 'Outfit';margin-bottom:8px">${day === today() ? "Today" : esc(new Date(day).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" }))}</h3>
          <textarea class="loDoc" style="flex:1" placeholder="How did today go? What mattered?">${esc(entry.ok ? entry.data.body : "")}</textarea>
          <div class="loSave"><button class="mPill" data-ask>${ic("chat")}Do my check-in with Monosapiens</button><button class="onbBtn" data-save>Save</button></div></section></div>`;
        body.querySelectorAll("[data-day]").forEach(b => (b.onclick = () => journal(b.dataset.day)));
        body.querySelector("[data-ask]").onclick = () => MS.ask("Let's do my evening check-in");
        body.querySelector("[data-save]").onclick = async () => {
          const res = await MS.api("PUT", `/api/vault/journal/${day}`, { body: body.querySelector(".loDoc").value, version: entry.ok ? entry.data.version : "0" });
          MS.toast(res.ok ? "Journal saved" : res.message, !res.ok); journal(day);
        };
      }

      function bindNav() {
        el.querySelectorAll("[data-go]").forEach(x => (x.onclick = () => MS.go(x.dataset.go)));
        el.querySelectorAll("[data-t2]").forEach(x => (x.onclick = () => show(x.dataset.t2)));
      }
      function show(t) {
        tab = t; el.querySelectorAll("[data-t]").forEach(b => b.classList.toggle("on", b.dataset.t === t));
        if (t === "overview") return openPillar ? pillar(openPillar) : overview();
        if (t === "quests") return quests();
        if (t === "north-star") return doc("north-star", "North star", "Where you're ultimately heading. Monosapiens reads this before helping you decide anything big.");
        if (t === "season") return doc("current-season", "Current season", "What this season of life is about: the 1 to 3 things you're focusing on now, and your 30/90-day goals.");
        return journal();
      }
      el.querySelectorAll("[data-t]").forEach(b => (b.onclick = () => { openPillar = null; show(b.dataset.t); }));
      show(tab);
    },
  });
  window.openLifeOS = id => MS.go("/lifeos" + (id ? "/" + id : ""));
})();
