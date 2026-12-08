// Discovery: the most recently updated person, and which ventures/projects their meeting notes mention — the same
// keyword match server/hud/pages/business.js uses. Draws the network as glowing Painter2D nodes with labelled
// connectors, an insight line built from the real matches, impact rows and App.Ask next actions.
// Mockup: docs/design-refs/v1/discovery.jpg.
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class DiscoveryPage : Page
    {
        const int TASK_XP = 10;

        class Match { public string name, sub, kind; public Action open; public JObject src; }

        JObject featured;
        string featuredNotes = "";
        List<Match> matches = new();
        List<(JObject person, Match best)> recent = new();
        VisualElement body;

        public override void Mount()
        {
            Root.Add(Pages.Title("compass", "Discovery", "New connections across your ecosystem."));
            body = Ui.Col("dc-body fill");
            Root.Add(body);
            Root.Add(Pages.Loading());
            _ = Load();
        }

        public override void Refresh() => _ = Load();

        static List<string> Words(IEnumerable<string> list) => list.Where(w => w != null).Select(w => w.Trim()).Where(w => w.Length >= 3).Select(w => w.ToLowerInvariant()).ToList();
        static bool Hits(string text, List<string> kw)
        {
            var t = (text ?? "").ToLowerInvariant().Replace("-", " ").Replace("_", " ");
            return kw.Any(k => t.Contains(k.Replace("-", " ").Replace("_", " ")));
        }

        async System.Threading.Tasks.Task Load()
        {
            var peopleR = await Api.Get("/api/vault/people");
            if (!Alive) return;
            var people = (peopleR.ok ? peopleR["people"] as JArray : null)?.OfType<JObject>().OrderByDescending(p => (string)p["updated"] ?? "").ToList() ?? new List<JObject>();
            if (people.Count == 0) { featured = null; Render(); return; }

            var bizR = await Api.Get("/api/vault/business");
            if (!Alive) return;
            var projR = await Api.Get("/api/vault/projects");
            if (!Alive) return;
            var ventures = (bizR.ok ? bizR["ventures"] as JArray : null)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var projects = (projR.ok ? (projR.data as JObject)?["projects"] as JArray : null)?.OfType<JObject>().ToList() ?? new List<JObject>();

            featured = people[0];
            var fdetail = await Api.Get("/api/vault/people/" + Api.Q((string)featured["id"]));
            if (!Alive) return;
            featuredNotes = fdetail.ok ? (string)fdetail["notes"] ?? "" : "";
            matches = MatchesFor(featuredNotes, ventures, projects);

            recent = new List<(JObject, Match)>();
            foreach (var p in people.Skip(1).Take(4))
            {
                var r = await Api.Get("/api/vault/people/" + Api.Q((string)p["id"]));
                if (!Alive) return;
                var notes = r.ok ? (string)r["notes"] ?? "" : "";
                var m = MatchesFor(notes, ventures, projects).FirstOrDefault();
                if (m != null) recent.Add((p, m));
            }
            Render();
        }

        static List<Match> MatchesFor(string notes, List<JObject> ventures, List<JObject> projects)
        {
            var list = new List<Match>();
            foreach (var v in ventures)
            {
                var items = (v["items"] as JArray)?.Select(x => (string)x) ?? Enumerable.Empty<string>();
                var kw = Words(new[] { (string)v["name"] }.Concat(items));
                if (kw.Count > 0 && Hits(notes, kw))
                    list.Add(new Match { name = (string)v["name"], sub = string.IsNullOrEmpty((string)v["subtitle"]) ? "Venture" : (string)v["subtitle"], kind = "venture", open = () => Router.Go("business"), src = v });
            }
            foreach (var p in projects)
            {
                var kw = Words(new[] { (string)p["name"] });
                if (kw.Count > 0 && Hits(notes, kw))
                    list.Add(new Match { name = (string)p["name"], sub = (string)p["status"] == "doing" ? "Active project" : (string)p["status"] == "done" ? "Completed project" : "Planned project", kind = "project", open = () => Router.Go("campaigns"), src = p });
            }
            return list;
        }

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);
            body.Clear();

            if (featured == null)
            {
                body.Add(Ui.Empty("No connections yet", "Tell Monosapiens about someone you met and they'll show up here.", "compass", "Log a new contact", () => App.Ask("I just met ")));
                return;
            }

            string name = (string)featured["name"];
            body.Add(Ui.Col("dc-head", Ui.L("✦ New connection discovered", "h1"), Ui.L($"Monosapiens matched {name}'s notes against your ecosystem.", "sub")));

            var cols = Ui.Row("cols dc-cols fill");
            var net = Ui.Card("dc-net fill");
            BuildNetwork(net, name);
            cols.Add(net);

            var right = Ui.Col("dc-right stack");
            right.Add(InsightCard(name));
            right.Add(ImpactCard());
            right.Add(ActionsCard(name));
            cols.Add(right);
            body.Add(cols);

            body.Add(RecentCard());
        }

        void BuildNetwork(VisualElement net, string name)
        {
            var stage = Ui.E("dc-stage");
            var shown = matches.Take(4).ToList();
            var lines = new NetLines { count = shown.Count };
            stage.Add(lines);

            var person = NodeCircle("dc-node-person", name, "You ↔ " + name, Gfx.Hex("#ffd18a"), () => Router.Go("people/" + (string)featured["id"]));
            Bob(person, 0);
            stage.Add(person);

            for (int i = 0; i < shown.Count; i++)
            {
                var m = shown[i];
                float fx = shown.Count == 1 ? 0.5f : (i + 0.5f) / shown.Count;
                var color = m.kind == "venture" ? Gfx.Hex("#c9b3ff") : Gfx.Hex("#7bdff2");
                var node = NodeCircle("dc-node-item", m.name, m.sub, color, m.open);
                node.style.left = Length.Percent(fx * 100);
                Bob(node, (i + 1) * 0.9f);
                stage.Add(node);

                // a small chip on the connecting line naming the relationship, like the mockup's edge labels
                var edgeX = (50 + fx * 100) / 2f;
                var chip = Ui.Tag(m.sub); chip.AddToClassList("dc-edgechip");
                chip.style.left = Length.Percent(edgeX); chip.style.top = Length.Percent(50);
                stage.Add(chip);
            }
            if (shown.Count == 0)
            {
                var empty = Ui.Empty("No ecosystem links found", $"{name}'s notes don't mention a venture or project yet.", "compass", "Add notes from a meeting", () => App.Ask($"Here are my notes from meeting {name}: "));
                empty.style.position = Position.Absolute; empty.style.left = Length.Percent(20); empty.style.right = Length.Percent(20); empty.style.top = Length.Percent(60);
                stage.Add(empty);
            }
            Ui.Put(net, stage);
        }

        /// <summary>Gentle ambient bob for a network node (no parallax, just a slow vertical drift).</summary>
        static void Bob(VisualElement el, float phase) =>
            el.schedule.Execute(() => el.style.translate = new Translate(Length.Percent(-50), Mathf.Sin(Time.time * .9f + phase) * 4)).Every(33);

        VisualElement NodeCircle(string cls, string title, string sub, Color color, Action onClick)
        {
            var holder = Ui.Col(cls + " dc-node");
            var iconWrap = Ui.E("dc-iconwrap");
            var glow = Ui.E("dc-glow"); Gfx.Bg(glow, Gfx.Glow(150, 1.8f));
            glow.style.unityBackgroundImageTintColor = new Color(color.r, color.g, color.b, 0.55f);
            iconWrap.Add(glow);
            iconWrap.Add(new Circle(color));
            holder.Add(iconWrap);
            holder.Add(Ui.L(title, "b dc-node-t"));
            holder.Add(Ui.L(sub, "s dc-node-s"));
            if (onClick != null) holder.AddToClassList("clickable"); if (onClick != null) holder.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); onClick(); });
            return holder;
        }

        VisualElement InsightCard(string name)
        {
            var card = Ui.Card("dc-insight", Ui.Head("compass", "Connection Insight"));
            string text;
            if (matches.Count == 0) text = $"{name}'s notes don't connect to a venture or project yet — log more detail from your next meeting.";
            else
            {
                var names = matches.Take(4).Select(m => m.name);
                text = $"{name} connects to {string.Join(", ", names)} in your ecosystem" + (matches.Any(m => m.kind == "venture") && matches.Any(m => m.kind == "project") ? ", spanning both a venture and active work." : ".");
            }
            Ui.Put(card, Ui.L(text, "note"));
            return card;
        }

        VisualElement ImpactCard()
        {
            int ventureCount = matches.Count(m => m.kind == "venture"), projectCount = matches.Count(m => m.kind == "project");
            int potentialXp = matches.Where(m => m.kind == "project" && m.src != null)
                .Sum(m => (m.src["tasks"] as JArray)?.Count(t => (bool?)t["done"] != true) ?? 0) * TASK_XP;
            string lastMet = (string)featured["last_met"];
            var card = Ui.Card("dc-impact", Ui.Head("star", "Impact"));
            Ui.Put(card,
                Ui.Row("mrow", Ui.Ic("stack", 16, "gold"), Ui.L("Ventures", "grow"), Ui.L(ventureCount.ToString(), "b")),
                Ui.Row("mrow", Ui.Ic("clipboard", 16, "gold"), Ui.L("Projects", "grow"), Ui.L(projectCount.ToString(), "b")),
                Ui.Row("mrow", Ui.Ic("zap", 16, "gold"), Ui.L("Potential XP", "grow"), Ui.L($"+{potentialXp} XP", "xp-gain")),
                Ui.Row("mrow", Ui.Ic("calendar", 16, "gold"), Ui.L("Last met", "grow"), Ui.L(string.IsNullOrEmpty(lastMet) ? "Unknown" : Ui.When(lastMet), "b")));
            return card;
        }

        VisualElement ActionsCard(string name)
        {
            var card = Ui.Card("dc-actions fill", Ui.Head("zap", "Recommended Next Actions"));
            void Row(string text, string prompt)
            {
                var r = Ui.Row("mrow click", Ui.L(text, "grow"), Ui.Ic("arrow", 14, "gold"));
                r.AddToClassList("clickable"); r.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); App.Ask(prompt); });
                Ui.Put(card, r);
            }
            var matchNames = string.Join(", ", matches.Select(m => m.name));
            Row($"Summarise what I know about {name}", $"Summarise what I know about {name} and how they connect to {(matchNames == "" ? "my ecosystem" : matchNames)}.");
            Row($"Schedule a follow-up with {name}", $"Schedule a follow-up with {name}.");
            Row($"Log notes from my last meeting with {name}", $"Log notes from my last meeting with {name}: ");
            return card;
        }

        VisualElement RecentCard()
        {
            int entities = 1 + matches.Count;
            int opportunities = matches.Count(m => m.kind == "project" && m.src != null && ((m.src["tasks"] as JArray)?.Any(t => (bool?)t["done"] != true) ?? false));
            var card = Ui.Card("dc-recent");
            Ui.Put(card, Ui.Row("dc-detailsrow",
                Ui.Ic("compass", 18, "gold"), Ui.L("Discovery Details", "b"), Ui.Grow(),
                Ui.Stat(null, entities.ToString(), "Entities Connected"),
                Ui.Stat(null, recent.Count.ToString(), "New Relationships"),
                Ui.Stat(null, opportunities.ToString(), "Opportunities Identified"),
                Ui.Primary("Explore Full Graph →", () => { Sfx.Play("tick"); Router.Go("people"); })));
            Ui.Put(card, Ui.Head("clock", "Recent Discoveries"));
            var row = Ui.Row("dc-recent-row"); Ui.Put(card, row);
            foreach (var (p, m) in recent)
            {
                var id = (string)p["id"];
                var chip = Ui.Row("mrow click dc-recent-chip", Ui.Ic("compass", 14, "gold"), Ui.L($"{(string)p["name"]} ↔ {m.name}", "grow"));
                chip.AddToClassList("clickable"); chip.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("people/" + id); });
                row.Add(chip);
            }
            if (recent.Count == 0) row.Add(Ui.Note("No other ecosystem links yet."));
            return card;
        }

        class NetLines : VisualElement
        {
            public int count;
            public NetLines() { pickingMode = PickingMode.Ignore; AddToClassList("dc-lines"); generateVisualContent += Draw; }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0 || count == 0) return;
                var p = mgc.painter2D;
                p.strokeColor = new Color(1f, .82f, .67f, .45f); p.lineWidth = 2;
                var top = new Vector2(r.width / 2, r.height * 0.22f);
                for (int i = 0; i < count; i++)
                {
                    float fx = count == 1 ? 0.5f : (i + 0.5f) / count;
                    var bot = new Vector2(r.width * fx, r.height * 0.78f);
                    p.BeginPath(); p.MoveTo(top); p.LineTo(bot); p.Stroke();
                }
            }
        }

        class Circle : VisualElement
        {
            readonly Color color;
            public Circle(Color c) { color = c; pickingMode = PickingMode.Ignore; generateVisualContent += Draw; AddToClassList("dc-circle"); }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0) return;
                var p = mgc.painter2D;
                p.fillColor = new Color(color.r, color.g, color.b, .28f);
                p.BeginPath(); Svg.Ellipse(p, r.center, r.width / 2 - 2, r.height / 2 - 2); p.Fill();
                p.strokeColor = color; p.lineWidth = 2.4f;
                p.BeginPath(); Svg.Ellipse(p, r.center, r.width / 2 - 2, r.height / 2 - 2); p.Stroke();
            }
        }
    }
}
