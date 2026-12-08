// Weekly Boss: the starred project with the most open tasks (else Demo.Quests()["boss"]). Objectives are its open
// tasks; ticking one completes it for real ("Recommended Actions"). Accept Challenge remembers the pick for this
// ISO week; finishing every objective triggers a celebration and records the defeat. Mockup: docs/design-refs/v1/weekly-boss.jpg.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class BossPage : Page
    {
        const int TASK_XP = 10;
        static readonly (string key, string label)[] STAGES = { ("scope", "Getting started"), ("draft", "Making progress"), ("review", "Nearly there"), ("done", "Complete") };

        JObject tasksData;
        List<JObject> projects = new();
        string tab = "week";
        VisualElement body;

        public override void Mount()
        {
            Root.Add(Pages.Title("zap", "Weekly Boss", "One high-impact challenge to overcome this week."));
            var tabsHost = Ui.Row("by-tabs-host");
            tabsHost.Add(Pages.Tabs(new List<(string, string)> { ("week", "This Week"), ("upcoming", "Upcoming"), ("past", "Past") },
                tab, k => { tab = k; Render(); }, out _));
            Root.Add(tabsHost);
            body = Ui.Col("by-body");
            Root.Add(body);
            Root.Add(Pages.Loading());
            _ = Load();
        }

        public override void Refresh() => _ = Load();

        async System.Threading.Tasks.Task Load()
        {
            var t = await Api.Get("/api/vault/tasks");
            if (!Alive) return;
            var p = await Api.Get("/api/vault/projects");
            if (!Alive) return;
            tasksData = t.ok ? t.data as JObject : null;
            var parr = p.ok ? (p.data as JObject)?["projects"] as JArray : null;
            projects = parr?.OfType<JObject>().ToList() ?? new List<JObject>();
            Render();
        }

        static int OpenCount(JObject p) => (p["tasks"] as JArray)?.Count(t => (bool?)t["done"] != true) ?? 0;
        static bool HasStarredOpen(JObject p) => (p["tasks"] as JArray)?.Any(t => (bool?)t["star"] == true && (bool?)t["done"] != true) ?? false;

        List<JObject> Starred() => projects.Where(p => (string)p["status"] != "done" && HasStarredOpen(p)).OrderByDescending(OpenCount).ToList();

        static string IsoWeek()
        {
            var cal = CultureInfo.InvariantCulture.Calendar;
            var d = DateTime.Today;
            int wk = cal.GetWeekOfYear(d, CalendarWeekRule.FirstFourDayWeek, DayOfWeek.Monday);
            return $"{d.Year}-W{wk:00}";
        }

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);
            body.Clear();
            var starred = Starred();
            var boss = starred.FirstOrDefault();
            JObject demoBoss = null;
            if (boss == null)
            {
                var d = Demo.Quests();
                demoBoss = d?["boss"] as JObject;
            }

            if (tab == "week") body.Add(ThisWeek(boss, demoBoss));
            else if (tab == "upcoming") body.Add(Upcoming(starred, boss));
            else body.Add(Past());
        }

        VisualElement ThisWeek(JObject boss, JObject demoBoss)
        {
            if (boss == null && demoBoss == null)
                return Ui.Empty("No boss this week", "Star a task on an active project and it becomes your Weekly Boss.", "zap", "Star a task", () => Router.Go("tasks"));

            bool demo = boss == null;
            string bossKey = demo ? "demo" : (string)boss["tag"];
            string name = demo ? (string)demoBoss["title"] : (string)boss["name"];
            string desc = demo ? (string)demoBoss["text"] : $"Clear the open, starred work on \"{name}\" before it slips.";

            var tasks = demo ? null : boss["tasks"] as JArray;
            List<(string text, bool done, int id)> objectives = new();
            if (demo)
            {
                foreach (var o in demoBoss["objectives"] as JArray ?? new JArray())
                    objectives.Add(((string)o["text"], (bool?)o["done"] == true, -1));
            }
            else
            {
                foreach (JObject t in tasks ?? new JArray())
                    objectives.Add(((string)t["text"], (bool?)t["done"] == true, (int)t["id"]));
            }
            int total = objectives.Count, done = objectives.Count(o => o.done);
            int pct = total > 0 ? done * 100 / total : 0;

            // ---- hero: boss-golem art + title/desc beside it -----------------------------------------------
            var art = Art.Scene("boss-golem");
            var artBox = Ui.E("by-art");
            if (art != null) artBox.Add(Art.Img(art, "by-art-img", ScaleMode.ScaleAndCrop));
            var badge = Ui.Tag("⚔ WEEKLY BOSS", "gold by-badge");
            var textCol = Ui.Col("grow",
                badge,
                Ui.L(name, "h1 by-title"),
                Ui.L(desc, "sub by-desc"),
                Ui.Row("by-meta", Ui.Ic("target", 16, "gold"), Ui.L($"{done} / {total} objectives cleared", "grow")),
                Ui.Row("by-meta", Ui.Ic("calendar", 16, "gold"), Ui.L($"Week {IsoWeek()}", "grow")));
            var heroRow = Ui.Row("by-hero-row", artBox, textCol);

            // ---- boss progress stepper ---------------------------------------------------------------------
            int stage = total == 0 ? 0 : done == total ? 3 : done * 2 >= total ? 2 : done > 0 ? 1 : 0;
            var stepRow = Ui.Row("by-steps");
            for (int i = 0; i < STAGES.Length; i++)
            {
                bool on = i <= stage;
                bool current = i == stage && stage < 3;
                var dot = Ui.E("by-step-dot" + (on ? " on" : "") + (current ? " now" : ""), on ? Ui.Ic("check", 14) : null);
                stepRow.Add(Ui.Col("by-step" + (on ? " on" : ""), dot, Ui.L(STAGES[i].label, "s")));
                if (i < STAGES.Length - 1) stepRow.Add(Ui.E("by-step-line" + (i < stage ? " on" : "")));
            }
            var stageCard = Ui.Card("by-stage-card",
                Ui.Row("", Ui.L("Boss Progress", "h3"), Ui.Grow(), Ui.L($"{pct}%", "h3 gold")),
                Ui.Bar(pct), stepRow);

            var heroCol = Ui.Col("by-col stack", Ui.Card("by-hero", heroRow), stageCard);

            // ---- right: recommended actions + rewards --------------------------------------------------------
            var actions = Ui.Card("by-actions fill", Ui.Head("bulb", "Recommended Actions (AI)"));
            var actList = Ui.Scroll(); Ui.Put(actions, actList);
            foreach (var o in objectives)
            {
                var row = Ui.Row("mrow", Ui.E("check" + (o.done ? " on" : "")), Ui.L(o.text, "grow" + (o.done ? " done" : "")));
                if (!demo && !o.done) { row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => CompleteObjective(boss, o.id)); }
                else if (demo) { row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => Toasts.Show("This is a demo boss — star a task on a real project to fight one for real.")); }
                actList.Add(row);
            }
            if (objectives.Count == 0) Ui.Put(actions, Ui.Note("No objectives yet."));

            string accepted = PlayerPrefs.GetString($"ms.boss.accepted.{IsoWeek()}", "");
            bool isAccepted = accepted == bossKey;
            var acceptBtn = Ui.Primary(isAccepted ? "Accepted ✓" : "Accept Challenge", () =>
            {
                PlayerPrefs.SetString($"ms.boss.accepted.{IsoWeek()}", bossKey); PlayerPrefs.Save();
                Sfx.Play("achievement"); Toasts.Show("Challenge accepted.");
                Render();
            });

            var rewards = Ui.Card("by-rewards", Ui.Head("gift", "Boss Rewards", null, "Upon Completion"));
            int xp = demo ? 0 : OpenCount(boss) * TASK_XP;
            var chest = Art.Scene("chest-purple");
            var rewardLines = Ui.Col("grow",
                Ui.Row("", Ui.Ic("star", 18, "gold"), Ui.L(demo ? string.Join(", ", (demoBoss["rewards"] as JArray)?.Select(x => (string)x) ?? Array.Empty<string>()) : $"+{xp} XP", "grow")),
                Ui.Row("", Ui.Ic("award", 18, "gold"), Ui.L($"Boss badge: {name}", "grow")));
            Ui.Put(rewards, Ui.Row("by-rewards-row", rewardLines, chest != null ? Art.Img(chest, "by-chest") : null), acceptBtn);

            var right = Ui.Col("by-right stack", actions, rewards);
            var cols = Ui.Row("cols by-cols", heroCol, right);

            // ---- projected impact strip -----------------------------------------------------------------
            var impact = Ui.Card("by-impact",
                Ui.Row("", Ui.Ic("bars", 20, "gold"), Ui.Col("", Ui.L("Projected Impact", "b"), Ui.L("If completed this week", "s")),
                    Ui.Grow(),
                    Ui.Stat(null, total.ToString(), "Objectives"),
                    Ui.Stat(null, (demo ? 0 : xp).ToString(), "XP On Offer"),
                    Ui.Stat(null, isAccepted ? "Accepted" : "Open", "Status")));

            return Ui.Col("by-week stack", cols, impact);
        }

        async void CompleteObjective(JObject boss, int taskId)
        {
            if (tasksData == null) return;
            var task = (tasksData["tasks"] as JArray)?.OfType<JObject>().FirstOrDefault(t => (int)t["id"] == taskId);
            if (task == null) return;
            var version = (string)tasksData["version"];
            var r = await Api.Patch($"/api/vault/tasks/{taskId}", new JObject { ["done"] = true, ["version"] = version, ["expect"] = (string)task["text"] });
            if (!Alive) return;
            if (!r.ok)
            {
                if (!r.conflict) Toasts.Show(r.message, true);
                await Load();
                return;
            }
            Sfx.Play("xp"); World.Pulse(0.7f); Toasts.Show($"+{TASK_XP} XP");
            await Load();
            _ = LifeState.Load();
            if (!Alive) return;
            var fresh = projects.FirstOrDefault(p => (string)p["tag"] == (string)boss["tag"]);
            if (fresh != null && OpenCount(fresh) == 0)
            {
                Sfx.Play("levelup"); World.Pulse(2f);
                RecordDefeat((string)fresh["name"]);
                Toasts.Show($"Boss defeated: {(string)fresh["name"]}!");
            }
        }

        void RecordDefeat(string name)
        {
            var week = IsoWeek();
            var list = PlayerPrefs.GetString("ms.boss.defeated", "");
            if (list.Contains($"|{week}|")) return;
            list += (list == "" ? "" : "\n") + $"{name}|{week}|{DateTime.Today:yyyy-MM-dd}";
            PlayerPrefs.SetString("ms.boss.defeated", list); PlayerPrefs.Save();
        }

        VisualElement Upcoming(List<JObject> starred, JObject current)
        {
            var next = starred.Where(p => current == null || (string)p["tag"] != (string)current["tag"]).ToList();
            var col = Ui.Col("by-col fill");
            if (next.Count == 0) { col.Add(Ui.Empty("No bosses queued", "Star tasks on another project to line up the next boss.", "zap")); return col; }
            foreach (var p in next)
            {
                int oc = OpenCount(p);
                var row = Ui.Card("by-upcoming", Ui.Row("", Ui.Ic("zap", 18, "gold"), Ui.Col("grow", Ui.L((string)p["name"], "h3"), Ui.L($"{oc} open task{(oc == 1 ? "" : "s")} · {oc * TASK_XP} XP on offer", "s")), Ui.Ic("arrow", 16, "gold")));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => App.Ask($"Help me get ready to tackle \"{(string)p["name"]}\" as my next weekly boss."));
                col.Add(row);
            }
            return col;
        }

        VisualElement Past()
        {
            var col = Ui.Col("by-col fill");
            var list = PlayerPrefs.GetString("ms.boss.defeated", "");
            var rows = list.Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(l => l.Split('|')).Where(p => p.Length == 3).Reverse().ToList();
            if (rows.Count == 0) { col.Add(Ui.Empty("No bosses defeated yet", "Clear every objective on your Weekly Boss and it lands here.", "award")); return col; }
            foreach (var p in rows)
                col.Add(Ui.Row("mrow", Ui.Ic("award", 16, "gold"), Ui.Col("grow", Ui.L(p[0], "b"), Ui.L($"{p[1]} · defeated {Ui.When(p[2])}", "s"))));
            return col;
        }
    }
}
