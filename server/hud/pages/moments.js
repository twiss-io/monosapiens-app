/* Onboarding (6 steps) and the level-up moment, as in docs/design-refs/onboarding.png and home-levelup.png.
   Onboarding writes what it learns into the vault (profile focus, season goals); level-up reads the pillar and
   the recent activity that earned it. */
(function () {
  const esc = MS.esc, ic = n => MS.icon(n);
  const AVATAR = "assets/avatar.jpg";
  const today = () => new Date().toISOString().slice(0, 10);

  /* ============================== onboarding ============================== */
  const AREAS = [["Health", "heart"], ["Mind", "brain"], ["Learning", "bookopen"], ["Career", "briefcase"], ["Finance", "stack"], ["Productivity", "layers"],
                 ["Lifestyle", "leaf"], ["Environment", "home"], ["Creativity", "palette"], ["Relationships", "heartpulse"], ["Social", "users"], ["Spirituality", "lotus"]];
  const GOALS = [["Grow my business / projects", "trend"], ["Improve health & energy", "heart"], ["Learn a new skill", "bookopen"],
                 ["Be more productive", "layers"], ["Strengthen key relationships", "users"]];
  const NODES = [["Calendar", "calendar", "calendar", 25, 16], ["Tasks", "checksq", "tasks", 50, 6], ["Files", "folder", "knowledge/files", 75, 16],
                 ["Email", "mail", "plugins/connectors", 13, 42], ["CRM", "users", "plugins/connectors", 87, 42], ["Projects", "clipboard", "projects", 27, 72],
                 ["Finance", "stack", "plugins/connectors", 50, 82], ["Knowledge", "book", "knowledge", 73, 72]];
  const PILOT = [["Plan my day", "calendar", 15, 14], ["Turn ideas into actions", "zap", 72, 14], ["Follow up on my projects", "checksq", 9, 47],
                 ["Keep me accountable", "bars", 78, 47], ["Find and summarise insights", "search", 13, 80], ["Connect the dots across my work", "compass", 75, 80]];
  let st = { step: 0, areas: new Set(["Health", "Learning", "Productivity", "Relationships"]), goals: new Set([0, 1, 2]), custom: "" };

  function host() {
    let d = document.getElementById("onb");
    if (!d) { d = document.createElement("div"); d.id = "onb"; document.body.appendChild(d); }
    return d;
  }
  function fit() {   // the card is designed at 1000x620; scale to the window like the HUD grid
    const c = document.querySelector("#onb .onbCard"); if (!c) return;
    c.style.transform = `scale(${Math.min(innerWidth / 1700, innerHeight / 1050, 0.85)})`;   // a modest card, never edge to edge
  }
  function dots(n) { return `<div class="onbDots">${[0, 1, 2, 3, 4].map(i => `<i class="${i === n ? "on" : ""}"></i>`).join("")}</div>`; }
  function foot(back, next, label) {
    return `<div class="onbFoot">${back ? `<button class="onbBack" data-back>← Back</button>` : "<span></span>"}${dots(Math.min(st.step, 4))}
      <button class="onbBtn" data-next>${esc(label || "Next")} →</button></div>`;
  }

  function render() {
    const s = st.step, top = s === 0 ? `<div class="onbTop"><span></span><span data-skip>Skip</span></div>`
      : `<div class="onbTop"><span>Step ${s === 5 ? 6 : s} of 6</span><span data-skip>Skip</span></div>`;
    let body = "";
    if (s === 0) body = `<div class="onbWelcome"><h1>Welcome to <b>Monosapiens<span style="color:var(--gold1)">✦</span></b></h1>
        <div class="onbTag">Your AI Life &amp; Business Operating System</div>
        <p>Bring your life, work and ecosystem into one intelligent command centre.</p></div>
        <img class="onbAvatarBig" src="${AVATAR}" alt="">` + foot(false, true, "Get Started");
    if (s === 1) body = `<h2>Unify Your World</h2><div class="sub">Connect the apps, data and tools you use daily.</div>
        <div class="onbHub"><svg class="lines">${NODES.map(n => `<line x1="50%" y1="50%" x2="${n[3]}%" y2="${n[4]}%" stroke="rgba(255,200,120,.35)" stroke-width="1.5"/>`).join("")}</svg>
        <div class="center">${ic("layers")}</div>${NODES.map(n => `<div class="onbNode" style="left:${n[3]}%;top:${n[4]}%" data-go="${n[2]}">${ic(n[1])}${n[0]}</div>`).join("")}</div>
        <p class="sub" style="font-size:13px;margin-top:8px">Tap any to set it up now, or later from Plugins and Settings.</p>` + foot(true, true);
    if (s === 2) body = `<h2>Build Your Personal OS</h2><div class="sub">Choose your focus areas. You can update anytime.</div>
        <div class="onbGrid">${AREAS.map(([n, i]) => `<div class="onbArea${st.areas.has(n) ? " on" : ""}" data-area="${n}">${ic(i)}${n}</div>`).join("")}</div>` + foot(true, true);
    if (s === 3) body = `<h2>Set Your Goals</h2><div class="sub">Tell Monosapiens what you want to achieve in the next 30 / 90 days.</div>
        <div class="onbGoals">${GOALS.map(([g, i], k) => `<div class="onbGoal${st.goals.has(k) ? " on" : ""}" data-goal="${k}"><span class="bx">${st.goals.has(k) ? "✓" : ""}</span>${ic(i)}${esc(g)}</div>`).join("")}
          <div class="onbGoal${st.custom ? " on" : ""}"><span class="bx">${st.custom ? "✓" : ""}</span>${ic("dot")}<input data-custom placeholder="Other (custom)" value="${esc(st.custom)}"></div></div>
        <img class="onbSide" src="${AVATAR}" alt="">` + foot(true, true);
    if (s === 4) body = `<h2>Meet Your AI Co-Pilot</h2><div class="sub">Monosapiens understands your context, plans, and works with you to get things done.</div>
        <div class="onbPilot"><img src="${AVATAR}" alt="">${PILOT.map(([t, i, x, y]) => `<div class="onbBubble" style="left:${x}%;top:${y}%">${ic(i)}${esc(t)}</div>`).join("")}</div>` + foot(true, true);
    if (s === 5) body = `<h2>You're All Set! 🎉</h2><div class="sub">Monosapiens is ready. Start your journey, level up and unlock more capabilities over time.</div>
        <div class="onbDone"><div class="onbLevel"><div class="who"><img src="${AVATAR}" alt=""><div><b>Level 1</b>Explorer</div></div>
          <div class="mBar" style="margin-top:12px"><i style="width:2%"></i></div><small style="float:right;color:var(--dim);margin-top:4px">0 / 300 XP</small>
          <h4>Next Unlocks</h4>${[["zap", "AI Automations"], ["bars", "Advanced Analytics"], ["cube", "More Integrations"]].map(([i, t]) => `<div class="un">${ic(i)}${t}</div>`).join("")}</div>
          <div class="onbIsland">🏝️</div></div>` + foot(true, true, "Enter Monosapiens");
    const d = host();
    d.innerHTML = `<div class="onbCard">${top}${body}</div>`;
    d.classList.add("on"); fit();
    d.querySelector("[data-skip]").onclick = () => finish(true);
    const back = d.querySelector("[data-back]"); if (back) back.onclick = () => { st.step = st.step === 5 ? 4 : st.step - 1; render(); };
    d.querySelector("[data-next]").onclick = () => (st.step === 5 ? finish(false) : (st.step++, render()));
    d.querySelectorAll("[data-area]").forEach(a => (a.onclick = () => { st.areas.has(a.dataset.area) ? st.areas.delete(a.dataset.area) : st.areas.add(a.dataset.area); render(); }));
    d.querySelectorAll("[data-goal]").forEach(g => (g.onclick = () => { const k = +g.dataset.goal; st.goals.has(k) ? st.goals.delete(k) : st.goals.add(k); render(); }));
    const cu = d.querySelector("[data-custom]"); if (cu) cu.oninput = () => (st.custom = cu.value);
    d.querySelectorAll("[data-go]").forEach(n => (n.onclick = () => n.classList.toggle("on")));
  }

  async function finish(skipped) {
    host().classList.remove("on");
    const prof = await MS.api("GET", "/api/vault/doc/profile");
    const meta = { onboarded: today() };
    if (!skipped) meta.focus = [...st.areas].join(", ");
    if (prof.ok) await MS.api("PUT", "/api/vault/doc/profile", { meta, body: prof.data.body, version: prof.data.version });
    if (!skipped) {
      const goals = [...st.goals].map(k => GOALS[k][0]).concat(st.custom.trim() ? [st.custom.trim()] : []);
      const se = await MS.api("GET", "/api/vault/doc/current-season");
      if (se.ok && goals.length) {
        const body = (se.data.body || "# Current season\n").replace(/\s*$/, "\n") + "\n## Goals (next 30 / 90 days)\n" + goals.map(g => `- [ ] ${g}`).join("\n") + "\n";
        await MS.api("PUT", "/api/vault/doc/current-season", { body, version: se.data.version });
      }
      MS.toast("You're set. Monosapiens knows your focus areas and goals.");
    }
  }

  MS.onboarding = () => { st.step = 0; render(); };
  let autoShown = false;
  addEventListener("resize", fit);
  // first run: no onboarded date in the profile yet
  setTimeout(async () => {
    const r = await MS.api("GET", "/api/vault/doc/profile");
    if (r.ok && !autoShown && !(r.data.meta || {}).onboarded && !document.getElementById("onb")?.classList.contains("on")
        && !document.getElementById("pinGate")?.offsetParent) { autoShown = true; MS.onboarding(); }
  }, 2500);

  /* ============================== level-up ============================== */
  const PICON = { "01": "compass", "02": "eye", "03": "heart", "04": "clock", "05": "users", "06": "bookopen", "07": "briefcase",
                  "08": "award", "09": "trend", "10": "stack", "11": "leaf", "12": "tree" };
  const NAMES = ["Explorer", "Builder", "Achiever", "Strategist", "Master"];

  function showLevelUp(p) {
    let d = document.getElementById("lvl");
    if (!d) { d = document.createElement("div"); d.id = "lvl"; document.body.appendChild(d); }
    const L = (typeof LIFE !== "undefined" && LIFE) || {}, pid = p.overall ? null : String(p.id).slice(0, 2);
    const evs = (L.activity || []).filter(e => p.overall || (e.pillars || []).includes(p.id)).slice(0, 4);
    const title = p.overall ? "All 12 pillars" : p.title, lv = p.level;
    d.innerHTML = `<div class="lvlStage"><div class="glowArc"></div>
      <div class="lvlHead"><small>${ic("star")} ${p.overall ? "Level Up!" : "Skill Level Up!"}</small><b>Level ${lv}</b><em>${esc(title)}</em></div>
      <div class="lvlBadge">${ic(p.overall ? "star" : PICON[pid] || "star")}</div>
      <img class="lvlAvatar" src="${AVATAR}" alt="">
      <div class="lvlRibbon">✓ Accomplishment <b>Unlocked</b></div>
      <div class="mCard lvlProg"><div class="mHead"><h3>Level Progress</h3></div>
        <div class="arrow"><span>Lv.${lv - 1}</span><span>→</span><span>Lv.${lv}</span></div><div class="mBar"><i style="width:100%"></i></div>
        ${evs.length ? evs.map(e => `<div class="ck"><i>✓</i>${esc(e.note || e.kind)}</div>`).join("") : `<div class="ck"><i>✓</i>Kept showing up</div>`}</div>
      <div class="lvlRewards"><h4>${ic("gift")} New Rewards</h4><div class="three">
        <div>${ic("zap")}<b>Level ${lv}</b><small>${p.overall ? "Overall" : esc(title)}</small></div>
        <div>${ic("cube")}<b>Unlocked</b><small>${lv >= 3 ? "Advanced coaching" : "Deeper suggestions"}</small></div>
        <div>${ic("award")}<b>New Badge</b><small>${NAMES[Math.min(lv - 1, NAMES.length - 1)]}</small></div></div></div>
      <div class="lvlNext">🔒 <b>Next: Level ${lv + 1}</b><small>${NAMES[Math.min(lv, NAMES.length - 1)]}</small></div>
      <button class="onbBtn lvlCont">Continue →</button></div>`;
    const stage = d.querySelector(".lvlStage");
    stage.style.transform = `scale(${Math.min(innerWidth / 1400, innerHeight / 960, 0.9)})`;
    d.classList.add("on");
    d.querySelector(".lvlCont").onclick = () => d.classList.remove("on");
    d.onclick = e => { if (e.target === d) d.classList.remove("on"); };
  }
  MS.showLevelUp = showLevelUp;

  /* ============================== achievements + new connections ============================== */
  MS.questContext = async () => {
    const [pr, pj, nt, jr] = await Promise.all([MS.api("GET", "/api/vault/doc/profile"), MS.api("GET", "/api/vault/projects"),
                                              MS.api("GET", "/api/vault/notes"), MS.api("GET", "/api/vault/journal")]);
    const L = (typeof LIFE !== "undefined" && LIFE) || {}, weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const meta = pr.ok ? pr.data.meta || {} : {};
    return { onboarded: meta.onboarded, seen: String(meta.achievements || "").split(",").map(x => x.trim()).filter(Boolean),
             streak: (L.streak || {}).days || 0, projects: pj.ok ? pj.data.projects.length : 0,
             notesWeek: nt.ok ? nt.data.notes.filter(n => (n.updated || "") >= weekAgo).length : 0, journal: jr.ok ? jr.data.days.length : 0,
             profile: pr.ok ? pr.data : null };
  };

  function moment(id, html) {
    let d = document.getElementById(id);
    if (!d) { d = document.createElement("div"); d.id = id; d.className = "mMoment"; document.body.appendChild(d); }
    d.innerHTML = `<div class="mmStage">${html}</div>`;
    d.querySelector(".mmStage").style.transform = `scale(${Math.min(innerWidth / 1400, innerHeight / 900, 0.9)})`;
    d.classList.add("on");
    d.onclick = e => { if (e.target === d || e.target.closest("[data-close]")) d.classList.remove("on"); };
    return d;
  }

  MS.showAchievement = (a, all) => moment("achv", `<div class="achHead">🏆<div><h2>Achievement Unlocked!</h2><p>A milestone in your journey</p></div></div>
      <div class="achMain"><div class="achBadge"><span>${ic(a.icon)}</span></div><div class="mCard achText"><h3>${esc(a.name)}</h3><p>${esc(a.sub)}</p><span class="mTag" style="background:rgba(255,195,107,.2);color:#ffd9a0">Unlocked</span></div></div>
      <div class="mCard achAll"><div class="mHead"><h3>Your Achievements</h3><span class="va" data-close data-goq>View All →</span></div>
        <div class="qsAchRow">${all.map(x => `<div class="qsA${x.got ? " got" : ""}${x.id === a.id ? " now" : ""}"><span class="hex">${ic(x.icon)}</span><b>${esc(x.name)}</b><small>${esc(x.sub)}</small></div>`).join("")}</div></div>
      <div style="text-align:center;margin-top:18px"><button class="onbBtn" data-close>Continue →</button></div>`)
    .querySelector("[data-goq]").addEventListener("click", () => MS.go("/lifeos/quests"));

  MS.showConnection = (person, others) => moment("conn", `<div class="cnBanner">✨ New Connection Discovered!</div>
      <div class="cnNet"><div class="cnNode you"><img src="${AVATAR}" alt=""><b>You</b></div><div class="cnLine"></div>
        <div class="cnNode them"><span class="pgAv">${esc(MS.initials(person.name))}</span><b>${esc(person.name)}</b><small>${esc(person.circle || "")}</small></div></div>
      <h2 class="cnTitle">You ↔ ${esc(person.name)}</h2><p class="cnSub">${esc(person.name)} has been added to your network${others ? `, joining ${others} other${others === 1 ? "" : "s"}` : ""}.</p>
      <div style="text-align:center"><button class="onbBtn" data-close data-gop>Explore Connection →</button></div>`)
    .querySelector("[data-gop]").addEventListener("click", () => MS.go("/people"));

  async function checkMoments() {
    if (document.querySelector(".mMoment.on, #onb.on, #lvl.on, #pgDrawer")) return;
    // new connection: a person card that wasn't there last time (first run only records)
    const pr = await MS.api("GET", "/api/vault/people");
    if (pr.ok) {
      const ids = pr.data.people.map(p => p.id), known = JSON.parse(localStorage.getItem("ms.people") || "null");
      localStorage.setItem("ms.people", JSON.stringify(ids));
      const fresh = known ? pr.data.people.filter(p => !known.includes(p.id)) : [];
      if (fresh.length) return MS.showConnection(fresh[fresh.length - 1], ids.length - 1);
    }
    // achievement: earned but not yet celebrated (remembered in the profile)
    const ctx = await MS.questContext(), all = MS.achievements ? MS.achievements(ctx) : [];
    const fresh = all.find(a => a.got && !ctx.seen.includes(a.id));
    if (fresh && ctx.profile) {
      const seen = [...ctx.seen, fresh.id].join(", ");
      const r = await MS.api("PUT", "/api/vault/doc/profile", { meta: { achievements: seen }, body: ctx.profile.body, version: ctx.profile.version });
      if (r.ok) MS.showAchievement(fresh, all);
    }
  }
  setInterval(checkMoments, 30000);
  setTimeout(checkMoments, 12000);
  const orig = window.levelUp;
  if (typeof orig === "function") window.levelUp = p => { try { orig(p); } catch (e) {} setTimeout(() => showLevelUp(p), 900); };
})();
