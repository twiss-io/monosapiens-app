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
        static readonly string[] PICON = { "compass", "eye", "heart", "clock", "users", "bookopen", "briefcase", "award", "trend", "stack", "leaf", "tree" };

        JObject tasksData, projData;
        string tab = "all";
        VisualElement left, tabsHost, right;

        public override void Mount()
        {
            var header = Ui.E("qb-header");
            var bannerTex = Art.Scene("banner-castle");
            if (bannerTex != null)
            {
                header.Add(Art.Img(bannerTex, "qb-banner", ScaleMode.ScaleAndCrop));
                var scrim = Ui.E("qb-scrim"); Gfx.Bg(scrim, Gfx.Grad(Gfx.Hex("#140b1a", .92f), Gfx.Hex("#140b1a", 0f), false));
                header.Add(scrim);
            }
            header.Add(Pages.Title("target", "Quest Board", "AI-generated missions from your goals, commitments and opportunities."));
            Root.Add(header);

            tabsHost = Ui.Row("qb-tabs-host");
            Root.Add(tabsHost);
            var cols = Ui.Row("cols qb-cols");
            left = Ui.Scroll("qb-left");
            right = Ui.Scroll("qb-right stack");   // scrolls inside its column instead of running under the chat bar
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
        static string IconFor(string text) => PICON[Math.Abs((text ?? "").GetHashCode()) % PICON.Length];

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
                left.Add(Section("award", "Main Quests", "High Impact · Strategic · Multi-step", () => { tab = "main"; Render(); }));
                if (demoMain)
                {
                    if (demoCampaigns == null || demoCampaigns.Count == 0) left.Add(Ui.Note("No active projects yet."));
                    else
                    {
                        var list = tab == "all" ? demoCampaigns.Take(3).ToList() : demoCampaigns;
                        left.Add(HeroQuest(1, (string)list[0]["title"], true, (int?)list[0]["pct"] ?? 0, null, $"Ends {(string)list[0]["ends"]}", () => Router.Go("campaigns")));
                        if (list.Count > 1)
                        {
                            var secRow = Ui.Row("qb-split");
                            for (int i = 1; i < list.Count; i++)
                            {
                                var c = list[i];
                                secRow.Add(SecondaryQuest(IconFor((string)c["title"]), i + 1, (string)c["title"], true, (int?)c["pct"] ?? 0, null, $"Ends {(string)c["ends"]}", () => Router.Go("campaigns")));
                            }
                            left.Add(secRow);
                        }
                    }
                }
                else
                {
                    var list = tab == "all" ? mainReal.Take(3).ToList() : mainReal;
                    if (list.Count == 0) left.Add(Ui.Empty("No active quests", "Start a project and it becomes a Main Quest here.", "target", "Start a project", () => App.Ask("I'm starting a project: ")));
                    else
                    {
                        var p0 = list[0];
                        var (pct0, done0, total0) = Progress(p0);
                        var notes0 = (p0["notes"] as JArray)?.Select(x => (string)x).ToList() ?? new List<string>();
                        left.Add(HeroQuest(1, (string)p0["name"], false, pct0, (total0 - done0) * TASK_XP, $"{done0}/{total0} tasks", () => Router.Go("campaigns"), notes0.Count > 0 ? notes0[0] : null, StatusLabel((string)p0["status"])));
                        if (list.Count > 1)
                        {
                            var secRow = Ui.Row("qb-split");
                            for (int i = 1; i < list.Count; i++)
                            {
                                var p = list[i];
                                var (pct, done, total) = Progress(p);
                                secRow.Add(SecondaryQuest(IconFor((string)p["name"]), i + 1, (string)p["name"], false, pct, (total - done) * TASK_XP, $"{done}/{total} tasks", () => Router.Go("campaigns"), StatusLabel((string)p["status"])));
                            }
                            left.Add(secRow);
                        }
                    }
                }
            }
            if (tab == "all")
            {
                var split = Ui.Row("qb-split");
                var sideCol = Ui.Col("grow");
                sideCol.Add(Section("pin", "Side Quests", "Execution · Enablement · Ongoing", () => { tab = "side"; Render(); }));
                foreach (var t in side.Take(3)) sideCol.Add(TaskRow(t));
                if (side.Count == 0) sideCol.Add(Ui.Note("No tasks linked to a project right now."));
                var quickCol = Ui.Col("grow");
                quickCol.Add(Section("zap", "Quick Wins", "≤ a couple of days · High momentum", () => { tab = "quick"; Render(); }));
                foreach (var t in quick.Take(3)) quickCol.Add(TaskRow(t));
                if (quick.Count == 0) quickCol.Add(Ui.Note("No quick, project-free tasks waiting."));
                split.Add(sideCol); split.Add(quickCol);
                left.Add(split);
            }
            else if (tab == "side")
            {
                left.Add(Section("pin", "Side Quests", "Execution · Enablement · Ongoing"));
                foreach (var t in side) left.Add(TaskRow(t));
                if (side.Count == 0) left.Add(Ui.Note("No tasks linked to a project right now."));
            }
            else if (tab == "quick")
            {
                left.Add(Section("zap", "Quick Wins", "≤ a couple of days · High momentum"));
                foreach (var t in quick) left.Add(TaskRow(t));
                if (quick.Count == 0) left.Add(Ui.Note("No quick, project-free tasks waiting."));
            }

            BuildRight(mainReal, demoMain, demoCampaigns, side, quick);
        }

        static (int pct, int done, int total) Progress(JObject p)
        {
            var tks = p["tasks"] as JArray ?? new JArray();
            int total = tks.Count, done = tks.Count(x => (bool?)x["done"] == true);
            return (total > 0 ? done * 100 / total : 0, done, total);
        }

        VisualElement Section(string icon, string title, string sub, Action viewAll = null)
        {
            var row = Ui.Row("qb-section", Ui.Ic(icon, 16, "gold"), Ui.L(title, "h3"), Ui.L(sub, "s"), Ui.Grow());
            if (viewAll != null) row.Add(Ui.Btn("View All →", () => { Sfx.Play("tick"); viewAll(); }, "link"));
            return row;
        }

        static string StatusLabel(string status) => status switch { "doing" => "In progress", "done" => "Done", _ => "Planning" };

        /// <summary>The large featured quest card: avatar portrait, tag, title, description, reward box, progress.</summary>
        VisualElement HeroQuest(int index, string title, bool demo, int pct, int? xp, string footer, Action onClick, string desc = null, string status = null)
        {
            var tagRow = Ui.Row("", Ui.Tag($"M{index} · {status ?? "Campaign"}", demo ? null : "gold"));
            if (demo) tagRow.Add(Ui.Tag("DEMO"));
            var reward = Ui.Col("qb-hero-reward", xp.HasValue ? Ui.L($"+{xp} XP", "xp-gain qb-hero-xp") : Ui.L("Tracked", "s"), Ui.Ic("gift", 20, "gold"));
            var card = Ui.Card("qb-card qb-hero",
                Ui.Row("qb-hero-top",
                    Ui.E("qb-hero-art", Ui.Avatar(104)),
                    Ui.Col("grow", tagRow, Ui.L(title, "h2 qb-hero-title"), Ui.L(desc ?? "Your top active quest right now.", "sub qb-hero-desc")),
                    reward),
                Ui.Row("qb-hero-bottom", Ui.Col("grow", Ui.Bar(pct), Ui.L(footer, "s")), Ui.L($"{pct}%", "qb-hero-pct")));
            card.AddToClassList("clickable"); card.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); onClick(); });
            return card;
        }

        /// <summary>A smaller secondary main quest card, shown beside the hero.</summary>
        VisualElement SecondaryQuest(string icon, int index, string title, bool demo, int pct, int? xp, string footer, Action onClick, string status = null)
        {
            var tagRow = Ui.Row("", Ui.Tag($"M{index} · {status ?? "Campaign"}", demo ? null : "gold"));
            if (demo) tagRow.Add(Ui.Tag("DEMO"));
            var card = Ui.Card("qb-card qb-sec grow",
                Ui.Row("", Ui.Ic(icon, 22, "gold"), Ui.Col("grow", tagRow, Ui.L(title, "h3")), xp.HasValue ? Ui.L($"+{xp} XP", "xp-gain") : null),
                Ui.Bar(pct),
                Ui.Row("", Ui.L(footer, "s"), Ui.Grow(), Ui.L($"{pct}%", "b")));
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
            var lvHex = Ui.E("qb-lvhex", Ui.L($"Lv.{LifeState.Level}", "qb-lvhex-t"));
            Ui.Put(rewards, Ui.Row("", Ui.Col("grow", Ui.Bar(into * 100f / need), Ui.L($"+{projected} XP (projected this week)", "xp-gain")), lvHex));
            right.Add(rewards);

            var camps = Ui.Card("qb-side", Ui.Head("pin", "Active Campaigns", Ui.Btn("View All →", () => Router.Go("campaigns"), "link")));
            var campList = demoMain ? demoCampaigns : mainReal.Cast<JObject>().ToList();
            foreach (var c in (campList ?? new List<JObject>()).Take(4))
            {
                string name = demoMain ? (string)c["title"] : (string)c["name"];
                int cpct = demoMain ? (int?)c["pct"] ?? 0 : Progress(c).pct;
                var thumb = Art.Img(Art.Cover(name), "qb-camp-thumb", ScaleMode.ScaleAndCrop);
                var row = Ui.Row("mrow click", thumb, Ui.Col("grow", Ui.L(name, "b"), Ui.Bar(cpct)), Ui.L($"{cpct}%", "s"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("campaigns"); });
                Ui.Put(camps, row);
            }
            if ((campList?.Count ?? 0) == 0) Ui.Put(camps, Ui.Note("No campaigns yet."));
            right.Add(camps);

            var insight = Ui.Card("qb-side fill", Ui.Head("bulb", "AI Insight"));
            string text; string prompt;
            if (!demoMain && mainReal.Count > 0)
            {
                var focus = mainReal.OrderBy(p => Progress(p).pct).ThenByDescending(p => ((p["tasks"] as JArray)?.Count ?? 0)).First();
                string fname = (string)focus["name"];
                text = $"Focus on \"{fname}\" this week — it's your least-finished active quest ({Progress(focus).pct}% done).";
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
