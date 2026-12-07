// Daily Missions: #Today/starred open tasks + today's calendar events, each with a real XP reward (task_done /
// meeting, from server/life.py). Morning Ritual is a local checklist (PlayerPrefs per day). Today's Progress ring,
// Today's Schedule and Goal Alignment (parsed from the current-season doc) round it out.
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
            "Progress compounds. Show up today.", "Small moves, repeated, win the year.", "Clarity first, then speed.",
            "Today's focus is tomorrow's momentum.", "Done beats perfect, every time.",
        };

        JObject tasksData;
        string[] seasonBody = Array.Empty<string>();
        VisualElement body;

        public override void Mount()
        {
            Root.Add(Pages.Title("target", "Daily Missions", "Focus on what matters today."));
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

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);
            body.Clear();

            var motto = MOTTOS[DateTime.Today.DayOfYear % MOTTOS.Length];
            body.Add(Ui.Card("ms-motto", Ui.L($"“{motto}”", "ms-motto-text"), Ui.L("— Monosapiens", "s")));

            var allTasks = (tasksData?["tasks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var todayTasks = allTasks.Where(t => (bool?)t["star"] == true || ((t["tags"] as JArray)?.Any(x => string.Equals((string)x, "today", StringComparison.OrdinalIgnoreCase)) ?? false)).ToList();
            var openTasks = todayTasks.Where(t => (bool?)t["done"] != true).ToList();
            var events = (LifeState.Data?["calendar"]?["events"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();

            var cols = Ui.Row("cols ms-cols fill");
            cols.Add(Ritual());
            cols.Add(Missions(openTasks, events));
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
            Ui.Put(card, Ui.Primary("Start Ritual", () =>
            {
                SaveRitual(new HashSet<int>()); Sfx.Play("tick"); World.Pulse(0.6f);
                App.Ask("Guide me through my morning ritual.");
                Render();
            }));
            return card;
        }

        VisualElement Missions(List<JObject> openTasks, List<JObject> events)
        {
            var card = Ui.Card("ms-missions fill", Ui.Head("zap", "Today's Missions", null, $"({openTasks.Count + events.Count})"));
            var list = Ui.Scroll(); Ui.Put(card, list);
            foreach (var t in openTasks)
            {
                var row = Ui.Row("mrow", Ui.E("check"), Ui.Col("grow", Ui.L((string)t["text"], "b"), (string)t["project"] is string pr && pr != "" ? Ui.Tag(pr) : Ui.Tag("Today")), Ui.L($"+{TASK_XP} XP", "xp-gain"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => CompleteTask(t));
                list.Add(row);
            }
            var now = DateTime.Now;
            foreach (var e in events)
            {
                bool past = DateTime.TryParse((string)e["end"] ?? (string)e["start"], out var end) && end < now;
                var row = Ui.Row("mrow" + (past ? " done" : ""), Ui.Ic("calendar", 16, "gold"), Ui.Col("grow", Ui.L((string)e["title"], "b"), Ui.L(Ui.When((string)e["start"]), "s")), Ui.L($"+{MEETING_XP} XP", "xp-gain"), past ? Ui.Ic("check", 14, "ok") : null);
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("calendar"); });
                list.Add(row);
            }
            if (openTasks.Count == 0 && events.Count == 0)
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
            var prog = Ui.Card("ms-progress", Ui.Head("target", "Today's Progress"));
            Ui.Put(prog, Ui.Row("", new Ring(96, pct), Ui.Col("ms-progress-side", Ui.L($"{pct}%", "ms-pct"), Ui.L($"{doneItems} / {totalItems} missions", "s"))));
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
                var row = Ui.Row("mrow", Ui.E("check" + (gdone ? " on" : "")), Ui.L(text, "grow" + (gdone ? " done" : "")));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); App.Ask($"Update my progress on the goal: {text}"); });
                Ui.Put(goals, row);
            }
            if (lines.Count == 0) Ui.Put(goals, Ui.Empty("No season goals yet", "Set your 30/90-day goals and today's missions link back to them.", "award", "Set goals", () => App.Ask("Here are my goals for the next 30/90 days: ")));
            col.Add(goals);
            return col;
        }
    }
}
