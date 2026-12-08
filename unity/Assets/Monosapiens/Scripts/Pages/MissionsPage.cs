// Daily Missions: #Today/starred open tasks + today's calendar events, each with a real XP reward (task_done /
// meeting, from server/life.py). Morning Ritual is a local checklist (PlayerPrefs per day). Today's Progress ring,
// Today's Schedule and Goal Alignment (parsed from the current-season doc) round it out. A hero banner (avatar +
// rotating quote, ambient pulse only) matches the mockup's top strip.
// Mockup: docs/design-refs/v1/home-daily-missions.jpg.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class MissionsPage : Page
    {
        const int TASK_XP = 10;   // server/life.py XP_RULES["task_done"]
        const int MEETING_XP = 15; // server/life.py XP_RULES["meeting"]

        static readonly (string text, string mins)[] RITUAL = {
            ("Breathe & Centre", "2 min"), ("Review Today's Focus", "3 min"), ("Check Calendar & Commitments", "5 min"),
            ("Set 1 Key Intention", "2 min"), ("Gratitude & Start", "3 min"),
        };
        static readonly string[] MOTTOS = {
            "A focused today creates compound tomorrow.", "Small moves, repeated, win the year.", "Clarity first, then speed.",
            "Today's focus is tomorrow's momentum.", "Done beats perfect, every time.",
        };

        JObject tasksData;
        string[] seasonBody = Array.Empty<string>();
        VisualElement body;

        public override void Mount()
        {
            Root.Add(BuildHero());
            body = Ui.Col("ms-body fill");
            Root.Add(body);
            Root.Add(Pages.Loading());
            _ = Load();
        }

        public override void Refresh() => _ = Load();

        async System.Threading.Tasks.Task Load()
        {
            var t = await Api.Get("/api/vault/tasks");
            if (!Alive) return;
            var season = await Api.Get("/api/vault/doc/current-season");
            if (!Alive) return;
            tasksData = t.ok ? t.data as JObject : null;
            var sbody = season.ok ? (string)season["body"] ?? "" : "";
            seasonBody = sbody.Split('\n');
            Render();
        }

        static string Today() => DateTime.Today.ToString("yyyy-MM-dd");
        static HashSet<int> RitualDone() => new HashSet<int>(PlayerPrefs.GetString("ms.ritual." + Today(), "").Split(',', StringSplitOptions.RemoveEmptyEntries).Select(int.Parse));
        static void SaveRitual(HashSet<int> set) { PlayerPrefs.SetString("ms.ritual." + Today(), string.Join(",", set)); PlayerPrefs.Save(); }

        VisualElement BuildHero()
        {
            var hero = Ui.E("ms-hero");
            hero.Add(Art.Img(Art.Scene("ritual-sunrise"), "ms-hero-bg", ScaleMode.ScaleAndCrop));
            hero.Add(Ui.E("ms-hero-shade"));
            var glow = Ui.E("ms-hero-glow"); Gfx.Bg(glow, Gfx.Glow(420, 1.5f)); hero.Add(glow);
            hero.Add(Ui.Col("ms-hero-text", Ui.Row("", Ui.Ic("target", 26, "gold"), Ui.L("Daily Missions", "ms-hero-title")),
                Ui.L("Focus on what matters today.", "sub"), Ui.L("Make progress across your life, work and goals.", "sub")));
            var avatar = Ui.Avatar(150); avatar.AddToClassList("ms-hero-avatar");
            avatar.AddToClassList("clickable"); avatar.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Voice.Toggle(); });
            avatar.schedule.Execute(() => { float s = 1 + Mathf.Sin(Time.time * 1.1f) * .02f; avatar.style.scale = new Scale(new Vector3(s, s, 1)); glow.style.opacity = .6f + Mathf.Sin(Time.time * 1.2f) * .08f; }).Every(33);
            hero.Add(avatar);
            var motto = MOTTOS[DateTime.Today.DayOfYear % MOTTOS.Length];
            hero.Add(Ui.Card("ms-quote", Ui.L($"“{motto}”", "ms-motto-text"), Ui.L("— Monosapiens", "s")));
            return hero;
        }

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);
            body.Clear();

            var allTasks = (tasksData?["tasks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var todayTasks = allTasks.Where(t => (bool?)t["star"] == true || ((t["tags"] as JArray)?.Any(x => string.Equals((string)x, "today", StringComparison.OrdinalIgnoreCase)) ?? false)).ToList();
            var events = (LifeState.Data?["calendar"]?["events"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();

            var cols = Ui.Row("cols ms-cols fill");
            cols.Add(Ritual());
            cols.Add(Missions(todayTasks, events));
            cols.Add(SideStack(todayTasks, events));
            body.Add(cols);
        }

        VisualElement Ritual()
        {
            var done = RitualDone();
            var card = Ui.Card("ms-ritual", Ui.Head("sun", "Morning Ritual", Ui.Tag($"{RITUAL.Length * 3} min", "gold")), Ui.Note("Set the tone. Align mind, body and priorities."));
            for (int i = 0; i < RITUAL.Length; i++)
            {
                int idx = i;
                var on = done.Contains(idx);
                var row = Ui.Row("mrow", Ui.E("check" + (on ? " on" : "")), Ui.Col("grow", Ui.L(RITUAL[idx].text, "b" + (on ? " done" : "")), Ui.L(RITUAL[idx].mins, "s")));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev =>
                {
                    var d = RitualDone();
                    if (!d.Remove(idx)) d.Add(idx);
                    SaveRitual(d); Sfx.Play("tick"); Render();
                });
                Ui.Put(card, row);
            }
            Ui.Put(card, Art.Img(Art.Scene("ritual-sunrise"), "ms-ritual-art", ScaleMode.ScaleAndCrop));
            Ui.Put(card, Ui.Primary("Start Ritual", () =>
            {
                SaveRitual(new HashSet<int>()); Sfx.Play("tick"); World.Pulse(0.6f);
                App.Ask("Guide me through my morning ritual.");
                Render();
            }));
            return card;
        }

        // Keyword → icon tile for a mission, from its own project/tag (real data, no invented categories).
        static string Painted(string icon) => icon switch { "heart" => "health", "stack" => "finance", "bookopen" => "learning", "leaf" => "lifestyle", "briefcase" => "career", _ => "skill" };

        static string MissionIcon(JObject t)
        {
            var s = (((string)t["project"] ?? "") + " " + ((string)t["tag"] ?? "")).ToLowerInvariant();
            if (s.Contains("health") || s.Contains("gym") || s.Contains("workout") || s.Contains("fit")) return "heart";
            if (s.Contains("financ") || s.Contains("money") || s.Contains("retainer")) return "stack";
            if (s.Contains("knowledge") || s.Contains("research") || s.Contains("learn")) return "bookopen";
            if (s.Contains("life") || s.Contains("personal")) return "leaf";
            if (s.Contains("business") || s.Contains("project") || s.Contains("work")) return "briefcase";
            return "zap";
        }

        VisualElement Missions(List<JObject> todayTasks, List<JObject> events)
        {
            int openCount = todayTasks.Count(t => (bool?)t["done"] != true) + events.Count;
            var card = Ui.Card("ms-missions fill", Ui.Head("zap", "Today's Missions", Ui.L("Auto-generated from your goals, calendar and priorities.", "s"), $"({openCount})"));
            var list = Ui.Scroll(); Ui.Put(card, list);
            foreach (var t in todayTasks)
            {
                bool done = (bool?)t["done"] == true;
                var tile = Ui.E("ms-mission-ic" + (done ? " done" : ""), Art.Img(Art.Icon(Painted(MissionIcon(t))), "ms-paint"));
                var tagsRow = Ui.Row("", !string.IsNullOrEmpty((string)t["project"]) ? Ui.Tag(((string)t["project"]).Split('-')[0]) : null, !string.IsNullOrEmpty((string)t["tag"]) ? Ui.Tag((string)t["tag"]) : Ui.Tag("Today"));
                var right = done ? (VisualElement)Ui.Tag("Completed", "ok") : Ui.Tag("0 / 1");
                var row = Ui.Row("mrow ms-mission-row" + (done ? " done" : ""), tile, Ui.Col("grow", Ui.L((string)t["text"], "b" + (done ? " done" : "")), tagsRow), Ui.Col("ms-meta", Ui.Row("ms-xp", Ui.Ic("star", 13, "gold"), Ui.L($"+{TASK_XP} XP", "xp-gain")), right));
                row.AddToClassList("clickable");
                if (!done) row.RegisterCallback<ClickEvent>(ev => CompleteTask(t));
                else row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("tasks"); });
                list.Add(row);
            }
            var now = DateTime.Now;
            foreach (var e in events)
            {
                bool past = DateTime.TryParse((string)e["end"] ?? (string)e["start"], out var end) && end < now;
                var tile = Ui.E("ms-mission-ic" + (past ? " done" : ""), Art.Img(Art.Icon("time"), "ms-paint"));
                var row = Ui.Row("mrow ms-mission-row" + (past ? " done" : ""), tile, Ui.Col("grow", Ui.L((string)e["title"], "b" + (past ? " done" : "")), Ui.L(Ui.When((string)e["start"]), "s")), Ui.Col("ms-meta", Ui.Row("ms-xp", Ui.Ic("star", 13, "gold"), Ui.L($"+{MEETING_XP} XP", "xp-gain")), past ? (VisualElement)Ui.Tag("Completed", "ok") : Ui.Tag("0 / 1")));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("calendar"); });
                list.Add(row);
            }
            if (todayTasks.Count == 0 && events.Count == 0)
                Ui.Put(card, Ui.Empty("Nothing queued for today", "Star a task or tag it #Today, and it lands here.", "target", "Add a task", () => App.Ask("Add a task for today: ")));
            return card;
        }

        async void CompleteTask(JObject t)
        {
            if (tasksData == null) return;
            var id = (int)t["id"];
            var version = (string)tasksData["version"];
            var r = await Api.Patch($"/api/vault/tasks/{id}", new JObject { ["done"] = true, ["version"] = version, ["expect"] = (string)t["text"] });
            if (!Alive) return;
            if (r.ok) { Sfx.Play("xp"); World.Pulse(0.7f); Toasts.Show($"+{TASK_XP} XP"); await Load(); _ = LifeState.Load(); }
            else if (!r.conflict) Toasts.Show(r.message, true);
            else await Load();
        }

        VisualElement SideStack(List<JObject> todayTasks, List<JObject> events)
        {
            var col = Ui.Scroll("ms-side");

            int doneTasks = todayTasks.Count(t => (bool?)t["done"] == true);
            var now = DateTime.Now;
            int pastEvents = events.Count(e => DateTime.TryParse((string)e["end"] ?? (string)e["start"], out var end) && end < now);
            int totalItems = todayTasks.Count + events.Count, doneItems = doneTasks + pastEvents;
            int pct = totalItems > 0 ? doneItems * 100 / totalItems : 0;
            int xpToday = doneTasks * TASK_XP + pastEvents * MEETING_XP;
            int pillarsTouched = todayTasks.Where(t => (bool?)t["done"] == true).Select(t => (string)t["project"]).Where(x => !string.IsNullOrEmpty(x)).Distinct().Count();
            int streak = (int?)LifeState.Data?["streak"]?["days"] ?? 0;
            var prog = Ui.Card("ms-progress", Ui.Head("target", "Today's Progress"));
            Ui.Put(prog, Ui.Row("",
                new Ring(96, pct),
                Ui.Col("ms-progress-side", Ui.L($"{pct}%", "ms-pct"), Ui.L($"{doneItems} / {totalItems} missions", "s")),
                Ui.Col("ms-progress-stats",
                    Ui.Row("ms-mini", Ui.Ic("zap", 14, "gold"), Ui.L($"+{xpToday} XP Earned", "s")),
                    Ui.Row("ms-mini", Ui.Ic("stack", 14, "gold"), Ui.L($"+{pillarsTouched} Pillar Progress", "s")),
                    Ui.Row("ms-mini", Ui.Ic("sun", 14, "gold"), Ui.L($"{streak} Streak Days", "s")))));
            col.Add(prog);

            var sched = Ui.Card("ms-sched", Ui.Head("calendar", "Today's Schedule", Ui.Btn("View Full →", () => Router.Go("calendar"), "link")));
            foreach (var e in events.Take(5))
            {
                var row = Ui.Row("mrow click", Ui.L(Ui.When((string)e["start"]), "time"), Ui.L((string)e["title"], "grow"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("calendar"); });
                Ui.Put(sched, row);
            }
            if (events.Count == 0) Ui.Put(sched, Ui.Note("Nothing scheduled today."));
            col.Add(sched);

            var goals = Ui.Card("ms-goals", Ui.Head("award", "Goal Alignment", null, "This contributes to"));
            var lines = seasonBody.Where(l => Regex.IsMatch(l.Trim(), @"^- \[[ xX]\] .+")).ToList();
            foreach (var l in lines.Take(6))
            {
                var m = Regex.Match(l.Trim(), @"^- \[([ xX])\] (.+)$");
                bool gdone = m.Groups[1].Value != " ";
                string text = m.Groups[2].Value;
                var row = Ui.Row("mrow", Ui.Ic("award", 14, "gold"), Ui.Col("grow", Ui.L(text, "grow" + (gdone ? " done" : "")), Ui.Bar(gdone ? 100 : 0)), gdone ? Ui.Tag("Done", "ok") : null);
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); App.Ask($"Update my progress on the goal: {text}"); });
                Ui.Put(goals, row);
            }
            if (lines.Count == 0) Ui.Put(goals, Ui.Empty("No season goals yet", "Set your 30/90-day goals and today's missions link back to them.", "award", "Set goals", () => App.Ask("Here are my goals for the next 30/90 days: ")));
            col.Add(goals);
            return col;
        }
    }
}
