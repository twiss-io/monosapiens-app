// Calendar: Day/Week/Month grid with mini month, My Calendars, Focus & Capacity, Today's Agenda, AI
// Scheduling and Insights (server/hud/pages/calendar.js is the spec), or (ms.view.calendar) a Hub view —
// an avatar ring of time modules, a Focus-Mode day timeline, Upcoming/Conflicts/Rescheduling, built from
// the same real events. Events are Google Calendar through Hermes; edits update the event in place.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class CalendarPage : Page
    {
        const int H0 = 8, H1 = 21, ROW = 36;

        string uiMode;              // "classic" | "hub" — PlayerPrefs "ms.view.calendar"
        string view = "week";       // day | week | month | agenda (classic)
        string hubView = "day";     // day | week | month | agenda (hub main panel)
        DateTime anchor = DateTime.Today;
        bool focusMode;
        List<JObject> events = new();
        bool connected = true;

        VisualElement body;
        readonly Dictionary<string, Button> modeBtns = new();

        public override void Mount()
        {
            uiMode = PlayerPrefs.GetString("ms.view.calendar", "classic");

            var modeRow = Ui.Row("ca-mode");
            foreach (var (key, label) in new (string, string)[] { ("hub", "Hub"), ("classic", "Classic") })
            {
                var k = key;
                var b = Ui.Pill(label, uiMode == k, () => SwitchMode(k));
                modeBtns[key] = b; modeRow.Add(b);
            }
            var newBtn = Ui.Btn("New Event", () => { Sfx.Play("tick"); Edit(null, null); }, "btn gold", "plus");
            var aiBtn = Ui.Btn("AI Schedule", () => { Sfx.Play("tick"); App.Ask("Find a 2-hour focus block for me this week"); }, "btn", "star");
            var findBtn = Ui.Btn("Find Time", () => { Sfx.Play("tick"); App.Ask("Find a free 1-hour slot this week for a meeting"); }, "btn", "search");
            var syncBtn = Ui.Btn("Sync", () => { Sfx.Play("tick"); Toasts.Show("Syncing…"); _ = Load(); }, "btn", "refresh");
            Root.Add(Pages.Title("calendar", "Calendar", "Your time, priorities and commitments, intelligently organised.", modeRow, newBtn, aiBtn, findBtn, syncBtn));

            body = Ui.E("fill");
            Root.Add(body);

            _ = Load();
            Poll(Load, 60000);
        }

        public override void Refresh() => _ = Load();

        void SwitchMode(string m)
        {
            uiMode = m; PlayerPrefs.SetString("ms.view.calendar", m); PlayerPrefs.Save();
            Sfx.Play("tick");
            foreach (var kv in modeBtns) Ui.SetOn(kv.Value, kv.Key == uiMode);
            _ = Load();
        }

        void Nav(int n)
        {
            anchor = view == "day" ? anchor.AddDays(n) : view == "week" ? anchor.AddDays(7 * n) : new DateTime(anchor.Year, anchor.Month, 1).AddMonths(n);
            _ = Load();
        }

        // ---------------------------------------------------------------------------------------- date helpers
        static DateTime Monday(DateTime d) { d = d.Date; int diff = ((int)d.DayOfWeek + 6) % 7; return d.AddDays(-diff); }
        static string Ymd(DateTime d) => d.ToString("yyyy-MM-dd");
        static string Tz()
        {
            var off = TimeZoneInfo.Local.GetUtcOffset(DateTime.Now);
            var abs = off.Duration();
            return $"{(off.Ticks >= 0 ? "+" : "-")}{(int)abs.TotalHours:D2}:{abs.Minutes:D2}";
        }
        static string Iso(string ymd, string hhmm) => $"{ymd}T{hhmm}:00{Tz()}";
        static DateTime ParseIso(string iso)
        {
            if (string.IsNullOrEmpty(iso)) return DateTime.Now;
            if (DateTimeOffset.TryParse(iso, CultureInfo.InvariantCulture, DateTimeStyles.None, out var dto)) return dto.LocalDateTime;
            DateTime.TryParse(iso, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d); return d;
        }
        static DateTime EvStart(JObject ev) => (bool?)ev["all_day"] == true ? DateTime.Parse((string)ev["start"]) : ParseIso((string)ev["start"]);
        static DateTime EvEnd(JObject ev) => (bool?)ev["all_day"] == true ? DateTime.Parse((string)ev["end"]) : ParseIso((string)ev["end"]);
        static DateTime NextDateForDayName(string name)
        {
            var ws = Monday(DateTime.Today);
            for (int i = 0; i < 7; i++) { var d = ws.AddDays(i); if (d.ToString("dddd") == name) return d; }
            return DateTime.Today;
        }

        (DateTime s, DateTime e) Range()
        {
            if (uiMode == "hub")
            {
                if (hubView == "week") { var s = Monday(DateTime.Today); return (s, s.AddDays(7)); }
                if (hubView == "month") { var m0 = new DateTime(anchor.Year, anchor.Month, 1); var ms0 = Monday(m0); return (ms0, ms0.AddDays(42)); }
                var s0 = DateTime.Today; return (s0, s0.AddDays(14)); // day & agenda: a 14-day lookahead
            }
            if (view == "day") { var s = anchor.Date; return (s, s.AddDays(1)); }
            if (view == "week") { var s = Monday(anchor); return (s, s.AddDays(7)); }
            if (view == "agenda") { var s = DateTime.Today; return (s, s.AddDays(14)); }
            var m = new DateTime(anchor.Year, anchor.Month, 1);
            var ms = Monday(m);
            return (ms, ms.AddDays(42));
        }

        async Task Load()
        {
            var (s, e) = Range();
            var r = await Api.Get($"/api/calendar?start={Api.Q(Iso(Ymd(s), "00:00"))}&end={Api.Q(Iso(Ymd(e), "00:00"))}");
            if (!Alive) return;
            connected = r.ok ? ((bool?)r["connected"] ?? true) : true;
            events = r.ok ? (r["events"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            if (!r.ok) Toasts.Show(r.message, true);
            Draw();
        }

        async Task ConnectGoogle()
        {
            var r = await Api.Post("/api/connections/open-setup", new JObject { ["screen"] = "google" });
            if (!Alive) return;
            Toasts.Show(r.ok ? "Monosapiens Setup opened on the Google screen." : r.message, !r.ok);
        }

        List<(JObject, JObject)> FindConflicts()
        {
            var timed = events.Where(ev => (bool?)ev["all_day"] != true).OrderBy(EvStart).ToList();
            var outp = new List<(JObject, JObject)>();
            for (int i = 0; i < timed.Count; i++)
                for (int j = i + 1; j < timed.Count; j++)
                    if (EvStart(timed[j]) < EvEnd(timed[i]) && EvStart(timed[i]) < EvEnd(timed[j])) outp.Add((timed[i], timed[j]));
            return outp;
        }

        // ---------------------------------------------------------------------------------------- draw
        void Draw()
        {
            body.Clear();
            if (uiMode == "hub") BuildHub(); else BuildClassic();
        }

        void BuildClassic()
        {
            var grid = Ui.Row("cols ca-grid");
            var leftCol = Ui.Col("stack ca-left");
            BuildLeftSide(leftCol);

            var mainCard = Ui.Card("fill ca-main");
            var viewTabsRow = Ui.Row("ca-viewtabs");
            foreach (var (k, l) in new (string, string)[] { ("day", "Day"), ("week", "Week"), ("month", "Month"), ("agenda", "Agenda") })
            {
                var kk = k;
                viewTabsRow.Add(Ui.Pill(l, view == kk, () => { Sfx.Play("tick"); view = kk; _ = Load(); }));
            }
            var prevBtn = Ui.Btn("‹", () => { Sfx.Play("tick"); Nav(-1); }, "btn icon");
            var nextBtn = Ui.Btn("›", () => { Sfx.Play("tick"); Nav(1); }, "btn icon");
            var (s, e) = Range();
            var rangeLabel = Ui.L(view == "day" ? s.ToString("ddd, d MMM") : view == "week" ? $"{s.Day} – {e.AddDays(-1):d MMM yyyy}" : view == "agenda" ? "Next 14 days" : anchor.ToString("MMMM yyyy"), "b ca-range");
            var navRow = Ui.Row("ca-nav", prevBtn, rangeLabel, nextBtn);
            if (view == "agenda") { prevBtn.SetEnabled(false); nextBtn.SetEnabled(false); }
            var todayBtn = Ui.Btn("This Week", () => { Sfx.Play("tick"); anchor = DateTime.Today; view = "week"; _ = Load(); }, "btn");
            var caBar = Ui.Row("ca-bar", viewTabsRow, Ui.Grow(), navRow, Ui.Grow(), todayBtn);
            var viewArea = Ui.E("ca-view fill");
            if (view == "month") BuildMonth(viewArea, s); else if (view == "agenda") BuildAgenda(viewArea); else BuildWeekOrDay(viewArea, s, view == "day" ? 1 : 7);
            if (!connected) viewArea.Add(ConnectBanner());
            Ui.Put(mainCard, caBar, viewArea);

            var rightCol = Ui.Col("stack ca-right");
            BuildRightSide(rightCol);

            grid.Add(leftCol); grid.Add(mainCard); grid.Add(rightCol);
            body.Add(grid);
        }

        VisualElement ConnectBanner()
        {
            var banner = Ui.Col("ca-connect");
            banner.Add(Ui.Row("", Ui.Ic("calendar", 18, "gold"), Ui.L("Connect Google to see your calendar", "b")));
            banner.Add(Ui.L("Monosapiens reads and adds events in your Google Calendar.", "s"));
            banner.Add(Ui.Primary("Connect Google", () => { Sfx.Play("tick"); _ = ConnectGoogle(); }));
            return banner;
        }

        void BuildWeekOrDay(VisualElement viewArea, DateTime s, int days, bool focusOnly = false)
        {
            var cols = Enumerable.Range(0, days).Select(i => s.AddDays(i)).ToList();
            var allDay = events.Where(ev => (bool?)ev["all_day"] == true).ToList();

            var week = Ui.Col("ca-week");
            var head = Ui.Row("ca-head");
            head.Add(Ui.E("ca-head-gutter"));
            foreach (var d in cols)
            {
                bool isToday = d.Date == DateTime.Today;
                head.Add(Ui.Col("ca-head-day" + (isToday ? " today" : ""), Ui.L(d.ToString("ddd") + " " + d.Day, "b"), isToday ? Ui.L("Today", "s") : null));
            }
            week.Add(head);

            var allRow = Ui.Row("ca-allday");
            allRow.Add(Ui.L("All-day", "s ca-head-gutter"));
            foreach (var d in cols)
            {
                var cell = Ui.Col("grow");
                foreach (var ev in allDay.Where(ev => Ymd(EvStart(ev)) == Ymd(d)))
                {
                    var evv = ev;
                    var chip = Ui.L((string)ev["title"], "tag gold ca-ev-all click");
                    chip.AddToClassList("clickable"); chip.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Edit(evv, null); });
                    cell.Add(chip);
                }
                allRow.Add(cell);
            }
            week.Add(allRow);

            var bodyRow = Ui.Row("ca-body");
            var hoursCol = Ui.Col("ca-hours");
            for (int h = H0; h <= H1; h++) hoursCol.Add(Ui.L($"{h:D2}:00", "s"));
            bodyRow.Add(hoursCol);
            foreach (var d in cols)
            {
                var col = Ui.E("ca-col click" + (d.Date == DateTime.Today ? " today" : ""));
                col.style.height = (H1 - H0 + 1) * ROW;
                var dd = d;
                col.AddToClassList("clickable"); col.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Edit(null, Ymd(dd)); });
                foreach (var ev in events.Where(ev => (bool?)ev["all_day"] != true && Ymd(EvStart(ev)) == Ymd(dd)
                         && (!focusOnly || (EvEnd(ev) - EvStart(ev)).TotalMinutes >= 60)))
                {
                    var a = EvStart(ev); var b = EvEnd(ev);
                    float top = Mathf.Max(0, (float)((a.Hour + a.Minute / 60f) - H0) * ROW);
                    float h2 = Mathf.Max(22, (float)(b - a).TotalHours * ROW);
                    var evv = ev;
                    var evEl = Ui.Col("ca-ev click", Ui.L((string)ev["title"], "b"), Ui.L($"{a:HH:mm} – {b:HH:mm}", "s"));
                    evEl.style.top = top; evEl.style.height = h2;
                    evEl.AddToClassList("clickable"); evEl.RegisterCallback<ClickEvent>(e2 => { e2.StopPropagation(); Sfx.Play("tick"); Edit(evv, null); });
                    col.Add(evEl);
                }
                if (d.Date == DateTime.Today)
                {
                    float nowLine = (float)((DateTime.Now.Hour + DateTime.Now.Minute / 60f) - H0) * ROW;
                    if (nowLine > 0 && nowLine < (H1 - H0 + 1) * ROW)
                    {
                        var now = Ui.E("ca-now"); now.style.top = nowLine; now.pickingMode = PickingMode.Ignore; col.Add(now);
                    }
                }
                bodyRow.Add(col);
            }
            week.Add(bodyRow);
            viewArea.Add(week);
        }

        void BuildMonth(VisualElement viewArea, DateTime s)
        {
            var month = Ui.Col("ca-month");
            var dow = Ui.Row("ca-month-dow");
            foreach (var d in new[] { "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun" }) dow.Add(Ui.L(d, "s grow center"));
            month.Add(dow);
            for (int w = 0; w < 6; w++)
            {
                var rowEl = Ui.Row("ca-month-row");
                for (int i = 0; i < 7; i++)
                {
                    var d = s.AddDays(w * 7 + i);
                    bool dim = d.Month != anchor.Month, today = d.Date == DateTime.Today;
                    var evs = events.Where(ev => Ymd(EvStart(ev)) == Ymd(d)).Take(3).ToList();
                    var cell = Ui.Col("ca-cell click" + (dim ? " dim" : "") + (today ? " today" : ""));
                    cell.Add(Ui.L(d.Day.ToString(), "s"));
                    foreach (var ev in evs)
                    {
                        var evv = ev;
                        var chip = Ui.L((string)ev["title"], "tag ca-month-ev click");
                        chip.AddToClassList("clickable"); chip.RegisterCallback<ClickEvent>(e2 => { e2.StopPropagation(); Sfx.Play("tick"); Edit(evv, null); });
                        cell.Add(chip);
                    }
                    var dd = d;
                    cell.AddToClassList("clickable"); cell.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Edit(null, Ymd(dd)); });
                    rowEl.Add(cell);
                }
                month.Add(rowEl);
            }
            viewArea.Add(month);
        }

        // Agenda tab: every loaded event (the current Range()), chronological, grouped by day.
        void BuildAgenda(VisualElement viewArea)
        {
            var list = Ui.Scroll("ca-agenda");
            var items = events.OrderBy(EvStart).ToList();
            string lastDay = null;
            foreach (var ev in items)
            {
                var day = EvStart(ev).ToString("ddd, d MMM");
                if (day != lastDay) { list.Add(Ui.L(day, "ca-agenda-day")); lastDay = day; }
                var evv = ev;
                var row = Ui.Row("mrow click", Ui.L((bool?)ev["all_day"] == true ? "All day" : EvStart(ev).ToString("HH:mm"), "time"), Ui.L((string)ev["title"], "grow"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(e2 => { Sfx.Play("tick"); Edit(evv, null); });
                list.Add(row);
            }
            if (items.Count == 0) list.Add(Ui.Note(connected ? "Nothing scheduled in this range." : "Connect Google to see your schedule here."));
            viewArea.Add(list);
        }

        void BuildLeftSide(VisualElement col)
        {
            var m = new DateTime(anchor.Year, anchor.Month, 1);
            var first = Monday(m);
            var busy = events.Select(ev => Ymd(EvStart(ev))).ToHashSet();
            var navBtns = Ui.Row("", Ui.Btn("‹", () => { Sfx.Play("tick"); anchor = anchor.AddMonths(-1); _ = Load(); }, "btn icon"),
                                        Ui.Btn("›", () => { Sfx.Play("tick"); anchor = anchor.AddMonths(1); _ = Load(); }, "btn icon"));
            var miniCard = Ui.Card("", Ui.Head(null, anchor.ToString("MMM yyyy"), navBtns));
            var mini = Ui.E("ca-mini");
            foreach (var d in new[] { "M", "T", "W", "T", "F", "S", "S" }) mini.Add(Ui.L(d, "s center"));
            for (int i = 0; i < 42; i++)
            {
                var d = first.AddDays(i);
                var cls = "ca-mini-cell click" + (d.Month != m.Month ? " dim" : "") + (d.Date == DateTime.Today ? " today" : "") + (busy.Contains(Ymd(d)) ? " busy" : "");
                var cell = Ui.L(d.Day.ToString(), cls);
                var dd = d;
                cell.AddToClassList("clickable"); cell.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); anchor = dd; view = "day"; SwitchModeSilently("classic"); _ = Load(); });
                mini.Add(cell);
            }
            Ui.Put(miniCard, mini);
            col.Add(miniCard);

            var calCard = Ui.Card("", Ui.Head("layers", uiMode == "hub" ? "Calendar Accounts" : "My Calendars"));
            Ui.Put(calCard, Ui.Row("mrow", Ui.E("check on"), Ui.L("Google (primary)", "grow"), Ui.L(connected ? "Synced" : "Not linked", "s")));
            col.Add(calCard);

            var ws = Monday(DateTime.Today); var we = ws.AddDays(7);
            var thisWeek = events.Where(ev => (bool?)ev["all_day"] != true && EvStart(ev) >= ws && EvStart(ev) < we).ToList();
            double meetH = thisWeek.Sum(ev => (EvEnd(ev) - EvStart(ev)).TotalHours);
            const double workH = 40;
            int pct = (int)Math.Min(100, Math.Round(meetH / workH * 100));
            var focusCard = Ui.Card("", Ui.Head(null, uiMode == "hub" ? "Time Intelligence" : "Focus & Capacity"));
            var ring = new Ring(96, pct);
            Ui.Cls(ring, "ca-focusring");
            ring.Add(Ui.Col("", Ui.L($"{pct}%", "h3"), Ui.L("booked", "s")));
            var focusRow = Ui.Row("", ring, Ui.Col("grow",
                Ui.Row("mrow", Ui.L("Meetings", "grow"), Ui.L($"{meetH:0.0}h", "b")),
                Ui.Row("mrow", Ui.L($"Free (of {workH:0}h)", "grow"), Ui.L($"{Math.Max(0, workH - meetH):0.0}h", "b"))));
            Ui.Put(focusCard, focusRow);
            col.Add(focusCard);
        }

        void SwitchModeSilently(string m)
        {
            uiMode = m; PlayerPrefs.SetString("ms.view.calendar", m); PlayerPrefs.Save();
            foreach (var kv in modeBtns) Ui.SetOn(kv.Value, kv.Key == uiMode);
        }

        void BuildRightSide(VisualElement col)
        {
            var today = events.Where(ev => Ymd(EvStart(ev)) == Ymd(DateTime.Today)).OrderBy(EvStart).ToList();
            var agendaCard = Ui.Card("", Ui.Head("calendar", "Today's Agenda", null, DateTime.Today.ToString("ddd, d MMM")));
            if (today.Count > 0)
                foreach (var ev in today)
                {
                    var evv = ev;
                    var r = Ui.Row("mrow click", Ui.L((bool?)ev["all_day"] == true ? "All day" : EvStart(ev).ToString("HH:mm"), "time"), Ui.L((string)ev["title"], "grow"));
                    r.AddToClassList("clickable"); r.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Edit(evv, null); });
                    Ui.Put(agendaCard, r);
                }
            else Ui.Put(agendaCard, Ui.Note(connected ? "Nothing scheduled today." : "Connect Google to see today's agenda."));
            col.Add(agendaCard);

            var aiCard = Ui.Card("", Ui.Head("star", "AI Scheduling"));
            foreach (var (t, sub, prompt) in new (string, string, string)[] {
                     ("Create a 2h focus block", "this week, for deep work", "Find and book a 2-hour focus block this week"),
                     ("Add travel buffers", "before and after trips", "Add 45-minute buffers around my travel this week"),
                     ("Protect lunch", "every weekday", "Block 12:30–13:30 for lunch on weekdays this week") })
            {
                var p = prompt;
                var applyBtn = Ui.Btn("Apply", () => { Sfx.Play("tick"); App.Ask(p); }, "btn gold");
                Ui.Put(aiCard, Ui.Row("mrow", Ui.Ic("calendar", 16, "gold"), Ui.Col("grow", Ui.L(t, "b"), Ui.L(sub, "s")), applyBtn));
            }
            col.Add(aiCard);

            var ws = Monday(DateTime.Today); var we = ws.AddDays(7);
            var thisWeek = events.Where(ev => (bool?)ev["all_day"] != true && EvStart(ev) >= ws && EvStart(ev) < we).ToList();
            double meetH = thisWeek.Sum(ev => (EvEnd(ev) - EvStart(ev)).TotalHours);
            var days = new Dictionary<string, int>();
            foreach (var ev in thisWeek) { var k = EvStart(ev).ToString("dddd"); days[k] = days.GetValueOrDefault(k) + 1; }
            var busiest = days.Count > 0 ? days.OrderByDescending(kv => kv.Value).First() : (KeyValuePair<string, int>?)null;
            var insCard = Ui.Card("", Ui.Head("trend", "Insights", null, "This week"));
            Ui.Put(insCard, Ui.Row("mrow", Ui.Ic("check", 16, "ok"), Ui.L($"{thisWeek.Count} events · {meetH:0.0}h booked", "grow")));
            if (busiest.HasValue)
            {
                var dayName = busiest.Value.Key;
                var row = Ui.Row("mrow click", Ui.Ic("calendar", 16, "gold"), Ui.L($"Busiest day: {dayName} ({busiest.Value.Value})", "grow"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); anchor = NextDateForDayName(dayName); view = "day"; SwitchModeSilently("classic"); _ = Load(); });
                Ui.Put(insCard, row);
            }
            else Ui.Put(insCard, Ui.Note("Insights appear once events are synced."));
            col.Add(insCard);
        }

        // ---------------------------------------------------------------------------------------- hub
        void BuildHub()
        {
            var tabsRow = Ui.Row("ca-hubtabs");
            tabsRow.Add(Ui.Grow());
            foreach (var (k, l) in new (string, string)[] { ("day", "Day"), ("week", "Week"), ("month", "Month"), ("agenda", "Agenda") })
            {
                var kk = k;
                tabsRow.Add(Ui.Pill(l, hubView == kk, () => { Sfx.Play("tick"); hubView = kk; _ = Load(); }));
            }
            body.Add(tabsRow);
            body.Add(BuildCalendarRing());

            var mid = Ui.Row("cols ca-hubmid");
            var leftCol = Ui.Col("stack ca-left");
            BuildLeftSide(leftCol);
            var dayCard = Ui.Card("fill ca-hubday");
            BuildHubMain(dayCard);
            var rightCol = Ui.Col("stack ca-right");
            BuildHubRight(rightCol);
            mid.Add(leftCol); mid.Add(dayCard); mid.Add(rightCol);
            body.Add(mid);
        }

        VisualElement BuildCalendarRing()
        {
            var stage = Ui.E("ca-ringstage");
            stage.Add(Ui.Avatar(96));
            stage.Add(Ui.Col("ca-ringlabel", Ui.L("Calendar", "h3 center"), Ui.L("Your Time Operating System", "s center")));
            var modules = new (string icon, string label, Action act)[]
            {
                ("target", "Schedule & Plan", () => Edit(null, null)),
                ("clock", "Focus Blocks", () => App.Ask("Find and book a 2-hour focus block this week")),
                ("users", "Meetings & Sync", () => { anchor = DateTime.Today; view = "week"; SwitchModeSilently("classic"); _ = Load(); }),
                ("refresh", "Auto Reschedule", () => App.Ask("Reschedule my day to resolve conflicts and add buffers")),
                ("compass", "Travel & Mobility", () => App.Ask("Add 45-minute travel buffers around my trips this week")),
                ("layers", "Time Allocation", () => App.Ask("How is my time allocated this week? Break it down by category.")),
                ("bulb", "Dependencies & Conflicts", () => App.Ask("List my scheduling conflicts this week and suggest fixes")),
            };
            int n = modules.Length;
            for (int i = 0; i < n; i++)
            {
                var (icon, label, act) = modules[i];
                float ang = (-90 + i * 360f / n) * Mathf.Deg2Rad;
                float x = 50 + 42 * Mathf.Cos(ang), y = 50 + 42 * Mathf.Sin(ang);
                var bubble = Ui.E("ca-ringicon"); bubble.Add(Ui.Ic(icon, 20, "gold"));
                var mod = Ui.Col("ca-ringmod click", bubble, Ui.L(label, "s center"));
                mod.style.left = Length.Percent(x); mod.style.top = Length.Percent(y);
                mod.AddToClassList("clickable"); mod.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); act(); });
                stage.Add(mod);
            }
            return stage;
        }

        // Hub's main panel switches between Day (timeline + Focus Mode), Week, Month and Agenda — same Range().
        void BuildHubMain(VisualElement card)
        {
            VisualElement head;
            var area = Ui.E("ca-view fill");
            if (hubView == "day")
            {
                var toggleBtn = Ui.Pill(focusMode ? "Focus Mode: On" : "Focus Mode: Off", focusMode, () => { Sfx.Play("tick"); focusMode = !focusMode; Draw(); });
                head = Ui.Row("ca-bar", Ui.L($"Today, {DateTime.Today:ddd d MMM yyyy}", "b"), Ui.Grow(), toggleBtn);
                BuildWeekOrDay(area, DateTime.Today, 1, focusMode);
            }
            else if (hubView == "week")
            {
                var (s, e) = Range();
                head = Ui.Row("ca-bar", Ui.L($"{s.Day} – {e.AddDays(-1):d MMM yyyy}", "b"));
                BuildWeekOrDay(area, s, 7);
            }
            else if (hubView == "month")
            {
                head = Ui.Row("ca-bar", Ui.L(anchor.ToString("MMMM yyyy"), "b"));
                var (s, _) = Range();
                BuildMonth(area, s);
            }
            else
            {
                head = Ui.Row("ca-bar", Ui.L("Agenda · Next 14 Days", "b"));
                BuildAgenda(area);
            }
            if (!connected) area.Add(ConnectBanner());
            Ui.Put(card, head, area);
        }

        void BuildHubRight(VisualElement col)
        {
            var upcoming = events.Where(ev => EvStart(ev).Date >= DateTime.Today && EvStart(ev).Date < DateTime.Today.AddDays(7)).OrderBy(EvStart).ToList();
            var upCard = Ui.Card("", Ui.Head("calendar", "Upcoming", null, "Next 7 Days"));
            if (upcoming.Count == 0) Ui.Put(upCard, Ui.Note("Nothing coming up in the next 7 days."));
            else foreach (var ev in upcoming.Take(8))
            {
                var evv = ev;
                var row = Ui.Row("mrow click",
                    Ui.Col("meta", Ui.L(EvStart(ev).ToString("ddd d MMM"), "s"), Ui.L((bool?)ev["all_day"] == true ? "All day" : EvStart(ev).ToString("HH:mm"), "s")),
                    Ui.L((string)ev["title"], "grow"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Edit(evv, null); });
                Ui.Put(upCard, row);
            }
            col.Add(upCard);

            var aiCard = Ui.Card("", Ui.Head("star", "AI Rescheduling"));
            foreach (var (t, sub, prompt) in new (string, string, string)[] {
                     ("Create a 2h focus block", "this week, for deep work", "Find and book a 2-hour focus block this week"),
                     ("Add travel buffers", "before and after trips", "Add 45-minute buffers around my travel this week"),
                     ("Resolve conflicts", "fix overlapping meetings", "Resolve my scheduling conflicts this week and suggest fixes") })
            {
                var p = prompt;
                var applyBtn = Ui.Btn("Apply", () => { Sfx.Play("tick"); App.Ask(p); }, "btn gold");
                Ui.Put(aiCard, Ui.Row("mrow", Ui.Ic("calendar", 16, "gold"), Ui.Col("grow", Ui.L(t, "b"), Ui.L(sub, "s")), applyBtn));
            }
            col.Add(aiCard);

            var conflicts = FindConflicts();
            var confCard = Ui.Card("", Ui.Head("bell", "Scheduling Conflicts", null, conflicts.Count > 0 ? $"{conflicts.Count}" : null));
            if (conflicts.Count == 0) Ui.Put(confCard, Ui.Note("No clashes detected in the next two weeks."));
            else foreach (var (a, b) in conflicts.Take(5))
            {
                var aa = a;
                var row = Ui.Row("mrow click", Ui.Ic("bell", 16, "bad"), Ui.Col("grow", Ui.L($"Clash: {(string)a["title"]} ↔ {(string)b["title"]}", "b"), Ui.L($"{EvStart(a):ddd d MMM · HH:mm}", "s")));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Edit(aa, null); });
                Ui.Put(confCard, row);
            }
            col.Add(confCard);

            // derived from real events: anything whose title reads like travel, so we can offer a real buffer action
            var travel = events.Where(ev => { var t = ((string)ev["title"] ?? "").ToLowerInvariant(); return t.Contains("flight") || t.Contains("travel") || t.Contains("trip"); }).OrderBy(EvStart).ToList();
            var travelCard = Ui.Card("", Ui.Head("compass", "Travel & Buffer", null, "Next 14 days"));
            if (travel.Count == 0) Ui.Put(travelCard, Ui.Note("No travel detected in your events."));
            else foreach (var ev in travel.Take(4))
            {
                var evv = ev;
                var applyBtn = Ui.Btn("Add buffer", () => { Sfx.Play("tick"); App.Ask($"Add 45-minute travel buffers around '{(string)evv["title"]}'."); }, "btn gold");
                Ui.Put(travelCard, Ui.Row("mrow", Ui.Ic("compass", 16, "gold"), Ui.Col("grow", Ui.L((string)ev["title"], "b"), Ui.L(EvStart(ev).ToString("ddd d MMM · HH:mm"), "s")), applyBtn));
            }
            col.Add(travelCard);
        }

        // ---------------------------------------------------------------------------------------- edit
        void Edit(JObject ev, string day)
        {
            var d0 = ev != null ? Ymd(EvStart(ev)) : (day ?? Ymd(anchor));
            string T(DateTime d) => d.ToString("HH:mm");
            var fields = new List<DrawerField>
            {
                new DrawerField { id = "title", label = "What", value = ev != null ? (string)ev["title"] : "", placeholder = "Lunch with Xavier" },
                new DrawerField { id = "date", label = "Date", value = d0, placeholder = "YYYY-MM-DD" },
                new DrawerField { id = "all_day", label = "All day", type = "toggle", value = ev != null && (bool?)ev["all_day"] == true ? "true" : "false" },
                new DrawerField { id = "start", label = "Starts", value = ev != null && (bool?)ev["all_day"] != true ? T(EvStart(ev)) : "09:00", placeholder = "HH:MM" },
                new DrawerField { id = "end", label = "Ends", value = ev != null && (bool?)ev["all_day"] != true ? T(EvEnd(ev)) : "10:00", placeholder = "HH:MM" },
                new DrawerField { id = "location", label = "Where", value = ev != null ? (string)ev["location"] : "" },
                new DrawerField { id = "description", label = "Notes", type = "textarea", rows = 4, value = ev != null ? (string)ev["description"] : "" },
            };
            Func<Task> onDelete = ev != null ? async () =>
            {
                var r = await Api.Delete($"/api/calendar/{Api.Q((string)ev["id"])}");
                if (!Alive) return;
                Toasts.Show(r.ok ? "Event deleted" : r.message, !r.ok);
                await Load();
            } : null;

            Drawer.Open(ev != null ? "Edit event" : "New event", fields, async vals =>
            {
                bool allDay = vals["all_day"] == "true";
                JObject body = allDay
                    ? new JObject { ["title"] = vals["title"], ["all_day"] = true, ["date"] = vals["date"], ["tz"] = Tz(), ["location"] = vals["location"], ["description"] = vals["description"] }
                    : new JObject { ["title"] = vals["title"], ["start"] = Iso(vals["date"], vals["start"]), ["end"] = Iso(vals["date"], vals["end"]), ["location"] = vals["location"], ["description"] = vals["description"] };
                ApiResult r;
                if (ev != null) { body["original"] = ev; r = await Api.Put($"/api/calendar/{Api.Q((string)ev["id"])}", body); }
                else r = await Api.Post("/api/calendar", body);
                if (!Alive) return true;
                if (!r.ok) { Toasts.Show(r.message, true); return false; }
                Toasts.Show(ev != null ? "Event updated" : "Event added");
                await Load();
                return true;
            },
            onDelete: onDelete, deleteLabel: "Delete", deleteConfirm: ev != null ? $"Delete \"{(string)ev["title"]}\" from your Google Calendar?" : null);
        }
    }
}
