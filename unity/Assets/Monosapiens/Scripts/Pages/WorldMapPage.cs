// World Map: the 12 pillars as painted floating islands (Art.Island) around the avatar, on the bg-cloudsea backdrop,
// gently bobbing (ambient motion only, no parallax). A fogged/locked pillar (below 25%) dims and shows a cloud badge.
// Right column: world-at-a-glance, the full pillar progress list. A full-width Active Quests row sits below.
// Mockup: docs/design-refs/v1/home-world-map.jpg.
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class WorldMapPage : Page
    {
        static readonly string[] PICON = { "compass", "eye", "heart", "clock", "users", "bookopen", "briefcase", "award", "trend", "stack", "leaf", "tree" };

        VisualElement stage, right, questsRow;
        int peopleCount;
        List<JObject> projects = new();

        public override void Mount()
        {
            Root.Add(Pages.Title("compass", "World Map", "Your 12 pillars as a world to explore."));
            var cols = Ui.Row("cols wm-cols");
            stage = Ui.E("wm-stage fill");
            right = Ui.Col("wm-right stack");
            cols.Add(stage); cols.Add(right);
            Root.Add(cols);
            questsRow = Ui.Col("wm-quests-wrap");
            Root.Add(questsRow);
            Root.Add(Pages.Loading());
            _ = Load();
        }

        public override void Refresh() => _ = Load();

        async System.Threading.Tasks.Task Load()
        {
            var people = await Api.Get("/api/vault/people");
            if (!Alive) return;
            var proj = await Api.Get("/api/vault/projects");
            if (!Alive) return;
            peopleCount = people.ok ? (people["people"] as JArray)?.Count ?? 0 : 0;
            projects = ((proj.ok ? proj.data as JObject : null)?["projects"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            Render();
        }

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);
            stage.Clear(); right.Clear();

            var pillars = LifeState.Pillars.OfType<JObject>().ToList();
            if (pillars.Count == 0) { stage.Add(Ui.Empty("The world hasn't loaded yet", "Give Monosapiens a moment and your pillars will appear.", "compass")); questsRow.Clear(); return; }

            var bg = Art.Scene("bg-cloudsea");
            if (bg != null) { stage.style.backgroundImage = new StyleBackground(bg); stage.style.backgroundSize = new StyleBackgroundSize(new BackgroundSize(BackgroundSizeType.Cover)); }

            var rays = new Rays(); stage.Add(rays);
            var glow = Ui.E("wm-core-glow"); Gfx.Bg(glow, Gfx.Glow(260, 1.6f)); stage.Add(glow);
            var avatar = Ui.Avatar(190); avatar.AddToClassList("wm-avatar");
            avatar.AddToClassList("clickable"); avatar.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("profile"); });
            stage.Add(avatar);
            var coreLabel = Ui.Col("wm-core-label", Ui.L("Monosapiens", "wm-core-name"), Ui.L("Your life, gamified.", "s"), Ui.L($"Lv. {LifeState.Level}", "wm-core-lv"));

            int n = pillars.Count;
            var cards = new List<VisualElement>();   // added after every island so no island covers a card
            for (int i = 0; i < n; i++)
            {
                var p = pillars[i];
                float ang = (-90 + i * 360f / n) * Mathf.Deg2Rad;
                float x = 50 + 34 * Mathf.Cos(ang), y = 50 + 33 * Mathf.Sin(ang);
                rays.Ends.Add(new Vector2(x, y));
                int pct = (int?)p["pct"] ?? 0, lv = (int?)p["level"] ?? 1;
                string title = (string)p["title"] ?? "", folder = (string)p["folder"], id = (string)p["id"] ?? folder;
                bool fogged = pct < 25;

                var holder = Ui.E("wm-island" + (fogged ? " fogged" : ""));
                holder.style.left = Length.Percent(x); holder.style.top = Length.Percent(y);
                var iglow = Ui.E("wm-iglow"); Gfx.Bg(iglow, Gfx.Glow(140, 1.8f));
                iglow.style.unityBackgroundImageTintColor = new Color(1f, 0.85f, 0.6f, fogged ? 0.18f : 0.45f);
                holder.Add(iglow);
                var img = Art.Img(Art.Island(id), "wm-island-img");
                img.style.opacity = fogged ? 0.4f : 1f;
                holder.Add(img);
                // label card beside the island, on the outer side (mockup: icon | "Career & / Profession" | Lv. 32   88%)
                bool rightSide = x >= 50;
                var label = Ui.Row("wm-card " + (rightSide ? "r" : "l"),
                    Ui.Ic(PICON[i % PICON.Length], 22, "gold"),
                    Ui.Col("wm-card-text", Ui.L(title.Replace(" & ", " &\n"), "wm-name"),
                        Ui.Row("wm-card-stats", Ui.L(fogged ? "Fogged" : $"Lv. {lv}", "wm-lv"), Ui.L(fogged ? "" : $"{pct}%", "wm-pc"))));
                label.style.left = Length.Percent(x); label.style.top = Length.Percent(y);
                label.style.translate = rightSide ? new Translate(new Length(30), new Length(10)) : new Translate(Length.Percent(-100), new Length(10));
                label.style.translate = new Translate(rightSide ? new Length(30) : new Length(-30), new Length(10));
                if (!rightSide) label.AddToClassList("wm-card-left");
                label.AddToClassList("clickable"); var fd0 = folder; label.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("lifeos/" + fd0); });
                cards.Add(label);
                if (fogged) holder.Add(Ui.E("wm-fog-badge", Ui.Ic("cloud", 14, "wm-fog-ic")));
                var fdr = folder;
                holder.AddToClassList("clickable"); holder.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("lifeos/" + fdr); });
                float ph = i * .6f;
                holder.schedule.Execute(() => holder.style.translate = new Translate(Length.Percent(-50), Length.Percent(-50 + Mathf.Sin(Time.time * .8f + ph) * 3))).Every(33);
                stage.Add(holder);
            }
            foreach (var c in cards) stage.Add(c);
            stage.Add(coreLabel);

            float avgPct = pillars.Count > 0 ? (float)pillars.Average(p => (int?)p["pct"] ?? 0) : 0;
            var glance = Ui.Card("wm-glance", Ui.Head("stack", "Your World at a Glance", Ui.Tag($"Lv.{LifeState.Level}", "gold")));
            Ui.Put(glance, Ui.L($"{avgPct:0}%", "wm-pct"), Ui.L("Discovered", "s"), Ui.Bar(avgPct),
                Ui.Row("wm-stats", Ui.Stat(null, "12", "Pillars"), Ui.Stat(null, pillars.Sum(p => (int?)p["notes"] ?? 0).ToString(), "Knowledge"), Ui.Stat(null, peopleCount.ToString(), "Connections")));
            right.Add(glance);

            var prog = Ui.Card("wm-prog fill", Ui.Head("trend", "Pillar Progress", Ui.Btn("View All →", () => Router.Go("lifeos"), "link")));
            var scroll = Ui.Scroll(); Ui.Put(prog, scroll);
            for (int i = 0; i < pillars.Count; i++)
            {
                var p = pillars[i]; string folder = (string)p["folder"];
                var row = Ui.Row("mrow click", Ui.Ic(PICON[i % PICON.Length], 16, "gold"), Ui.L((string)p["title"], "grow"), Ui.L($"Lv.{(int?)p["level"] ?? 1}", "s"), Ui.Bar((int?)p["pct"] ?? 0, 70));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("lifeos/" + folder); });
                scroll.Add(row);
            }
            right.Add(prog);

            BuildQuests();
        }

        // Keyword → icon for a project card, from the project's own name (real data, no invented categories).
        static string QuestIcon(string name)
        {
            var t = (name ?? "").ToLowerInvariant();
            if (t.Contains("health") || t.Contains("fit") || t.Contains("sleep")) return "heart";
            if (t.Contains("financ") || t.Contains("money") || t.Contains("retainer") || t.Contains("invest")) return "stack";
            if (t.Contains("brand") || t.Contains("market") || t.Contains("design")) return "palette";
            if (t.Contains("learn") || t.Contains("course") || t.Contains("skill")) return "bookopen";
            if (t.Contains("people") || t.Contains("team") || t.Contains("hiring")) return "users";
            if (t.Contains("tech") || t.Contains("build") || t.Contains("product") || t.Contains("ai")) return "cube";
            return "target";
        }

        void BuildQuests()
        {
            questsRow.Clear();
            var active = projects.Where(x => (string)x["status"] != "done").ToList();
            var card = Ui.Card("wm-quests-row", Ui.Head("target", "Active Quests", Ui.Btn("View All →", () => Router.Go("quests"), "link"), $"({active.Count})"));
            var row = Ui.Row("cols wm-quests-cards");
            Ui.Put(card, row);
            foreach (var p in active.Take(3))
            {
                var tks = p["tasks"] as JArray ?? new JArray();
                int total = tks.Count, done = tks.Count(t => (bool?)t["done"] == true);
                int pct2 = total > 0 ? done * 100 / total : 0;
                string name = (string)p["name"];
                var notes = (p["notes"] as JArray)?.Select(x => (string)x).FirstOrDefault();
                var qcard = Ui.Card("wm-quest-card",
                    Ui.Row("", Ui.Ic(QuestIcon(name), 18, "gold"), Ui.L(name, "b grow")),
                    Ui.L(!string.IsNullOrEmpty(notes) ? notes : "No description yet.", "s"),
                    Ui.Bar(pct2),
                    Ui.L(total > 0 ? $"{done} / {total}" : "No quests yet", "s"));
                qcard.AddToClassList("clickable"); qcard.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("campaigns"); });
                row.Add(qcard);
            }
            if (active.Count == 0) Ui.Put(card, Ui.Note("No active quests yet. Start one from Campaigns."));
            questsRow.Add(card);
        }
    
        /// <summary>Soft gold rays from the avatar to every island (mockup: the radiating light lines).</summary>
        class Rays : VisualElement
        {
            public List<Vector2> Ends = new();
            public Rays() { pickingMode = PickingMode.Ignore; AddToClassList("wm-rays"); generateVisualContent += Draw; }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0) return;
                var p = mgc.painter2D; var c = new Vector2(r.width * .5f, r.height * .47f);
                foreach (var e in Ends)
                {
                    var end = new Vector2(r.width * e.x / 100f, r.height * e.y / 100f);
                    p.strokeColor = new Color(1f, .75f, .4f, .10f); p.lineWidth = 7; p.BeginPath(); p.MoveTo(c); p.LineTo(end); p.Stroke();
                    p.strokeColor = new Color(1f, .88f, .6f, .45f); p.lineWidth = 1.4f; p.BeginPath(); p.MoveTo(c); p.LineTo(end); p.Stroke();
                }
            }
        }
}
}
