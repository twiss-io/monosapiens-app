/* Calendar page, laid out as docs/design-refs/calendar-week.png: mini month + calendars + focus on the left,
   Day/Week/Month grid in the middle, Today's Agenda + AI Scheduling + Insights on the right.
   Events are your Google Calendar through Hermes; edits update the event in place. */
(function () {
  const esc = MS.esc, ic = n => MS.icon(n);
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const tz = () => { const o = -new Date().getTimezoneOffset(); return `${o >= 0 ? "+" : "-"}${pad(Math.floor(Math.abs(o) / 60))}:${pad(Math.abs(o) % 60)}`; };
  const iso = (d, t) => `${d}T${t}:00${tz()}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const monday = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const H0 = 8, H1 = 21, ROW = 36;   // grid hours and pixel height per hour

  MS.route("calendar", {
    mount(el) {
      let view = "week", anchor = new Date(), events = [], connected = true;
      el.className = "pgCanvas";
      el.innerHTML = `<div class="pgTitleRow"><span class="shIc">${ic("calendar")}</span><div><h1>Calendar</h1><p>Your time, priorities and commitments, intelligently organised.</p></div>
        <div class="ppTop"><button class="mPill gold" data-new>${ic("plus")}New Event</button><button class="mPill" data-ai="Find a 2-hour focus block for me this week">${ic("star")}AI Schedule</button>
          <button class="mPill" data-ai="Find a free 1-hour slot this week for a meeting">${ic("search")}Find Time</button><button class="mPill" data-sync>${ic("refresh")}Sync</button></div></div>
        <div class="caGrid"><div class="loCol caLeft"></div><section class="mCard caMain"><div class="caBar"><div class="tkTabs">${[["day", "Day"], ["week", "Week"], ["month", "Month"]]
          .map(([k, l]) => `<button class="mPill" data-v="${k}">${l}</button>`).join("")}</div><div class="caNav"><button class="mPill" data-m="-1">‹</button><b class="caRange"></b>
          <button class="mPill" data-m="1">›</button></div><button class="mPill" data-today>This Week</button></div><div class="caView"></div></section><div class="loCol caRight"></div></div>`;
      const $q = s => el.querySelector(s);

      function range() {
        if (view === "day") { const s = new Date(anchor); s.setHours(0, 0, 0, 0); return [s, addDays(s, 1)]; }
        if (view === "week") { const s = monday(anchor); return [s, addDays(s, 7)]; }
        const s = new Date(anchor.getFullYear(), anchor.getMonth(), 1); return [monday(s), addDays(monday(s), 42)];
      }
      async function load() {
        const [s, e] = range();
        const r = await MS.api("GET", `/api/calendar?start=${encodeURIComponent(iso(ymd(s), "00:00"))}&end=${encodeURIComponent(iso(ymd(e), "00:00"))}`);
        connected = r.ok ? r.data.connected !== false : true; events = r.ok ? r.data.events || [] : [];
        if (!r.ok) MS.toast(r.message, true);
        draw();
      }
      const start = ev => ev.all_day ? new Date(ev.start + "T00:00") : new Date(ev.start);
      const end = ev => ev.all_day ? new Date(ev.end + "T00:00") : new Date(ev.end);
      const hm = d => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      function draw() {
        el.querySelectorAll("[data-v]").forEach(b => b.classList.toggle("on", b.dataset.v === view));
        const [s, e] = range();
        $q(".caRange").textContent = view === "day" ? s.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })
          : view === "week" ? `${s.getDate()} – ${addDays(e, -1).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}`
          : anchor.toLocaleDateString([], { month: "long", year: "numeric" });
        const box = $q(".caView");
        if (view === "month") {
          box.innerHTML = `<div class="calMonth">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => `<div class="calDow">${d}</div>`).join("")}${Array.from({ length: 42 }, (_, i) => {
            const d = addDays(s, i), k = ymd(d), evs = events.filter(ev => ymd(start(ev)) === k);
            return `<div class="calCell${d.getMonth() !== anchor.getMonth() ? " dim" : ""}${k === ymd(new Date()) ? " today" : ""}" data-day="${k}"><span>${d.getDate()}</span>${evs.slice(0, 3).map(ev => `<div class="calEv" data-id="${esc(ev.id)}">${esc(ev.title)}</div>`).join("")}</div>`;
          }).join("")}</div>`;
        } else {
          const days = view === "day" ? 1 : 7, cols = Array.from({ length: days }, (_, i) => addDays(s, i));
          const allDay = events.filter(ev => ev.all_day);
          box.innerHTML = `<div class="caWeek" style="--days:${days}"><div class="caHead"><span></span>${cols.map(d => `<b class="${ymd(d) === ymd(new Date()) ? "today" : ""}">${d.toLocaleDateString([], { weekday: "short" })} ${d.getDate()}${ymd(d) === ymd(new Date()) ? "<small>Today</small>" : ""}</b>`).join("")}</div>
            <div class="caAll"><span>All-day</span>${cols.map(d => `<div>${allDay.filter(ev => ymd(start(ev)) === ymd(d)).map(ev => `<div class="caEv all" data-id="${esc(ev.id)}">${esc(ev.title)}</div>`).join("")}</div>`).join("")}</div>
            <div class="caBody"><div class="caHours">${Array.from({ length: H1 - H0 + 1 }, (_, i) => `<span style="top:${i * ROW}px">${pad(H0 + i)}:00</span>`).join("")}</div>
            ${cols.map(d => `<div class="caCol${ymd(d) === ymd(new Date()) ? " today" : ""}" data-day="${ymd(d)}" style="height:${(H1 - H0 + 1) * ROW}px">${events.filter(ev => !ev.all_day && ymd(start(ev)) === ymd(d)).map(ev => {
              const a = start(ev), b = end(ev), top = Math.max(0, (a.getHours() + a.getMinutes() / 60 - H0) * ROW), h = Math.max(22, (b - a) / 36e5 * ROW);
              return `<div class="caEv" data-id="${esc(ev.id)}" style="top:${top}px;height:${h}px"><b>${esc(ev.title)}</b><small>${hm(a)} – ${hm(b)}</small></div>`; }).join("")}</div>`).join("")}</div></div>`;
          const nowLine = (new Date().getHours() + new Date().getMinutes() / 60 - H0) * ROW, col = box.querySelector(".caCol.today");
          if (col && nowLine > 0 && nowLine < (H1 - H0 + 1) * ROW) col.insertAdjacentHTML("beforeend", `<i class="caNow" style="top:${nowLine}px"></i>`);
        }
        if (!connected) box.insertAdjacentHTML("beforeend", `<div class="caConnect"><b>${ic("calendar")} Connect Google to see your calendar</b><p>Monosapiens reads and adds events in your Google Calendar.</p><button class="onbBtn" data-g>Connect Google</button></div>`);
        box.querySelectorAll("[data-id]").forEach(x => (x.onclick = e2 => { e2.stopPropagation(); edit(events.find(ev => ev.id === x.dataset.id)); }));
        box.querySelectorAll("[data-day]").forEach(x => (x.ondblclick = () => edit(null, x.dataset.day)));
        const g = box.querySelector("[data-g]"); if (g) g.onclick = () => MS.api("POST", "/api/connections/open-setup", { screen: "google" }).then(r => MS.toast(r.ok ? "Monosapiens Setup opened on the Google screen." : r.message, !r.ok));
        side();
      }

      function side() {
        // mini month
        const m = new Date(anchor.getFullYear(), anchor.getMonth(), 1), first = monday(m);
        const busy = new Set(events.map(ev => ymd(start(ev))));
        const ws = monday(new Date()), we = addDays(ws, 7);
        const thisWeek = events.filter(ev => !ev.all_day && start(ev) >= ws && start(ev) < we);
        const meetH = thisWeek.reduce((a, ev) => a + (end(ev) - start(ev)) / 36e5, 0), workH = 40;
        const pct = Math.min(100, Math.round(meetH / workH * 100));
        $q(".caLeft").innerHTML = `<div class="mCard"><div class="mHead"><h3>${anchor.toLocaleDateString([], { month: "short", year: "numeric" })}</h3><span class="va" data-mm="-1">‹</span><span class="va" data-mm="1">›</span></div>
            <div class="caMini">${["M", "T", "W", "T", "F", "S", "S"].map(d => `<i>${d}</i>`).join("")}${Array.from({ length: 42 }, (_, i) => { const d = addDays(first, i);
              return `<span class="${d.getMonth() !== m.getMonth() ? "dim" : ""}${ymd(d) === ymd(new Date()) ? " today" : ""}${busy.has(ymd(d)) ? " busy" : ""}" data-pick="${ymd(d)}">${d.getDate()}</span>`; }).join("")}</div></div>
          <div class="mCard"><div class="mHead"><h3>My Calendars</h3></div><div class="mList"><div class="mRow"><span class="tkBox on" style="width:16px;height:16px;background:var(--gold)">✓</span><span class="grow">Google (primary)</span><small>${connected ? "Synced" : "Not linked"}</small></div></div></div>
          <div class="mCard"><div class="mHead"><h3>Focus &amp; Capacity</h3></div><div class="caCap"><div class="tkRing" style="width:110px;height:110px"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" stroke="rgba(255,255,255,.08)" stroke-width="11" fill="none"/>
              <circle cx="60" cy="60" r="50" stroke="url(#goldGrad)" stroke-width="11" fill="none" stroke-linecap="round" stroke-dasharray="${pct * 3.14} 314" transform="rotate(-90 60 60)"/></svg><div><b style="font-size:22px">${pct}%</b><small>booked</small></div></div>
            <div class="mList" style="flex:1"><div class="mRow"><span class="grow">Meetings</span><b>${meetH.toFixed(1)}h</b></div><div class="mRow"><span class="grow">Free (of ${workH}h)</span><b>${Math.max(0, workH - meetH).toFixed(1)}h</b></div></div></div></div>`;
        $q(".caLeft").querySelectorAll("[data-pick]").forEach(x => (x.onclick = () => { anchor = new Date(x.dataset.pick + "T12:00"); view = "day"; load(); }));
        $q(".caLeft").querySelectorAll("[data-mm]").forEach(x => (x.onclick = () => { anchor = new Date(anchor.getFullYear(), anchor.getMonth() + +x.dataset.mm, 1); load(); }));
        const today = events.filter(ev => ymd(start(ev)) === ymd(new Date())).sort((a, b) => start(a) - start(b));
        const days = {}; thisWeek.forEach(ev => { const k = start(ev).toLocaleDateString([], { weekday: "long" }); days[k] = (days[k] || 0) + 1; });
        const busiest = Object.entries(days).sort((a, b) => b[1] - a[1])[0];
        $q(".caRight").innerHTML = `<div class="mCard"><div class="mHead">${ic("calendar")}<h3>Today's Agenda <small>· ${new Date().toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}</small></h3></div>
            <div class="caAgenda">${today.length ? today.map(ev => `<div class="mRow" data-id="${esc(ev.id)}" style="cursor:pointer"><small style="width:44px">${ev.all_day ? "All day" : hm(start(ev))}</small><span class="grow">${esc(ev.title)}</span></div>`).join("")
              : `<p class="mEmpty">${connected ? "Nothing scheduled today." : "Connect Google to see today's agenda."}</p>`}</div></div>
          <div class="mCard"><div class="mHead">${ic("star")}<h3>AI Scheduling</h3></div><div class="mList">
            ${[["Create a 2h focus block", "this week, for deep work", "Find and book a 2-hour focus block this week"], ["Add travel buffers", "before and after trips", "Add 45-minute buffers around my travel this week"],
               ["Protect lunch", "every weekday", "Block 12:30–13:30 for lunch on weekdays this week"]].map(([t, s2, p]) => `<div class="mRow">${ic("calendar")}<div class="grow"><b style="font-weight:500">${t}</b><br><small>${s2}</small></div><button class="mPill gold" data-ai="${esc(p)}">Apply</button></div>`).join("")}</div></div>
          <div class="mCard"><div class="mHead">${ic("bars")}<h3>Insights <small>This week</small></h3></div><div class="mList">
            <div class="mRow">✅<span class="grow">${thisWeek.length} events · ${meetH.toFixed(1)}h booked</span></div>
            ${busiest ? `<div class="mRow">📅<span class="grow">Busiest day: ${esc(busiest[0])} (${busiest[1]})</span></div>` : `<p class="mEmpty">Insights appear once events are synced.</p>`}</div></div>`;
        el.querySelectorAll("[data-ai]").forEach(b => (b.onclick = () => MS.ask(b.dataset.ai)));
        $q(".caRight").querySelectorAll("[data-id]").forEach(x => (x.onclick = () => edit(events.find(ev => ev.id === x.dataset.id))));
      }

      function edit(ev, day) {
        const d0 = ev ? ymd(start(ev)) : day || ymd(anchor), t = x => ev && !ev.all_day ? hm(x) : "";
        return MS.drawer({
          title: ev ? "Edit event" : "New event",
          fields: [{ id: "title", label: "What", value: ev ? ev.title : "", placeholder: "Lunch with Xavier" }, { id: "date", label: "Date", type: "date", value: d0 },
                   { id: "all_day", label: "All day", type: "check", value: ev ? ev.all_day : false }, { id: "start", label: "Starts", type: "time", value: ev ? t(start(ev)) : "09:00" },
                   { id: "end", label: "Ends", type: "time", value: ev ? t(end(ev)) : "10:00" }, { id: "location", label: "Where", value: ev ? ev.location : "" },
                   { id: "description", label: "Notes", type: "textarea", rows: 4, value: ev ? ev.description : "" }],
          onReady(dr) { const sync = () => ["start", "end"].forEach(f => (dr.querySelector(`[data-f="${f}"]`).style.display = dr.querySelector("#f_all_day").checked ? "none" : "")); dr.querySelector("#f_all_day").onchange = sync; sync(); },
          onSave: async v => {
            const body = v.all_day ? { title: v.title, all_day: true, date: v.date, tz: tz(), location: v.location, description: v.description }
              : { title: v.title, start: iso(v.date, v.start), end: iso(v.date, v.end), location: v.location, description: v.description };
            const r = ev ? await MS.api("PUT", `/api/calendar/${encodeURIComponent(ev.id)}`, { ...body, original: ev }) : await MS.api("POST", "/api/calendar", body);
            if (!r.ok) { MS.toast(r.message, true); return false; }
            MS.toast(ev ? "Event updated" : "Event added"); load();
          },
          onDelete: ev ? async () => { const r = await MS.api("DELETE", `/api/calendar/${encodeURIComponent(ev.id)}`); MS.toast(r.ok ? "Event deleted" : r.message, !r.ok); load(); } : null,
          deleteConfirm: ev ? `Delete "${ev.title}" from your Google Calendar?` : "",
        });
      }
      el.querySelectorAll("[data-v]").forEach(b => (b.onclick = () => { view = b.dataset.v; load(); }));
      el.querySelectorAll("[data-m]").forEach(b => (b.onclick = () => { const n = +b.dataset.m;
        anchor = view === "day" ? addDays(anchor, n) : view === "week" ? addDays(anchor, 7 * n) : new Date(anchor.getFullYear(), anchor.getMonth() + n, 1); load(); }));
      $q("[data-today]").onclick = () => { anchor = new Date(); view = "week"; load(); };
      $q("[data-new]").onclick = () => edit(null);
      $q("[data-sync]").onclick = () => { MS.toast("Syncing…"); load(); };
      load(); MS.poll(() => { if (!el.contains(document.activeElement)) load(); }, 60000);
    },
  });
})();
