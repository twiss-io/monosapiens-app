// Campaigns: projects shown as long journeys. Covers use Art.Cover (matched to the project's name/notes against a
// small category keyword list — tech, health, finance, brand, people, learning, travel, property, ops). Tabs filter
// by status; the detail panel shows the campaign's quests (its tasks, tickable for real) and a Next Action. New
// Campaign opens a Drawer that creates a project the same way server/hud/pages/projects.js does.
// Mockup: docs/design-refs/v1/campaigns.jpg.
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class CampaignsPage : Page
    {
        const int TASK_XP = 10;

        static readonly (string key, string icon, string[] words)[] CATS =
        {
            ("tech", "cube", new[] { "tech", "technology", "software", "platform", "ai", "app", "sdk", "digital", "automation" }),
            ("health", "heart", new[] { "health", "fitness", "wellness", "medical", "biohack" }),
            ("finance", "stack", new[] { "finance", "financial", "money", "invest", "fund", "capital", "revenue", "retainer" }),
            ("brand", "palette", new[] { "brand", "marketing", "pr", "content", "design" }),
            ("people", "users", new[] { "people", "team", "hiring", "culture", "hr" }),
            ("learning", "bookopen", new[] { "learn", "course", "training", "education", "skill" }),
            ("travel", "compass", new[] { "travel", "trip", "japan", "vacation" }),
            ("property", "home", new[] { "property", "estate", "house", "renovation" }),
            ("ops", "layers", new[] { "ops", "operations", "process", "logistics", "scale", "vending" }),
        };
        static string IconFor(string name, string notes)
        {
            var t = ($"{name} {notes}").ToLowerInvariant();
            foreach (var c in CATS) if (c.words.Any(w => t.Contains(w))) return c.icon;
            return "pin";
        }

        JObject projData;
        string tab = "all";
        int sel = -1;
        VisualElement cols;
        VisualElement tabsHost_, seasonHost;

        public override void Mount()
        {
            Root.Add(Pages.Title("pin", "Campaigns", "Long-term journeys that move your life forward.",
                Ui.Primary("New Campaign", () => EditCampaign(null), "plus")));
            var tabsHost = Ui.Row("cp-tabs-host");
            Root.Add(tabsHost);
            cols = Ui.Row("cols cp-cols");
            Root.Add(cols);
            seasonHost = Ui.Col("cp-season-host");
            Root.Add(seasonHost);
            Root.Add(Pages.Loading());
            tabsHost_ = tabsHost;
            _ = Load();
        }

        public override void Refresh() => _ = Load();

        async System.Threading.Tasks.Task Load()
        {
            var r = await Api.Get("/api/vault/projects");
            if (!Alive) return;
            projData = r.ok ? r.data as JObject : null;
            var all = Projects();
            if (sel < 0 || !all.Any(x => (int)x["id"] == sel)) sel = all.Count > 0 ? (int)all[0]["id"] : -1;
            Render();
        }

        List<JObject> Projects() => (projData?["projects"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
        static int PctOf(JObject p)
        {
            var tks = p["tasks"] as JArray ?? new JArray();
            int total = tks.Count, done = tks.Count(x => (bool?)x["done"] == true);
            return total > 0 ? done * 100 / total : ((string)p["status"] == "done" ? 100 : 0);
        }
        static string StatusWord(string s) => s switch { "doing" => "Active", "done" => "Completed", _ => "Planning" };

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);
            var all = Projects();
            tabsHost_.Clear();
            tabsHost_.Add(Pages.Tabs(new List<(string, string)> {
                ("all", $"All Campaigns ({all.Count})"),
                ("doing", $"Active ({all.Count(p => (string)p["status"] == "doing")})"),
                ("todo", $"Planning ({all.Count(p => (string)p["status"] == "todo")})"),
                ("done", $"Completed ({all.Count(p => (string)p["status"] == "done")})"),
            }, tab, k => { tab = k; Render(); }, out _));

            cols.Clear();
            var filtered = tab == "all" ? all : all.Where(p => (string)p["status"] == tab).ToList();

            var grid = Ui.E("cp-grid");
            if (filtered.Count == 0) grid.Add(Ui.Empty("No campaigns here", "Start one, or ask Monosapiens to turn your goal into a campaign.", "pin", "New Campaign", () => EditCampaign(null)));
            foreach (var p in filtered)
            {
                int pid = (int)p["id"];
                var notes = string.Join(" ", (p["notes"] as JArray)?.Select(x => (string)x) ?? Array.Empty<string>());
                var icon = IconFor((string)p["name"], notes);
                var coverTex = Art.Cover((string)p["name"], notes);
                var cover = Ui.E("cp-cover");
                if (coverTex != null) cover.Add(Art.Img(coverTex, "cp-cover-img", ScaleMode.ScaleAndCrop));
                var editBtn = Ui.Btn("", () => EditCampaign(p), "btn icon cp-edit", "sliders");
                editBtn.RegisterCallback<ClickEvent>(ev => ev.StopPropagation());
                cover.Add(editBtn);
                var card = Ui.Card("cp-card" + (pid == sel ? " on" : ""),
                    cover,
                    Ui.Row("", Ui.Ic(icon, 20, "gold"), Ui.L((string)p["name"], "h3")),
                    Ui.Bar(PctOf(p)),
                    Ui.Row("", Ui.Ic("checksq", 14, "gold"), Ui.L($"{(p["tasks"] as JArray)?.Count(t => (bool?)t["done"] == true) ?? 0} / {(p["tasks"] as JArray)?.Count ?? 0} quests", "s"), Ui.Grow(), Ui.L($"{PctOf(p)}%", "b")));
                card.AddToClassList("clickable"); card.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); sel = pid; Render(); });
                grid.Add(card);
            }
            var leftScroll = Ui.Scroll("cp-left");
            leftScroll.Add(grid);
            cols.Add(leftScroll);
            cols.Add(Detail(all));

            var season = Ui.Card("cp-season",
                Ui.Row("", Ui.Ic("stack", 18, "gold"), Ui.Col("", Ui.L("Campaign Season", "b"), Ui.L($"{all.Count} campaign{(all.Count == 1 ? "" : "s")}", "s")),
                    Ui.Grow(),
                    Ui.Stat(null, all.Count(p => (string)p["status"] != "done").ToString(), "Active"),
                    Ui.Stat(null, all.Sum(p => (p["tasks"] as JArray)?.Count ?? 0).ToString(), "Total Quests"),
                    Ui.Stat(null, (all.Count > 0 ? all.Sum(PctOf) / all.Count : 0) + "%", "Season Progress")));
            seasonHost.Clear();
            seasonHost.Add(season);
        }

        VisualElement Detail(List<JObject> all)
        {
            var panel = Ui.Col("cp-detail stack");
            var p = all.FirstOrDefault(x => (int)x["id"] == sel);
            if (p == null) { panel.Add(Ui.Empty("Pick a campaign", "Select one on the left to see its quests.", "pin")); return panel; }
            var notes = (p["notes"] as JArray)?.Select(x => (string)x).ToList() ?? new List<string>();
            var tasks = (p["tasks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var open = tasks.Where(t => (bool?)t["done"] != true).ToList();
            var icon = IconFor((string)p["name"], string.Join(" ", notes));
            var coverTex = Art.Cover((string)p["name"], string.Join(" ", notes));
            var hero = Ui.E("cp-hero");
            if (coverTex != null) hero.Add(Art.Img(coverTex, "cp-hero-img", ScaleMode.ScaleAndCrop));
            var card = Ui.Card("cp-detail-card",
                hero,
                Ui.Row("", Ui.Ic(icon, 22, "gold"), Ui.Col("grow", Ui.L((string)p["name"], "h2"), Ui.L(notes.Count > 0 ? notes[0] : "No description yet.", "sub")), Ui.Tag(StatusWord((string)p["status"]), "gold"), Ui.Btn("", () => EditCampaign(p), "btn icon", "sliders")),
                Ui.Row("", Ui.L($"{PctOf(p)}%", "cp-pct"), Ui.Col("grow", Ui.Bar(PctOf(p)), Ui.L($"{tasks.Count - open.Count} / {tasks.Count} quests complete", "s"))),
                Ui.Row("cp-stat-row", Ui.Stat("target", tasks.Count.ToString(), "Quests"), Ui.Stat("checkc", (tasks.Count - open.Count).ToString(), "Completed"), Ui.Stat("clock", open.Count.ToString(), "Remaining")));
            panel.Add(card);

            var qc = Ui.Card("cp-quests fill", Ui.Head("checksq", "Quests", null, $"({tasks.Count})"));
            foreach (var t in tasks)
            {
                bool done = (bool?)t["done"] == true;
                var row = Ui.Row("mrow", Ui.E("check" + (done ? " on" : "")), Ui.L((string)t["text"], "grow" + (done ? " done" : "")), Ui.L($"+{TASK_XP} XP", "xp-gain"));
                if (!done) row.RegisterCallback<ClickEvent>(ev => CompleteTask(p, t));
                Ui.Put(qc, row);
            }
            if (tasks.Count == 0) Ui.Put(qc, Ui.Empty("No quests yet", "Add a task to this campaign to see it here.", "checksq", "Add a task", () => App.Ask($"Add a task to the project \"{(string)p["name"]}\": ")));
            panel.Add(qc);

            var next = open.FirstOrDefault();
            var na = Ui.Card("cp-next",
                Ui.Head("zap", "Next Action"),
                next != null
                    ? Ui.Row("", Ui.L((string)next["text"], "grow"), Ui.Btn("Work on it →", () => App.Ask($"Help me make progress on \"{(string)next["text"]}\" for the campaign \"{(string)p["name"]}\"."), "btn gold"))
                    : Ui.Note("Every quest on this campaign is done."));
            panel.Add(na);
            return panel;
        }

        async void CompleteTask(JObject project, JObject t)
        {
            var r0 = await Api.Get("/api/vault/tasks");
            if (!Alive || !r0.ok) { Toasts.Show("Couldn't reach your tasks.", true); return; }
            var version = (string)r0["version"];
            var id = (int)t["id"];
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

        void EditCampaign(JObject p)
        {
            var ver = (string)(projData?["version"] ?? "0");
            Drawer.Open(p != null ? (string)p["name"] : "New Campaign", new List<DrawerField> {
                new DrawerField { id = "name", label = "Name", value = p != null ? (string)p["name"] : "", placeholder = "2027 Personal Brand" },
                new DrawerField { id = "status", label = "Stage", type = "select", value = p != null ? (string)p["status"] : "todo",
                    options = new List<(string,string)> { ("todo","Planning"), ("doing","Active"), ("done","Completed") } },
                new DrawerField { id = "notes", label = "Notes", type = "textarea", rows = 5, value = p != null ? string.Join("\n", (p["notes"] as JArray)?.Select(x => (string)x) ?? Array.Empty<string>()) : "", help = "One per line. The first line shows as the description." },
            }, async vals =>
            {
                if (string.IsNullOrWhiteSpace(vals["name"])) { Toasts.Show("Give it a name first.", true); return false; }
                var notesArr = new JArray(vals["notes"].Split('\n').Select(x => x.Trim()).Where(x => x != ""));
                ApiResult r;
                if (p == null)
                    r = await Api.Post("/api/vault/projects", new JObject { ["name"] = vals["name"], ["status"] = vals["status"], ["notes"] = notesArr, ["version"] = ver });
                else
                {
                    r = await Api.Patch($"/api/vault/projects/{(int)p["id"]}", new JObject { ["name"] = vals["name"], ["status"] = vals["status"], ["notes"] = notesArr, ["expect"] = (string)p["name"], ["version"] = ver });
                }
                if (!Alive) return false;
                if (!r.ok)
                {
                    if (!r.conflict) Toasts.Show(r.message, true);
                    await Load();
                    return false;
                }
                Toasts.Show(p == null ? "Campaign created" : "Saved"); Sfx.Play("achievement");
                await Load();
                return true;
            });
        }
    }
}
