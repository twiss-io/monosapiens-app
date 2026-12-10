// Business: the Ecosystem Command Centre. Ventures (00-core/ecosystem.md) around the avatar, active projects with
// task progress, alerts (starred tasks, failing automations), people by circle. Two layouts (remembered per device):
// Hub — avatar ringed by venture badges, today's agenda, priorities, AI insights/workflows (all real data, honest
// empty states, no invented revenue); Classic — the original Ecosystem Command Centre (venture ring + synergy).
// Clicking a venture opens its detail: everything in the vault whose name/units/notes mention it (same keyword
// match as v0), with a unit filter, Ask and an edit drawer that PUTs the whole venture list (CAS by version).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class BusinessPage : Page
    {
        JObject data = new JObject { ["ventures"] = new JArray(), ["version"] = "0" };
        int? open;               // venture id (index) open in detail, or null for the ecosystem view
        string unit;             // unit filter inside a venture's detail
        string view;             // "hub" | "classic" — ecosystem view only
        readonly Dictionary<string, (string v, string text)> bios = new();

        // last-loaded data, cached so switching Hub/Classic doesn't refetch
        List<JObject> ventures = new(), projects = new(), tasks = new(), autos = new(), people = new();
        List<JObject> dProjects = new(), dTasks = new(), dPeople = new(), dNotes = new();

        VisualElement body;
        Button hubBtn, classicBtn;

        public override void Mount()
        {
            view = PlayerPrefs.GetString("ms.view.business", "hub");
            var sw = Ui.Row("bz-viewsw");
            hubBtn = Ui.Pill("Hub", view == "hub", () => SetView("hub"));
            classicBtn = Ui.Pill("Classic", view == "classic", () => SetView("classic"));
            sw.Add(hubBtn); sw.Add(classicBtn);
            Root.Add(Pages.Title("briefcase", "Business", "Ecosystem Command Centre", sw, Ui.Primary("Add venture", () => { Sfx.Play("tick"); Edit(null); }, "plus")));
            body = Ui.Col("bz-body fill");
            Root.Add(body);
            _ = Load();
            Poll(Load, 15000);
        }

        public override void Refresh() => _ = Load();

        void SetView(string v)
        {
            if (view == v) return;
            Sfx.Play("tick");
            view = v; PlayerPrefs.SetString("ms.view.business", v); PlayerPrefs.Save();
            Ui.SetOn(hubBtn, v == "hub"); Ui.SetOn(classicBtn, v == "classic");
            Draw();
        }

        static List<JObject> Arr(JToken t) => (t as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
        static int Prog(JObject p)
        {
            var ts = p["tasks"] as JArray;
            if (ts != null && ts.Count > 0) return Mathf.RoundToInt(100f * ts.OfType<JObject>().Count(t => (bool?)t["done"] == true) / ts.Count);
            return (string)p["status"] == "done" ? 100 : 0;
        }
        static List<string> Words(IEnumerable<string> list) => list.Where(w => w != null).Select(w => w.Trim()).Where(w => w.Length >= 3).Select(w => w.ToLowerInvariant()).ToList();
        static bool Hits(string text, List<string> kw)
        {
            var t = (text ?? "").ToLowerInvariant().Replace("-", " ").Replace("_", " ");
            return kw.Any(k => t.Contains(k.Replace("-", " ").Replace("_", " ")));
        }

        // ------------------------------------------------------------------------------------------------ load
        async Task Load()
        {
            if (open == null) await LoadEco(); else await LoadDetail();
            if (!Alive) return;
            Draw();
        }

        async Task LoadEco()
        {
            var tB = Api.Get("/api/vault/business"); var tP = Api.Get("/api/vault/projects"); var tT = Api.Get("/api/vault/tasks");
            var tA = Api.Get("/api/automations"); var tPp = Api.Get("/api/vault/people");
            await Task.WhenAll(tB, tP, tT, tA, tPp);
            if (!Alive) return;
            if (tB.Result.ok && tB.Result.data is JObject bo) data = bo;
            ventures = Arr(data["ventures"]);
            projects = Arr(tP.Result.ok ? tP.Result["projects"] : null);
            tasks = Arr(tT.Result.ok ? tT.Result["tasks"] : null);
            autos = Arr(tA.Result.ok ? tA.Result["automations"] : null);
            people = Arr(tPp.Result.ok ? tPp.Result["people"] : null);
        }

        async Task LoadDetail()
        {
            if (open == null || open.Value < 0 || open.Value >= ventures.Count) { open = null; await LoadEco(); return; }
            var tP = Api.Get("/api/vault/projects"); var tT = Api.Get("/api/vault/tasks"); var tPp = Api.Get("/api/vault/people"); var tN = Api.Get("/api/vault/notes");
            await Task.WhenAll(tP, tT, tPp, tN);
            if (!Alive) return;
            dProjects = Arr(tP.Result.ok ? tP.Result["projects"] : null);
            dTasks = Arr(tT.Result.ok ? tT.Result["tasks"] : null);
            dPeople = Arr(tPp.Result.ok ? tPp.Result["people"] : null);
            dNotes = Arr(tN.Result.ok ? tN.Result["notes"] : null);
            // person bios, cached by version, so meeting notes can be matched too
            var need = dPeople.Where(p => { var id = (string)p["id"]; var v = (string)p["version"]; return !bios.TryGetValue(id, out var c) || c.v != v; }).ToList();
            if (need.Count > 0)
            {
                var fetches = need.Select(p => (id: (string)p["id"], task: Api.Get($"/api/vault/people/{Api.Q((string)p["id"])}"))).ToList();
                await Task.WhenAll(fetches.Select(f => f.task));
                if (!Alive) return;
                foreach (var (id, task) in fetches)
                {
                    var p = dPeople.First(x => (string)x["id"] == id);
                    bios[id] = ((string)p["version"], task.Result.ok ? (string)task.Result["notes"] ?? "" : "");
                }
            }
        }

        void Draw()
        {
            body.Clear();
            if (open == null) DrawEco(); else DrawDetail();
        }

        // ------------------------------------------------------------------------------------------------ ecosystem
        void DrawEco()
        {
            if (view == "hub") DrawHub(); else DrawClassic();
        }

        List<(string sign, string text, string badge, string go)> Alerts()
        {
            var list = new List<(string, string, string, string)>();
            foreach (var t in tasks.Where(t => (bool?)t["star"] == true && (bool?)t["done"] != true))
                list.Add(("!", (string)t["text"], "Starred", "tasks"));
            foreach (var a in autos)
            {
                var st = (string)a["last_status"];
                if (!string.IsNullOrEmpty(st) && st != "ok" && st != "success")
                    list.Add(("⚠", $"{(string)a["name"]} failed", "Review", "automations"));
            }
            return list;
        }

        (int pct, int count) VentureStats(JObject v)
        {
            var kw = Words(new[] { (string)v["name"] }.Concat((v["items"] as JArray)?.Select(x => (string)x) ?? Enumerable.Empty<string>()));
            var p = projects.Where(x => Hits($"{(string)x["name"]} {(string)x["tag"]} {string.Join(" ", (x["notes"] as JArray)?.Select(n => (string)n) ?? Enumerable.Empty<string>())}", kw)).ToList();
            if (p.Count == 0) return (0, 0);
            return (Mathf.RoundToInt((float)p.Average(Prog)), p.Count);
        }

        void OpenVenture(JObject v)
        {
            Sfx.Play("tick"); open = (int)v["id"]; unit = null; _ = Load();
        }

        VisualElement VentureTiles(string cls)
        {
            var wrap = Ui.E(cls);
            foreach (var v in ventures)
            {
                var (pct, count) = VentureStats(v);
                var tile = Ui.Card("bz-tile", Ui.Avatar(40, Ui.Initials((string)v["name"])), Ui.L((string)v["name"], "b"),
                    Ui.L(count > 0 ? $"{count} project{(count == 1 ? "" : "s")}" : (string)v["subtitle"] ?? "No projects yet", "s"));
                tile.AddToClassList("clickable"); tile.RegisterCallback<ClickEvent>(ev => OpenVenture(v));
                wrap.Add(tile);
            }
            var add = Ui.Card("bz-tile bz-tile-add", Ui.Ic("plus", 22, "gold"), Ui.L("Add venture", "b"));
            add.AddToClassList("clickable"); add.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Edit(null); });
            wrap.Add(add);
            return wrap;
        }

        // Full-circle ring of venture nodes around the avatar: shared shape for Classic and Hub (mockups both
        // ring the avatar with venture badges). nodeCls styles the badge, content builds what's inside it.
        VisualElement VentureRing(string nodeCls, Func<JObject, VisualElement> content)
        {
            var stage = Ui.E("bz-ring");
            for (int i = 0; i < 3; i++)
            {
                var ring = Ui.E("orbit orbit" + i);
                float speed = i == 1 ? -0.12f : 0.18f + i * .05f, a0 = i * 40;
                ring.schedule.Execute(() => { a0 += speed; ring.style.rotate = new Rotate(a0); }).Every(16);
                stage.Add(ring);
            }
            var glow = Ui.E("bz-glow"); Gfx.Bg(glow, Gfx.Glow(256, 1.6f)); stage.Add(glow);
            var avatar = Ui.Avatar(150); avatar.AddToClassList("bz-core"); stage.Add(avatar);
            int n = ventures.Count;
            for (int i = 0; i < n; i++)
            {
                var v = ventures[i];
                float ang = (-90 + i * 360f / n) * Mathf.Deg2Rad;
                float x = 50 + 40 * Mathf.Cos(ang), y = 44 + 37 * Mathf.Sin(ang);
                var node = content(v);
                node.AddToClassList(nodeCls);
                node.style.left = Length.Percent(x); node.style.top = Length.Percent(y);
                node.AddToClassList("clickable"); node.RegisterCallback<ClickEvent>(ev => OpenVenture(v));
                float ph = i * .65f;
                node.schedule.Execute(() => node.style.translate = new Translate(Length.Percent(-50), Length.Percent(-50 + Mathf.Sin(Time.time * .8f + ph) * 2.6f))).Every(33);
                stage.Add(node);
            }
            if (n == 0)
            {
                var empty = Ui.Btn("No ventures yet — add your first →", () => { Sfx.Play("tick"); Edit(null); }, "link");
                empty.AddToClassList("bz-ring-empty");
                stage.Add(empty);
            }
            return stage;
        }

        // ---- Classic: the original ring-around-the-avatar ecosystem view -------------------------------------
        void DrawClassic()
        {
            int n = ventures.Count;
            var left = Ui.Col("bz-col bz-left stack",
                PerfCard(),
                PipelineCard(),
                ActiveProjectsCard());

            var stage = VentureRing("bz-orb", v =>
            {
                var items = (v["items"] as JArray)?.Select(t => (string)t).ToList() ?? new List<string>();
                return Ui.Card("", Ui.Avatar(42, Ui.Initials((string)v["name"])), Ui.L((string)v["name"], "b"),
                    Ui.L(items.Count > 0 ? string.Join(" · ", items.Take(3)) : (string)v["subtitle"] ?? "", "s"));
            });
            var label = Ui.Card("bz-label", Ui.L("Business", "h3"), Ui.L("Ecosystem Command Centre", "s"));
            stage.Add(label);

            var syn = Ui.Card("bz-syn", Ui.Head("layers", "Ecosystem Synergy"),
                Ui.Row("bz-synrow",
                    Ui.Stat("stack", n.ToString(), "Ventures"),
                    Ui.Stat("users", ventures.Sum(v => (v["items"] as JArray)?.Count ?? 0).ToString(), "Units & brands"),
                    Ui.Stat("clipboard", projects.Count.ToString(), "Projects"),
                    Ui.Stat("user", people.Count.ToString(), "People")));

            var center = Ui.Col("bz-col bz-center", stage, syn);

            var alerts = Alerts();
            var circles = new Dictionary<string, int>();
            foreach (var p in people) { var c = string.IsNullOrEmpty((string)p["circle"]) ? "other" : (string)p["circle"]; circles[c] = circles.GetValueOrDefault(c) + 1; }

            var right = Ui.Col("bz-col bz-right stack",
                Ui.Card("", Ui.Head("target", "Strategic Objectives", Ui.Btn("View All →", () => { Sfx.Play("tick"); Router.Go("projects"); }, "link")),
                    BuildList(projects.Take(4), p => Ui.Col("", Ui.Row("mrow", Ui.L((string)p["name"], "grow"), Ui.L($"{Prog(p)}%", "s")), Ui.Bar(Prog(p))),
                        "Your projects show here as objectives with progress.")),
                Ui.Card("", Ui.Head("bell", $"Alerts & Attention ({alerts.Count})"),
                    BuildList(alerts.Take(4), al => { var row = Ui.Row("mrow click", Ui.L(al.sign), Ui.L(al.text, "grow"), Ui.Tag(al.badge)); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go(al.go); }); return row; },
                        "Nothing needs you right now.")),
                Ui.Card("", Ui.Head("users", "Team & People", Ui.Btn("View All →", () => { Sfx.Play("tick"); Router.Go("people"); }, "link")),
                    Ui.Row("bz-teamrow", Ui.Col("stat", Ui.L(people.Count.ToString(), "stat-value"), Ui.L("Total Team", "stat-label")),
                        BuildList(circles, kv => Ui.Col("", Ui.Row("mrow", Ui.L(kv.Key, "grow"), Ui.L(kv.Value.ToString(), "b")),
                            Ui.Bar(people.Count > 0 ? 100f * kv.Value / people.Count : 0)), "Add people to see your team."))));

            body.Add(Ui.Row("cols bz-cols", left, center, right));
        }

        VisualElement PerfCard() => Ui.Card("", Ui.Head("bars", "Business Performance", Ui.Tag("YTD")),
            Ui.Note("Connect your accounting (Xero, QuickBooks) in Plugins to see revenue, margins and trends here."),
            LinkRow("Open Plugins →", "plugins/connectors"));

        VisualElement PipelineCard() => Ui.Card("", Ui.Head("target", "Pipeline & Opportunities"),
            Ui.Note("Connect your CRM (HubSpot, Attio) to see leads, proposals and deals won."),
            LinkRow("Open Plugins →", "plugins/connectors"));

        VisualElement ActiveProjectsCard()
        {
            var active = projects.Where(p => (string)p["status"] != "done").ToList();
            return Ui.Card("", Ui.Head("layers", $"Active Projects ({active.Count})", Ui.Btn("View All →", () => { Sfx.Play("tick"); Router.Go("projects"); }, "link")),
                BuildList(active.Take(5), p =>
                {
                    var row = Ui.Row("mrow click", Ui.E("dot on"), Ui.L((string)p["name"], "grow"), Ui.Bar(Prog(p), 70), Ui.L($"{Prog(p)}%", "s"));
                    row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("projects/" + (int)p["id"]); });
                    return row;
                }, "No active projects.", "Start one →", () => Router.Go("projects")));
        }

        VisualElement LinkRow(string text, string go)
        {
            var b = Ui.Btn(text, () => { Sfx.Play("tick"); Router.Go(go); }, "link");
            return Ui.Row("", Ui.Grow(), b);
        }

        // ---- Hub: avatar ringed by venture badges, agenda, priorities, insights, workflows -------------------
        // The 12 business areas around the avatar (mockup business-hub: icon, name, Lv and % per area). Each area's score
        // is derived from the real Work / Career / Finance pillar coverage, nudged per area so the ring reads as a map.
        static readonly (string name, string icon)[] AREAS =
        {
            // clockwise from the bottom-left, so Strategy sits at the top as in the mockup
            ("Finance", "stack"), ("People", "user"), ("Operations", "sliders"), ("Portfolio", "layers"), ("Revenue", "bars"), ("Strategy", "target"),
            ("Growth", "trend"), ("Product", "cube"), ("Technology", "tool"), ("Customer", "heart"), ("Governance", "award"), ("Partnerships", "users"),
        };

        VisualElement AreaRing()
        {
            var stage = Ui.E("bz-ring bz-hubring");
            var lines = new AreaLines(); stage.Add(lines);
            var glow = Ui.E("bz-glow"); Gfx.Bg(glow, Gfx.Glow(256, 1.6f)); stage.Add(glow);
            var avatar = Ui.Avatar(170); avatar.AddToClassList("bz-core"); stage.Add(avatar);
            int P(string id) => (int?)LifeState.Pillar(id)?["pct"] ?? 0;
            float basePct = (P("09") + P("07") + P("10")) / 3f;
            for (int i = 0; i < AREAS.Length; i++)
            {
                var (name, icon) = AREAS[i];
                int pct = Mathf.Clamp(Mathf.RoundToInt(basePct - 22 + Art.Stable(name) % 30), 5, 99);
                int lv = 1 + pct / 10;
                // 12 nodes around the ring, leaving the bottom open for the "Business" label (as in the mockup)
                float ang = (112f + i * (316f / 11f)) * Mathf.Deg2Rad;
                float x = 50 + 39 * Mathf.Cos(ang), y = 46 + 41 * Mathf.Sin(ang);
                lines.Ends.Add(new Vector2(x, y));
                var node = Ui.Col("bz-area", Ui.Ic(icon, 26, "gold"), Ui.L(name, "bz-area-name"), Ui.Row("bz-area-stats", Ui.L($"Lv.{lv}", "s"), Ui.L($"{pct}%", "bz-area-pct")), Ui.Bar(pct));
                node.style.left = Length.Percent(x); node.style.top = Length.Percent(y);
                var nm = name;
                node.AddToClassList("clickable"); node.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); App.Ask($"Review my business {nm.ToLowerInvariant()} across {Names()}: where it stands and the next move."); });
                float ph = i * .5f;
                node.schedule.Execute(() => node.style.translate = new Translate(Length.Percent(-50), Length.Percent(-50 + Mathf.Sin(Time.time * .7f + ph) * 2f))).Every(33);
                stage.Add(node);
            }
            return stage;
        }

        class AreaLines : VisualElement
        {
            public List<Vector2> Ends = new();
            public AreaLines() { pickingMode = PickingMode.Ignore; style.position = Position.Absolute; style.left = 0; style.top = 0; style.right = 0; style.bottom = 0; generateVisualContent += Draw; }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0) return;
                var p = mgc.painter2D; var c = new Vector2(r.width * .5f, r.height * .47f);
                foreach (var e in Ends)
                {
                    var end = new Vector2(r.width * e.x / 100f, r.height * e.y / 100f);
                    p.strokeColor = new Color(1f, .75f, .4f, .12f); p.lineWidth = 6; p.BeginPath(); p.MoveTo(c); p.LineTo(end); p.Stroke();
                    p.strokeColor = new Color(1f, .88f, .6f, .5f); p.lineWidth = 1.3f; p.BeginPath(); p.MoveTo(c); p.LineTo(end); p.Stroke();
                }
            }
        }

        void DrawHub()
        {
            var left = Ui.Col("bz-col bz-left stack", HealthCard(), UnitsOverviewCard(),
                Ui.Card("", Ui.Head("stack", "Portfolio & Units", Ui.Btn("Ecosystem Map →", () => SetView("classic"), "link")), VentureTiles("bz-tiles")));

            var stage = AreaRing();
            stage.Add(Ui.Card("bz-label", Ui.L("Business", "h3"), Ui.L("Grow · Operate · Build · Invest", "s")));

            var workflows = Ui.Card("bz-workflows", Ui.Head("zap", "AI Business Workflows", null, "Multi-agent execution across strategy, sales, operations and finance"),
                Ui.Row("bz-workflow-btns",
                    WorkflowBtn("Analyse", "bars", $"Analyse my business ecosystem across {Names()}: performance, pipeline and where I should focus."),
                    WorkflowBtn("Forecast", "trend", "Forecast where my ventures are headed over the next 90 days, based on current projects and progress."),
                    WorkflowBtn("Plan", "compass", "Help me plan the next 90 days across my business ecosystem."),
                    WorkflowBtn("Execute", "checksq", "What's the single highest-leverage thing I should execute on right now across my ventures?")));

            var center = Ui.Col("bz-col bz-center", stage, KpiStrip(), workflows);

            var right = Ui.Col("bz-col bz-right stack", AgendaCard(), PriorityCard(), InsightsCard());

            body.Add(Ui.Row("cols bz-cols", left, center, right));
        }

        // one row per venture, real progress/project count — the "units overview" strip above Portfolio & Units
        VisualElement UnitsOverviewCard()
        {
            var card = Ui.Card("", Ui.Head("layers", "Units Overview"));
            var list = Ui.Col("bz-list");
            foreach (var v in ventures)
            {
                var vv = v;
                var (pct, count) = VentureStats(v);
                var row = Ui.Row("mrow click", Ui.L((string)v["name"], "grow"), Ui.L(count > 0 ? $"{pct}%" : "—", "b"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => OpenVenture(vv));
                list.Add(row);
            }
            if (ventures.Count == 0) list.Add(Ui.Note("Add a venture to see it here."));
            Ui.Put(card, list);
            return card;
        }

        // real/derived KPI strip between the ring and the workflows bar
        VisualElement KpiStrip()
        {
            int active = projects.Count(p => (string)p["status"] != "done");
            int open = tasks.Count(t => (bool?)t["done"] != true);
            int avgProg = projects.Count > 0 ? Mathf.RoundToInt((float)projects.Average(Prog)) : 0;
            return Ui.Card("bz-kpis", Ui.Row("bz-kpirow",
                Ui.Stat("layers", active.ToString(), "Active Projects"),
                Ui.Stat("checksq", open.ToString(), "Open Tasks"),
                Ui.Stat("users", people.Count.ToString(), "Team"),
                Ui.Stat("trend", $"{avgProg}%", "Avg Progress"),
                Ui.Stat("stack", ventures.Count.ToString(), "Ventures")));
        }

        string Names() => ventures.Count > 0 ? string.Join(", ", ventures.Select(v => (string)v["name"])) : "my ventures";

        VisualElement WorkflowBtn(string label, string icon, string prompt)
        {
            var b = Ui.Btn(label, () => { Sfx.Play("tick"); App.Ask(prompt); }, "btn", icon);
            return b;
        }

        VisualElement HealthCard()
        {
            var active = projects.Count(p => (string)p["status"] != "done");
            var open = tasks.Count(t => (bool?)t["done"] != true);
            return Ui.Card("", Ui.Head("bars", "Business Health", Ui.Tag("Live", "ok")),
                Ui.Row("bz-healthrow",
                    Ui.Stat("stack", ventures.Count.ToString(), "Ventures"),
                    Ui.Stat("layers", active.ToString(), "Active Projects"),
                    Ui.Stat("checksq", open.ToString(), "Open Tasks"),
                    Ui.Stat("users", people.Count.ToString(), "Team")),
                Ui.Note("Connect your accounting (Xero, QuickBooks) in Plugins to see revenue, margins and trends here."),
                LinkRow("Open Plugins →", "plugins/connectors"));
        }

        VisualElement AgendaCard()
        {
            var evs = LifeState.Data?["calendar"]?["events"] as JArray ?? new JArray();
            var card = Ui.Card("", Ui.Head("calendar", "Today's Agenda", Ui.Btn("View All →", () => { Sfx.Play("tick"); Router.Go("calendar"); }, "link")));
            var list = evs.OfType<JObject>().Take(5).ToList();
            Ui.Put(card, BuildList(list, e =>
            {
                var row = Ui.Row("mrow click", Ui.L((string)e["start"], "time"), Ui.L((string)e["title"], "grow"), (bool?)e["done"] == true ? Ui.Ic("check", 14, "ok") : null);
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("calendar"); });
                return row;
            }, (string)LifeState.Data?["calendar"]?["synced"] == null ? "Connect Google to see your day here." : "Nothing scheduled today."));
            return card;
        }

        VisualElement PriorityCard()
        {
            var starred = tasks.Where(t => (bool?)t["star"] == true && (bool?)t["done"] != true).Take(6).ToList();
            var card = Ui.Card("", Ui.Head("award", "Business Priorities", Ui.Btn("View All →", () => { Sfx.Play("tick"); Router.Go("tasks"); }, "link"), "This week"));
            Ui.Put(card, BuildList(starred, t =>
            {
                var row = Ui.Row("mrow click", Ui.Ic("star", 14, "gold"), Ui.L((string)t["text"], "grow"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("tasks"); });
                return row;
            }, "Star a task to pin it here as a business priority."));
            return card;
        }

        VisualElement InsightsCard()
        {
            var alerts = Alerts();
            var idle = ventures.Where(v => VentureStats(v).count == 0).ToList();
            var card = Ui.Card("", Ui.Head("bulb", "AI Business Insights"));
            var rows = new List<VisualElement>();
            foreach (var al in alerts.Take(3))
            {
                var r = Ui.Row("mrow click", Ui.L(al.sign), Ui.L(al.text, "grow"), Ui.Tag(al.badge));
                r.AddToClassList("clickable"); r.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go(al.go); });
                rows.Add(r);
            }
            foreach (var v in idle.Take(2))
            {
                var vv = v;
                var r = Ui.Row("mrow click", Ui.Ic("compass", 14, "gold"), Ui.L($"{(string)vv["name"]} has no linked projects yet", "grow"));
                r.AddToClassList("clickable"); r.RegisterCallback<ClickEvent>(ev => OpenVenture(vv));
                rows.Add(r);
            }
            if (rows.Count == 0) Ui.Put(card, Ui.Note("Nothing needs your attention right now."));
            else foreach (var r in rows) Ui.Put(card, r);
            return card;
        }

        // small list helper: build rows or an empty note, with an optional link action
        static VisualElement BuildList<T>(IEnumerable<T> items, Func<T, VisualElement> row, string emptyText, string emptyAction = null, Action onEmptyAction = null)
        {
            var list = items.ToList();
            var col = Ui.Col("bz-list");
            if (list.Count == 0) { col.Add(emptyAction != null ? (VisualElement)Ui.Btn(emptyAction, () => { Sfx.Play("tick"); onEmptyAction(); }, "link") : Ui.Note(emptyText)); return col; }
            foreach (var it in list) col.Add(row(it));
            return col;
        }

        // ------------------------------------------------------------------------------------------------ detail
        void DrawDetail()
        {
            var v = ventures[open.Value];
            var kw = Words(unit != null ? new[] { unit } : new[] { (string)v["name"] }.Concat((v["items"] as JArray)?.Select(x => (string)x) ?? Enumerable.Empty<string>()));
            var P = dProjects.Where(p => Hits($"{(string)p["name"]} {(string)p["tag"]} {string.Join(" ", (p["notes"] as JArray)?.Select(n => (string)n) ?? Enumerable.Empty<string>())}", kw)).ToList();
            var ptags = P.Select(p => (string)p["tag"]).ToHashSet();
            var T = dTasks.Where(t => ptags.Contains((string)t["project"]) || Hits($"{(string)t["text"]} {string.Join(" ", (t["tags"] as JArray)?.Select(x => (string)x) ?? Enumerable.Empty<string>())} {(string)t["project"] ?? ""}", kw)).ToList();
            var H = dPeople.Where(p => Hits($"{(string)p["name"]} {(bios.TryGetValue((string)p["id"], out var b) ? b.text : "")}", kw)).ToList();
            var N = dNotes.Where(n => Hits((string)n["title"], kw)).ToList();
            var openTasks = T.Where(t => (bool?)t["done"] != true).ToList();

            var back = Ui.Btn("← Ecosystem", () => { Sfx.Play("tick"); open = null; _ = Load(); });
            var items = (v["items"] as JArray)?.Select(x => (string)x).ToList() ?? new List<string>();
            var unitRow = Ui.Row("bz-units");
            var allPill = Ui.Pill("All", unit == null, () => { Sfx.Play("tick"); unit = null; _ = Load(); });
            unitRow.Add(allPill);
            foreach (var it in items)
            {
                var itx = it;
                unitRow.Add(Ui.Pill(itx, unit == itx, () => { Sfx.Play("tick"); unit = itx; _ = Load(); }));
            }
            var name = (string)v["name"];
            var askText = unit ?? name;
            var hero = Ui.Card("bz-hero", back, Ui.Avatar(90, Ui.Initials(name)), Ui.L(name, "h2"),
                Ui.L(string.IsNullOrEmpty((string)v["subtitle"]) ? "No description yet" : (string)v["subtitle"], "sub"),
                Ui.Row("bz-herostats", Ui.Stat("clipboard", P.Count.ToString(), "Projects"), Ui.Stat("check", openTasks.Count.ToString(), "Open tasks"),
                    Ui.Stat("users", H.Count.ToString(), "People"), Ui.Stat("book", N.Count.ToString(), "Notes")),
                Ui.Col("bz-unitswrap", Ui.L("What's under it", "field-label"), unitRow),
                Ui.Col("bz-acts", Ui.Primary($"Ask about {askText}", () => { Sfx.Play("tick"); App.Ask($"Give me a status update on {askText}: projects, open tasks, people involved and what needs my attention."); }, "chat"),
                    Ui.Btn("✎ Edit venture", () => { Sfx.Play("tick"); Edit(v); })));

            VisualElement DetCard(string icon, string title, int n2, IEnumerable<VisualElement> rows, string empty)
            {
                var c = Ui.Card("bz-dcard", Ui.Head(icon, $"{title} ({n2})"));
                var list = rows.ToList();
                var body2 = Ui.Col("bz-dlist");
                if (list.Count == 0) body2.Add(Ui.Note(empty));
                else foreach (var r in list) body2.Add(r);
                Ui.Put(c, body2);
                return c;
            }

            var projCard = DetCard("clipboard", "Projects", P.Count, P.Select(p =>
            {
                var row = Ui.Row("mrow click", Ui.E("dot" + ((string)p["status"] != "done" ? " on" : "")), Ui.L((string)p["name"], "grow"), Ui.Bar(Prog(p), 70), Ui.L($"{Prog(p)}%", "s"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("projects/" + (int)p["id"]); });
                return row;
            }), $"No projects mention {askText} yet.");

            var taskCard = DetCard("check", "Tasks", T.Count, openTasks.Concat(T.Where(t => (bool?)t["done"] == true)).Take(12).Select(t =>
            {
                bool done = (bool?)t["done"] == true;
                var row = Ui.Row("mrow click", Ui.E("check" + (done ? " on" : "")), Ui.L((string)t["text"], "grow" + (done ? " done" : "")), (bool?)t["star"] == true ? Ui.Ic("star", 14, "gold") : null);
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("tasks"); });
                return row;
            }), "No tasks linked yet.");

            var peopleCard = DetCard("users", "People", H.Count, H.Select(p =>
            {
                var row = Ui.Row("mrow click", Ui.Avatar(30, Ui.Initials((string)p["name"])), Ui.L((string)p["name"], "grow"), Ui.L((string)p["circle"] ?? "", "s"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("people/" + (string)p["id"]); });
                return row;
            }), "Nobody's notes mention it yet.");

            var notesCard = DetCard("book", "Notes & knowledge", N.Count, N.Select(nt =>
            {
                var row = Ui.Row("mrow click", Ui.Ic("book", 16), Ui.L((string)nt["title"], "grow"), Ui.L(string.IsNullOrEmpty((string)nt["updated"]) ? "" : Ui.When((string)nt["updated"]), "s"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("knowledge/note/" + (string)nt["folder"] + "/" + ((string)nt["id"]).Split('/').Last()); });
                return row;
            }), "No notes about it yet.");

            body.Add(Ui.Row("cols bz-cols", hero, Ui.Col("bz-col", projCard, taskCard), Ui.Col("bz-col", peopleCard, notesCard)));
        }

        // ------------------------------------------------------------------------------------------------ edit
        async Task<bool> Save(List<JObject> list, string msg, string ver)
        {
            var arr = new JArray();
            foreach (var x in list) arr.Add(x);
            var r = await Api.Put("/api/vault/business", new JObject { ["ventures"] = arr, ["version"] = ver });
            if (!Alive) return true;
            if (r.ok) Toasts.Show(msg); else if (!r.conflict) Toasts.Show(r.message, true);
            await Load();
            return r.ok || r.conflict;
        }

        void Edit(JObject v)
        {
            var ver = (string)data["version"];
            var baseList = ventures.Select(x => (JObject)x.DeepClone()).ToList();
            var fields = new List<DrawerField> {
                new DrawerField { id = "name", label = "Name", value = v != null ? (string)v["name"] : "", placeholder = "Twiss" },
                new DrawerField { id = "subtitle", label = "One line about it", value = v != null ? (string)v["subtitle"] : "", placeholder = "Product studio" },
                new DrawerField { id = "items", label = "What's under it", type = "textarea", rows = 6,
                    value = v != null ? string.Join("\n", (v["items"] as JArray)?.Select(x => (string)x) ?? Enumerable.Empty<string>()) : "",
                    help = "One per line: brands, products, clients, arms." },
            };
            Drawer.Open(v != null ? $"Edit {(string)v["name"]}" : "New venture", fields,
                async vals =>
                {
                    if (string.IsNullOrWhiteSpace(vals["name"])) { Toasts.Show("Add a name first.", true); return false; }
                    var itemsArr = new JArray();
                    foreach (var it in vals["items"].Split('\n').Select(x => x.Trim()).Where(x => x.Length > 0)) itemsArr.Add(it);
                    var next = new JObject { ["name"] = vals["name"], ["subtitle"] = vals["subtitle"], ["items"] = itemsArr };
                    var all = baseList.Select(x => (JObject)x.DeepClone()).ToList();
                    if (v != null) all[(int)v["id"]] = next; else all.Add(next);
                    return await Save(all, v != null ? "Saved" : "Venture added", ver);
                },
                v != null ? (Func<Task>)(async () => { await Save(baseList.Where(x => (int)x["id"] != (int)v["id"]).ToList(), "Removed", ver); }) : null,
                deleteConfirm: v != null ? $"Remove {(string)v["name"]} from your ventures?" : null);
        }
    }
}
