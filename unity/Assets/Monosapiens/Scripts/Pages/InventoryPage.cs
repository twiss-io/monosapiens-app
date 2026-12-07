// Inventory: asset cards for notes, files, skills & tools, people and projects — everything real, from the vault
// and from Hermes. Type tabs carry real counts; search and sort actually filter/sort; every card opens the real
// item. Mockup: docs/design-refs/v1/inventory.jpg.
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
        class Item { public string type, icon, title, sub, tag, updated; public Action open; }

        List<Item> items = new();
        List<JObject> recentNotes = new();
        string tab = "all", query = "", sort = "recent";
        VisualElement tabsHost, grid, rightHost;

        public override void Mount()
        {
            Root.Add(Pages.Title("cube", "Inventory", "Your actionable assets, knowledge and capabilities."));
            var bar = Ui.Row("iv-bar");
            var search = Ui.Field("", "Search your inventory…", false, "search");
            search.RegisterValueChangedCallback(e => { query = e.newValue.Trim().ToLowerInvariant(); RenderGrid(); });
            bar.Add(search); bar.Add(Ui.Grow());
            Button recentBtn = null, nameBtn = null;
            recentBtn = Ui.Pill("Recent", true, () => { sort = "recent"; Ui.SetOn(recentBtn, true); Ui.SetOn(nameBtn, false); RenderGrid(); });
            nameBtn = Ui.Pill("Name", false, () => { sort = "name"; Ui.SetOn(recentBtn, false); Ui.SetOn(nameBtn, true); RenderGrid(); });
            bar.Add(recentBtn); bar.Add(nameBtn);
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
                items.Add(new Item { type = "notes", icon = "book", title = (string)n["title"], sub = (string)n["folder"], tag = "Note", updated = (string)n["updated"], open = () => Router.Go("knowledge/note/" + id) });
            }
            recentNotes = recentNotes.OrderByDescending(n => (string)n["updated"] ?? "").ToList();

            foreach (JObject f in (files.ok ? files["files"] as JArray : null) ?? new JArray())
            {
                if ((bool?)f["dir"] == true) continue;
                items.Add(new Item { type = "files", icon = "clip", title = (string)f["name"], sub = SizeLabel((long?)f["size"]), tag = "File", updated = "", open = () => Router.Go("knowledge/files") });
            }

            if (plugins.ok)
            {
                foreach (JObject s in plugins["skills"] as JArray ?? new JArray())
                    items.Add(new Item { type = "skills", icon = "zap", title = (string)s["name"], sub = (string)s["description"], tag = (bool?)s["enabled"] == true ? "Skill · On" : "Skill · Off", updated = "", open = () => Router.Go("plugins/skills") });
                foreach (JObject t in plugins["tools"] as JArray ?? new JArray())
                    items.Add(new Item { type = "skills", icon = "tool", title = (string)t["name"], sub = (string)t["description"], tag = (bool?)t["enabled"] == true ? "Tool · On" : "Tool · Off", updated = "", open = () => Router.Go("plugins/tools") });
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

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);

            tabsHost.Clear();
            int C(string t) => t == "all" ? items.Count : items.Count(i => i.type == t);
            tabsHost.Add(Pages.Tabs(new List<(string, string)> {
                ("all", $"All Assets ({C("all")})"), ("notes", $"Notes ({C("notes")})"), ("files", $"Files ({C("files")})"),
                ("skills", $"Skills & Tools ({C("skills")})"), ("people", $"People ({C("people")})"), ("projects", $"Projects ({C("projects")})"),
            }, tab, k => { tab = k; RenderGrid(); }, out _));

            RenderGrid();
            RenderRight();
        }

        void RenderGrid()
        {
            grid.Clear();
            var inner = Ui.E("iv-grid");
            IEnumerable<Item> list = tab == "all" ? items : items.Where(i => i.type == tab);
            if (query != "") list = list.Where(i => (i.title ?? "").ToLowerInvariant().Contains(query) || (i.sub ?? "").ToLowerInvariant().Contains(query));
            list = sort == "name" ? list.OrderBy(i => i.title) : list.OrderByDescending(i => i.updated ?? "");
            var arr = list.ToList();
            if (arr.Count == 0) { inner.Add(Ui.Empty("Nothing here yet", "Add notes, people or projects and they show up as inventory.", "cube")); }
            foreach (var it in arr)
            {
                var card = Ui.Card("iv-card", Ui.Row("", Ui.Ic(it.icon, 20, "gold"), Ui.L(it.title, "h3")),
                    !string.IsNullOrEmpty(it.sub) ? Ui.L(it.sub, "s iv-sub") : null, Ui.Tag(it.tag, "gold"));
                card.AddToClassList("clickable"); card.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); it.open(); });
                inner.Add(card);
            }
            grid.Add(inner);
        }

        void RenderRight()
        {
            rightHost.Clear();
            int total = items.Count;
            int lvl = 1 + total / 20;
            int within = total % 20;
            var level = Ui.Card("iv-level", Ui.Head("stack", "Inventory Level"));
            Ui.Put(level, Ui.L($"Lv.{lvl}", "iv-lvl"), Ui.Bar(within * 100 / 20f), Ui.L($"{total} total assets", "s"));
            rightHost.Add(level);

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
