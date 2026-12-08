// Tasks: Today ring + counts on the left, tabs/search/add + filterable rows on the right. Same file
// (00-core/tasks.md) and version/expect conflict handling as the v0 page (server/hud/pages/tasks.js).
// Mockup fidelity pass: project tags now get a consistent colour per project (hashed, like the mockup's coloured
// chips) instead of one flat tint. The mockup's "High/Medium/Low" counts and per-row due dates aren't backed by any
// real field on a task (only a boolean star and free-text tags) — kept the real Starred/Other open/Done counts and
// the real "Today" tag instead of inventing a priority or a due date. Tabs, tick/untick and the editor drawer are
// unchanged (the self-test and other features depend on them).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class TasksPage : Page
    {
        JObject data = new JObject { ["tasks"] = new JArray(), ["version"] = "" };
        List<string> projects = new();
        string tab = "open", tagFilter = "", q = "";

        VisualElement todayInner, filtersRow, rowsScroll;
        readonly Dictionary<string, Button> tabBtns = new();
        TextField searchField;

        static readonly (string key, string label)[] TABS =
        {
            ("open", "My Tasks"), ("today", "Today"), ("starred", "Starred"), ("done", "Done"), ("all", "All"),
        };

        // a stable colour per project, like the mockup's coloured chips (SuperCane, Esperanza, Biohackk, AP…)
        static readonly string[] PROJECT_HUES = { "#c9b3ff", "#ff8aa6", "#7bdff2", "#ffd166", "#8fe0b0", "#ffb0a8", "#9ec8ff", "#e0a9ff" };
        /// <summary>Solid pastel pill with the venture's short name (mockup: "SuperCane", "Esperanza", "Biohackk").</summary>
        static VisualElement ProjectTag(string project)
        {
            var hex = PROJECT_HUES[Math.Abs(project.GetHashCode()) % PROJECT_HUES.Length];
            var c = Color.Lerp(Gfx.Hex(hex), Color.white, 0.45f);
            var shortName = project.Split('-', ' ')[0];
            var tag = Ui.L(shortName, "tk-pill");
            tag.style.backgroundColor = c;
            tag.tooltip = project;
            return tag;
        }

        public override void Mount()
        {
            Root.Add(Pages.Title("checksq", "Tasks", "Turn plans into action. Add here, or just tell Monosapiens."));

            var grid = Ui.Row("cols tk-grid");

            var todayCard = Ui.Card("tk-today");
            todayInner = Ui.Col("tk-today-inner");
            var planBtn = Ui.Btn("Plan my day with Monosapiens", () => { Sfx.Play("tick"); App.Ask("Plan my day: "); }, "btn tk-plan", "chat");
            Ui.Put(todayCard, Ui.Head("star", "Today"), todayInner, planBtn);

            var listCard = Ui.Card("fill tk-list");
            var tabsRow = Ui.Row("tk-tabs");
            foreach (var (key, label) in TABS)
            {
                var k = key;
                var b = Ui.Pill(label, key == tab, () => { tab = k; Sfx.Play("tick"); Draw(); });
                tabBtns[key] = b; tabsRow.Add(b);
            }
            searchField = Ui.Field("", "Search…", false, "tk-search");
            searchField.RegisterValueChangedCallback(e => { q = (e.newValue ?? "").Trim().ToLowerInvariant(); Draw(); });
            var addBtn = Ui.Btn("Add Task", () => { Sfx.Play("tick"); Edit(null); }, "btn gold", "plus");
            var bar = Ui.Row("tk-bar", tabsRow, Ui.Grow(), searchField, addBtn);
            filtersRow = Ui.Row("tk-filters");
            rowsScroll = Ui.Scroll("tk-rows");
            Ui.Put(listCard, bar, filtersRow, rowsScroll);

            grid.Add(todayCard); grid.Add(listCard);
            Root.Add(grid);

            _ = Load();
            Poll(Load, 5000);
        }

        public override void Refresh() => _ = Load();

        async Task Load()
        {
            var r = await Api.Get("/api/vault/tasks");
            if (!Alive) return;
            if (r.ok && r.data is JObject o) data = o;
            var p = await Api.Get("/api/vault/projects");
            if (!Alive) return;
            projects = p.ok ? (p["projects"] as JArray)?.OfType<JObject>().Select(x => (string)x["name"]).Where(n => !string.IsNullOrEmpty(n)).ToList() ?? new List<string>()
                            : new List<string>();
            Draw();
        }

        static bool IsToday(JObject t) => (bool?)t["star"] == true ||
            ((t["tags"] as JArray)?.Any(g => string.Equals((string)g, "today", StringComparison.OrdinalIgnoreCase)) ?? false);

        void Draw()
        {
            var tasks = (data["tasks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var open = tasks.Where(t => (bool?)t["done"] != true).ToList();
            var today = tasks.Where(IsToday).ToList();
            int todayDone = today.Count(t => (bool?)t["done"] == true);
            int pct = today.Count > 0 ? Mathf.RoundToInt(todayDone * 100f / today.Count) : 0;

            todayInner.Clear();
            var ring = new Ring(140, pct);
            Ui.Cls(ring, "tk-ring click");
            ring.Add(Ui.Col("tk-ring-label", Ui.L($"{pct}%", "tk-ring-pct"), Ui.L($"{todayDone} of {today.Count} today", "s")));
            ring.AddToClassList("clickable"); ring.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); tab = "today"; Draw(); });
            todayInner.Add(ring);

            int star = open.Count(t => (bool?)t["star"] == true);
            foreach (var (color, label, n, filterTab) in new (string, string, int, string)[]
                     { ("#ef4d55", "High priority", star, "starred"), ("#f0b44e", "Open", open.Count - star, "open"), ("#4cc77f", "Done", tasks.Count - open.Count, "done") })
            {
                var dot = Ui.E("tk-dot"); dot.style.backgroundColor = Gfx.Hex(color);
                var countRow = Ui.Row("tk-count click", dot, Ui.L(label, "grow"), Ui.L(n.ToString(), "b"));
                var ft = filterTab;
                countRow.AddToClassList("clickable"); countRow.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); tab = ft; Draw(); });
                todayInner.Add(countRow);
            }

            void Badge(string key, string label, int count)
            {
                var lbl = tabBtns[key].Q<Label>(className: "btn-label");
                if (lbl != null) lbl.text = count > 0 ? $"{label} ({count})" : label;
            }
            Badge("open", "My Tasks", open.Count);
            Badge("today", "Today", today.Count(t => (bool?)t["done"] != true));
            foreach (var kv in tabBtns) Ui.SetOn(kv.Value, kv.Key == tab);

            var tags = tasks.SelectMany(t => (t["tags"] as JArray)?.Select(x => (string)x) ?? Enumerable.Empty<string>())
                            .Where(x => !string.IsNullOrEmpty(x)).Distinct().OrderBy(x => x, StringComparer.OrdinalIgnoreCase).ToList();
            filtersRow.Clear();
            foreach (var g in tags)
            {
                var gg = g;
                filtersRow.Add(Ui.Pill("#" + g, gg == tagFilter, () => { tagFilter = tagFilter == gg ? "" : gg; Sfx.Play("tick"); Draw(); }));
            }

            var rows = tasks.Where(t =>
            {
                bool done = (bool?)t["done"] == true;
                bool matchTab = tab switch { "open" => !done, "done" => done, "starred" => (bool?)t["star"] == true && !done, "today" => IsToday(t) && !done, _ => true };
                if (!matchTab) return false;
                if (tagFilter != "" && !((t["tags"] as JArray)?.Any(x => (string)x == tagFilter) ?? false)) return false;
                if (q != "")
                {
                    var hay = ($"{(string)t["text"]} {string.Join(" ", (t["tags"] as JArray)?.Select(x => (string)x) ?? Enumerable.Empty<string>())} {(string)t["project"]}").ToLowerInvariant();
                    if (!hay.Contains(q)) return false;
                }
                return true;
            }).ToList();

            rowsScroll.Clear();
            if (rows.Count == 0)
            {
                rowsScroll.Add(tasks.Count > 0 ? Ui.Empty("Nothing here")
                    : Ui.Empty("No tasks yet", "Add one, or say \"remind me to…\" to Monosapiens.", "checksq", "Add Task", () => { Sfx.Play("tick"); Edit(null); }));
            }
            else foreach (var t in rows) rowsScroll.Add(BuildRow(t));
        }

        VisualElement BuildRow(JObject t)
        {
            bool done = (bool?)t["done"] == true;
            bool star = (bool?)t["star"] == true;
            var tagsArr = (t["tags"] as JArray)?.Select(x => (string)x).ToList() ?? new List<string>();
            bool today = IsToday(t);

            var box = Ui.E("check tk-box" + (done ? " on" : ""));
            if (done) box.Add(Ui.Ic("check", 14));
            box.AddToClassList("clickable"); box.RegisterCallback<ClickEvent>(ev => ToggleDone(t, box));

            var textLbl = Ui.L((string)t["text"] ?? "", "grow" + (done ? " done" : ""));
            textLbl.AddToClassList("clickable"); textLbl.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Edit(t); });

            var row = Ui.Row("tk-row click", box, textLbl);
            var firstTag = tagsArr.FirstOrDefault(g => !string.Equals(g, "today", StringComparison.OrdinalIgnoreCase));
            if (!string.IsNullOrEmpty((string)t["project"])) row.Add(ProjectTag((string)t["project"]));
            else if (firstTag != null) row.Add(ProjectTag(firstTag));
            else row.Add(Ui.E("tk-pill-gap"));
            row.Add(Ui.L(done ? "Done" : today ? "Today" : "", "tk-due"));

            var starBtn = Ui.Btn("", null, "btn icon tk-star" + (star ? " on" : ""), "star");
            starBtn.clicked += () => { Sfx.Play("tick"); _ = Patch(t, star: !star); };
            row.Add(starBtn);
            return row;
        }

        void ToggleDone(JObject t, VisualElement box)
        {
            bool wasDone = (bool?)t["done"] == true;
            if (!wasDone) { Sfx.Play("xp"); World.Pulse(0.6f); FloatXp(box); }
            else Sfx.Play("tick");
            _ = Patch(t, done: !wasDone);
        }

        static void FloatXp(VisualElement anchor)
        {
            var lbl = Ui.L("+XP", "tk-xpfloat");
            anchor.Add(lbl);
            lbl.style.position = Position.Absolute;
            lbl.style.left = 26; lbl.style.top = -2; lbl.style.opacity = 0;
            lbl.schedule.Execute(() => { lbl.style.opacity = 1; lbl.style.top = -18; }).StartingIn(10);
            lbl.schedule.Execute(() => lbl.style.opacity = 0).StartingIn(420);
            lbl.schedule.Execute(() => lbl.RemoveFromHierarchy()).StartingIn(700);
        }

        async Task Patch(JObject t, bool? done = null, bool? star = null)
        {
            var body = new JObject { ["expect"] = (string)t["text"], ["version"] = (string)data["version"] };
            if (done.HasValue) body["done"] = done.Value;
            if (star.HasValue) body["star"] = star.Value;
            var r = await Api.Patch($"/api/vault/tasks/{(int)t["id"]}", body);
            if (!Alive) return;
            if (r.ok) { if (done == true) Toasts.Show("Done ✓"); }
            else if (!r.conflict) Toasts.Show(r.message, true);
            await Load();
        }

        void Edit(JObject t)
        {
            string ver = (string)data["version"];
            var tagsStr = t != null ? string.Join(", ", (t["tags"] as JArray)?.Select(x => (string)x) ?? Enumerable.Empty<string>()) : "";
            var fields = new List<DrawerField>
            {
                new DrawerField { id = "title", label = "Task", value = t != null ? (string)t["text"] : "", placeholder = "Call the bank" },
                new DrawerField { id = "tags", label = "Tags", value = tagsStr, placeholder = "Finance, Today",
                    help = "Separate with commas. \"Today\" puts it on the Today list." },
            };
            if (projects.Count > 0)
            {
                var opts = new List<(string value, string label)> { ("", "None") };
                foreach (var p in projects) opts.Add((p.Replace(" ", "-"), p));
                fields.Add(new DrawerField { id = "project", label = "Project", type = "select", value = t != null ? (string)t["project"] : "", options = opts });
            }
            else
            {
                fields.Add(new DrawerField { id = "project", label = "Project", value = t != null ? (string)t["project"] : "", placeholder = "Optional" });
            }
            fields.Add(new DrawerField { id = "star", label = "Starred (high priority)", type = "toggle", value = t != null && (bool?)t["star"] == true ? "true" : "false" });

            Func<Task> onDelete = t != null ? async () =>
            {
                var r = await Api.Delete($"/api/vault/tasks/{(int)t["id"]}?version={Api.Q(ver)}&expect={Api.Q((string)t["text"])}");
                if (!Alive) return;
                await Load();
                Toasts.Show(r.ok ? "Deleted" : r.message, !r.ok);
            } : null;

            Drawer.Open(t != null ? "Edit task" : "New task", fields, async vals =>
            {
                var title = (vals["title"] ?? "").Trim();
                if (title == "") { Toasts.Show("Write the task first.", true); return false; }
                var tags = new JArray(("" + vals["tags"]).Split(new[] { ',', ' ' }, StringSplitOptions.RemoveEmptyEntries)
                    .Select(s => s.TrimStart('#').Trim()).Where(s => s != ""));
                var project = (vals["project"] ?? "").TrimStart('+').Replace(" ", "-");
                var body = new JObject { ["title"] = title, ["tags"] = tags, ["project"] = project, ["star"] = vals["star"] == "true",
                    ["version"] = t != null ? ver : (string)data["version"] };
                ApiResult r;
                if (t != null) { body["expect"] = (string)t["text"]; r = await Api.Patch($"/api/vault/tasks/{(int)t["id"]}", body); }
                else r = await Api.Post("/api/vault/tasks", body);
                if (!Alive) return true;
                await Load();
                if (!r.ok) { if (!r.conflict) Toasts.Show(r.message, true); return false; }
                Toasts.Show(t != null ? "Saved" : "Added");
                return true;
            },
            onDelete: onDelete, deleteLabel: "Delete", deleteConfirm: t != null ? "Delete this task?" : null);
        }
    }
}
