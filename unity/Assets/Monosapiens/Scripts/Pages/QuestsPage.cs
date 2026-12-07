// Quest Board: Main quests = active projects (progress from their tasks), Side quests = open tasks linked to a
// project, Quick Wins = open tasks without a project. Ticking a quest task completes it for real (PATCH with
// version + expect), with Sfx "xp" and a floating toast. Right column: Quest Progress, Rewards & Level,
// Active Campaigns and an AI Insight built from the real data. Mockup: docs/design-refs/v1/quest-board.jpg.
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class QuestsPage : Page
    {
        const int TASK_XP = 10; // server/life.py XP_RULES["task_done"]

        JObject tasksData, projData;
        string tab = "all";
        VisualElement left, tabsHost, right;

        public override void Mount()
        {
            Root.Add(Pages.Title("target", "Quest Board", "AI-generated missions from your goals, commitments and opportunities."));
            tabsHost = Ui.Row("qb-tabs-host");
            Root.Add(tabsHost);
            var cols = Ui.Row("cols qb-cols");
            left = Ui.Scroll("qb-left");
            right = Ui.Col("qb-right stack");
            cols.Add(left); cols.Add(right);
            Root.Add(cols);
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
            projData = p.ok ? p.data as JObject : null;
            Render();
        }

        List<JObject> Tasks() => (tasksData?["tasks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
        List<JObject> Projects() => (projData?["projects"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);

            var all = Tasks();
            var mainReal = Projects().Where(x => (string)x["status"] != "done").ToList();
            bool demoMain = mainReal.Count == 0 && Projects().Count == 0;
            var demoCampaigns = demoMain ? (Demo.Quests()?["campaigns"] as JArray)?.OfType<JObject>().ToList() : null;

            var side = all.Where(x => (bool?)x["done"] != true && !string.IsNullOrEmpty((string)x["project"])).ToList();
            var quick = all.Where(x => (bool?)x["done"] != true && string.IsNullOrEmpty((string)x["project"])).ToList();

            int mainCount = demoMain ? (demoCampaigns?.Count ?? 0) : mainReal.Count;
            tabsHost.Clear();
            tabsHost.Add(Pages.Tabs(new List<(string, string)> {
                ("all", $"All Quests ({mainCount + side.Count + quick.Count})"),
                ("main", $"Main Quests ({mainCount})"),
                ("side", $"Side Quests ({side.Count})"),
                ("quick", $"Quick Wins ({quick.Count})"),
            }, tab, k => { tab = k; Render(); }, out _));

            left.Clear();
            if (tab == "all" || tab == "main")
            {
                left.Add(Section("award", "Main Quests", "High Impact · Strategic · Multi-step"));
                if (demoMain)
                {
                    if (demoCampaigns == null || demoCampaigns.Count == 0) left.Add(Ui.Note("No active projects yet."));
                    foreach (var c in (tab == "all" ? demoCampaigns.Take(3) : demoCampaigns))
                        left.Add(QuestCard((string)c["title"], "DEMO", null, (int?)c["pct"] ?? 0,
                            "", (string)c["ends"], () => Router.Go("campaigns")));
                }
                else
                {
                    var list = tab == "all" ? mainReal.Take(3) : mainReal;
                    foreach (var p in list)
                    {
                        var tks = p["tasks"] as JArray ?? new JArray();
                        int total = tks.Count, done = tks.Count(x => (bool?)x["done"] == true), openC = total - done;
                        int pct = total > 0 ? done * 100 / total : 0;
                        string pname = (string)p["name"];
                        left.Add(QuestCard(pname, StatusLabel((string)p["status"]), "gold", pct,
                            $"+{openC * TASK_XP} XP", $"{done}/{total} tasks", () => Router.Go("campaigns")));
                    }
                    if (mainReal.Count == 0) left.Add(Ui.Empty("No active quests", "Start a project and it becomes a Main Quest here.", "target", "Start a project", () => App.Ask("I'm starting a project: ")));
                }
            }
            if (tab == "all" || tab == "side")
            {
                left.Add(Section("pin", "Side Quests", "Execution · Enablement · Ongoing"));
                var list = tab == "all" ? side.Take(3) : side;
                foreach (var t in list) left.Add(TaskRow(t));
                if (side.Count == 0) left.Add(Ui.Note("No tasks linked to a project right now."));
            }
            if (tab == "all" || tab == "quick")
            {
                left.Add(Section("zap", "Quick Wins", "≤ a couple of days · High momentum"));
                var list = tab == "all" ? quick.Take(3) : quick;
                foreach (var t in list) left.Add(TaskRow(t));
                if (quick.Count == 0) left.Add(Ui.Note("No quick, project-free tasks waiting."));
            }

            BuildRight(mainReal, demoMain, demoCampaigns, side, quick);
        }

        VisualElement Section(string icon, string title, string sub)
        {
            var row = Ui.Row("qb-section", Ui.Ic(icon, 16, "gold"), Ui.L(title, "h3"), Ui.L(sub, "s"));
            return row;
        }

        static string StatusLabel(string status) => status switch { "doing" => "In progress", "done" => "Done", _ => "Planning" };

        VisualElement QuestCard(string title, string tag, string tagCls, int pct, string rewardTop, string rewardBottom, Action onClick)
        {
            var card = Ui.Card("qb-card",
                Ui.Row("", Ui.Col("grow",
                        Ui.Row("", Ui.L(title, "h3"), tag != null ? Ui.Tag(tag, tagCls) : null),
                        Ui.Bar(pct)),
                    Ui.Col("qb-reward", !string.IsNullOrEmpty(rewardTop) ? Ui.L(rewardTop, "xp-gain") : null, Ui.L(rewardBottom, "s"))));
            card.AddToClassList("clickable"); card.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); onClick(); });
            return card;
        }

        VisualElement TaskRow(JObject t)
        {
            bool done = (bool?)t["done"] == true;
            var row = Ui.Row("mrow qb-task", Ui.E("check" + (done ? " on" : "")),
                Ui.Col("grow", Ui.L((string)t["text"], "b"), (string)t["project"] is string pr && pr != "" ? Ui.Tag(pr) : null),
                Ui.L($"+{TASK_XP} XP", "xp-gain"), (bool?)t["star"] == true ? Ui.Ic("star", 14, "gold") : null);
            row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => CompleteTask(t));
            return row;
        }

        async void CompleteTask(JObject t)
        {
            if (tasksData == null || (bool?)t["done"] == true) return;
            var id = (int)t["id"];
            var version = (string)tasksData["version"];
            var r = await Api.Patch($"/api/vault/tasks/{id}", new JObject { ["done"] = true, ["version"] = version, ["expect"] = (string)t["text"] });
            if (!Alive) return;
            if (r.ok)
            {
                Sfx.Play("xp"); World.Pulse(0.7f); Toasts.Show($"+{TASK_XP} XP");
                await Load();
                _ = LifeState.Load();
            }
            else if (!r.conflict) Toasts.Show(r.message, true);
            else await Load();
        }

        void BuildRight(List<JObject> mainReal, bool demoMain, List<JObject> demoCampaigns, List<JObject> side, List<JObject> quick)
        {
            right.Clear();

            var sideAll = Tasks().Where(x => !string.IsNullOrEmpty((string)x["project"])).ToList();
            var quickAll = Tasks().Where(x => string.IsNullOrEmpty((string)x["project"])).ToList();
            int totalQuest = sideAll.Count + quickAll.Count;
            int doneQuest = sideAll.Count(x => (bool?)x["done"] == true) + quickAll.Count(x => (bool?)x["done"] == true);
            int pct = totalQuest > 0 ? doneQuest * 100 / totalQuest : 0;
            int weekXp = WeekXp();
            var prog = Ui.Card("qb-side", Ui.Head("target", "Quest Progress", null, "This Week"));
            Ui.Put(prog, Ui.L($"{pct}%", "qb-pct"), Ui.Bar(pct), Ui.L($"{doneQuest} / {totalQuest} quests complete", "s"), Ui.L($"+{weekXp} XP this week", "xp-gain"));
            right.Add(prog);

            int projected = mainReal.Sum(p => { var tks = p["tasks"] as JArray ?? new JArray(); return tks.Count(x => (bool?)x["done"] != true); }) * TASK_XP
                           + side.Count * TASK_XP + quick.Count * TASK_XP;
            var rewards = Ui.Card("qb-side", Ui.Head("gift", "Rewards & Level"));
            int into = (int?)LifeState.Data?["overall"]?["into"] ?? 0, need = Math.Max(1, (int?)LifeState.Data?["overall"]?["need"] ?? 1);
            Ui.Put(rewards, Ui.Row("", Ui.Ic("star", 26, "gold"), Ui.Col("grow", Ui.L($"Lv. {LifeState.Level}", "b"), Ui.Bar(into * 100f / need))),
                Ui.L($"+{projected} XP (projected this week)", "xp-gain"));
            right.Add(rewards);

            var camps = Ui.Card("qb-side", Ui.Head("pin", "Active Campaigns", Ui.Btn("View All →", () => Router.Go("campaigns"), "link")));
            var campList = demoMain ? demoCampaigns : mainReal.Cast<JObject>().ToList();
            foreach (var c in (campList ?? new List<JObject>()).Take(4))
            {
                string name = demoMain ? (string)c["title"] : (string)c["name"];
                int cpct = demoMain ? (int?)c["pct"] ?? 0 : PctOf(c);
                var row = Ui.Row("mrow click", Ui.L(name, "grow"), Ui.L($"{cpct}%", "s"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("campaigns"); });
                Ui.Put(camps, row);
            }
            if ((campList?.Count ?? 0) == 0) Ui.Put(camps, Ui.Note("No campaigns yet."));
            right.Add(camps);

            var insight = Ui.Card("qb-side fill", Ui.Head("star", "AI Insight"));
            string text; string prompt;
            if (!demoMain && mainReal.Count > 0)
            {
                var focus = mainReal.OrderBy(PctOf).ThenByDescending(p => ((p["tasks"] as JArray)?.Count ?? 0)).First();
                string fname = (string)focus["name"];
                text = $"Focus on \"{fname}\" this week — it's your least-finished active quest ({PctOf(focus)}% done).";
                prompt = $"Help me make progress on the project \"{fname}\": what's the single next action?";
            }
            else
            {
                text = "Start a project or tell Monosapiens what you're working on, and it shows up here as a quest.";
                prompt = "I'm starting a new project: ";
            }
            Ui.Put(insight, Ui.L(text, "note"), Ui.Btn("Ask Monosapiens", () => App.Ask(prompt), "btn gold"));
            right.Add(insight);
        }

        static int PctOf(JObject p)
        {
            var tks = p["tasks"] as JArray ?? new JArray();
            int total = tks.Count, done = tks.Count(x => (bool?)x["done"] == true);
            return total > 0 ? done * 100 / total : 0;
        }

        static int WeekXp()
        {
            var acts = LifeState.Data?["activity"] as JArray;
            if (acts == null) return 0;
            var cutoff = DateTime.Today.AddDays(-6);
            int sum = 0;
            foreach (JObject e in acts)
                if (DateTime.TryParse((string)e["ts"], out var d) && d.Date >= cutoff) sum += (int?)e["xp"] ?? 0;
            return sum;
        }
    }
}
