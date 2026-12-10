/* Automations page: jobs Monosapiens runs on its own (Hermes's scheduler). Create from plain
   pickers ("every weekday at 9:00"), pause/resume, run now, edit, delete. */
(function () {
  const esc = MS.esc;
  const NICE = { "ms-calendar-sync": "Calendar sync", "ms-noticed": "Nightly review (AI Noticed)",
                 "ms-morning-brief": "Morning brief", "ms-evening-checkin": "Evening check-in",
                 "ms-nightly-sweep": "Nightly sweep", "ms-wiki": "Wiki upkeep",
                 "ms-backup": "Nightly vault backup" };
  const nice = n => NICE[n] || n;
  const DAYS = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]];

  // a stored cron line back into the picker's fields
  function presetOf(expr) {
    const e = String(expr || "").trim().split(/\s+/).join(" ");
    let m = e.match(/^\*\/(\d+) \* \* \* \*$/); if (m) return { kind: "every", minutes: +m[1] };
    m = e.match(/^(\d+) (\d+) \* \* (\*|1-5|[0-6])$/);
    if (m) {
      const time = `${String(m[2]).padStart(2, "0")}:${String(m[1]).padStart(2, "0")}`;
      if (m[3] === "*") return { kind: "daily", time };
      if (m[3] === "1-5") return { kind: "weekdays", time };
      return { kind: "weekly", time, day: ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][+m[3]] };
    }
    return { kind: "cron", expr: e };
  }

  MS.route("automations", {
    mount(el) {
      let rows = [];
      const pg = MS.page(el, {
        title: "Automations", subtitle: "Things Monosapiens does on its own, on a schedule", icon: "clock",
        search: true, searchPlaceholder: "Search automations…",
        tabs: [{ id: "scheduled", label: "Scheduled" }, { id: "history", label: "Last results" }, { id: "webhooks", label: "Webhooks" }],
        actions: [{ label: "New automation", primary: true, icon: "plus", onClick: () => edit(null) }],
      });

      async function load() {
        const r = await MS.api("GET", "/api/automations");
        if (!r.ok) { pg.body.innerHTML = MS.empty({ title: "Couldn't load automations", text: r.message }); return; }
        rows = r.data.automations; draw();
      }

      const when = iso => iso ? new Date(iso).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "—";

      function draw() {
        pg.setCount("scheduled", rows.length);
        const list = rows.filter(a => !pg.q || (nice(a.name) + " " + a.prompt).toLowerCase().includes(pg.q));
        if (pg.tab === "webhooks") {
          pg.body.innerHTML = MS.empty({ icon: "zap", title: "Webhooks are off",
            text: "Webhooks let other apps (a form, GitHub, your website) wake Monosapiens up with a link. Switching them on opens a door on your network, so it stays off until you ask. Tell Monosapiens what you want to connect and it will walk you through it.",
            askText: "I want another app to trigger you with a webhook. " });
          MS.bindEmpty(pg.body, { askText: "I want another app to trigger you with a webhook. " });
          return;
        }
        if (pg.tab === "history") {
          pg.body.innerHTML = list.length ? list.map(a => `<div class="pgRow">
              <span class="auStat ${a.last_status === "ok" || a.last_status === "success" ? "ok" : a.last_status ? "bad" : ""}">${a.last_status ? (a.last_status === "ok" || a.last_status === "success" ? "✓" : "✕") : "·"}</span>
              <span class="pgRowT"><b>${esc(nice(a.name))}</b><br><small>${a.last_run_at ? "Last ran " + esc(when(a.last_run_at)) : "Hasn't run yet"}${a.last_error ? " · " + esc(String(a.last_error).split("\n")[0].slice(0, 160)) : ""}</small></span></div>`).join("")
            : MS.empty({ title: "Nothing has run yet" });
          return;
        }
        pg.body.innerHTML = list.length ? `<div class="pgGrid auGrid">${list.map(a => `<div class="auCard${a.enabled ? "" : " off"}" data-id="${esc(a.id)}">
            <div class="auTop"><b>${esc(nice(a.name))}</b><button class="sw${a.enabled ? " on" : ""}" data-act="toggle" title="${a.enabled ? "On: click to pause" : "Paused: click to turn on"}"></button></div>
            <p>${esc(a.prompt || (a.script ? "Runs a built-in script" : ""))}</p>
            <div class="auMeta"><span class="pgChip">${esc(a.schedule_words)}</span><span class="pgChip">${a.deliver === "telegram" ? "📱 Telegram" : "🖥 HUD"}</span>
              ${a.enabled && a.next_run_at ? `<span class="pgChip">Next: ${esc(when(a.next_run_at))}</span>` : ""}
              ${a.last_status && a.last_status !== "ok" && a.last_status !== "success" ? `<span class="pgChip bad">Last run failed</span>` : ""}</div>
            <div class="auBtns"><button class="btn" data-act="run">Run now</button><button class="btn" data-act="edit">Edit</button></div></div>`).join("")}</div>`
          : MS.empty(rows.length ? { title: "Nothing matches" } : { icon: "clock", title: "No automations yet",
              text: "Set one up here, or just ask: \"every Sunday at 6pm, review my week with me\".", addLabel: "New automation", askText: "Every " });
        MS.bindEmpty(pg.body, { onAdd: () => edit(null), askText: "Every " });
        pg.body.querySelectorAll(".auCard").forEach(card => {
          const a = rows.find(x => x.id === card.dataset.id);
          card.querySelectorAll("[data-act]").forEach(b => (b.onclick = async () => {
            if (b.dataset.act === "edit") return edit(a);
            if (b.dataset.act === "run") { b.disabled = true; const r = await MS.api("POST", `/api/automations/${encodeURIComponent(a.id)}/run`); b.disabled = false; MS.toast(r.ok ? `${nice(a.name)} is running now` : r.message, !r.ok); return load(); }
            const r = await MS.api("POST", `/api/automations/${encodeURIComponent(a.id)}/${a.enabled ? "pause" : "resume"}`);
            MS.toast(r.ok ? `${nice(a.name)} ${a.enabled ? "paused" : "is on"}` : r.message, !r.ok); load();
          }));
        });
      }

      function edit(a) {
        const p = a ? presetOf(a.schedule) : { kind: "daily", time: "09:00" };
        const builtIn = a && a.script && !a.prompt;
        return MS.drawer({
          title: a ? `Edit ${nice(a.name)}` : "New automation",
          fields: [
            { id: "name", label: "Name", value: a ? a.name : "", placeholder: "Weekly review" },
            ...(builtIn ? [] : [{ id: "prompt", label: "What should Monosapiens do?", type: "textarea", rows: 5, value: a ? a.prompt : "", placeholder: "Review my week: what went well, what slipped, and the 3 things that matter next week." }]),
            { id: "kind", label: "How often", type: "select", value: p.kind, options: [["daily", "Every day"], ["weekdays", "Weekdays (Mon to Fri)"], ["weekly", "Once a week"], ["every", "Every few minutes"], ["cron", "Custom (schedule code)"]] },
            { id: "time", label: "At", type: "time", value: p.time || "09:00" },
            { id: "day", label: "On", type: "select", value: p.day || "mon", options: DAYS },
            { id: "minutes", label: "Every how many minutes", type: "number", value: p.minutes || 30 },
            { id: "expr", label: "Schedule code", value: p.expr || "", placeholder: "30 7 * * *", help: "Minute, hour, day of month, month, day of week." },
            { id: "deliver", label: "Send the result to", type: "select", value: a ? a.deliver : "telegram", options: [["telegram", "📱 Telegram"], ["local", "🖥 HUD only"]] },
          ],
          onReady(d) {
            const sync = () => {
              const k = d.querySelector("#f_kind").value;
              const show = { time: ["daily", "weekdays", "weekly"], day: ["weekly"], minutes: ["every"], expr: ["cron"] };
              Object.entries(show).forEach(([f, kinds]) => (d.querySelector(`[data-f="${f}"]`).style.display = kinds.includes(k) ? "" : "none"));
            };
            d.querySelector("#f_kind").onchange = sync; sync();
          },
          onSave: async v => {
            const body = { name: v.name, deliver: v.deliver, preset: { kind: v.kind, time: v.time, day: v.day, minutes: +v.minutes, expr: v.expr } };
            if (!builtIn) body.prompt = v.prompt;
            const r = a ? await MS.api("PATCH", `/api/automations/${encodeURIComponent(a.id)}`, body)
                        : await MS.api("POST", "/api/automations", body);
            if (!r.ok) { MS.toast(r.message, true); return false; }
            MS.toast(a ? "Saved" : "Automation created"); load();
          },
          onDelete: a ? async () => {
            const r = await MS.api("DELETE", `/api/automations/${encodeURIComponent(a.id)}`);
            MS.toast(r.ok ? "Deleted" : r.message, !r.ok); load();
          } : null,
          deleteConfirm: a ? `Delete "${nice(a.name)}"? It stops running for good.` : "",
        });
      }

      pg.onTab(draw); pg.onSearch(draw);
      load(); MS.poll(load, 15000);
    },
  });
})();
