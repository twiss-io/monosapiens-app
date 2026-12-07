// Character Profile: avatar, name/title/level/streak/quests/achievements, the 12 pillars as a ring grid, top
// strengths, current focus (active projects), biggest recent accomplishments and the evolving profile text.
// Skills/Achievements/Chronicle tabs hand off to their own pages. Mockup: docs/design-refs/v1/character-profile.jpg.
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class ProfilePage : Page
    {
        static readonly string[] PICON = { "compass", "eye", "heart", "clock", "users", "bookopen", "briefcase", "award", "trend", "stack", "leaf", "tree" };

        string tab = "overview";
        string profileBody = "";
        List<JObject> projects = new();
        int achievementsCount;
        VisualElement tabsHost, body;

        public override void Mount()
        {
            Root.Add(Pages.Title("user", "Character Profile", "Who you are becoming."));
            tabsHost = Ui.Row("pf-tabs-host");
            Root.Add(tabsHost);
            body = Ui.Col("pf-body fill");
            Root.Add(body);
            Root.Add(Pages.Loading());
            _ = Load();
        }

        public override void Refresh() => _ = Load();

        static string TitleFor(int lv) => lv >= 100 ? "Ecosystem Architect" : lv >= 60 ? "Chief of Staff" : lv >= 40 ? "Strategist" : lv >= 20 ? "Operator" : lv >= 10 ? "Builder" : lv >= 5 ? "Explorer" : "Novice";

        async System.Threading.Tasks.Task Load()
        {
            var doc = await Api.Get("/api/vault/doc/profile");
            if (!Alive) return;
            var proj = await Api.Get("/api/vault/projects");
            if (!Alive) return;
            var ctx = await Moments.Context();
            if (!Alive) return;
            profileBody = doc.ok ? (string)doc["body"] ?? "" : "";
            projects = ((proj.ok ? proj.data as JObject : null)?["projects"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            achievementsCount = Moments.Achievements(ctx).Count(a => a.got);
            Render();
        }

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);

            tabsHost.Clear();
            tabsHost.Add(Pages.Tabs(new List<(string, string)> { ("overview", "Overview"), ("progress", "Progress"), ("skills", "Skills"), ("achievements", "Achievements"), ("chronicle", "Chronicle") },
                tab, k =>
                {
                    if (k == "skills" || k == "achievements" || k == "chronicle") { Router.Go(k); return; }
                    tab = k; Render();
                }, out _));

            body.Clear();
            var L = LifeState.Data;
            var pillars = LifeState.Pillars.OfType<JObject>().ToList();
            var tasks = (L?["tasks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            int questsDone = tasks.Count(t => (bool?)t["done"] == true);
            int streak = (int?)L?["streak"]?["days"] ?? 0;
            int lv = LifeState.Level;
            string name = LifeState.Name ?? "You";
            string initials = (string)L?["person"]?["initials"];
            if (string.IsNullOrEmpty(initials)) initials = Ui.Initials(name);

            int into = (int?)L?["overall"]?["into"] ?? 0, need = Math.Max(1, (int?)L?["overall"]?["need"] ?? 1);
            var cols = Ui.Row("cols pf-cols fill");
            var left = Ui.Col("pf-left");
            left.Add(Ui.Col("pf-hero", Ui.Avatar(190, null), Ui.L(name, "h1 center"), Ui.L(TitleFor(lv), "sub center"),
                Ui.Row("pf-tags", Ui.Tag(TitleFor(lv), "gold"), !string.IsNullOrEmpty(initials) ? Ui.Tag(initials) : null),
                Ui.Col("pf-xp", Ui.L($"Lv.{lv}", "b"), Ui.Bar(into * 100f / need), Ui.L($"{into} / {need} XP", "s")),
                Ui.Row("pf-mini-stats", Ui.Stat("zap", streak.ToString(), "Streak"), Ui.Stat("checksq", questsDone.ToString(), "Quests Done"), Ui.Stat("award", achievementsCount.ToString(), "Achievements"))));
            cols.Add(left);

            var right = Ui.Scroll("pf-right");
            if (tab == "overview") BuildOverview(right, pillars);
            else BuildProgress(right, pillars);
            cols.Add(right);
            body.Add(cols);
        }

        void BuildOverview(VisualElement right, List<JObject> pillars)
        {
            var ring = Ui.Card("pf-pillars", Ui.Head("stack", "12 Pillars Progress", null, $"Overall {(pillars.Count > 0 ? pillars.Average(p => (int?)p["pct"] ?? 0) : 0):0}%"));
            var grid = Ui.E("pf-grid"); Ui.Put(ring, grid);
            for (int i = 0; i < pillars.Count; i++)
            {
                var p = pillars[i];
                int pct = (int?)p["pct"] ?? 0;
                var cell = Ui.Col("pf-cell", new Ring(60, pct), Ui.L((string)p["title"], "pf-cell-t"), Ui.L($"Lv.{(int?)p["level"] ?? 1}", "s"));
                string folder = (string)p["folder"];
                cell.AddToClassList("clickable"); cell.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("lifeos/" + folder); });
                grid.Add(cell);
            }

            var strengths = Ui.Card("pf-strengths", Ui.Head("stack", "Strengths"));
            var srow = Ui.Col("pf-chip-col"); Ui.Put(strengths, srow);
            foreach (var p in pillars.OrderByDescending(p => (int?)p["level"] ?? 0).Take(6))
            {
                var folder = (string)p["folder"];
                var chip = Ui.Btn((string)p["title"], () => { Sfx.Play("tick"); Router.Go("lifeos/" + folder); }, "pill", PICON[pillars.IndexOf(p) % PICON.Length]);
                srow.Add(chip);
            }
            right.Add(Ui.Row("pf-row1", ring, strengths));

            var focus = Ui.Card("pf-focus", Ui.Head("target", "Current Focus", Ui.Btn("View Plan →", () => Router.Go("campaigns"), "link")));
            foreach (var p in projects.Where(x => (string)x["status"] != "done").OrderByDescending(PctOf).Take(3))
            {
                var row = Ui.Row("mrow click", Ui.E("check" + ((string)p["status"] == "doing" ? " on" : "")), Ui.L((string)p["name"], "grow"), Ui.L($"{PctOf(p)}%", "s"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("campaigns"); });
                Ui.Put(focus, row);
            }
            if (projects.Count(x => (string)x["status"] != "done") == 0) Ui.Put(focus, Ui.Note("Start a project to see it here."));

            var acc = Ui.Card("pf-acc", Ui.Head("award", "Recent Accomplishments", Ui.Btn("View All →", () => Router.Go("chronicle"), "link")));
            var acts = (LifeState.Data?["activity"] as JArray)?.OfType<JObject>().OrderByDescending(e => (int?)e["xp"] ?? 0).Take(5) ?? Enumerable.Empty<JObject>();
            bool any = false;
            foreach (var e in acts) { any = true; Ui.Put(acc, Ui.Row("mrow", Ui.L((string)e["note"] is string n && n != "" ? n : ((string)e["kind"] ?? "").Replace("_", " "), "grow"), Ui.Col("meta", Ui.L(Ui.When((string)e["ts"]), "s"), Ui.L($"+{(int?)e["xp"] ?? 0} XP", "xp-gain")))); }
            if (!any) Ui.Put(acc, Ui.Note("Nothing logged yet. Tell Monosapiens about your day."));
            right.Add(Ui.Row("pf-row2", focus, acc));

            var evo = Ui.Card("pf-evo-full", Ui.Head("brain", "Evolving Profile", null, "How Monosapiens understands you"));
            Ui.Put(evo, string.IsNullOrWhiteSpace(profileBody) ? (VisualElement)Ui.Empty("Not written yet", "Tell Monosapiens about yourself and this builds over time.", "brain", "Tell Monosapiens about yourself", () => App.Ask("Here's a bit about me: ")) : Ui.L(profileBody.Trim(), "note"));
            right.Add(evo);
        }

        void BuildProgress(VisualElement right, List<JObject> pillars)
        {
            var card = Ui.Card("pf-progress-list", Ui.Head("trend", "All 12 Pillars"));
            for (int i = 0; i < pillars.Count; i++)
            {
                var p = pillars[i]; string folder = (string)p["folder"];
                var row = Ui.Row("mrow click", Ui.Ic(PICON[i % PICON.Length], 16, "gold"), Ui.L((string)p["title"], "grow"), Ui.L($"Lv.{(int?)p["level"] ?? 1}", "s"), Ui.Bar((int?)p["pct"] ?? 0, 160), Ui.L($"{(int?)p["pct"] ?? 0}%", "s"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("lifeos/" + folder); });
                Ui.Put(card, row);
            }
            right.Add(card);
        }

        static int PctOf(JObject p)
        {
            var tks = p["tasks"] as JArray ?? new JArray();
            int total = tks.Count, done = tks.Count(x => (bool?)x["done"] == true);
            return total > 0 ? done * 100 / total : 0;
        }
    }
}
