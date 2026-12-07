/* Chat page: a conversation list on the left (Main pinned, then your other chats), the open
   conversation on the right. Main is the one shared by the HUD, voice and Telegram; other chats are
   separate conversations in the same profile, so they share Monosapiens's memory. */
(function () {
  const esc = MS.esc;
  const VIA = { telegram: "📱 Telegram", hud: "🖥 HUD", voice: "🎙 Voice" };

  // small, safe markdown: escape first, then bold / code / line breaks
  const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\n/g, "<br>");

  MS.route("chat", {
    mount(el, params) {
      let list = { main: { id: "main", title: "Main" }, chats: [] }, openId = params[0] || "main", msgs = [], q = "", sending = false;
      document.body.classList.add("chatting");
      el.innerHTML = `<div class="ckWrap">
        <aside class="ckSide">
          <button class="btn gold ckNew">${MS.icon("plus")}New chat</button>
          <input class="ckSearch" placeholder="Search chats…" autocomplete="off">
          <div class="ckList"></div>
        </aside>
        <section class="ckMain">
          <div class="ckHead"><h2 class="ckTitle">Main</h2><small class="ckSub"></small></div>
          <div class="ckThread"></div>
          <div class="ckComposer"><textarea rows="1" placeholder="Message Monosapiens…"></textarea>
            <button class="btn gold ckSend" title="Send">${MS.icon("send")}</button></div>
        </section></div>`;
      const $q = s => el.querySelector(s);

      async function loadList() {
        const r = await MS.api("GET", "/api/chats");
        if (r.ok) list = r.data;
        else if (r.status === 503) $q(".ckList").innerHTML = `<div class="ckNote">${esc(r.message)}</div>`;
        drawList();
      }

      function item(c, pinned) {
        return `<div class="ckItem${c.id === openId ? " on" : ""}" data-id="${esc(c.id)}">
          <span class="ckName">${pinned ? "★ " : ""}${esc(c.title)}</span>
          <button class="ckMore" data-more="${esc(c.id)}" title="Rename or delete">•••</button></div>`;
      }

      function drawList() {
        const chats = list.chats.filter(c => !q || c.title.toLowerCase().includes(q));
        $q(".ckList").innerHTML = `<div class="ckGroup">Pinned</div>${item(list.main, true)}
          <div class="ckGroup">Chats</div>${chats.length ? chats.map(c => item(c, false)).join("") : `<div class="ckNote">${q ? "No chats match." : "No other chats yet. Start one for a topic: a trip, a plan, a decision."}</div>`}`;
        $q(".ckList").querySelectorAll(".ckItem").forEach(it => (it.onclick = e => { if (!e.target.closest(".ckMore")) open(it.dataset.id); }));
        $q(".ckList").querySelectorAll(".ckMore").forEach(b => (b.onclick = e => { e.stopPropagation(); manage(b.dataset.more); }));
        const cur = openId === "main" ? list.main : list.chats.find(c => c.id === openId);
        $q(".ckTitle").textContent = cur ? cur.title : "Chat";
        $q(".ckSub").textContent = openId === "main" ? "Your conversation across the HUD, voice and Telegram" : "A separate chat. Monosapiens still remembers everything else.";
      }

      async function loadMsgs(keepScroll) {
        const r = await MS.api("GET", `/api/chats/${encodeURIComponent(openId)}/messages`);
        if (!r.ok) {
          if (r.status === 404) { MS.toast("That chat no longer exists.", true); return open("main"); }
          $q(".ckThread").innerHTML = `<div class="ckNote">${esc(r.message)}</div>`; return;
        }
        const sig = JSON.stringify(r.data.messages.map(m => [m.role, m.content.length]));
        if (keepScroll && sig === msgs.sig) return;
        msgs = r.data.messages; msgs.sig = sig;
        drawMsgs();
      }

      function drawMsgs(pendingText) {
        const t = $q(".ckThread");
        const atBottom = t.scrollHeight - t.scrollTop - t.clientHeight < 80;
        const rows = msgs.filter(m => m.content);
        t.innerHTML = (rows.length ? rows.map(m => {
          const time = m.ts ? new Date(m.ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
          const label = m.role === "user" ? (m.via ? `${VIA[m.via] || m.via} · ${time}` : `You · ${time}`) : "Monosapiens";
          return `<div class="ckMsg ${m.role === "user" ? "ckMe" : "ckAi"}"><span class="via">${esc(label)}</span>${md(m.content)}</div>`;
        }).join("") : `<div class="pgEmpty"><b>${openId === "main" ? "Say hello" : "New chat"}</b><p>${openId === "main" ? "This is the same conversation as voice and your Telegram bot." : "Ask anything. Monosapiens knows what you've told it elsewhere."}</p></div>`)
          + (pendingText ? `<div class="ckMsg ckMe"><span class="via">You · now</span>${md(pendingText)}</div><div class="ckMsg ckAi"><span class="via">Monosapiens</span><i class="ckDots">thinking…</i></div>` : "");
        if (atBottom || pendingText || !t.dataset.seen) t.scrollTop = t.scrollHeight;
        t.dataset.seen = "1";
      }

      function open(id) {
        openId = id; msgs = []; $q(".ckThread").dataset.seen = "";
        history.replaceState(null, "", `#/chat/${encodeURIComponent(id)}`);
        drawList(); loadMsgs(false);
        $q(".ckComposer textarea").focus();
      }

      async function send() {
        const ta = $q(".ckComposer textarea"), text = ta.value.trim();
        if (!text || sending) return;
        sending = true; ta.value = ""; ta.style.height = "";
        drawMsgs(text);
        const r = openId === "main"
          ? await MS.api("POST", "/api/chat", { input: text })
          : await MS.api("POST", `/api/chats/${encodeURIComponent(openId)}/send`, { input: text });
        sending = false;
        if (!r.ok) MS.toast(r.message || r.data.error || "Monosapiens didn't answer.", true);
        await loadMsgs(false); loadList();
      }

      async function manage(id) {
        const c = id === "main" ? list.main : list.chats.find(x => x.id === id);
        if (!c) return;
        await MS.drawer({
          title: "Chat settings",
          fields: [{ id: "title", label: "Name", value: c.title }],
          saveLabel: "Rename",
          onSave: async v => {
            const r = await MS.api("PATCH", `/api/chats/${encodeURIComponent(id)}`, { title: v.title });
            if (!r.ok) { MS.toast(r.message, true); return false; }
            MS.toast("Renamed"); loadList();
          },
          onDelete: id === "main" ? null : async () => {
            const r = await MS.api("DELETE", `/api/chats/${encodeURIComponent(id)}`);
            if (!r.ok) { MS.toast(r.message, true); return false; }
            MS.toast("Chat deleted"); if (openId === id) open("main"); loadList();
          },
          deleteConfirm: `Delete "${c.title}"? Its messages are removed; what Monosapiens learned stays in its memory.`,
          extra: id === "main" ? `<p class="ckNote">Main can be renamed but not deleted: it's the conversation your voice and Telegram share.</p>` : "",
        });
      }

      $q(".ckNew").onclick = async () => {
        const r = await MS.api("POST", "/api/chats", { title: "New chat" });
        if (!r.ok) return MS.toast(r.message, true);
        await loadList(); open(r.data.id); MS.toast("New chat started. Rename it from •••");
      };
      $q(".ckSearch").oninput = e => { q = e.target.value.trim().toLowerCase(); drawList(); };
      const ta = $q(".ckComposer textarea");
      ta.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
      ta.addEventListener("input", () => { ta.style.height = ""; ta.style.height = Math.min(ta.scrollHeight, 180) + "px"; });
      $q(".ckSend").onclick = send;

      loadList().then(() => open(openId));
      MS.poll(() => { if (!sending) loadMsgs(true); }, 4000);
      MS.poll(loadList, 15000);
    },
    unmount() { document.body.classList.remove("chatting"); },
  });

  window.openChatPage = () => MS.go("/chat");   // older buttons and voice commands land here
})();
