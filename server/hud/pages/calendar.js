/* Calendar page: your Google Calendar (through Hermes). Day, week and month views; add, edit and
   delete events. Without Google connected it offers to connect it. */
(function () {
  const esc = MS.esc;
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const tz = () => { const o = -new Date().getTimezoneOffset(); return `${o >= 0 ? "+" : "-"}${pad(Math.floor(Math.abs(o) / 60))}:${pad(Math.abs(o) % 60)}`; };
  const iso = (dateStr, timeStr) => `${dateStr}T${timeStr}:00${tz()}`;
  const startOf = (d, view) => {
    const x = new Date(d); x.setHours(0, 0, 0, 0);
    if (view === "week") x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    if (view === "month") x.setDate(1);
    return x;
  };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

  MS.route("calendar", {
    mount(el) {
      let view = "week", anchor = new Date(), events = [], connected = true;
      const pg = MS.page(el, {
        title: "Calendar", subtitle: "Your Google Calendar", icon: "calendar",
        tabs: [{ id: "day", label: "Day" }, { id: "week", label: "Week" }, { id: "month", label: "Month" }],
        actions: [{ label: "‹", onClick: () => move(-1) }, { label: "Today", onClick: () => { anchor = new Date(); load(); } },
                  { label: "›", onClick: () => move(1) }, { label: "New event", primary: true, icon: "plus", onClick: () => edit(null, ymd(anchor)) }],
      });
      pg.setTab("week");

      function range() {
        const s = startOf(anchor, view);
        const e = view === "day" ? addDays(s, 1) : view === "week" ? addDays(s, 7) : new Date(s.getFullYear(), s.getMonth() + 1, 1);
        return [s, e];
      }
      function move(n) {
        if (view === "day") anchor = addDays(anchor, n);
        else if (view === "week") anchor = addDays(anchor, 7 * n);
        else anchor = new Date(anchor.getFullYear(), anchor.getMonth() + n, 1);
        load();
      }

      async function load() {
        const [s, e] = range();
        pg.body.innerHTML = `<div class="ckNote">Loading your calendar…</div>`;
        const r = await MS.api("GET", `/api/calendar?start=${encodeURIComponent(iso(ymd(s), "00:00"))}&end=${encodeURIComponent(iso(ymd(e), "00:00"))}`);
        if (!r.ok) { pg.body.innerHTML = MS.empty({ title: "Couldn't load the calendar", text: r.message }); return; }
        connected = r.data.connected; events = r.data.events || []; draw();
      }

      const dayKey = ev => (ev.all_day ? ev.start.slice(0, 10) : ymd(new Date(ev.start)));
      const timeOf = ev => ev.all_day ? "All day" : new Date(ev.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      function draw() {
        if (!connected) {
          pg.body.innerHTML = MS.empty({ icon: "calendar", title: "Connect Google to see your calendar",
            text: "Monosapiens reads and adds events in your Google Calendar. Connecting takes a few minutes with a picture guide.", addLabel: "Connect Google" });
          MS.bindEmpty(pg.body, { onAdd: () => MS.api("POST", "/api/connections/open-setup", { screen: "google" }).then(r => MS.toast(r.ok ? "Monosapiens Setup opened on the Google screen." : r.message, !r.ok)) });
          return;
        }
        const [s, e] = range();
        const label = view === "month" ? s.toLocaleDateString([], { month: "long", year: "numeric" })
          : view === "day" ? s.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })
          : `${s.toLocaleDateString([], { day: "numeric", month: "short" })} – ${addDays(e, -1).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}`;
        const byDay = {};
        events.forEach(ev => (byDay[dayKey(ev)] = byDay[dayKey(ev)] || []).push(ev));
        const evHtml = ev => `<div class="calEv" data-id="${esc(ev.id)}"><b>${esc(timeOf(ev))}</b> ${esc(ev.title)}${ev.location ? `<small>${esc(ev.location)}</small>` : ""}</div>`;
        let html = `<div class="calLabel">${esc(label)}</div>`;
        if (view === "month") {
          const first = addDays(s, -((s.getDay() + 6) % 7));
          html += `<div class="calMonth">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => `<div class="calDow">${d}</div>`).join("")}` +
            Array.from({ length: 42 }, (_, i) => { const d = addDays(first, i), k = ymd(d);
              return `<div class="calCell${d.getMonth() !== s.getMonth() ? " dim" : ""}${k === ymd(new Date()) ? " today" : ""}" data-day="${k}"><span>${d.getDate()}</span>${(byDay[k] || []).slice(0, 3).map(evHtml).join("")}${(byDay[k] || []).length > 3 ? `<small>+${byDay[k].length - 3} more</small>` : ""}</div>`; }).join("") + `</div>`;
        } else {
          const days = view === "day" ? 1 : 7;
          html += `<div class="calCols" style="grid-template-columns:repeat(${days},1fr)">` + Array.from({ length: days }, (_, i) => { const d = addDays(s, i), k = ymd(d);
            return `<div class="calCol${k === ymd(new Date()) ? " today" : ""}" data-day="${k}"><div class="calHead">${esc(d.toLocaleDateString([], { weekday: "short", day: "numeric" }))}</div>${(byDay[k] || []).map(evHtml).join("") || `<div class="calFree">Free</div>`}</div>`; }).join("") + `</div>`;
        }
        pg.body.innerHTML = html;
        pg.body.querySelectorAll(".calEv").forEach(x => (x.onclick = e2 => { e2.stopPropagation(); edit(events.find(ev => ev.id === x.dataset.id)); }));
        pg.body.querySelectorAll("[data-day]").forEach(x => (x.ondblclick = () => edit(null, x.dataset.day)));
      }

      function edit(ev, day) {
        const d0 = ev ? (ev.all_day ? ev.start.slice(0, 10) : ymd(new Date(ev.start))) : day;
        const t = s => s && !ev.all_day ? new Date(s).toTimeString().slice(0, 5) : "";
        return MS.drawer({
          title: ev ? "Edit event" : "New event",
          fields: [
            { id: "title", label: "What", value: ev ? ev.title : "", placeholder: "Lunch with Xavier" },
            { id: "date", label: "Date", type: "date", value: d0 },
            { id: "all_day", label: "All day", type: "check", value: ev ? ev.all_day : false },
            { id: "start", label: "Starts", type: "time", value: ev ? t(ev.start) : "09:00" },
            { id: "end", label: "Ends", type: "time", value: ev ? t(ev.end) : "10:00" },
            { id: "location", label: "Where", value: ev ? ev.location : "", placeholder: "Optional" },
            { id: "description", label: "Notes", type: "textarea", rows: 4, value: ev ? ev.description : "" },
          ],
          onReady(dr) {
            const sync = () => ["start", "end"].forEach(f => (dr.querySelector(`[data-f="${f}"]`).style.display = dr.querySelector("#f_all_day").checked ? "none" : ""));
            dr.querySelector("#f_all_day").onchange = sync; sync();
          },
          onSave: async v => {
            const body = v.all_day ? { title: v.title, all_day: true, date: v.date, tz: tz(), location: v.location, description: v.description }
              : { title: v.title, start: iso(v.date, v.start), end: iso(v.date, v.end), location: v.location, description: v.description };
            const r = ev ? await MS.api("PUT", `/api/calendar/${encodeURIComponent(ev.id)}`, { ...body, original: ev.all_day ? { title: ev.title, all_day: true, date: ev.start.slice(0, 10), tz: tz() } : ev })
                         : await MS.api("POST", "/api/calendar", body);
            if (!r.ok) { MS.toast(r.message, true); return false; }
            MS.toast(ev ? "Event updated" : "Event added"); load();
          },
          onDelete: ev ? async () => {
            const r = await MS.api("DELETE", `/api/calendar/${encodeURIComponent(ev.id)}`);
            MS.toast(r.ok ? "Event deleted" : r.message, !r.ok); load();
          } : null,
          deleteConfirm: ev ? `Delete "${ev.title}" from your Google Calendar?` : "",
        });
      }

      pg.onTab(t => { view = t; load(); });
      load(); MS.poll(load, 60000);
    },
  });
})();
