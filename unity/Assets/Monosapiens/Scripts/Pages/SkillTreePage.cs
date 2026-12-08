// Skill Tree: route skills/<folder> (default the strongest pillar). Root hexagon = the pillar; branch hexagons =
// its onboarding questions — unlocked when answered, locked when not, joined by glowing connector lines (Painter2D).
// Clicking a locked branch asks Monosapiens to fill it in for real (App.Ask); the right panel shows the selected
// node with the same "Unlock now" action. Mockup: docs/design-refs/v1/skill-tree.jpg.
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class SkillTreePage : Page
    {
        static readonly string[] PICON = { "compass", "eye", "heart", "clock", "users", "bookopen", "briefcase", "award", "trend", "stack", "leaf", "tree" };

        VisualElement chipsHost, stageHost, rightHost;
        JObject pillarData;
        string folder;
        int selected = -1; // index into onboarding[], -1 = the root pillar node

        public override void Mount()
        {
            Root.Add(Pages.Title("tree", "Skill Tree", "Unlock skills in each pillar."));
            chipsHost = Ui.Row("sk-chips");
            Root.Add(chipsHost);
            var cols = Ui.Row("cols sk-cols");
            stageHost = Ui.Col("sk-stage-host fill");
            rightHost = Ui.Col("sk-right stack");
            cols.Add(stageHost); cols.Add(rightHost);
            Root.Add(cols);
            Root.Add(Pages.Loading());
            _ = Load();
        }

        public override void Refresh() => _ = Load();

        static string StrongestFolder()
        {
            var p = LifeState.Pillars.OfType<JObject>().OrderByDescending(x => (int?)x["level"] ?? 0).ThenByDescending(x => (int?)x["pct"] ?? 0).FirstOrDefault();
            return (string)p?["folder"];
        }

        async System.Threading.Tasks.Task Load()
        {
            var f = Param(0);
            if (string.IsNullOrEmpty(f)) f = StrongestFolder();
            if (string.IsNullOrEmpty(f)) { Render(); return; }
            var r = await Api.Get("/api/vault/pillars/" + Api.Q(f));
            if (!Alive) return;
            folder = f;
            pillarData = r.ok ? r.data as JObject : null;
            selected = -1;
            Render();
        }

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);

            chipsHost.Clear();
            var pillars = LifeState.Pillars.OfType<JObject>().ToList();
            for (int i = 0; i < pillars.Count; i++)
            {
                var p = pillars[i]; var pf = (string)p["folder"];
                var chip = Ui.Pill(((string)p["title"] ?? pf).Split(' ')[0], pf == folder, () => Router.Go("skills/" + pf), PICON[i % PICON.Length]);
                chipsHost.Add(chip);
            }

            stageHost.Clear(); rightHost.Clear();
            if (pillarData == null)
            {
                stageHost.Add(Ui.Empty("No pillar data yet", "Pick a pillar above once your vault has loaded.", "tree"));
                return;
            }

            var onboarding = (pillarData["onboarding"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            int answered = onboarding.Count(q => !string.IsNullOrWhiteSpace((string)q["a"]));
            int total = onboarding.Count;
            string title = (string)pillarData["title"] ?? folder;
            int level = (int?)pillarData["level"] ?? 1;

            var stage = Ui.Col("sk-stage");
            var lines = new TreeLines { xs = total > 0 ? Enumerable.Range(0, total).Select(i => (i + 0.5f) / total).ToList() : new List<float>() };
            stage.Add(lines);

            var glow = Ui.E("sk-root-glow"); Gfx.Bg(glow, Gfx.Glow(260, 1.6f));
            stage.Add(glow);

            var root = RootHex(title, level, selected == -1, () => { Sfx.Play("tick"); selected = -1; Render(); });
            stage.Add(Ui.Row("sk-root-row", root));

            var branches = Ui.Row("sk-branches");
            for (int i = 0; i < onboarding.Count; i++)
            {
                var q = onboarding[i];
                bool unlocked = !string.IsNullOrWhiteSpace((string)q["a"]);
                int idx = i;
                var node = BranchHex(Trim((string)q["q"], 22), unlocked, selected == idx);
                node.AddToClassList("clickable"); node.RegisterCallback<ClickEvent>(ev =>
                {
                    Sfx.Play("tick"); selected = idx;
                    if (!unlocked) App.Ask($"For my {title} pillar: {(string)q["q"]}");
                    Render();
                });
                branches.Add(node);
            }
            if (onboarding.Count == 0) branches.Add(Ui.Note("This pillar has no onboarding questions yet."));
            stage.Add(branches);
            stageHost.Add(stage);

            var info = Ui.Card("sk-info", Ui.Head("tree", title, null, $"Lv.{level} → Lv.{level + 1}"));
            if (selected == -1)
            {
                Ui.Put(info, Ui.L((string)pillarData["why"] is string why && why != "" ? why : "Build this pillar by answering its questions below.", "sub"),
                    Ui.Row("", Ui.L($"{answered} / {total} unlocked", "s"), Ui.Grow()), Ui.Bar(total > 0 ? answered * 100 / total : 0));
                if (answered < total)
                    Ui.Put(info, Ui.Primary("Unlock the next skill", () =>
                    {
                        var next = onboarding.FirstOrDefault(q => string.IsNullOrWhiteSpace((string)q["a"]));
                        if (next != null) App.Ask($"For my {title} pillar: {(string)next["q"]}");
                    }));
            }
            else
            {
                var q = onboarding[selected];
                bool unlocked = !string.IsNullOrWhiteSpace((string)q["a"]);
                Ui.Put(info, Ui.L((string)q["q"], "sub"), unlocked ? Ui.L((string)q["a"], "b") : Ui.Note("Not answered yet."), Ui.Tag(unlocked ? "Unlocked" : "Locked", unlocked ? "ok" : null));
                if (!unlocked) Ui.Put(info, Ui.Primary("Unlock now", () => App.Ask($"For my {title} pillar: {(string)q["q"]}")));
            }
            rightHost.Add(info);
        }

        static VisualElement RootHex(string title, int level, bool selected, Action onClick)
        {
            var hex = Ui.E("sk-hex sk-hex-root" + (selected ? " sel" : ""), Ui.Ic("award", 36, "gold"));
            var node = Ui.Col("sk-node sk-root" + (selected ? " sel" : ""), hex, Ui.L(title.Split(' ')[0], "b"), Ui.L($"Lv.{level}", "s"));
            node.AddToClassList("clickable"); node.RegisterCallback<ClickEvent>(ev => onClick());
            return node;
        }

        static VisualElement BranchHex(string label, bool unlocked, bool selected)
        {
            var hex = Ui.E("sk-hex sk-hex-branch" + (unlocked ? " unlocked" : " locked") + (selected ? " sel" : ""), Ui.Ic(unlocked ? "star" : "cloud", 18, "gold"));
            var node = Ui.Col("sk-node" + (selected ? " sel" : ""), hex, Ui.L(label, "sk-node-t"), Ui.Tag(unlocked ? "Unlocked" : "Locked", unlocked ? "ok" : null));
            return node;
        }

        static string Trim(string s, int n) => string.IsNullOrEmpty(s) || s.Length <= n ? s ?? "" : s.Substring(0, n - 1) + "…";

        class TreeLines : VisualElement
        {
            public List<float> xs = new();
            public TreeLines() { pickingMode = PickingMode.Ignore; AddToClassList("sk-lines"); generateVisualContent += Draw; }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0 || r.height <= 0) return;
                var p = mgc.painter2D;
                var root = new Vector2(r.width / 2, r.height * 0.16f);
                void Line(Color glow, Color core, float wGlow, float wCore)
                {
                    foreach (var fx in xs)
                    {
                        var leaf = new Vector2(r.width * fx, r.height * 0.82f);
                        var mid = r.height * 0.5f;
                        p.lineWidth = wGlow; p.strokeColor = glow;
                        p.BeginPath(); p.MoveTo(root); p.LineTo(new Vector2(root.x, mid)); p.LineTo(new Vector2(leaf.x, mid)); p.LineTo(leaf); p.Stroke();
                        p.lineWidth = wCore; p.strokeColor = core;
                        p.BeginPath(); p.MoveTo(root); p.LineTo(new Vector2(root.x, mid)); p.LineTo(new Vector2(leaf.x, mid)); p.LineTo(leaf); p.Stroke();
                    }
                }
                p.lineCap = LineCap.Round; p.lineJoin = LineJoin.Round;
                Line(new Color(1f, .82f, .54f, .18f), new Color(1f, .9f, .68f, .8f), 7, 2);
            }
        }
    }
}
