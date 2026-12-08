// Inventory: asset cards for notes, files, skills & tools, people and projects — everything real, from the vault
// and from Hermes. Type tabs carry real counts; search, a real tag filter and sort actually filter/sort; a
// grid/list view toggle changes layout; every card opens the real item. Mockup: docs/design-refs/v1/inventory.jpg.
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class InventoryPage : Page
    {
        class Item { public string type, icon, paint, title, sub, tag, updated; public Action open; }

        List<Item> items = new();
        List<JObject> recentNotes = new();
        string tab = "all", query = "", sort = "recent", tagFilter = "all", view = "grid";
        VisualElement tabsHost, tagHost, grid, rightHost;

        public override void Mount()
        {
            var chest = Art.Scene("chest-inventory");
            Root.Add(Pages.Title("cube", "Inventory", "Your actionable assets, knowledge and capabilities.",
                chest != null ? Art.Img(chest, "iv-chest") : null));
            var bar = Ui.Row("iv-bar");
            var search = Ui.Field("", "Search your inventory…", false, "search");
            search.RegisterValueChangedCallback(e => { query = e.newValue.Trim().ToLowerInvariant(); RenderGrid(); });
            bar.Add(search);
            tagHost = Ui.Row("iv-tag-host");
            bar.Add(tagHost);
            bar.Add(Ui.Grow());
            Button recentBtn = null, nameBtn = null, gridBtn = null, listBtn = null;
            recentBtn = Ui.Pill("Recent", true, () => { sort = "recent"; Ui.SetOn(recentBtn, true); Ui.SetOn(nameBtn, false); RenderGrid(); });
            nameBtn = Ui.Pill("Name", false, () => { sort = "name"; Ui.SetOn(recentBtn, false); Ui.SetOn(nameBtn, true); RenderGrid(); });
            bar.Add(recentBtn); bar.Add(nameBtn);
            gridBtn = Ui.Pill("Grid", true, () => { view = "grid"; Ui.SetOn(gridBtn, true); Ui.SetOn(listBtn, false); RenderGrid(); }, "stack");
            listBtn = Ui.Pill("List", false, () => { view = "list"; Ui.SetOn(gridBtn, false); Ui.SetOn(listBtn, true); RenderGrid(); }, "bars");
            bar.Add(gridBtn); bar.Add(listBtn);
            Root.Add(bar);
            tabsHost = Ui.Row("iv-tabs-host");
            Root.Add(tabsHost);
            var cols = Ui.Row("cols iv-cols fill");
            grid = Ui.Scroll("iv-grid-host");
            rightHost = Ui.Col("iv-right stack");
            cols.Add(grid); cols.Add(rightHost);
            Root.Add(cols);
            Root.Add(Pages.Loading());
            _ = Load();
        }

        public override void Refresh() => _ = Load();

        async System.Threading.Tasks.Task Load()
        {
            var notes = await Api.Get("/api/vault/notes");
            if (!Alive) return;
            var files = await Api.Get("/api/vault/files?dir=inbox/files");
            if (!Alive) return;
            var plugins = await Api.Get("/api/plugins");
            if (!Alive) return;
            var people = await Api.Get("/api/vault/people");
            if (!Alive) return;
            var proj = await Api.Get("/api/vault/projects");
            if (!Alive) return;

            items = new List<Item>();
            recentNotes = new List<JObject>();
            foreach (JObject n in (notes.ok ? notes["notes"] as JArray : null) ?? new JArray())
            {
                recentNotes.Add(n);
                var id = (string)n["id"];
                items.Add(new Item { type = "notes", icon = "book", paint = "document", title = (string)n["title"], sub = (string)n["folder"], tag = "Note", updated = (string)n["updated"], open = () => Router.Go("knowledge/note/" + id) });
            }
            recentNotes = recentNotes.OrderByDescending(n => (string)n["updated"] ?? "").ToList();

            foreach (JObject f in (files.ok ? files["files"] as JArray : null) ?? new JArray())
            {
                if ((bool?)f["dir"] == true) continue;
                items.Add(new Item { type = "files", icon = "clip", paint = "resource", title = (string)f["name"], sub = SizeLabel((long?)f["size"]), tag = "File", updated = "", open = () => Router.Go("knowledge/files") });
            }

            if (plugins.ok)
            {
                foreach (JObject s in plugins["skills"] as JArray ?? new JArray())
                    items.Add(new Item { type = "skills", icon = "zap", paint = "skill", title = (string)s["name"], sub = (string)s["description"], tag = (bool?)s["enabled"] == true ? "Skill · On" : "Skill · Off", updated = "", open = () => Router.Go("plugins/skills") });
                foreach (JObject t in plugins["tools"] as JArray ?? new JArray())
                    items.Add(new Item { type = "skills", icon = "tool", paint = "tool", title = (string)t["name"], sub = (string)t["description"], tag = (bool?)t["enabled"] == true ? "Tool · On" : "Tool · Off", updated = "", open = () => Router.Go("plugins/tools") });
            }

            foreach (JObject p in (people.ok ? people["people"] as JArray : null) ?? new JArray())
            {
                var id = (string)p["id"];
                items.Add(new Item { type = "people", icon = "user", title = (string)p["name"], sub = (string)p["circle"], tag = "Person", updated = (string)p["updated"], open = () => Router.Go("people/" + id) });
            }

            foreach (JObject p in (proj.ok ? (proj.data as JObject)?["projects"] as JArray : null) ?? new JArray())
            {
                var id = (string)p["id"];
                var tks = p["tasks"] as JArray ?? new JArray();
                string statusTag = (string)p["status"] switch { "doing" => "Active", "done" => "Completed", _ => "Planning" };
                items.Add(new Item { type = "projects", icon = "clipboard", title = (string)p["name"], sub = $"{tks.Count(t => (bool?)t["done"] == true)}/{tks.Count} quests", tag = statusTag, updated = "", open = () => Router.Go("projects/" + id) });
            }

            Render();
        }

        static string SizeLabel(long? size)
        {
            if (size == null) return "";
            double s = size.Value;
            string[] u = { "B", "KB", "MB", "GB" }; int i = 0;
            while (s >= 1024 && i < u.Length - 1) { s /= 1024; i++; }
            return $"{s:0.#} {u[i]}";
        }

        static string TierFor(int lvl) => lvl >= 10 ? "Master Collector" : lvl >= 5 ? "Expert Collector" : lvl >= 2 ? "Collector" : "Novice";

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);

            tabsHost.Clear();
            int C(string t) => t == "all" ? items.Count : items.Count(i => i.type == t);
            tabsHost.Add(Pages.Tabs(new List<(string, string)> {
                ("all", $"All Assets ({C("all")})"), ("notes", $"Notes ({C("notes")})"), ("files", $"Files ({C("files")})"),
                ("skills", $"Skills & Tools ({C("skills")})"), ("people", $"People ({C("people")})"), ("projects", $"Projects ({C("projects")})"),
            }, tab, k => { tab = k; tagFilter = "all"; Render(); }, out _));

            RenderTagFilter();
            RenderGrid();
            RenderRight();
        }

        void RenderTagFilter()
        {
            tagHost.Clear();
            var scope = tab == "all" ? items : items.Where(i => i.type == tab).ToList();
            var tags = scope.Select(i => i.tag).Where(t => !string.IsNullOrEmpty(t)).Distinct().OrderBy(t => t).ToList();
            if (tags.Count <= 1) return; // nothing meaningful to filter
            Button allBtn = null;
            var buttons = new List<Button>();
            void SelectTag(string t)
            {
                tagFilter = t;
                foreach (var b in buttons) Ui.SetOn(b, (string)b.userData == t);
                RenderGrid();
            }
            allBtn = Ui.Pill("Tag: All", tagFilter == "all", () => SelectTag("all"));
            allBtn.userData = "all"; buttons.Add(allBtn); tagHost.Add(allBtn);
            foreach (var t in tags)
            {
                var tt = t;
                var b = Ui.Pill(tt, tagFilter == tt, () => SelectTag(tt));
                b.userData = tt; buttons.Add(b); tagHost.Add(b);
            }
        }

        void RenderGrid()
        {
            grid.Clear();
            var inner = Ui.E(view == "grid" ? "iv-grid" : "iv-list");
            IEnumerable<Item> list = tab == "all" ? items : items.Where(i => i.type == tab);
            if (tagFilter != "all") list = list.Where(i => i.tag == tagFilter);
            if (query != "") list = list.Where(i => (i.title ?? "").ToLowerInvariant().Contains(query) || (i.sub ?? "").ToLowerInvariant().Contains(query));
            list = sort == "name" ? list.OrderBy(i => i.title) : list.OrderByDescending(i => i.updated ?? "");
            var arr = list.ToList();
            if (arr.Count == 0) { inner.Add(Ui.Empty("Nothing here yet", "Add notes, people or projects and they show up as inventory.", "cube")); }
            foreach (var it in arr) inner.Add(view == "grid" ? GridCard(it) : ListRow(it));
            grid.Add(inner);
        }

        VisualElement IconFor(Item it, float size)
        {
            var tex = it.paint != null ? Art.Icon(it.paint) : null;
            if (tex != null) return Art.Img(tex, "iv-icon-img");
            return Ui.Ic(it.icon, size, "gold");
        }

        VisualElement GridCard(Item it)
        {
            var card = Ui.Card("iv-card", Ui.Row("", IconFor(it, 20), Ui.L(it.title, "h3")),
                !string.IsNullOrEmpty(it.sub) ? Ui.L(it.sub, "s iv-sub") : null,
                Ui.Row("", Ui.Tag(it.tag, "gold"), Ui.Grow(), !string.IsNullOrEmpty(it.updated) ? Ui.L(Ui.When(it.updated), "s") : null));
            card.AddToClassList("clickable"); card.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); it.open(); });
            return card;
        }

        VisualElement ListRow(Item it)
        {
            var row = Ui.Row("mrow click", IconFor(it, 18), Ui.Col("grow", Ui.L(it.title, "b"), !string.IsNullOrEmpty(it.sub) ? Ui.L(it.sub, "s") : null),
                Ui.Tag(it.tag, "gold"), !string.IsNullOrEmpty(it.updated) ? Ui.L(Ui.When(it.updated), "s") : null);
            row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); it.open(); });
            return row;
        }

        void RenderRight()
        {
            rightHost.Clear();
            int total = items.Count;
            int lvl = 1 + total / 20;
            int within = total % 20;
            var hex = Ui.E("iv-lvhex", Ui.Ic("stack", 26, "gold"));
            var level = Ui.Card("iv-level", Ui.Head("stack", "Inventory Level"));
            Ui.Put(level, Ui.Row("", hex, Ui.Col("grow", Ui.L($"Lv.{lvl}", "iv-lvl"), Ui.L(TierFor(lvl), "s"))), Ui.Bar(within * 100 / 20f), Ui.L($"{total} total assets", "s"));
            rightHost.Add(level);

            var types = new (string key, string label)[] { ("notes", "Notes"), ("files", "Files"), ("skills", "Skills & Tools"), ("people", "People"), ("projects", "Projects") };
            var overview = Ui.Card("iv-overview", Ui.Head("bars", "Inventory Overview"));
            Ui.Put(overview, Ui.L(total.ToString(), "iv-total"), Ui.L("Total Assets", "s"));
            foreach (var (key, label) in types)
            {
                int c = items.Count(i => i.type == key);
                int pct = total > 0 ? c * 100 / total : 0;
                Ui.Put(overview, Ui.Row("iv-ov-row", Ui.L(label, "s grow"), Ui.Bar(pct, 120), Ui.L($"{c}", "s")));
            }
            rightHost.Add(overview);

            var findings = Ui.Card("iv-findings fill", Ui.Head("book", "Recent Findings"));
            foreach (JObject n in recentNotes.Take(5))
            {
                var id = (string)n["id"];
                var row = Ui.Row("mrow click", Ui.Ic("book", 14, "gold"), Ui.L((string)n["title"], "grow"), Ui.L(Ui.When((string)n["updated"]), "s"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("knowledge/note/" + id); });
                Ui.Put(findings, row);
            }
            if (recentNotes.Count == 0) Ui.Put(findings, Ui.Note("No notes yet."));
            rightHost.Add(findings);
        }
    }
}
