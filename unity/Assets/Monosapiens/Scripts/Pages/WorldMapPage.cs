// World Map: the 12 pillars as floating islands around the avatar, drawn with Painter2D shapes + a tinted glow,
// coloured per pillar, gently bobbing. Islands below 25% completeness are fogged. Right column: world-at-a-glance,
// the full pillar progress list and the top active quests. Mockup: docs/design-refs/v1/home-world-map.jpg.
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
        static readonly string[] PCOLOR = { "#c9b3ff", "#7bdff2", "#ff6a8a", "#6a8cff", "#ff9ec7", "#43c6ac", "#ffb347", "#d07cff", "#4ade80", "#ffd27a", "#8fe0b0", "#b9a9b4" };

        VisualElement stage, right;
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
            if (pillars.Count == 0) { stage.Add(Ui.Empty("The world hasn't loaded yet", "Give Monosapiens a moment and your pillars will appear.", "compass")); return; }

            var glow = Ui.E("wm-core-glow"); Gfx.Bg(glow, Gfx.Glow(260, 1.6f)); stage.Add(glow);
            var avatar = Ui.Avatar(190); avatar.AddToClassList("wm-avatar");
            avatar.AddToClassList("clickable"); avatar.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("profile"); });
            stage.Add(avatar);
            stage.Add(Ui.Col("wm-core-label", Ui.L("Your World", "b"), Ui.L($"Lv.{LifeState.Level}", "s")));

            int n = pillars.Count;
            for (int i = 0; i < n; i++)
            {
                var p = pillars[i];
                float ang = (-90 + i * 360f / n) * Mathf.Deg2Rad;
                float x = 50 + 39 * Mathf.Cos(ang), y = 46 + 38 * Mathf.Sin(ang);
                int pct = (int?)p["pct"] ?? 0, lv = (int?)p["level"] ?? 1;
                string title = (string)p["title"] ?? "", folder = (string)p["folder"];
                var color = Gfx.Hex(PCOLOR[i % PCOLOR.Length]);
                bool fogged = pct < 25;

                var holder = Ui.E("wm-island" + (fogged ? " fogged" : ""));
                holder.style.left = Length.Percent(x); holder.style.top = Length.Percent(y);
                var iglow = Ui.E("wm-iglow"); Gfx.Bg(iglow, Gfx.Glow(140, 1.8f));
                iglow.style.unityBackgroundImageTintColor = new Color(color.r, color.g, color.b, fogged ? 0.22f : 0.55f);
                holder.Add(iglow);
                holder.Add(new Island(color, fogged));
                var label = Ui.Col("wm-label",
                    Ui.Row("", Ui.Ic(PICON[i % PICON.Length], 15, "gold"), Ui.L(title.Split(' ')[0], "wm-name")),
                    Ui.L(fogged ? "Fogged" : $"Lv.{lv} · {pct}%", "s"));
                holder.Add(label);
                if (fogged) holder.Add(Ui.Ic("cloud", 18, "wm-fog-ic"));
                var fdr = folder;
                holder.AddToClassList("clickable"); holder.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("lifeos/" + fdr); });
                float ph = i * .6f;
                holder.schedule.Execute(() => holder.style.translate = new Translate(Length.Percent(-50), Length.Percent(-50 + Mathf.Sin(Time.time * .8f + ph) * 3))).Every(33);
                stage.Add(holder);
            }

            float avgPct = pillars.Count > 0 ? (float)pillars.Average(p => (int?)p["pct"] ?? 0) : 0;
            var glance = Ui.Card("wm-glance", Ui.Head("stack", "Your World at a Glance"));
            Ui.Put(glance, Ui.L($"{avgPct:0}%", "wm-pct"), Ui.L("Discovered", "s"), Ui.Bar(avgPct),
                Ui.Row("wm-stats", Ui.Stat(null, "12", "Pillars"), Ui.Stat(null, pillars.Sum(p => (int?)p["notes"] ?? 0).ToString(), "Notes"), Ui.Stat(null, peopleCount.ToString(), "Connections")));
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

            var quests = Ui.Card("wm-quests", Ui.Head("target", "Active Quests", Ui.Btn("View All →", () => Router.Go("quests"), "link")));
            foreach (var p in projects.Where(x => (string)x["status"] != "done").Take(3))
            {
                var tks = p["tasks"] as JArray ?? new JArray();
                int total = tks.Count, done = tks.Count(t => (bool?)t["done"] == true);
                int pct2 = total > 0 ? done * 100 / total : 0;
                var row = Ui.Row("mrow click", Ui.L((string)p["name"], "grow"), Ui.Bar(pct2, 70));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("campaigns"); });
                Ui.Put(quests, row);
            }
            if (projects.Count(x => (string)x["status"] != "done") == 0) Ui.Put(quests, Ui.Note("No active quests yet."));
            right.Add(quests);
        }

        class Island : VisualElement
        {
            readonly Color color; readonly bool fogged;
            public Island(Color c, bool fogged) { color = c; this.fogged = fogged; pickingMode = PickingMode.Ignore; AddToClassList("wm-island-shape"); generateVisualContent += Draw; }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0) return;
                var p = mgc.painter2D;
                var c = r.center; float rx = r.width / 2 - 2, ry = r.height * 0.3f;
                p.fillColor = new Color(color.r, color.g, color.b, fogged ? 0.12f : 0.32f);
                p.BeginPath(); Svg.Ellipse(p, c, rx, ry); p.Fill();
                p.strokeColor = new Color(color.r, color.g, color.b, fogged ? 0.35f : 0.9f); p.lineWidth = 2;
                p.BeginPath(); Svg.Ellipse(p, c, rx, ry); p.Stroke();
            }
        }
    }
}
