// Projects: 00-core/projects.md + tasks tagged +Project. Overview (portfolio strip, My Projects, project graph,
// detail panel) and Board (drag & drop between To do / Doing / Done). Two overview layouts (remembered per device):
// Hub — avatar ringed by project orbs, Project Command quick actions, Project Insights, selected detail with honest
// Milestones/Dependencies/Risks empty states; Classic — the original portfolio view. projects/<id> selects a
// project; projects/board opens the board.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class ProjectsPage : Page
    {
        static readonly (string key, string label)[] COLS = { ("todo", "To do"), ("doing", "Doing"), ("done", "Done") };
        static readonly Dictionary<string, string> STAGE = new() { ["todo"] = "Planning", ["doing"] = "In progress", ["done"] = "Done" };

        JObject data = new JObject { ["projects"] = new JArray(), ["version"] = "0" };
        List<JObject> projects = new();
        int? sel;
        string tab;    // "overview" | "board"
        string view;   // "hub" | "classic" — overview only
        string filter = "all", q = "";

        VisualElement body;
        Button hubBtn, classicBtn;
        TextField search;

        // drag state (board)
        VisualElement draggingCard; JObject draggingProject; Vector2 dragStart; bool didDrag;
        Dictionary<string, VisualElement> boardCols;

        public override void Mount()
        {
            var p0 = Param(0);
            sel = int.TryParse(p0, out var pid) ? pid : (int?)null;
            tab = p0 == "board" ? "board" : "overview";
            view = PlayerPrefs.GetString("ms.view.projects", "hub");

            var tabsRow = Pages.Tabs(new (string, string)[] { ("overview", "Overview"), ("board", "Board") }, tab, k => { tab = k; Draw(); }, out _);
            var sw = Ui.Row("pj-viewsw");
            hubBtn = Ui.Pill("Hub", view == "hub", () => SetView("hub"));
            classicBtn = Ui.Pill("Classic", view == "classic", () => SetView("classic"));
            sw.Add(hubBtn); sw.Add(classicBtn);
            search = Ui.Field("", "Search projects…", false, "pj-search");
            search.RegisterValueChangedCallback(e => { q = e.newValue.Trim().ToLowerInvariant(); Draw(); });
            var add = Ui.Btn("New Project", () => { Sfx.Play("tick"); Edit(null); }, "btn gold", "plus");

            Root.Add(Pages.Title("folder", "Projects", "Plan · Execute · Deliver · Scale", tabsRow, sw, search, add));
            body = Ui.Col("pj-body fill");
            Root.Add(body);
            _ = Load();
            Poll(() => Load(), 10000);
        }

        public override void Refresh() => _ = Load();

        void SetView(string v)
        {
            if (view == v) return;
            Sfx.Play("tick");
            view = v; PlayerPrefs.SetString("ms.view.projects", v); PlayerPrefs.Save();
            Ui.SetOn(hubBtn, v == "hub"); Ui.SetOn(classicBtn, v == "classic");
            Draw();
        }

        static int Prog(JObject p)
        {
            var ts = p["tasks"] as JArray;
            if (ts != null && ts.Count > 0) return Mathf.RoundToInt(100f * ts.OfType<JObject>().Count(t => (bool?)t["done"] == true) / ts.Count);
            return (string)p["status"] == "done" ? 100 : 0;
        }

        async Task Load()
        {
            var r = await Api.Get("/api/vault/projects");
            if (!Alive) return;
            if (r.ok && r.data is JObject o) data = o;
            projects = (data["projects"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            if (sel != null && (sel < 0 || sel >= projects.Count)) sel = null;
            if (sel == null && projects.Count > 0) sel = 0;
            Draw();
        }

        List<JObject> Filtered() => projects.Where(p => q == "" || ($"{(string)p["name"]} {string.Join(" ", (p["notes"] as JArray)?.Select(n => (string)n) ?? Enumerable.Empty<string>())}").ToLowerInvariant().Contains(q)).ToList();

        void Draw()
        {
            body.Clear();
            Ui.SetOn(hubBtn, view == "hub"); Ui.SetOn(classicBtn, view == "classic");
            if (projects.Count == 0)
            {
                body.Add(Ui.Empty("No projects yet", "Start one here, or tell Monosapiens what you're working on.", "clipboard", "New Project", () => { Sfx.Play("tick"); Edit(null); }));
                var ask = Ui.Btn("Tell Monosapiens about it →", () => { Sfx.Play("tick"); App.Ask("I'm starting a project: "); }, "link");
                body.Add(ask);
                return;
            }
            var P = Filtered();
            if (tab == "board") { Board(P); return; }
            if (view == "hub") Hub(P); else Classic(P);
        }

        JObject Current => sel != null && sel.Value >= 0 && sel.Value < projects.Count ? projects[sel.Value] : null;

        // ------------------------------------------------------------------------------------------- shared bits
        VisualElement ProjectListCard(List<JObject> P, bool withFilters)
        {
            var head = Ui.Head("folder", $"My Projects ({projects.Count})", withFilters ? null : Ui.Btn("View All →", () => GoFilter("all"), "link"));
            var card = Ui.Card("pj-list", head);
            if (withFilters)
            {
                var filters = Ui.Row("pj-filters");
                foreach (var (k, l) in new (string, string)[] { ("all", "All"), ("todo", "Planning"), ("doing", "Doing"), ("done", "Done") })
                    filters.Add(Ui.Pill(l, k == filter, () => { Sfx.Play("tick"); filter = k; Draw(); }));
                Ui.Put(card, filters);
            }
            var list = withFilters ? P.Where(x => filter == "all" || (string)x["status"] == filter).ToList() : P;
            var items = Ui.Scroll("pj-items");
            foreach (var p in list)
            {
                var pp = p;
                var row = Ui.Col("pj-item" + (((int)pp["id"]) == sel ? " on" : ""));
                var tag = (string)pp["tag"];
                var shortTag = string.IsNullOrEmpty(tag) ? null : tag.Split('-', ' ')[0];
                var tagEl = shortTag != null ? Ui.L(shortTag, "pj-itag") : null;
                if (tagEl != null) tagEl.tooltip = tag;
                row.Add(Ui.Row("pj-itop", Ui.Ic((string)pp["status"] == "doing" ? "star" : "folder", 16, "gold"),
                    Ui.Col("pj-iname", Ui.L((string)pp["name"], "b"), Ui.L(STAGE.GetValueOrDefault((string)pp["status"], "Planning"), "s")),
                    tagEl, Ui.L($"{Prog(pp)}%", "pj-pct")));
                row.Add(Ui.Bar(Prog(pp)));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); sel = (int)pp["id"]; Draw(); });
                items.Add(row);
            }
            if (list.Count == 0) items.Add(Ui.Note("Nothing here."));
            Ui.Put(card, items);
            return card;
        }

        VisualElement InsightsRow()
        {
            int onTrack = projects.Count(p => (string)p["status"] == "doing" && Prog(p) >= 30);
            int atRisk = projects.Count(p => (string)p["status"] == "doing" && Prog(p) < 30);
            int planning = projects.Count(p => (string)p["status"] == "todo");
            int done = projects.Count(p => (string)p["status"] == "done");
            VisualElement Tile(string icon, int n, string label, string go) { var t = Ui.Card("pj-ins clickable", Ui.Stat(icon, n.ToString(), label)); t.RegisterCallback<ClickEvent>(ev => GoFilter(go)); return t; }
            return Ui.Card("", Ui.Head("trend", "Project Insights", null, "This week"), Ui.Row("pj-insrow", Tile("checksq", onTrack, "On Track", "doing"), Tile("bell", atRisk, "At Risk", "doing"), Tile("layers", planning, "Planning", "todo"), Tile("check", done, "Completed", "done")));
        }

        // switches to Classic (where the status filter is visible) and applies it — used by Hub's insight tiles
        void GoFilter(string key)
        {
            Sfx.Play("tick");
            filter = key; view = "classic";
            PlayerPrefs.SetString("ms.view.projects", "classic"); PlayerPrefs.Save();
            Draw();
        }

        // ------------------------------------------------------------------------------------------- classic
        void Classic(List<JObject> P)
        {
            int overall = projects.Count > 0 ? Mathf.RoundToInt((float)projects.Average(Prog)) : 0;
            var strip = Ui.Card("pj-strip",
                Ui.Row("pj-sum", Ui.Ic("folder", 26, "gold"), Ui.Col("", Ui.L("Portfolio Overview", "b"), Ui.L("Across your ventures", "s"))),
                Ui.Stat("briefcase", projects.Count(x => (string)x["status"] != "done").ToString(), "Active Projects"),
                Ui.Stat("layers", projects.Count(x => (string)x["status"] == "todo").ToString(), "In Planning"),
                Ui.Stat("trend", projects.Count(x => (string)x["status"] == "doing").ToString(), "In Progress"),
                Ui.Stat("checksq", projects.Count(x => (string)x["status"] == "done").ToString(), "Completed"),
                Ui.Col("stat", new Ring(54, overall), Ui.L($"{overall}%", "stat-value"), Ui.L("Overall Progress", "stat-label")));

            var list = ProjectListCard(P, true);

            var p = Current;
            var nodes = p != null ? (p["tasks"] as JArray)?.OfType<JObject>().Take(8).ToList() ?? new() : new List<JObject>();
            var graph = Ui.Card("pj-graph", Ui.Head("compass", "Project Graph", null, "tasks and links"));
            var canvas = Ui.E("pj-canvas");
            canvas.Add(new Lines(nodes.Select((_, i) => NodePos(i, nodes.Count)).ToList()));
            if (p != null) { var hub = Ui.Col("pj-hub", Ui.Ic("clipboard", 22, "gold"), Ui.L((string)p["name"], "b"), Ui.L(STAGE.GetValueOrDefault((string)p["status"], "Planning"), "s")); canvas.Add(hub); }
            for (int i = 0; i < nodes.Count; i++)
            {
                var t = nodes[i]; var (x, y) = NodePosPct(i, nodes.Count);
                bool done = (bool?)t["done"] == true;
                var node = Ui.L((done ? "✓ " : "") + (string)t["text"], "pj-node" + (done ? " done" : ""));
                node.style.left = Length.Percent(x); node.style.top = Length.Percent(y);
                canvas.Add(node);
            }
            if (p != null && nodes.Count == 0) { var e = Ui.L($"Add tasks to {(string)p["name"]} and they connect here.", "pj-canvas-empty"); canvas.Add(e); }
            Ui.Put(graph, canvas);

            var duo = Ui.Row("pj-duo",
                Ui.Card("", Ui.Head("trend", "Milestone Timeline"), Ui.Note("Milestones per project are coming. Until then, use notes on the project for phases.")),
                Ui.Card("", Ui.Head("layers", "Dependencies"), Ui.Note("Link projects that depend on each other: coming with milestones.")));

            var mid = Ui.Col("pj-mid", graph, duo);
            var detail = DetailCard(p);

            body.Add(strip);
            body.Add(Ui.Row("pj-grid", list, mid, detail));
        }

        static (float x, float y) NodePosPct(int i, int count)
        {
            float a = -Mathf.PI / 2 + i * 2 * Mathf.PI / Mathf.Max(count, 1);
            return (50 + 36 * Mathf.Cos(a), 50 + 36 * Mathf.Sin(a));
        }
        static Vector2 NodePos(int i, int count) { var (x, y) = NodePosPct(i, count); return new Vector2(x, y); }

        VisualElement DetailCard(JObject p)
        {
            var card = Ui.Card("pj-detail");
            if (p == null) { Ui.Put(card, Ui.Empty("Pick a project", "Select one from My Projects.", "clipboard")); return card; }
            var tasks = (p["tasks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var openT = tasks.Count(t => (bool?)t["done"] != true);
            var edit = Ui.Btn("Edit", () => { Sfx.Play("tick"); Edit(p); }, "link");
            Ui.Put(card, Ui.Head("clipboard", (string)p["name"], edit));
            var dd = new DropdownField(COLS.Select(c => c.label).ToList(), Mathf.Max(0, Array.FindIndex(COLS, c => c.key == (string)p["status"])));
            Ui.Cls(dd, "field select pj-stage");
            dd.RegisterValueChangedCallback(e => { Sfx.Play("tick"); var k = COLS[dd.index].key; _ = Patch(p, new JObject { ["status"] = k }, "Stage updated"); });
            Ui.Put(card, Ui.Row("pj-top", new Ring(100, Prog(p)), Ui.Col("pj-meta",
                Ui.Row("", Ui.L("Status", "s"), Ui.Grow(), dd),
                Ui.Row("", Ui.L("Open tasks", "s"), Ui.Grow(), Ui.L(openT.ToString(), "b")),
                Ui.Row("", Ui.L("Done", "s"), Ui.Grow(), Ui.L((tasks.Count - openT).ToString(), "b")))));
            var addTask = Ui.Btn("+ Add", () => { Sfx.Play("tick"); Edit(p, true); }, "link");
            Ui.Put(card, Ui.Head("checksq", $"Key Deliverables ({tasks.Count})", addTask));
            var tlist = Ui.Col("pj-tasks");
            foreach (var t in tasks) tlist.Add(Ui.Row("mrow", Ui.E("check" + ((bool?)t["done"] == true ? " on" : "")), Ui.L((string)t["text"], "grow" + ((bool?)t["done"] == true ? " done" : ""))));
            if (tasks.Count == 0) tlist.Add(Ui.Note("No tasks yet."));
            Ui.Put(card, tlist);
            var notes = p["notes"] as JArray;
            if (notes != null && notes.Count > 0) Ui.Put(card, Ui.Head("book", "Project Update"), Ui.L((string)notes[0], "pj-note"));
            var plan = Ui.Btn("Plan the next step with Monosapiens", () => { Sfx.Play("tick"); App.Ask($"Plan the next milestone for {(string)p["name"]}: "); }, "btn", "chat");
            plan.AddToClassList("pj-plan");
            Ui.Put(card, plan);
            return card;
        }

        // ------------------------------------------------------------------------------------------- hub
        void Hub(List<JObject> P)
        {
            var left = Ui.Scroll("pj-col pj-left");
            left.Add(CommandCard()); left.Add(ProjectListCard(P, false)); left.Add(InsightsRow());

            var stage = Ui.E("pj-ring");
            var glow = Ui.E("pj-glow"); Gfx.Bg(glow, Gfx.Glow(256, 1.6f)); stage.Add(glow);
            var avatar = Ui.Avatar(140); avatar.AddToClassList("pj-core"); stage.Add(avatar);
            int n = projects.Count;
            for (int i = 0; i < n; i++)
            {
                var pr = projects[i];
                float ang = (-90 + i * 360f / n) * Mathf.Deg2Rad;
                float x = 50 + 40 * Mathf.Cos(ang), y = 44 + 37 * Mathf.Sin(ang);
                var tag = (string)pr["tag"];
                var orb = Ui.Card("pj-orb" + ((int)pr["id"] == sel ? " on" : ""),
                    !string.IsNullOrEmpty(tag) ? Ui.Tag(tag, "gold pj-orb-tag") : null,
                    Ui.L((string)pr["name"], "b"), Ui.Bar(Prog(pr)), Ui.L($"{Prog(pr)}%", "s"));
                orb.style.left = Length.Percent(x); orb.style.top = Length.Percent(y);
                orb.AddToClassList("clickable"); orb.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); sel = (int)pr["id"]; Draw(); });
                float ph = i * .6f;
                orb.schedule.Execute(() => orb.style.translate = new Translate(Length.Percent(-50), Length.Percent(-50 + Mathf.Sin(Time.time * .8f + ph) * 2.4f))).Every(33);
                stage.Add(orb);
            }
            stage.Add(Ui.Card("pj-label", Ui.L("Projects", "h3"), Ui.L("From Ideas to Impact", "s")));
            if (n == 0) { var e = Ui.L("Add a project to see it here.", "pj-ring-empty"); stage.Add(e); }

            var planner = Ui.Card("pj-planner", Ui.Head("compass", "AI Project Planner", null, "Turn goals into execution plans, tasks and team actions."),
                Ui.Row("pj-planner-btns",
                    PlannerBtn("Plan Roadmap", "compass", "roadmap"), PlannerBtn("Breakdown Tasks", "checksq", "break down into tasks"),
                    PlannerBtn("Assign Owners", "users", "assign owners to tasks"), PlannerBtn("Simulate Risks", "bell", "list the risks"), PlannerBtn("Track Progress", "trend", "summarise progress")));

            var center = Ui.Col("pj-col pj-center", stage, planner);

            var right = Ui.Scroll("pj-col pj-right");
            var p = Current;
            right.Add(DetailOverviewCard(p));
            right.Add(HubSideCard("trend", "Milestones & Timeline", "View Gantt →", $"Show the milestone timeline for {(p != null ? (string)p["name"] : "my projects")}.",
                "Milestones per project are coming. Until then, use notes on the project for phases."));
            right.Add(HubSideCard("layers", "Dependencies", "View Map →", $"Map the dependencies for {(p != null ? (string)p["name"] : "my projects")}.",
                "Link projects that depend on each other: coming with milestones."));
            right.Add(HubSideCard("bell", "Risks & Actions", "View All →", $"List the risks and next actions for {(p != null ? (string)p["name"] : "my projects")}.",
                "Flag risks in the project's notes; they show here once risk tracking lands."));

            body.Add(Ui.Row("cols pj-cols", left, center, right));
        }

        // Hub right column: the selected project's header, ring and quick stats (Overview tab of the mockup).
        VisualElement DetailOverviewCard(JObject p)
        {
            var card = Ui.Card("pj-dcard");
            if (p == null) { Ui.Put(card, Ui.Empty("Pick a project", "Select one from My Projects.", "clipboard")); return card; }
            var edit = Ui.Btn("Edit", () => { Sfx.Play("tick"); Edit(p); }, "link");
            var tag = (string)p["tag"];
            Ui.Put(card, Ui.Head("clipboard", (string)p["name"], edit, !string.IsNullOrEmpty(tag) ? tag : null));
            var tasks = (p["tasks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var openT = tasks.Count(t => (bool?)t["done"] != true);
            Ui.Put(card, Ui.Tag(STAGE.GetValueOrDefault((string)p["status"], "Planning"), (string)p["status"] == "done" ? "ok" : "gold"));
            Ui.Put(card, Ui.Bar(Prog(p)), Ui.Row("", Ui.L($"{Prog(p)}% complete", "s"), Ui.Grow(), Ui.L($"{openT} open · {tasks.Count - openT} done", "s")));
            var actions = Ui.Row("pj-detail-tabs",
                Ui.Btn("Tasks", () => { Sfx.Play("tick"); App.Ask($"Show me the open tasks for {(string)p["name"]}."); }, "btn", "checksq"),
                Ui.Btn("Team", () => { Sfx.Play("tick"); Router.Go("people"); }, "btn", "users"),
                Ui.Btn("Ask", () => { Sfx.Play("tick"); App.Ask($"Give me a status update on {(string)p["name"]}."); }, "btn", "chat"));
            Ui.Put(card, actions);
            return card;
        }

        // Hub right column: one honest-empty-state card per section (Milestones, Dependencies, Risks), each with
        // a real action — App.Ask, since there's no backend for these yet (porting guide: no dead buttons).
        VisualElement HubSideCard(string icon, string title, string linkLabel, string prompt, string note)
        {
            var link = Ui.Btn(linkLabel, () => { Sfx.Play("tick"); App.Ask(prompt); }, "link");
            return Ui.Card("", Ui.Head(icon, title, link), Ui.Note(note));
        }

        VisualElement PlannerBtn(string label, string icon, string verb)
        {
            return Ui.Btn(label, () => { Sfx.Play("tick"); var p = Current; App.Ask(p != null ? $"For {(string)p["name"]}, {verb}." : $"Help me {verb} for my projects."); }, "btn", icon);
        }

        VisualElement CommandCard()
        {
            var p = Current;
            var card = Ui.Card("pj-command", Ui.Head("compass", "Project Command"), Ui.Row("pj-cmdhead", Ui.Avatar(44), Ui.L(p != null ? $"What do you want to achieve with {(string)p["name"]}?" : "What do you want to achieve with your projects today?", "grow")));
            var actions = Ui.Row("pj-cmdbtns");
            foreach (var (label, icon, verb) in new (string, string, string)[] { ("Plan", "compass", "plan the next steps"), ("Track", "eye", "give me a status update"), ("Update", "refresh", "note an update"), ("Analyse", "bars", "analyse progress and blockers"), ("De-risk", "bell", "flag the risks and how to reduce them"), ("Report", "bookopen", "write a short report") })
            {
                var l = label; var v = verb;
                var b = Ui.Btn(l, () => { Sfx.Play("tick"); var pp = Current; App.Ask(pp != null ? $"For {(string)pp["name"]}, {v}." : $"Across my projects, {v}."); }, "btn", icon);
                actions.Add(b);
            }
            Ui.Put(card, actions);
            return card;
        }

        // ------------------------------------------------------------------------------------------- board
        void Board(List<JObject> P)
        {
            boardCols = new Dictionary<string, VisualElement>();
            var kb = Ui.Row("pj-kb");
            foreach (var (key, label) in COLS)
            {
                var colProjects = P.Where(x => (string)x["status"] == key).ToList();
                var col = Ui.Col("pj-kbcol");
                col.Add(Ui.Row("pj-kbhead", Ui.L(label, "b"), Ui.Grow(), Ui.L(colProjects.Count.ToString(), "pj-kbcount")));
                var inner = Ui.Scroll("pj-kbscroll");
                foreach (var pr in colProjects)
                {
                    var card = Ui.Card("pj-kbcard", Ui.L((string)pr["name"], "b"));
                    var notes = pr["notes"] as JArray;
                    if (notes != null && notes.Count > 0) Ui.Put(card, Ui.L((string)notes[0], "pj-kbnote"));
                    Ui.Put(card, Ui.Bar(Prog(pr)));
                    RegisterDrag(card, pr);
                    inner.Add(card);
                }
                col.Add(inner);
                boardCols[key] = col;
                kb.Add(col);
            }
            body.Add(kb);
        }

        void RegisterDrag(VisualElement card, JObject p)
        {
            card.RegisterCallback<PointerDownEvent>(e =>
            {
                card.CapturePointer(e.pointerId);
                draggingCard = card; draggingProject = p; dragStart = e.position; didDrag = false;
                card.BringToFront();
            });
            card.RegisterCallback<PointerMoveEvent>(e =>
            {
                if (draggingCard != card) return;
                var d = (Vector2)e.position - dragStart;
                if (d.sqrMagnitude > 25 && !didDrag) { didDrag = true; card.style.opacity = 0.55f; card.AddToClassList("dragging"); }
                if (didDrag)
                    foreach (var kv in boardCols) kv.Value.EnableInClassList("over", kv.Value.worldBound.Contains(e.position));
            });
            card.RegisterCallback<PointerUpEvent>(e =>
            {
                if (draggingCard != card) return;
                card.ReleasePointer(e.pointerId);
                card.style.opacity = 1f; card.RemoveFromClassList("dragging");
                string landed = null;
                foreach (var kv in boardCols) { if (kv.Value.worldBound.Contains(e.position)) landed = kv.Key; kv.Value.RemoveFromClassList("over"); }
                bool moved = didDrag;
                draggingCard = null;
                if (moved && landed != null && landed != (string)p["status"])
                {
                    Sfx.Play("tick");
                    var label = COLS.First(c => c.key == landed).label;
                    _ = Patch(p, new JObject { ["status"] = landed }, $"Moved to {label}");
                }
                else if (!moved) { Sfx.Play("tick"); Edit(p); }
            });
        }

        // ------------------------------------------------------------------------------------------- writes
        async Task<bool> Patch(JObject p, JObject fields, string msg)
        {
            fields["expect"] = (string)p["name"];
            fields["version"] = (string)data["version"];
            var r = await Api.Patch($"/api/vault/projects/{(int)p["id"]}", fields);
            if (!Alive) return true;
            if (r.ok) { if (msg != null) Toasts.Show(msg); } else if (!r.conflict) Toasts.Show(r.message, true);
            await Load();
            return r.ok || r.conflict;
        }

        void Edit(JObject p, bool taskFocus = false)
        {
            var ver = (string)data["version"];
            var fields = new List<DrawerField> {
                new DrawerField { id = "name", label = "Name", value = p != null ? (string)p["name"] : "", placeholder = "Website relaunch" },
                new DrawerField { id = "status", label = "Stage", type = "select", value = p != null ? (string)p["status"] : "todo", options = COLS.Select(c => (c.key, c.label)).ToList() },
                new DrawerField { id = "notes", label = "Notes", type = "textarea", rows = 6, value = p != null ? string.Join("\n", (p["notes"] as JArray)?.Select(n => (string)n) ?? Enumerable.Empty<string>()) : "", help = "One per line. The first shows as the project update." },
                new DrawerField { id = "newtask", label = "Add a task to this project", value = "", placeholder = "Optional" },
            };
            Drawer.Open(p != null ? (string)p["name"] : "New project", fields,
                async vals =>
                {
                    if (string.IsNullOrWhiteSpace(vals["name"])) { Toasts.Show("Add a name first.", true); return false; }
                    var notesArr = new JArray();
                    foreach (var n in vals["notes"].Split('\n').Select(x => x.Trim()).Where(x => x.Length > 0)) notesArr.Add(n);
                    var body2 = new JObject { ["name"] = vals["name"], ["status"] = vals["status"], ["notes"] = notesArr };
                    ApiResult r;
                    if (p != null) { body2["expect"] = (string)p["name"]; body2["version"] = ver; r = await Api.Patch($"/api/vault/projects/{(int)p["id"]}", body2); }
                    else { body2["version"] = (string)data["version"]; r = await Api.Post("/api/vault/projects", body2); }
                    if (!Alive) return true;
                    if (!r.ok) { if (!r.conflict) Toasts.Show(r.message, true); await Load(); return r.conflict; }
                    if (!string.IsNullOrWhiteSpace(vals["newtask"]))
                    {
                        var tv = await Api.Get("/api/vault/tasks");
                        if (tv.ok) await Api.Post("/api/vault/tasks", new JObject { ["title"] = vals["newtask"], ["project"] = vals["name"], ["version"] = (string)tv["version"] });
                    }
                    Toasts.Show(p != null ? "Saved" : "Project created");
                    await Load();
                    return true;
                },
                p != null ? (Func<Task>)(async () =>
                {
                    var r = await Api.Delete($"/api/vault/projects/{(int)p["id"]}?version={Api.Q(ver)}&expect={Api.Q((string)p["name"])}");
                    Toasts.Show(r.ok ? "Project deleted (its tasks stay in Tasks)" : r.message, !r.ok);
                    sel = null; await Load();
                }) : null,
                deleteConfirm: p != null ? $"Delete \"{(string)p["name"]}\"? Its tasks stay in your task list." : null);
        }

        // small Painter2D line drawer (hub-to-node lines in the graph canvas)
        class Lines : VisualElement
        {
            readonly List<Vector2> pts;
            public Lines(List<Vector2> pts) { this.pts = pts; pickingMode = PickingMode.Ignore; style.position = Position.Absolute; style.left = 0; style.right = 0; style.top = 0; style.bottom = 0; generateVisualContent += Draw; }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0) return;
                var p = mgc.painter2D;
                p.strokeColor = new Color(1f, .78f, .47f, .35f); p.lineWidth = 1.5f;
                var c = new Vector2(r.width / 2, r.height / 2);
                foreach (var pt in pts)
                {
                    var t = new Vector2(r.width * pt.x / 100f, r.height * pt.y / 100f);
                    p.BeginPath(); p.MoveTo(c); p.LineTo(t); p.Stroke();
                }
            }
        }
    }
}
