// Life OS: the personal operating system page (docs/design-refs/lifeos.png, docs/design-refs/v1/lifeos-hub.jpg).
// A left sub-nav (docs/design-refs/v1/weekly-boss.jpg) links to the dedicated Life OS screens another agent is
// building (World Map, Skill Tree, Quests, Daily Missions, Weekly Boss, Campaigns, Achievements) plus Chronicle.
// The main column keeps the five v0 tabs: Overview (pillar ring, personal stats, daily check-in, routines),
// Quests (a short honest summary that links out instead of duplicating the dedicated pages), North star /
// This season / Journal (vault doc + per-day journal editors). Clicking a pillar orb (or route lifeos/<folder>)
// opens that pillar's why/goals/current-state + onboarding editor, same endpoints and conflict handling as v0.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class LifeOsPage : Page
    {
        static readonly string[] PICON = { "compass", "eye", "heart", "clock", "users", "bookopen", "briefcase", "award", "trend", "stack", "leaf", "tree" };
        static readonly (float x, float y)[] RING_POS =
        {
            (50, 6), (72, 13), (88, 29), (93, 52), (86, 75), (72, 92), (50, 98), (28, 92), (14, 75), (7, 52), (12, 29), (28, 13),
        };
        static readonly (string key, string label)[] TABS =
        {
            ("overview", "Overview"), ("quests", "Quests"), ("north-star", "North star"), ("season", "This season"), ("journal", "Journal"),
        };
        // the Life OS sub-nav from weekly-boss.jpg: routes another agent is building, plus our own Chronicle.
        static readonly (string label, string icon, string route)[] SUBNAV =
        {
            ("Overview", "eye", null), ("World Map", "compass", "world"), ("Skill Tree", "tree", "skills"),
            ("Quests", "target", "quests"), ("Daily Missions", "checksq", "missions"), ("Weekly Boss", "zap", "boss"),
            ("Campaigns", "trend", "campaigns"), ("Achievements", "award", "achievements"), ("Chronicle", "bookopen", "chronicle"),
        };

        VisualElement body;
        string tab = "overview";
        string openPillar;
        Action<string> selectTab;
        Button subNavOverview;

        public override void Mount()
        {
            var p0 = Param(0);
            var tabKeys = new[] { "quests", "north-star", "season", "journal" };
            if (p0 != null && Array.IndexOf(tabKeys, p0) >= 0) { tab = p0; openPillar = null; }
            else if (!string.IsNullOrEmpty(p0)) { tab = "overview"; openPillar = p0; }
            else { tab = "overview"; openPillar = null; }

            var tabsRow = Pages.Tabs(TABS, tab, OnTab, out selectTab);
            var mainCol = Ui.Col("lo-main grow");
            mainCol.Add(Pages.Title("sun", "Life OS", "Your personal operating system for a balanced life.", tabsRow));
            body = Ui.Col("lo-body fill");
            mainCol.Add(body);
            Root.Add(Ui.Row("lo-shell fill", BuildSubNav(), mainCol));
            Show(tab);
        }

        public override void Refresh()
        {
            if (tab == "overview" && openPillar == null && body != null) _ = LoadOverview();
        }

        void OnTab(string k) { tab = k; openPillar = null; Show(k); }

        void Show(string t)
        {
            tab = t;
            UpdateSubNav();
            body.Clear();
            body.Add(Pages.Loading());
            if (t == "overview") { if (openPillar != null) _ = LoadPillar(openPillar); else _ = LoadOverview(); return; }
            if (t == "quests") { _ = LoadQuests(); return; }
            if (t == "north-star") { _ = LoadDoc("north-star", "North star", "Where you're ultimately heading. Monosapiens reads this before helping you decide anything big."); return; }
            if (t == "season") { _ = LoadDoc("current-season", "Current season", "What this season of life is about: the 1 to 3 things you're focusing on now, and your 30/90-day goals."); return; }
            _ = LoadJournal(null);
        }

        void GoTab(string key) { Sfx.Play("tick"); tab = key; selectTab?.Invoke(key); Show(key); }
        void Nav(string path) { Sfx.Play("tick"); Router.Go(path); }
        void Ask(string text) { Sfx.Play("tick"); App.Ask(text); }

        // ---------------------------------------------------------------------------------------------- sub-nav
        VisualElement BuildSubNav()
        {
            var col = Ui.Col("lo-subnav");
            col.Add(Ui.L("Life OS", "lo-subnav-head"));
            foreach (var entry in SUBNAV)
            {
                var route = entry.route;
                var btn = Ui.Btn(entry.label, null, "lo-subnav-item", entry.icon);
                btn.clicked += () =>
                {
                    Sfx.Play("tick");
                    if (route == null) { openPillar = null; tab = "overview"; selectTab?.Invoke("overview"); Show("overview"); }
                    else Router.Go(route);
                };
                if (route == null) subNavOverview = btn;
                col.Add(btn);
            }
            return col;
        }

        void UpdateSubNav() { if (subNavOverview != null) Ui.SetOn(subNavOverview, tab == "overview"); }

        // ---------------------------------------------------------------------------------------------- overview
        async Task LoadOverview()
        {
            var pl = Api.Get("/api/vault/pillars");
            var tk = Api.Get("/api/vault/tasks");
            var se = Api.Get("/api/vault/doc/current-season");
            var au = Api.Get("/api/automations");
            await Task.WhenAll(pl, tk, se, au);
            if (!Alive) return;
            var plR = pl.Result; var tkR = tk.Result; var seR = se.Result; var auR = au.Result;

            var plist = plR.ok ? (plR["pillars"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            int score = plist.Count > 0 ? Mathf.RoundToInt((float)plist.Sum(p => (int?)p["pct"] ?? 0) / plist.Count) : 0;
            int PctOf(string id2)
            {
                var m = plist.FirstOrDefault(p => ((string)p["id"])?.StartsWith(id2) == true);
                return (int?)m?["pct"] ?? 0;
            }

            var tasks = tkR.ok
                ? (tkR["tasks"] as JArray)?.OfType<JObject>()
                    .Where(t => (bool?)t["star"] == true || ((t["tags"] as JArray)?.Any(g => string.Equals((string)g, "today", StringComparison.OrdinalIgnoreCase)) ?? false))
                    .ToList() ?? new List<JObject>()
                : new List<JObject>();

            var seasonBody = seR.ok ? (string)seR["body"] ?? "" : "";
            var goals = Regex.Matches(seasonBody, @"^- \[( |x)\] (.+)$", RegexOptions.Multiline).Cast<Match>()
                .Select(m => (done: m.Groups[1].Value == "x", text: m.Groups[2].Value)).ToList();

            var routines = auR.ok
                ? (auR["automations"] as JArray)?.OfType<JObject>().Where(a => Regex.IsMatch((string)a["schedule_words"] ?? "", "^Every day at|^Weekdays at")).ToList() ?? new List<JObject>()
                : new List<JObject>();

            var life = LifeState.Data;
            if (!Alive) return;
            body.Clear();

            var left = Ui.Scroll("lo-col lo-col-left");
            BuildPersonal(left, score, PctOf);
            BuildFocus(left, tasks);
            BuildGoals(left, goals);

            var center = BuildCenter(life, goals, PctOf("04"));

            var right = Ui.Scroll("lo-col lo-col-right");
            BuildCheckinCard(right);
            BuildHabits(right, life);
            BuildRoutines(right, routines);

            body.Add(Ui.Row("lo-grid3", left, center, right));
        }

        void BuildPersonal(VisualElement col, int score, Func<string, int> pct)
        {
            var card = Ui.Card("lo-personal", Ui.Head("star", "Personal Overview"));
            var scoreRow = Ui.Row("lo-score", Ui.Avatar(54),
                Ui.Col("grow", Ui.Row("", Ui.L("Life Score", "grow"), Ui.L(score.ToString(), "b"), Ui.L("/100", "s")), Ui.Bar(score)));
            var mini = Ui.Row("lo-mini",
                MiniStat("heart", "Health", pct("03")), MiniStat("brain", "Mind", pct("02")),
                MiniStat("zap", "Energy", pct("04")), MiniStat("leaf", "Balance", pct("11")));
            Ui.Put(card, scoreRow, mini);
            col.Add(card);
        }

        static VisualElement MiniStat(string icon, string label, int val) =>
            Ui.Col("lo-ministat", Ui.Ic(icon, 16, "gold"), Ui.L(val.ToString(), "b"), Ui.L(label, "s"));

        void BuildFocus(VisualElement col, List<JObject> tasks)
        {
            var card = Ui.Card("lo-focus", Ui.Head("calendar", "Today's Focus"));
            if (tasks.Count > 0)
            {
                foreach (var t in tasks.Take(4))
                {
                    bool done = (bool?)t["done"] == true;
                    Ui.Put(card, Ui.Row("mrow", Ui.E("check" + (done ? " on" : "")), Ui.L((string)t["text"], "grow" + (done ? " done" : ""))));
                }
            }
            else
            {
                Ui.Put(card, Ui.Note("Star a task or tag it #Today to focus on it here."), Ui.Btn("Open Tasks →", () => Nav("tasks"), "link"));
            }
            col.Add(card);
        }

        void BuildGoals(VisualElement col, List<(bool done, string text)> goals)
        {
            var card = Ui.Card("lo-goals", Ui.Head("target", "Goals & Progress", Ui.Btn("View All →", () => GoTab("season"), "link")));
            if (goals.Count > 0)
            {
                foreach (var g in goals.Take(4))
                    Ui.Put(card, Ui.Col("lo-goal-row", Ui.Row("", Ui.L(g.text, "grow"), g.done ? Ui.L("Done", "s") : null), Ui.Bar(g.done ? 100 : 8)));
            }
            else Ui.Put(card, Ui.Note("Set your 30/90-day goals in This season or during onboarding."));
            col.Add(card);
        }

        VisualElement BuildCenter(JObject life, List<(bool done, string text)> goals, int energyPct)
        {
            var col = Ui.Col("lo-center");
            var ring = Ui.E("lo-ring");
            var pillars = LifeState.Pillars.OfType<JObject>().ToList();
            for (int i = 0; i < pillars.Count && i < RING_POS.Length; i++)
            {
                var p = pillars[i];
                var folder = (string)p["folder"];
                var pid = (string)p["id"] ?? folder;
                int pct = (int?)p["pct"] ?? 0, lv = (int?)p["level"] ?? 1;
                var pillarTex = Art.PillarIcon(pid);
                VisualElement icon = pillarTex != null ? Art.Img(pillarTex, "lo-orb-icon") : Ui.Ic(PICON[i % PICON.Length], 18, "gold"); // layout holds either way
                var orb = Ui.Card("lo-orb",
                    Ui.Row("", icon, Ui.L(LifeState.Short(p), "lo-orb-name"), Ui.Grow(), Ui.L($"Lv.{lv}", "lo-orb-lv")),
                    Ui.Bar(pct), Ui.L($"{pct}% known", "lo-orb-pct"));
                orb.style.left = Length.Percent(RING_POS[i].x);
                orb.style.top = Length.Percent(RING_POS[i].y);
                orb.style.translate = new Translate(Length.Percent(-50), Length.Percent(-50));
                orb.AddToClassList("clickable"); orb.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("lifeos/" + folder, false); });
                float ph = i * .6f;
                orb.schedule.Execute(() => orb.style.translate = new Translate(Length.Percent(-50), Length.Percent(-50 + Mathf.Sin(Time.time * .8f + ph) * 2.4f))).Every(33);
                ring.Add(orb);
            }
            var ringGlow = Ui.E("lo-ring-glow"); Gfx.Bg(ringGlow, Gfx.Glow(300, 1.7f)); ring.Add(ringGlow);
            ring.Add(Ui.E("lo-ring-core", Ui.Avatar(118)));
            int ovLv = (int?)life?["overall"]?["level"] ?? 1, into = (int?)life?["overall"]?["into"] ?? 0, need = (int?)life?["overall"]?["need"] ?? 0;
            ring.Add(Ui.Card("lo-ring-label",
                Ui.L("✦ Life OS", "h3"), Ui.L("Your Personal Operating System", "s"),
                Ui.Row("", Ui.L($"Lv.{ovLv}", "b"), Ui.Bar((float)into * 100 / Math.Max(1, need), 130), Ui.L($"{into} / {need} XP", "s"))));
            col.Add(ring);

            var bottom = Ui.Row("lo-bottom", BuildEnergyCard(energyPct), BuildThisWeek(life, goals));
            col.Add(bottom);
            return col;
        }

        VisualElement BuildEnergyCard(int energyPct)
        {
            var card = Ui.Card("lo-energy", Ui.Head("heartpulse", "Energy & Recovery", Demo.On ? Ui.Tag("Demo", "gold") : null));
            if (!Demo.On)
            {
                Ui.Put(card, Ui.Note("Connect a health source (Apple Health, Oura, Whoop) to see energy, sleep and recovery here."));
                return card;
            }
            // Demo.On: the ring is a real number (today's Energy pillar %); the sub-metrics have no backend yet,
            // so they're tasteful demo values, clearly marked, rather than a blank panel (brief rule 4).
            var row = Ui.Row("lo-energy-row",
                Ui.Col("lo-energy-ring", new Ring(84, energyPct, Gfx.Gold), Ui.L($"{energyPct}%", "lo-energy-pct"), Ui.L("Energy", "s")),
                Ui.Col("grow", EnergyBar("Focus", 92), EnergyBar("Stamina", 86), EnergyBar("Recovery", 83), EnergyBar("Sleep", 78)));
            Ui.Put(card, row, Ui.Note("Demo — connect Apple Health, Oura or Whoop for your real numbers."));
            return card;
        }

        static VisualElement EnergyBar(string label, int pct) =>
            Ui.Col("lo-energy-sub", Ui.Row("", Ui.L(label, "grow s"), Ui.L($"{pct}%", "s")), Ui.Bar(pct));

        VisualElement BuildThisWeek(JObject life, List<(bool done, string text)> goals)
        {
            var activity = (life?["activity"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var weekAgo = DateTime.Now.AddDays(-7);
            var wk = activity.Where(e => ParseTs((string)e["ts"]) > weekAgo).ToList();
            int xpSum = wk.Sum(e => (int?)e["xp"] ?? 0);
            int goalsDone = goals.Count(g => g.done);
            var card = Ui.Card("lo-week", Ui.Head("star", "This Week", Ui.Tag($"+{xpSum} XP", "gold")));
            int goalsTotal = Math.Max(goals.Count, 1);
            Ui.Put(card,
                WeekRow("Things logged", wk.Count, Math.Max(wk.Count, 1)),
                WeekRow("Goals done", goalsDone, goalsTotal));
            if (Demo.On) Ui.Put(card, WeekRow("Habits (demo)", 5, 7), WeekRow("Focus hours (demo)", 18, 24));
            return card;
        }

        static VisualElement WeekRow(string label, int n, int total) =>
            Ui.Col("lo-week-row", Ui.Row("", Ui.L(label, "grow s"), Ui.L($"{n} / {total}", "s")), Ui.Bar(total > 0 ? n * 100f / total : 0));

        void BuildCheckinCard(VisualElement col)
        {
            var card = Ui.Card("lo-checkin", Ui.Head("star", "Daily Check-in"));
            var steps = Ui.Row("lo-steps");
            string[] stepNames = { "Check-in", "Reflect", "Plan", "Commit" };
            for (int i = 0; i < stepNames.Length; i++)
                steps.Add(Ui.Col("lo-step" + (i == 0 ? " on" : ""), Ui.E("lo-step-dot"), Ui.L(stepNames[i], "s")));
            Ui.Put(card, steps, Ui.L("How are you feeling today?", "lo-mood-q"));

            var moodRow = Ui.Row("lo-mood-row");
            string mood = null;
            var moodBtns = new List<Button>();
            foreach (var m in new[] { "Great", "Good", "Okay", "Tired", "Stressed" })
            {
                var mm = m;
                var b = Ui.Pill(m, false, null);
                b.clicked += () => { Sfx.Play("tick"); mood = mm; foreach (var bb in moodBtns) Ui.SetOn(bb, bb == b); };
                moodBtns.Add(b);
                moodRow.Add(b);
            }
            Ui.Put(card, moodRow);

            var complete = Ui.Primary("✓ Complete Check-in", null);
            complete.clicked += async () =>
            {
                Sfx.Play("tick");
                if (mood == null) { Toasts.Show("Pick how you're feeling first.", true); return; }
                var day = DateTime.Today.ToString("yyyy-MM-dd");
                var cur = await Api.Get("/api/vault/journal/" + day);
                if (!Alive) return;
                var prev = cur.ok ? (string)cur["body"] ?? "" : "";
                var newBody = (prev.Length > 0 ? prev.TrimEnd() + "\n\n" : "") + $"Check-in: feeling {mood.ToLowerInvariant()}.\n";
                var res = await Api.Put("/api/vault/journal/" + day, new JObject { ["body"] = newBody, ["version"] = cur.ok ? cur["version"] : (JToken)"0" });
                if (!Alive) return;
                Toasts.Show(res.ok ? "Checked in. Today counts toward your streak." : res.message, !res.ok);
                if (res.ok)
                {
                    Sfx.Play("xp"); World.Pulse(1f);
                    App.Ask($"I just checked in feeling {mood.ToLowerInvariant()}. ");
                    await LifeState.Load();
                }
            };
            Ui.Put(card, complete);
            col.Add(card);
        }

        void BuildHabits(VisualElement col, JObject life)
        {
            int days = (int?)life?["streak"]?["days"] ?? 0;
            var card = Ui.Card("lo-habits", Ui.Head("calendar", "Habits & Streaks", Demo.On ? Ui.Tag("Demo", "gold") : null));
            Ui.Put(card, Ui.Row("mrow", Ui.Ic("zap", 16, "flame"), Ui.L("Check-in streak", "grow"), Ui.L($"{days}d", "b")));
            if (Demo.On)
            {
                // No habit tracker on the backend yet: tasteful demo rows (brief rule 4) rather than a blank card.
                foreach (var (icon, name, streakDays, dots) in new (string, string, int, int)[] {
                         ("heartpulse", "Workout / Move", 28, 5), ("leaf", "Healthy Eating", 21, 4), ("clock", "Sleep ≥ 7h", 19, 4),
                         ("wave", "Hydration ≥ 2L", 30, 6), ("bookopen", "Read / Learn", 12, 2) })
                    Ui.Put(card, HabitRow(icon, name, streakDays, dots));
            }
            else _ = FillHabits(card);
            col.Add(card);
        }

        // Habits are entries in the vault (habits/*.md); each shows the pillars it feeds.
        async Task FillHabits(VisualElement card)
        {
            var r = await Api.Get("/api/entities");
            if (!Alive) return;
            var habits = (r.ok ? r["entities"] as JArray : null)?.OfType<JObject>().Where(e => (string)e["type"] == "habit").ToList() ?? new List<JObject>();
            if (habits.Count == 0) { Ui.Put(card, Ui.Note("No habits yet. Tell Monosapiens one to track (\"I want to work out 4 times a week\") and it shows here.")); return; }
            foreach (var h in habits)
            {
                var row = Ui.Row("mrow", Ui.Ic("zap", 16, "gold"), Ui.L((string)h["name"], "grow"));
                foreach (var pid in (h["pillars"] as JArray ?? new JArray()).Select(x => (string)x))
                {
                    var pl = LifeState.Pillar(pid);
                    row.Add(Ui.Tag(LifeState.Short(pid)));
                }
                Ui.Put(card, row);
            }
        }

        static VisualElement HabitRow(string icon, string name, int days, int filledDots)
        {
            var dots = Ui.Row("lo-habit-dots");
            for (int i = 0; i < 6; i++) dots.Add(Ui.E("sdot" + (i < filledDots ? " on" : "")));
            return Ui.Row("mrow", Ui.Ic(icon, 16, "gold"), Ui.L(name, "grow"), dots, Ui.L($"{days}d", "s"));
        }

        static string RoutineIcon(string name)
        {
            var s = (name ?? "").ToLowerInvariant();
            if (s.Contains("morning")) return "sun";
            if (s.Contains("deep work") || s.Contains("focus") || s.Contains("work")) return "brain";
            if (s.Contains("wellness") || s.Contains("break") || s.Contains("meal") || s.Contains("lunch") || s.Contains("eat")) return "fork";
            if (s.Contains("movement") || s.Contains("workout") || s.Contains("exercise") || s.Contains("gym")) return "zap";
            if (s.Contains("wind down") || s.Contains("sleep") || s.Contains("evening") || s.Contains("night")) return "bed";
            return "clock";
        }

        static readonly Dictionary<string, string> ROUTINE_NAMES = new() {
            ["ms-calendar-sync"] = "Calendar sync", ["ms-noticed"] = "Nightly review", ["ms-morning-brief"] = "Morning brief",
            ["ms-evening-checkin"] = "Evening check-in", ["ms-nightly-sweep"] = "Nightly sweep", ["ms-wiki"] = "Wiki upkeep", ["ms-backup"] = "Nightly backup" };

        void BuildRoutines(VisualElement col, List<JObject> routines)
        {
            var card = Ui.Card("lo-routines", Ui.Head("clock", "Routines", Ui.Btn("Manage →", () => Nav("automations"), "link")));
            if (routines.Count > 0)
            {
                foreach (var r in routines)
                {
                    string raw = (string)r["name"] ?? "";
                    string name = ROUTINE_NAMES.TryGetValue(raw, out var nice) ? nice : Regex.Replace(raw, "^ms-", "").Replace("-", " ");
                    string sched = Regex.Replace((string)r["schedule_words"] ?? "", "^Every day at |^Weekdays at ", "");
                    bool enabled = (bool?)r["enabled"] == true;
                    var row = Ui.Row("mrow", Ui.Ic(RoutineIcon(name), 16, "gold"), Ui.L(name, "grow"), Ui.L(sched, "s"));
                    row.style.opacity = enabled ? 1f : 0.55f;
                    Ui.Put(card, row);
                }
            }
            else Ui.Put(card, Ui.Note("Daily automations appear here as routines."));
            col.Add(card);
        }

        static DateTime ParseTs(string iso) =>
            DateTime.TryParse(iso ?? "", CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var d) ? d : DateTime.MinValue;

        // ---------------------------------------------------------------------------------------------- pillar detail
        async Task LoadPillar(string id)
        {
            if (Regex.IsMatch(id ?? "", @"^\d{1,2}$"))               // "lifeos/1" or "/01": find the pillar's folder
            {
                var all = await Api.Get("/api/vault/pillars");
                var hit = (all.ok ? all["pillars"] as JArray : null)?.OfType<JObject>().FirstOrDefault(x => ((string)x["id"] ?? "").StartsWith(id.PadLeft(2, '0')));
                if (hit != null) { id = (string)hit["id"]; openPillar = id; }
            }
            string pid = (id ?? "").Length >= 2 ? id.Substring(0, 2) : id;
            var both = new[] { Api.Get("/api/vault/pillars/" + Api.Q(id)), Api.Get("/api/pillars/" + Api.Q(pid)) };
            await Task.WhenAll(both);
            var r = both[0].Result;
            var model = both[1].Result.ok ? both[1].Result.data as JObject : null;
            if (!Alive) return;
            if (!r.ok) { openPillar = null; _ = LoadOverview(); return; }
            var p = r.data as JObject;
            body.Clear();
            var host = Ui.Scroll("lo-pillar-scroll");      // the pillar view is long: it scrolls
            body.Add(host);

            host.Add(Ui.Btn("← All pillars", () =>
            {
                Sfx.Play("tick"); openPillar = null; tab = "overview"; selectTab?.Invoke("overview"); Show("overview");
            }, "pill"));

            string title = (string)p["title"] ?? id;
            int lv = (int?)p["level"] ?? 1, into = (int?)p["into"] ?? 0, need = (int?)p["need"] ?? 0, pct = (int?)p["pct"] ?? 0;
            string gives = (string)p["gives"]; string updated = (string)p["updated"];
            host.Add(Ui.Row("lo-pillar-head",
                Ui.L(title, "h2"),
                !string.IsNullOrEmpty(gives) ? Ui.Tag("gives " + gives) : null,
                !string.IsNullOrEmpty(updated) ? Ui.L("Updated " + Ui.When(updated), "s") : null,
                Ui.Grow(),
                Ui.L($"Lv.{lv}", "b"), Ui.Bar((float)into * 100 / Math.Max(1, need), 120), Ui.L($"{into} / {need} XP", "s"), Ui.Tag($"{pct}% known", "gold")));

            if (model != null) PillarModel(host, model, pid, id);

            var cols = Ui.Row("lo-pillar-cols");
            var leftCard = Ui.Card("lo-pillar-left");
            var whyField = Ui.Field((string)p["why"] ?? "", "In your own words");
            var goalsField = Ui.Field((string)p["goals"] ?? "", "Separate with ; e.g. Sleep 7h; Run a 10k");
            var stateField = Ui.Field((string)p["current_state"] ?? "", "An honest snapshot");
            Ui.Put(leftCard, Ui.Labeled("Why it matters to you", whyField), Ui.Labeled("Goals", goalsField), Ui.Labeled("Where you are now", stateField));
            var notes = p["notes"] as JArray;
            if (notes != null && notes.Count > 0)
            {
                var notesCol = Ui.Col("lo-pillar-notes");
                notesCol.Add(Ui.L("Notes in this pillar", "field-label"));
                foreach (JObject n in notes)
                {
                    string nid = (string)n["id"];
                    string ntitle = (string)n["title"] == "_overview" ? "Overview (written by Monosapiens)" : (string)n["title"];
                    var row = Ui.Row("mrow click", Ui.Ic("book", 16), Ui.L(ntitle, "grow"));
                    row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("knowledge/note/" + nid); });
                    notesCol.Add(row);
                }
                Ui.Put(leftCard, notesCol);
            }
            cols.Add(leftCard);

            var rightCard = Ui.Card("lo-pillar-right");
            var onboarding = p["onboarding"] as JArray ?? new JArray();
            int answered = onboarding.Count(q => !string.IsNullOrEmpty((string)q["a"]));
            Ui.Put(rightCard, Ui.L($"Getting to know you ({answered}/{onboarding.Count} answered)", "field-label"));
            var answerFields = new List<TextField>();
            if (onboarding.Count > 0)
            {
                foreach (JObject q in onboarding)
                {
                    var f = Ui.Field((string)q["a"] ?? "", "Your answer");
                    answerFields.Add(f);
                    var creates = model?["questions"] is JArray mq ? mq.OfType<JArray>().FirstOrDefault(x => (string)x[0] == (string)q["q"])?[1] : null;
                    Ui.Put(rightCard, Ui.Labeled((string)q["q"], f, creates != null ? "→ " + (string)creates : null));
                }
            }
            else Ui.Put(rightCard, Ui.Note("No questions for this pillar."));
            cols.Add(rightCard);
            host.Add(cols);

            var saveBtn = Ui.Primary("Save", null);
            saveBtn.clicked += async () =>
            {
                Sfx.Play("tick");
                var payload = new JObject
                {
                    ["why"] = whyField.value, ["goals"] = goalsField.value, ["current_state"] = stateField.value,
                    ["answers"] = JArray.FromObject(answerFields.Select(f => f.value).ToList()),
                    ["version"] = p["version"], ["onboarding_version"] = p["onboarding_version"],
                };
                var res = await Api.Put("/api/vault/pillars/" + Api.Q(id), payload);
                if (!Alive) return;
                if (res.ok) Toasts.Show("Saved"); else if (!res.conflict) Toasts.Show(res.message, true);
                await LoadPillar(id);
            };
            host.Add(Ui.Row("lo-pillar-foot", Ui.Grow(), Ui.Btn("Talk it through with Monosapiens", () => Ask($"Coach me on my {title} pillar"), "pill", "chat"), saveBtn));
        }

        // ---------------------------------------------------------------------------------------------- quests
        // The pillar as a lens over the vault's entries (server/entities.py pillar_page): what it is and gives, its five
        // domains, its measures, the entries in it with why, Monosapiens' guesses to confirm, and the pillars it reaches.
        static readonly Dictionary<string, string> TYPE_LABEL = new() {
            ["person"] = "People", ["org"] = "Organisations", ["role"] = "Roles", ["value"] = "Values", ["assessment"] = "Assessments",
            ["chapter"] = "Life story", ["goal"] = "Goals", ["project"] = "Projects", ["opportunity"] = "Opportunities", ["habit"] = "Habits",
            ["event"] = "Events", ["time_budget"] = "Time budget", ["metric"] = "Metrics", ["condition"] = "Health conditions",
            ["skill"] = "Skills", ["credential"] = "Credentials", ["resource"] = "Resources", ["content"] = "Content", ["money"] = "Money" };

        void PillarModel(VisualElement host, JObject m, string pid, string folder)
        {
            var recv = m["receives"] as JObject; var to = m["gives_to"] as JObject;
            host.Add(Ui.Row("lo-pillar-chain",
                recv != null ? Ui.Tag($"receives {(string)recv["gives"]} from {(string)recv["name"]}") : null,
                to != null ? Ui.Tag($"gives {(string)m["gives"]} to {(string)to["name"]}", "gold") : null));
            if (!string.IsNullOrEmpty((string)m["purpose"])) host.Add(Ui.Note((string)m["purpose"]));

            var top = Ui.Row("lo-pillar-cols");
            var dom = Ui.Card("lo-pillar-left", Ui.Head("compass", "Its five domains"));
            foreach (JObject d in m["domains"] as JArray ?? new JArray())
            {
                var row = Ui.Row("mrow", Ui.L((string)d["name"], "b"));
                row.style.flexWrap = Wrap.Wrap;
                foreach (var k in d["skills"] as JArray ?? new JArray()) row.Add(Ui.Tag((string)k));
                Ui.Put(dom, row);
            }
            top.Add(dom);

            var meas = Ui.Card("lo-pillar-right", Ui.Head("trend", "Measures"));
            var n = m["numbers"] as JObject ?? new JObject();
            Ui.Put(meas, Ui.Row("mrow", Ui.L("Hours this week", "grow"), Ui.L($"{(double?)n["hours_this_week"] ?? 0} h", "b")));
            if (pid == "05")
            {
                var od = n["people_overdue"] as JArray ?? new JArray();
                if (od.Count == 0) Ui.Put(meas, Ui.Note("Nobody overdue (set a catch-up rhythm on people to track this)."));
                foreach (JObject o in od) Ui.Put(meas, Ui.Row("mrow", Ui.L((string)o["name"], "grow"), Ui.L((string)o["cadence"] + (o["days"]?.Type == JTokenType.Integer ? $" · {(int)o["days"]} days" : " · never"), "s")));
            }
            if (pid == "10")
            {
                var f = n["money_per_month"] as JObject ?? new JObject();
                if (!f.HasValues) Ui.Put(meas, Ui.Note("No regular income or costs yet."));
                foreach (var kv in f.Properties()) Ui.Put(meas, Ui.Row("mrow", Ui.L($"{kv.Name} per month", "grow"), Ui.L(Math.Round((double)kv.Value).ToString("N0"), "b")));
            }
            if (pid == "04" && n["budget"]?.Type != JTokenType.Object) Ui.Put(meas, Ui.Note("No 168-hour budget yet. Ask Monosapiens to build one with you."));
            var defined = m["measures"] as JArray;
            if (defined != null && defined.Count > 0)
            {
                Ui.Put(meas, Ui.L("What this pillar measures", "field-label"));
                foreach (var x in defined) Ui.Put(meas, Ui.Row("mrow", Ui.Ic("check", 14, "ok"), Ui.L((string)x, "grow")));
            }
            top.Add(meas);
            host.Add(top);

            var mid = Ui.Row("lo-pillar-cols");
            var ents = (m["entities"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var inCard = Ui.Card("lo-pillar-left", Ui.Head("cube", $"In this pillar ({ents.Count})"));
            if (ents.Count == 0) Ui.Put(inCard, Ui.Note("Nothing here yet. Tell Monosapiens about this part of your life and it files it here."));
            foreach (var grp in ents.GroupBy(e => (string)e["type"]))
            {
                Ui.Put(inCard, Ui.L(TYPE_LABEL.TryGetValue(grp.Key ?? "", out var tl) ? tl : grp.Key, "field-label"));
                foreach (var e in grp)
                {
                    var row = Ui.Row("mrow", Ui.L((string)e["name"], "grow"));
                    row.style.flexWrap = Wrap.Wrap;
                    foreach (var w in e["why"] as JArray ?? new JArray()) row.Add(Ui.Tag((string)w));
                    if ((bool?)e["unconfirmed"] == true)
                    {
                        string t = (string)e["type"], eid = (string)e["id"], ename = (string)e["name"];
                        row.Add(Ui.Tag("Monosapiens' guess: is this right?", "gold"));
                        row.Add(Ui.Btn("✓", async () =>
                        {
                            Sfx.Play("tick");
                            var res = await Api.Post($"/api/entities/{Api.Q(t)}/{Api.Q(eid)}/confirm");
                            Toasts.Show(res.ok ? "Kept." : res.message, !res.ok);
                            if (res.ok && Alive) await LoadPillar(folder);
                        }, "pill"));
                        row.Add(Ui.Btn("✗", () => Ask($"\"{ename}\" in my {(string)m["title"]} pillar isn't right. Here's what's true: "), "pill"));
                    }
                    Ui.Put(inCard, row);
                }
            }
            mid.Add(inCard);

            var links = (m["links"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var linkCard = Ui.Card("lo-pillar-right", Ui.Head("users", $"Connected pillars ({links.Count} of 11)"));
            if (links.Count == 0) Ui.Put(linkCard, Ui.Note("No entries here reach other pillars yet."));
            foreach (var l in links)
            {
                var via = (l["via"] as JArray)?.Select(x => (string)x).ToList() ?? new List<string>();
                string lp = (string)l["pillar"];
                var row = Ui.Row("mrow click", Ui.L((string)l["name"], "b"), Ui.L(string.Join(" · ", via.Take(4)) + (via.Count > 4 ? $" +{via.Count - 4}" : ""), "s grow"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("lifeos/" + lp); });
                Ui.Put(linkCard, row);
            }
            mid.Add(linkCard);
            host.Add(mid);
        }

        async Task LoadQuests()
        {
            var ctx = await Moments.Context();
            if (!Alive) return;
            var ach = Moments.Achievements(ctx);
            body.Clear();

            var boss = Ui.Card("lo-quest-card", Ui.Head("zap", "Weekly Boss", null, "A bigger challenge awaits…"));
            Ui.Put(boss, Ui.Note("No boss this week. Ask Monosapiens to set one from your goals: a stretch challenge with 3 objectives and a reward."),
                Ui.Row("lo-quest-actions", Ui.Primary("Open Weekly Boss →", () => Nav("boss")),
                    Ui.Btn("Ask Monosapiens →", () => Ask("Set my weekly boss: a stretch challenge from my goals with 3 objectives."), "link")));

            var camp = Ui.Card("lo-quest-card", Ui.Head("trend", "Campaigns", null, "Embark on longer journeys"));
            Ui.Put(camp, Ui.Note("Campaigns are long journeys (a quarter, a year): \"Scale my business\", \"Improve fitness\". Ask Monosapiens to start one from your goals."),
                Ui.Row("lo-quest-actions", Ui.Primary("Open Campaigns →", () => Nav("campaigns")),
                    Ui.Btn("Start a campaign →", () => Ask("Start a campaign for me: "), "link")));

            int gotCount = ach.Count(a => a.got);
            var achCard = Ui.Card("lo-quest-ach", Ui.Head("award", "Your Achievements", Ui.Btn("View All →", () => Nav("achievements"), "link"), $"{gotCount} of {ach.Count}"));
            var row = Ui.Row("ach-row");
            foreach (var a in ach)
                row.Add(Ui.Col("ach-mini" + (a.got ? " got" : "") + " r-" + a.rarity, Ui.E("hex", Ui.Ic(a.icon, 24)), Ui.L(a.name, "b"), Ui.L(a.sub, "s")));
            Ui.Put(achCard, row);

            body.Add(Ui.Row("lo-quests-grid", boss, camp));
            body.Add(achCard);
        }

        // ---------------------------------------------------------------------------------------------- docs + journal
        async Task LoadDoc(string name, string title, string hint)
        {
            var r = await Api.Get("/api/vault/doc/" + name);
            if (!Alive) return;
            body.Clear();
            if (!r.ok) { body.Add(Ui.Empty("Couldn't read it", r.message)); return; }
            var card = Ui.Card("lo-doc-card fill");
            var ta = Ui.Field((string)r["body"] ?? "", null, true, "lo-doc");
            var save = Ui.Primary("Save", null);
            save.clicked += async () =>
            {
                var res = await Api.Put("/api/vault/doc/" + name, new JObject { ["body"] = ta.value, ["version"] = r["version"] });
                if (!Alive) return;
                Toasts.Show(res.ok ? "Saved" : res.message, !res.ok);
            };
            Ui.Put(card, Ui.Note(hint), ta,
                Ui.Row("lo-save", Ui.Btn("Work on it with Monosapiens", () => Ask($"Help me write my {title.ToLowerInvariant()}"), "link", "chat"), Ui.Grow(), save));
            body.Add(card);
        }

        async Task LoadJournal(string day)
        {
            day ??= DateTime.Today.ToString("yyyy-MM-dd");
            var listT = Api.Get("/api/vault/journal");
            var entryT = Api.Get("/api/vault/journal/" + day);
            await Task.WhenAll(listT, entryT);
            if (!Alive) return;
            var list = listT.Result; var entry = entryT.Result;
            var days = list.ok ? (list["days"] as JArray)?.Select(d => (string)d).ToList() ?? new List<string>() : new List<string>();
            var todayStr = DateTime.Today.ToString("yyyy-MM-dd");
            if (!days.Contains(todayStr)) days.Insert(0, todayStr);

            body.Clear();
            var aside = Ui.Card("lo-journal-days");
            foreach (var d in days)
            {
                var dd = d;
                var label = dd == todayStr ? "Today" : Ui.When(dd);
                Ui.Put(aside, Ui.Btn(label, () => { Sfx.Play("tick"); _ = LoadJournal(dd); }, "lo-day" + (dd == day ? " on" : "")));
            }

            string heading = day == todayStr ? "Today" : (DateTime.TryParse(day, out var dparsed) ? dparsed.ToString("dddd, d MMMM", CultureInfo.InvariantCulture) : day);
            var section = Ui.Card("lo-journal-main fill");
            var ta = Ui.Field(entry.ok ? (string)entry["body"] ?? "" : "", "How did today go? What mattered?", true, "lo-doc");
            var save = Ui.Primary("Save", null);
            save.clicked += async () =>
            {
                var res = await Api.Put("/api/vault/journal/" + day, new JObject { ["body"] = ta.value, ["version"] = entry.ok ? entry["version"] : (JToken)"0" });
                if (!Alive) return;
                Toasts.Show(res.ok ? "Journal saved" : res.message, !res.ok);
                await LoadJournal(day);
            };
            Ui.Put(section, Ui.L(heading, "h3"), ta,
                Ui.Row("lo-save", Ui.Btn("Do my check-in with Monosapiens", () => Ask("Let's do my evening check-in"), "link", "chat"), Ui.Grow(), save));

            body.Add(Ui.Row("lo-journal-grid", aside, section));
        }
    }
}
