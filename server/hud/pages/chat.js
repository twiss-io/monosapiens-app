/* Chat page, laid out as docs/design-refs/chat-espe.png: conversation list · thread · "Context for This Chat".
   Main (HUD + voice + Telegram) is pinned; other chats are separate conversations in the same profile.
   The shared chat bar at the bottom sends into whichever chat is open. */
(function () {
  const esc = MS.esc, ic = n => MS.icon(n);
  const VIA = { telegram: "📱 Telegram", hud: "🖥 HUD", voice: "🎙 Voice" };
  const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\n/g, "<br>");
  const AV = "assets/avatar.jpg";
  const when = ts => { if (!ts) return ""; const d = new Date(ts * 1000), days = Math.round((Date.now() - d) / 864e5);
    return days < 1 ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : days < 2 ? "Yesterday" : d.toLocaleDateString([], { day: "numeric", month: "short" }); };
  const ICONS = ["bars", "heart", "cube", "users", "book", "target", "compass", "zap"];
  const iconFor = s => ICONS[[...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % ICONS.length];

  MS.route("chat", {
    mount(el, params) {
      let list = { main: { id: "main", title: "Main" }, chats: [] }, openId = params[0] || "main", msgs = [], q = "", filter = "all", sending = false, asks = [];
      let people = [], projects = [], notes = [];
      el.className = "pgCanvas";
      el.innerHTML = `<div class="chGrid">
        <section class="mCard chList"><div class="mHead">${ic("star")}<h3>Chat</h3><span class="va" data-new title="New chat">${ic("plus")}</span></div>
          <input class="ckSearch" placeholder="Search conversations…" autocomplete="off">
          <div class="chFilters">${[["all", "All"], ["pinned", "Pinned"], ["chats", "Chats"]].map(([k, l]) => `<button class="mPill${k === "all" ? " on" : ""}" data-f="${k}">${l}</button>`).join("")}</div>
          <div class="chItems"></div></section>
        <section class="mCard chThread"><div class="chTop"><span class="chTopIc">${ic("bars")}</span><h2 class="chTitle">Main</h2>
            <span class="va" data-more title="Rename or delete">•••</span></div>
          <div class="chCrumbs"></div><div class="chMsgs"></div><div class="chSugg"></div></section>
        <aside class="chSide">
          <div class="mCard"><div class="mHead">${ic("layers")}<h3>Context for This Chat</h3></div><div class="chCtx"></div></div>
          <div class="mCard"><div class="mHead">${ic("sun")}<h3>Memory &amp; Knowledge</h3></div><div class="chMem"></div></div>
          <div class="mCard"><div class="mHead">${ic("zap")}<h3>Suggested Actions</h3></div><div class="mList chActs"></div></div>
          <div class="mCard"><div class="mHead">${ic("users")}<h3>Collaborate with Agents</h3></div><div class="chAgents"></div></div>
        </aside></div>`;
      const $q = s => el.querySelector(s);

      async function loadAll() {
        const [l, p, pr, n] = await Promise.all([MS.api("GET", "/api/chats"), MS.api("GET", "/api/vault/people"), MS.api("GET", "/api/vault/projects"), MS.api("GET", "/api/vault/notes")]);
        if (l.ok) list = l.data;
        people = p.ok ? p.data.people : []; projects = pr.ok ? pr.data.projects : []; notes = n.ok ? n.data.notes : [];
        drawList();
      }
      function item(c, pinned) {
        return `<div class="chItem${c.id === openId ? " on" : ""}" data-id="${esc(c.id)}"><span class="chIc">${ic(pinned ? "star" : iconFor(c.title))}</span>
          <div class="grow"><b>${esc(c.title)}</b><small>${pinned ? "HUD · voice · Telegram" : `${c.messages || 0} messages`}</small></div>
          <small>${pinned ? "📌" : esc(when(c.updated))}</small></div>`;
      }
      function drawList() {
        const chats = list.chats.filter(c => !q || c.title.toLowerCase().includes(q));
        $q(".chItems").innerHTML = (filter !== "chats" ? `<div class="chGroup">Pinned (1)</div>${item(list.main, true)}` : "")
          + (filter !== "pinned" ? `<div class="chGroup">Recent (${chats.length})</div>${chats.map(c => item(c, false)).join("") || `<p class="mEmpty">${q ? "No chats match." : "Start a chat for a topic: a trip, a plan, a decision."}</p>`}` : "");
        $q(".chItems").querySelectorAll(".chItem").forEach(it => (it.onclick = () => open(it.dataset.id)));
        const cur = openId === "main" ? list.main : list.chats.find(c => c.id === openId);
        $q(".chTitle").textContent = cur ? cur.title : "Chat";
        $q(".chTopIc").innerHTML = ic(openId === "main" ? "star" : iconFor(cur ? cur.title : ""));
        $q(".chCrumbs").innerHTML = openId === "main" ? ["HUD", "Voice", "Telegram"].map(t => `<span class="mTag">${t}</span>`).join("") : `<span class="mTag">Separate chat</span><span class="mTag">Shares memory</span>`;
      }
      async function loadMsgs(quiet) {
        const r = await MS.api("GET", `/api/chats/${encodeURIComponent(openId)}/messages`);
        if (!r.ok) { if (r.status === 404) return open("main"); return; }
        const sig = r.data.messages.length + ":" + (r.data.messages.at(-1)?.content || "").length;
        if (quiet && sig === msgs.sig) return;
        msgs = r.data.messages; msgs.sig = sig; drawMsgs(); drawSide();
      }
      function drawMsgs(pending) {
        const box = $q(".chMsgs"), atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        const rows = msgs.filter(m => m.content);
        const lastAi = rows.map(m => m.role).lastIndexOf("assistant");
        box.innerHTML = (rows.length ? rows.map((m, k) => {
          const t = m.ts ? new Date(m.ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
          return m.role === "user"
            ? `<div class="chMe"><div class="bub">${md(m.content)}<small>${m.via ? esc(VIA[m.via] || m.via) + " · " : ""}${t} ✓✓</small></div></div>`
            : `<div class="chAi"><img src="${AV}" alt=""><div><div class="who"><b>Monosapiens</b><span class="mTag">AI Chief of Staff</span></div><div class="bub">${(o => md(o.text) + MS.optHint(o.hint) + MS.optChips(o.options))(MS.aiParts(m.content, k === lastAi && !pending))}</div></div></div>`;
        }).join("") : `<div class="mEmpty" style="text-align:center;padding:60px">${openId === "main" ? "Say hello. This is the same conversation as voice and Telegram." : "Ask anything. Monosapiens knows what you've told it elsewhere."}</div>`)
          + (pending ? `<div class="chMe"><div class="bub">${md(pending)}<small>now</small></div></div><div class="chAi"><img src="${AV}" alt=""><div><div class="bub"><i>thinking…</i></div></div></div>` : "")
          + asks.map(a => `<div class="chAi chAsk"><img src="${AV}" alt=""><div><div class="who"><b>Monosapiens</b><span class="mTag">Needs your OK</span></div>
              <div class="bub"><div class="chAskTxt">${esc(a.text)}</div>${a.detail ? `<details class="chAskMore"><summary>Show what it will run</summary><pre>${esc(a.detail)}</pre></details>` : ""}<div class="chAskBtns"><button class="mPill" data-deny="${esc(a.id)}">Reject</button>
              <button class="mPill gold" data-allow="${esc(a.id)}">Approve</button></div></div></div></div>`).join("");
        box.querySelectorAll("[data-allow],[data-deny]").forEach(b => (b.onclick = () => answer(b.dataset.allow || b.dataset.deny, b.dataset.allow ? "allow" : "deny")));
        if (atBottom || pending || !box.dataset.seen) box.scrollTop = box.scrollHeight;
        box.dataset.seen = "1";
      }
      // Hermes can stop mid-reply to ask before a risky step. The reply request stays open meanwhile, so ask the
      // server for waiting approvals and show them in the thread; the answer lets the same reply carry on.
      let pendingText = "";
      async function pollAsks() {
        const r = await MS.api("GET", "/api/chat/approvals");
        const next = (r.ok && r.data && r.data.approvals) || [];
        if (next.map(a => a.id).join() !== asks.map(a => a.id).join()) { asks = next; drawMsgs(pendingText); }
      }
      async function answer(id, decision) {
        asks = asks.filter(a => a.id !== id); drawMsgs(pendingText);
        const r = await MS.api("POST", `/api/chat/approvals/${encodeURIComponent(id)}`, { decision });
        MS.toast(r.ok ? (decision === "allow" ? "Approved. Monosapiens is carrying on." : "Rejected. Monosapiens won't run it.") : (r.message || "That didn't go through."), !r.ok);
      }
      function drawSide() {
        const text = msgs.map(m => m.content).join(" ").toLowerCase();
        const hitsP = people.filter(p => p.name && text.includes(p.name.toLowerCase().split(" ")[0])).slice(0, 3);
        const hitsJ = projects.filter(p => text.includes(p.name.toLowerCase())).slice(0, 3);
        $q(".chCtx").innerHTML = hitsP.length + hitsJ.length
          ? [...hitsJ.map(p => `<div class="mRow" data-go="/projects">${ic("clipboard")}<span class="grow">${esc(p.name)}</span><span class="mTag">Project</span></div>`),
             ...hitsP.map(p => `<div class="mRow" data-go="/people">${ic("user")}<span class="grow">${esc(p.name)}</span><span class="mTag">Person</span></div>`)].join("")
          : `<p class="mEmpty">People and projects you mention here show up as context.</p>`;
        const hitsN = notes.filter(n => n.title && text.includes(n.title.toLowerCase().slice(0, 12))).slice(0, 3);
        $q(".chMem").innerHTML = hitsN.length ? hitsN.map(n => `<div class="mRow" data-go="/knowledge">${ic("book")}<span class="grow">${esc(n.title)}</span></div>`).join("")
          : `<p class="mEmpty">Related notes from your vault appear here.</p>`;
        el.querySelectorAll("[data-go]").forEach(x => (x.onclick = () => MS.go(x.dataset.go)));
      }
      const ACTS = [["Turn this chat into tasks", "Create tasks from the action items in this conversation."], ["Add to a project", "Link this conversation's outcomes to the right project."],
                    ["Draft a follow-up", "Draft a short follow-up message based on this conversation."]];
      const SUGG = ["Summarise to 5 bullets", "List next actions", "What did we decide?", "Plan the next step"];
      const AGENTS = [["target", "Strategy"], ["cube", "Product"], ["tool", "Tech"], ["send", "Comms"]];
      $q(".chActs").innerHTML = ACTS.map(([t, p]) => `<div class="mRow" data-p="${esc(p)}">${ic("checksq")}<span class="grow">${t}</span><span class="chPlay">▶</span></div>`).join("");
      $q(".chAgents").innerHTML = `<div class="chAgentGrid">${AGENTS.map(([i, t]) => `<div class="chAgent" data-p="Act as my ${t.toLowerCase()} advisor for this: ">${ic(i)}<b>${t}</b><small>Agent</small></div>`).join("")}</div>`;
      $q(".chSugg").innerHTML = SUGG.map(s => `<button class="mPill" data-p="${esc(s)}">${ic("star")}${esc(s)}</button>`).join("");
      el.querySelectorAll("[data-p]").forEach(b => (b.onclick = () => MS.ask(b.dataset.p)));

      function open(id) {
        openId = id; msgs = []; $q(".chMsgs").dataset.seen = "";
        history.replaceState(null, "", `#/chat/${encodeURIComponent(id)}`);
        drawList(); loadMsgs(false);
      }
      async function send(text) {
        if (!text || sending) return;
        sending = true; pendingText = text; drawMsgs(text);
        const tick = setInterval(pollAsks, 1500);
        const r = openId === "main" ? await MS.api("POST", "/api/chat", { input: text })
                                    : await MS.api("POST", `/api/chats/${encodeURIComponent(openId)}/send`, { input: text });
        clearInterval(tick); asks = []; pendingText = "";
        sending = false;
        if (!r.ok) MS.toast(r.message || "Monosapiens didn't answer.", true);
        await loadMsgs(false); loadAll();
      }
      // the shared chat bar sends into the open chat while this page is showing
      const inp = document.getElementById("chatInput"), btn = document.getElementById("sendBtn");
      const prevClick = btn.onclick;
      const take = () => { const t = inp.value.trim(); inp.value = ""; send(t); };
      btn.onclick = take;
      const onKey = e => { if (e.key === "Enter") { e.preventDefault(); e.stopImmediatePropagation(); take(); } };
      inp.addEventListener("keydown", onKey, true);
      inp.placeholder = "Message Monosapiens… (e.g. \"Summarise this\", \"Plan next week\")";
      this._restore = () => { btn.onclick = prevClick; inp.removeEventListener("keydown", onKey, true); inp.placeholder = 'Tell Monosapiens anything... (e.g. "Lunch with Xavier went well, I paid S$324")'; };

      async function manage() {
        const id = openId, c = id === "main" ? list.main : list.chats.find(x => x.id === id);
        if (!c) return;
        await MS.drawer({
          title: "Chat settings", fields: [{ id: "title", label: "Name", value: c.title }], saveLabel: "Rename",
          onSave: async v => { const r = await MS.api("PATCH", `/api/chats/${encodeURIComponent(id)}`, { title: v.title }); if (!r.ok) { MS.toast(r.message, true); return false; } MS.toast("Renamed"); loadAll(); },
          onDelete: id === "main" ? null : async () => { const r = await MS.api("DELETE", `/api/chats/${encodeURIComponent(id)}`); if (!r.ok) { MS.toast(r.message, true); return false; } MS.toast("Chat deleted"); open("main"); loadAll(); },
          deleteConfirm: `Delete "${c.title}"? What Monosapiens learned stays in its memory.`,
          extra: id === "main" ? `<p class="mEmpty">Main can be renamed but not deleted: your voice and Telegram share it.</p>` : "",
        });
      }
      $q("[data-more]").onclick = manage;
      $q("[data-new]").onclick = async () => { const r = await MS.api("POST", "/api/chats", { title: "New chat" }); if (!r.ok) return MS.toast(r.message, true); await loadAll(); open(r.data.id); };
      $q(".ckSearch").oninput = e => { q = e.target.value.trim().toLowerCase(); drawList(); };
      el.querySelectorAll("[data-f]").forEach(b => (b.onclick = () => { filter = b.dataset.f; el.querySelectorAll("[data-f]").forEach(x => x.classList.toggle("on", x === b)); drawList(); }));

      loadAll().then(() => open(openId));
      MS.poll(() => { if (!sending) loadMsgs(true); }, 4000);
      MS.poll(loadAll, 20000);
    },
    unmount() { if (this._restore) this._restore(); },
  });
  window.openChatPage = () => MS.go("/chat");
})();
