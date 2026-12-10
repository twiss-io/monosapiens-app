/* Onboarding (6 steps) and the level-up moment, as in docs/design-refs/onboarding.png and home-levelup.png.
   Onboarding writes what it learns into the vault (profile focus, season goals); level-up reads the pillar and
   the recent activity that earned it. */
(function () {
  const esc = MS.esc, ic = n => MS.icon(n);
  const AVATAR = "assets/avatar.jpg";
  const today = () => new Date().toISOString().slice(0, 10);

  /* ============================== onboarding ============================== */
  // First open: welcome → what to call you → where to start (the 12 pillars, nothing pre-picked) → "Let's get to
  // know you", which hands over to the agent in chat: one question at a time, answers filed into the pillars
  // (skill ms-onboarding). Only what the person enters is saved. Home keeps a "continue" nudge until it's done.
  const PILLARS = [["01", "Faith", "compass"], ["02", "Identity", "eye"], ["03", "Health", "heart"], ["04", "Time", "clock"],
                   ["05", "People", "users"], ["06", "Learning", "bookopen"], ["07", "Career", "briefcase"], ["08", "Brand", "award"],
                   ["09", "Work", "trend"], ["10", "Finance", "stack"], ["11", "Lifestyle", "leaf"], ["12", "Legacy", "tree"]];
  const STEPS = 3;
  let st = { step: 0, name: "", picked: new Set() };

  function host() {
    let d = document.getElementById("onb");
    if (!d) { d = document.createElement("div"); d.id = "onb"; document.body.appendChild(d); }
    return d;
  }
  function fit() {   // the card is designed at 1000x620; scale to the window like the HUD grid
    const c = document.querySelector("#onb .onbCard"); if (!c) return;
    c.style.transform = `scale(${Math.min(innerWidth / 1700, innerHeight / 1050, 0.85)})`;   // a modest card, never edge to edge
  }
  function dots(n) { return `<div class="onbDots">${[0, 1, 2, 3].map(i => `<i class="${i === n ? "on" : ""}"></i>`).join("")}</div>`; }
  function foot(back, label) {
    return `<div class="onbFoot">${back ? `<button class="onbBack" data-back>← Back</button>` : "<span></span>"}${dots(st.step)}
      <button class="onbBtn" data-next>${esc(label || "Next")} →</button></div>`;
  }
  const title = id => { const p = (typeof LIFE !== "undefined" && LIFE && LIFE.pillars || []).find(x => x.id === id); return p ? p.title : PILLARS.find(x => x[0] === id)[1]; };

  function render() {
    const s = st.step, top = `<div class="onbTop"><span>${s ? `Step ${s} of ${STEPS}` : ""}</span><span data-skip>Skip</span></div>`;
    let body = "";
    if (s === 0) body = `<div class="onbWelcome"><h1>Welcome to <b>Monosapiens<span style="color:var(--gold1)">✦</span></b></h1>
        <div class="onbTag">Your AI chief of staff, for your whole life</div>
        <p>Tell me about your life, by voice or typing. I file what matters into your 12 pillars, connect the dots, and help you keep them in balance.</p></div>
        <img class="onbAvatarBig" src="${AVATAR}" alt="">` + foot(false, "Get started");
    if (s === 1) body = `<h2>What should I call you?</h2><div class="sub">A first name or a nickname.</div>
        <div style="display:flex;justify-content:center;margin-top:40px"><input class="onbName" data-name value="${esc(st.name)}" placeholder="Your name"
          style="font:500 22px Inter;padding:14px 20px;width:360px;border-radius:14px;border:1px solid rgba(255,214,160,.35);background:rgba(0,0,0,.25);color:var(--txt);text-align:center"></div>
        <img class="onbSide" src="${AVATAR}" alt="">` + foot(true);
    if (s === 2) body = `<h2>Where do you want to start?</h2><div class="sub">Pick the parts of your life we'll talk about first, or none and I'll suggest. You can cover the rest any time.</div>
        <div class="onbGrid">${PILLARS.map(([id, n, i]) => `<div class="onbArea${st.picked.has(id) ? " on" : ""}" data-pillar="${id}">${ic(i)}${n}</div>`).join("")}</div>` + foot(true);
    if (s === 3) body = `<h2>Let's get to know you</h2><div class="sub">I'll ask one question at a time, in chat. Answer by typing or with the mic, as short as you like.
          Every answer goes straight into your pillars, and you can stop whenever you want; I'll pick up where we left off.</div>
        <div class="onbPilot"><img src="${AVATAR}" alt="">${[["Who you are", "eye", 15, 14], ["What you're aiming for", "compass", 72, 14],
          ["This season of life", "calendar", 9, 47], ["The people who matter", "users", 78, 47], ["Your health and time", "heart", 13, 80], ["Work and money", "stack", 75, 80]]
          .map(([t, i, x, y]) => `<div class="onbBubble" style="left:${x}%;top:${y}%">${ic(i)}${esc(t)}</div>`).join("")}</div>
        <div class="onbFoot"><button class="onbBack" data-back>← Back</button>${dots(3)}
          <span style="display:flex;gap:10px"><button class="onbBack" data-later>Later</button><button class="onbBtn" data-start>Start now →</button></span></div>`;
    const d = host();
    d.innerHTML = `<div class="onbCard">${top}${body}</div>`;
    d.classList.add("on"); fit();
    d.querySelector("[data-skip]").onclick = () => finish(false);
    const back = d.querySelector("[data-back]"); if (back) back.onclick = () => { st.step--; render(); };
    const next = d.querySelector("[data-next]"); if (next) next.onclick = () => { st.step++; render(); };
    const nm = d.querySelector("[data-name]"); if (nm) { nm.oninput = () => (st.name = nm.value); nm.focus();
      nm.onkeydown = e => { if (e.key === "Enter") { st.step++; render(); } }; }
    d.querySelectorAll("[data-pillar]").forEach(a => (a.onclick = () => { const id = a.dataset.pillar; st.picked.has(id) ? st.picked.delete(id) : st.picked.add(id); render(); }));
    const later = d.querySelector("[data-later]"); if (later) later.onclick = () => finish(false);
    const startB = d.querySelector("[data-start]"); if (startB) startB.onclick = () => finish(true);
  }

  async function finish(start) {
    host().classList.remove("on");
    const prof = await MS.api("GET", "/api/vault/doc/profile");
    const meta = { onboarded: today() };                      // only what the person actually entered
    const nm = st.name.trim();                                    // "johannsen" → "Johannsen"; "de Vries" stays as typed
    if (nm) meta.alias = nm === nm.toLowerCase() ? nm.replace(/(^|[\s-])\S/g, c => c.toUpperCase()) : nm;
    if (st.picked.size) meta.focus = [...st.picked].sort().map(title).join(", ");
    if (prof.ok) await MS.api("PUT", "/api/vault/doc/profile", { meta, body: prof.data.body, version: prof.data.version });
    if (start) MS.startGettingToKnow([...st.picked].sort().map(title));
    else MS.toast("Whenever you're ready: the card on Home picks up getting to know you.");
  }

  /** Hand over to the agent: it leads the conversation with ms-onboarding. Used by the welcome and Home's nudge. */
  MS.startGettingToKnow = (pillars) => {
    const where = pillars && pillars.length ? `Start with ${pillars.join(", ")}.` : "Start wherever you think matters most.";
    const text = `Let's get to know each other: lead my onboarding. ${where} One question at a time; I'll answer and you file it.`;
    if (location.hash && location.hash !== "#/" && location.hash !== "#") MS.go("/");
    setTimeout(() => { if (typeof sendChat === "function") sendChat(text); else MS.ask(text); }, 400);
  };

  MS.onboarding = () => { st = { step: 0, name: "", picked: new Set() }; render(); };
  let autoShown = false;
  addEventListener("resize", fit);
  // first open: no onboarded date in the profile yet (and the HUD code already entered)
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
