/* Agent Guild (docs/design-refs/agent-guild.png): Monosapiens's skills shown as a team of agents.
   An agent = one Hermes skill. Level and XP come from how often Monosapiens has used it ("used N times"
   in Hermes), 10 XP per use, 30 XP per level. Active = switched on. Nothing here is made up. */
(function () {
  const esc = MS.esc, ic = n => MS.icon(n);
  const LOOK = [["calendar", "calendar", "#5b8cff"], ["capture", "clip", "#ffb347"], ["onboarding", "compass", "#43c6ac"], ["people", "users", "#ff7eb3"],
                ["pillar", "layers", "#b07cff"], ["rhythm", "wave", "#ffd166"], ["vault", "folder", "#7bdff2"], ["xp", "star", "#ffc857"],
                ["google", "mail", "#4ade80"], ["research", "search", "#c084fc"], ["finance", "card", "#facc15"], ["health", "heartpulse", "#34d399"]];
  const look = id => (LOOK.find(([k]) => id.toLowerCase().includes(k)) || [null, "zap", "#ffb347"]).slice(1);
  const title = s => s.name.replace(/^ms-/, "").replace(/[-_]/g, " ").replace(/\b\w/g, c => c.toUpperCase()).replace(/^Xp$/, "XP");
  const uses = s => +((s.note || "").match(/used (\d+)/) || [0, 0])[1];
  const stats = s => { const xp = uses(s) * 10; return { xp, level: Math.floor(xp / 30) + 1, into: xp % 30, need: 30 }; };
  const caps = s => s.description.split(/(?<=[.;])\s+/).map(x => x.replace(/[.;:]$/, "").trim()).filter(x => x.length > 3).slice(0, 5);

  MS.route("guild", {
    mount(el) {
      let agents = [], schedules = [], sel = null, tab = "guild";
      el.className = "pgCanvas";
      el.innerHTML = `<div class="pgTitleRow gdTop"><span class="shIc">${ic("users")}</span><div><h1>AI Agent Guild</h1><p>Your specialist AI team. Each agent is a skill Monosapiens uses for you.</p></div>
        <div class="mCard gdStats"></div><div class="ppTop"><button class="onbBtn" data-disc>${ic("plus")} Discover Agents</button></div></div>
        <div class="gdTabs"></div><div class="gdGrid"><div class="gdCards"></div><aside class="mCard gdDet"></aside></div><div class="mCard gdStrip"></div>`;
      const $ = s => el.querySelector(s);
      $("[data-disc]").onclick = () => MS.go("/plugins/hub");

      async function load() {
        const r = await MS.api("GET", "/api/plugins");
        if (!r.ok) { $(".gdCards").innerHTML = MS.empty({ title: "Couldn't reach Hermes", text: r.message }); return; }
        agents = [...r.data.skills].sort((a, b) => (b.group === "monosapiens") - (a.group === "monosapiens") || uses(b) - uses(a));
        schedules = r.data.schedules || [];
        if (sel == null || !agents.find(a => a.id === sel)) sel = agents[0] && agents[0].id;
        draw();
      }

      function card(a) {
        const [icon, col] = look(a.id), s = stats(a);
        return `<div class="mCard gdCard${a.id === sel ? " sel" : ""}${a.enabled ? "" : " off"}" data-id="${esc(a.id)}" style="--ac:${col}">
          <span class="gdState">${a.enabled ? "● Active" : "Paused"}</span><div class="gdPort"><div class="gdOrb">${ic(icon)}</div></div>
          <div class="gdName">${ic(icon)}<b>${esc(title(a))}</b><span class="gdLv">Lv. ${s.level}</span></div>
          <p>${esc(caps(a)[0] || a.description)}</p>
          <div class="gdTags"><span class="mTag">${esc(a.group)}</span>${uses(a) ? `<span class="mTag">used ${uses(a)}×</span>` : `<span class="mTag">new</span>`}</div>
          <small>${s.into} / ${s.need} XP</small><div class="mBar"><i style="width:${Math.round(s.into / s.need * 100)}%"></i></div></div>`;
      }

      function detail() {
        const a = agents.find(x => x.id === sel); if (!a) return `<p class="mEmpty">Pick an agent.</p>`;
        const [icon, col] = look(a.id), s = stats(a);
        return `<div class="gdDHead" style="--ac:${col}"><div class="gdOrb big">${ic(icon)}</div><div><h2>${esc(title(a))}</h2>
            <div><span class="gdLv">Lv. ${s.level}</span> <span class="mTag gold">${a.group === "monosapiens" ? "Core Agent" : esc(a.group)}</span></div></div></div>
          <p class="gdDesc">${esc(a.description)}</p><div class="gdXp"><small>${s.into} / ${s.need} XP</small><div class="mBar"><i style="width:${Math.round(s.into / s.need * 100)}%"></i></div></div>
          <div class="mCard gdBox"><div class="mHead">${ic("star")}<h3>Core Capabilities</h3></div>${caps(a).map(c => `<div class="gdCap"><span class="crChk on">✓</span>${esc(c)}</div>`).join("")}</div>
          <div class="mCard gdBox"><div class="mHead">${ic("target")}<h3>Next Level (Lv. ${s.level + 1})</h3><small style="margin-left:auto">${s.need - s.into} XP to go</small></div>
            <p class="mEmpty">Every time Monosapiens uses this agent it earns 10 XP. ${Math.ceil((s.need - s.into) / 10)} more ${Math.ceil((s.need - s.into) / 10) === 1 ? "use" : "uses"} to level up.</p></div>
          <button class="onbBtn gdAssign" data-assign>▷ Assign Task</button>
          <button class="mPill" data-toggle>${a.enabled ? "Pause this agent" : "Activate this agent"}</button>`;
      }

      function draw() {
        const on = agents.filter(a => a.enabled), near = agents.filter(a => stats(a).into >= 20).length;
        $(".gdStats").innerHTML = [["users", agents.length, "Agents"], ["refresh", on.length, "Active"], ["trend", near, "Near level-up"], ["dot", agents.length - on.length, "Paused"]]
          .map(([i, n, l]) => `<div>${ic(i)}<b>${n}</b><small>${l}</small></div>`).join("");
        $(".gdTabs").innerHTML = [["guild", `My Guild (${agents.length})`], ["discover", "Discover"], ["logs", "Logs"]].map(([k, l]) => `<button class="mPill${tab === k ? " on" : ""}" data-t="${k}">${l}</button>`).join("");
        $(".gdTabs").querySelectorAll("[data-t]").forEach(b => (b.onclick = () => { if (b.dataset.t === "discover") return MS.go("/plugins/hub"); tab = b.dataset.t; draw(); }));
        $(".gdCards").innerHTML = tab === "logs"
          ? `<div class="mCard" style="grid-column:1/-1"><div class="mHead">${ic("clock")}<h3>Scheduled work</h3></div><p class="mEmpty">Jobs your agents run on their own.</p><div class="mList">${schedules.map(j => `<div class="mRow" data-go="/automations"><span class="dot${j.enabled ? " on" : ""}"></span><span class="grow">${esc(j.name)}</span><small>${esc(j.note || "")}</small></div>`).join("") || `<p class="mEmpty">No scheduled jobs.</p>`}</div></div>`
          : agents.map(card).join("") || MS.empty({ icon: "users", title: "No agents yet", text: "Install skills from the catalogue and they join your guild." });
        $(".gdDet").innerHTML = detail();
        $(".gdStrip").innerHTML = `<b class="gdStripH">${ic("wave")} Active Agents (${on.length})</b>${on.slice(0, 4).map(a => `<div class="gdMini" data-id="${esc(a.id)}" style="--ac:${look(a.id)[1]}"><span class="gdOrb sm">${ic(look(a.id)[0])}</span><span><b>${esc(title(a))}</b><small>● Ready</small></span></div>`).join("")}
          ${on.length > 4 ? `<span class="mPill">+${on.length - 4} more</span>` : ""}<span class="va" data-go="/plugins/skills">View All →</span>`;
        el.querySelectorAll("[data-id]").forEach(x => (x.onclick = () => { sel = x.dataset.id; tab = "guild"; draw(); }));
        el.querySelectorAll("[data-go]").forEach(x => (x.onclick = () => MS.go(x.dataset.go)));
        const a = agents.find(x => x.id === sel);
        const as = $("[data-assign]"); if (as) as.onclick = () => MS.ask(`Use your ${title(a)} skill (${a.name}) to: `);
        const tg = $("[data-toggle]"); if (tg) tg.onclick = async () => {
          tg.disabled = true; tg.textContent = "Asking Hermes…";
          const r = await MS.api("POST", "/api/plugins/toggle", { kind: "skill", id: a.id, enabled: !a.enabled });
          MS.toast(r.ok ? (a.enabled ? `${title(a)} paused` : `${title(a)} is active`) : r.message, !r.ok); load();
        };
      }
      $(".gdCards").innerHTML = `<p class="mEmpty">Gathering your guild…</p>`;
      load();
    },
  });
})();
