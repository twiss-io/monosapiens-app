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

        /// <summary>The discovery diamond (mockup discovery.jpg): the person on top, up to three matched ventures/projects
        /// left, right and bottom (you fill the bottom when there are fewer), glowing curved edges with relationship chips,
        /// and a bright star at the centre.</summary>
        void BuildNetwork(VisualElement net, string name)
        {
            var stage = Ui.E("dc-stage dc2");
            var lines = new Diamond(); stage.Add(lines);
            var spots = new[] { new Vector2(50, 20), new Vector2(20, 52), new Vector2(80, 52), new Vector2(50, 84) };
            var shown = matches.Take(3).ToList();

            var star = Ui.E("dc2-star"); Gfx.Bg(star, Gfx.Glow(160, 1.3f)); stage.Add(star);
            stage.Add(Ui.Ic("star", 34, "dc2-staric"));

            var nodes = new List<(Vector2 at, VisualElement el)>();
            nodes.Add((spots[0], Orb(name, "Person · " + (string)featured["role"] ?? "Contact", Gfx.Hex("#ffd18a"), "user", () => Router.Go("people/" + (string)featured["id"]))));
            int[] order = { 1, 2, 3 };
            for (int i = 0; i < shown.Count; i++)
            {
                var m = shown[i];
                nodes.Add((spots[order[i]], Orb(m.name, m.kind == "venture" ? "Venture" : "Project", m.kind == "venture" ? Gfx.Hex("#b07cff") : Gfx.Hex("#5ad1ff"), m.kind == "venture" ? "briefcase" : "clipboard", m.open)));
            }
            if (shown.Count < 3)
            {
                var you = Ui.Col("dc2-orb dc2-you", Ui.Avatar(118), Ui.L("You", "dc2-t"));
                nodes.Add((spots[order[shown.Count]], you));
            }
            foreach (var (at, el) in nodes) lines.Points.Add(at);
            for (int i = 0; i < nodes.Count; i++)
            {
                var (at, el) = nodes[i];
                el.style.left = Length.Percent(at.x); el.style.top = Length.Percent(at.y);
                Bob(el, i * .9f);
                stage.Add(el);
            }
            // relationship chips on the edges from the person to each match
            for (int i = 0; i < shown.Count; i++)
            {
                var a = spots[0]; var b = spots[order[i]];
                var chip = Ui.L(shown[i].sub, "dc2-chip");
                chip.style.left = Length.Percent((a.x + b.x) / 2 + (b.x < 50 ? -6 : b.x > 50 ? 6 : 8)); chip.style.top = Length.Percent((a.y + b.y) / 2 - 3);
                stage.Add(chip);
            }
            if (shown.Count == 0)
                stage.Add(Ui.Btn($"Add notes from meeting {name} →", () => App.Ask($"Here are my notes from meeting {name}: "), "link dc2-empty"));
            Ui.Put(net, stage);
        }

        VisualElement Orb(string title, string sub, Color color, string icon, Action onClick)
        {
            var orb = Ui.Col("dc2-orb");
            var glow = Ui.E("dc2-glow"); Gfx.Bg(glow, Gfx.Glow(200, 1.5f)); glow.style.unityBackgroundImageTintColor = new Color(color.r, color.g, color.b, .7f);
            orb.Add(glow);
            var disc = Ui.Col("dc2-disc", Ui.Ic(icon, 30), Ui.L(title, "dc2-t"), Ui.L(sub, "dc2-s"));
            disc.style.borderTopColor = disc.style.borderBottomColor = disc.style.borderLeftColor = disc.style.borderRightColor = color;
            orb.Add(disc);
            if (onClick != null) { orb.AddToClassList("clickable"); orb.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); onClick(); }); }
            return orb;
        }

        class Diamond : VisualElement
        {
            public List<Vector2> Points = new();
            public Diamond() { pickingMode = PickingMode.Ignore; style.position = Position.Absolute; style.left = 0; style.top = 0; style.right = 0; style.bottom = 0; generateVisualContent += Draw; }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0 || Points.Count < 2) return;
                var p = mgc.painter2D; Vector2 P(Vector2 v) => new Vector2(r.width * v.x / 100f, r.height * v.y / 100f);
                var c = new Vector2(r.width * .5f, r.height * .52f);
                void Glow(Vector2 a, Vector2 b, Vector2 bend)
                {
                    foreach (var (col, w) in new[] { (new Color(.75f, .5f, 1f, .14f), 10f), (new Color(.85f, .65f, 1f, .4f), 4f), (new Color(1f, .9f, .8f, .9f), 1.5f) })
                    { p.strokeColor = col; p.lineWidth = w; p.BeginPath(); p.MoveTo(a); p.QuadraticCurveTo((a + b) / 2 + bend, b); p.Stroke(); }
                }
                var pts = Points.Select(P).ToList();
                // outer ring: top→left→bottom→right→top (whichever exist), bowed outwards
                var ring = new List<Vector2>(); foreach (var idx in new[] { 0, 1, 3, 2 }) if (idx < pts.Count) ring.Add(pts[idx]);
                // map back to spot order
                for (int i = 0; i < ring.Count; i++) { var a = ring[i]; var b = ring[(i + 1) % ring.Count]; var mid = (a + b) / 2; Glow(a, b, (mid - c).normalized * 30f); }
                foreach (var pt in pts) Glow(pt, c, Vector2.zero);
            }
        }

        /// <summary>Gentle ambient bob for a network node (no parallax, just a slow vertical drift).</summary>
        static void Bob(VisualElement el, float phase) =>
            el.schedule.Execute(() => el.style.translate = new Translate(Length.Percent(-50), Length.Percent(el.ClassListContains("dc2-orb") ? -50 + Mathf.Sin(Time.time * .9f + phase) * 2.5f : Mathf.Sin(Time.time * .9f + phase) * 4))).Every(33);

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
