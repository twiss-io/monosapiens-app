// Knowledge: what Monosapiens knows about each pillar, and where it needs you. Tabs: Knowledge Map (fog map —
// two layouts, Hub (islands around the avatar) and Classic (sorted coverage list), both real data), Notes, Inbox,
// Memory, Files, Inventory. knowledge/note/<folder>/<name> opens that note directly.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class KnowledgePage : Page
    {
        static readonly (string key, string label, string icon)[] TABS = {
            ("fog", "Knowledge Map", "compass"), ("notes", "Notes", "book"), ("inbox", "Inbox", "mail"),
            ("memory", "Memory", "brain"), ("files", "Files", "folder"), ("inventory", "Inventory", "cube"),
        };
        static readonly Dictionary<string, string> PICON = new() { ["01"] = "compass", ["02"] = "eye", ["03"] = "heart", ["04"] = "clock", ["05"] = "users", ["06"] = "bookopen", ["07"] = "briefcase", ["08"] = "award", ["09"] = "trend", ["10"] = "stack", ["11"] = "leaf", ["12"] = "tree" };
        static readonly Dictionary<string, string> NAMES = new() { ["01"] = "Faith", ["02"] = "Identity", ["03"] = "Health", ["04"] = "Time", ["05"] = "People", ["06"] = "Learning", ["07"] = "Career", ["08"] = "Brand", ["09"] = "Work", ["10"] = "Finance", ["11"] = "Lifestyle", ["12"] = "Legacy" };
        static readonly (float x, float y)[] POS = { (50, 12), (70, 18), (84, 34), (88, 54), (80, 74), (64, 87), (44, 90), (26, 80), (13, 62), (11, 42), (20, 24), (34, 13) };

        string tab, view, q = "", dir = "";
        List<JObject> notes = new(), pillars = new();
        JObject mem = new JObject { ["memory"] = new JArray(), ["user"] = new JArray() };
        JObject gap;

        VisualElement body;
        readonly Dictionary<string, Button> tabBtns = new();

        public override void Mount()
        {
            var p0 = Param(0);
            tab = new[] { "notes", "inbox", "memory", "files", "inventory" }.Contains(p0) ? p0 : "fog";
            view = PlayerPrefs.GetString("ms.view.knowledge", "hub");

            var tabsRow = Ui.Row("kn-tabsrow");
            foreach (var (k, l, i) in TABS)
            {
                var kk = k;
                var b = Ui.Pill(l, k == tab, () => { Sfx.Play("tick"); _ = Show(kk); }, i);
                tabBtns[k] = b;
                tabsRow.Add(b);
            }
            Root.Add(Pages.Title("layers", "Knowledge Fog", "A living map of what Monosapiens knows, understands and can help you with.", tabsRow));
            body = Ui.Col("kn-body fill");
            Root.Add(body);
            _ = Show(tab);
            if (p0 == "note" && Param(1) != null && Param(2) != null) OpenNote($"{Param(1)}/{Param(2)}");
        }

        public override void Refresh() => _ = Show(tab);

        static string Folder(string id)
        {
            if (id == "inbox") return "Inbox";
            var s = Regex.Replace(id ?? "", "^\\d{2}-", "").Replace("-", " ");
            return s.Length > 0 ? char.ToUpperInvariant(s[0]) + s.Substring(1) : s;
        }
        static string Name(JObject p) { var id2 = ((string)p["id"] ?? "").PadRight(2).Substring(0, 2); return NAMES.TryGetValue(id2, out var n) ? n : (string)p["title"]; }
        static string Icon(JObject p) { var id2 = ((string)p["id"] ?? "").PadRight(2).Substring(0, 2); return PICON.TryGetValue(id2, out var i) ? i : "star"; }
        static int LvOf(string pid) => (int?)LifeState.Pillar((pid ?? "").PadRight(2).Substring(0, 2))?["level"] ?? 1;

        Task Show(string t)
        {
            tab = t;
            foreach (var kv in tabBtns) Ui.SetOn(kv.Value, kv.Key == t);
            return t switch { "fog" => Fog(), "notes" => Notes(false), "inbox" => Notes(true), "memory" => Memory(), "files" => Files(), _ => Inventory() };
        }

        async Task LoadBase()
        {
            var tn = Api.Get("/api/vault/notes"); var tp = Api.Get("/api/vault/pillars");
            await Task.WhenAll(tn, tp);
            if (!Alive) return;
            notes = tn.Result.ok ? (tn.Result["notes"] as JArray)?.OfType<JObject>().ToList() ?? new() : new();
            pillars = tp.Result.ok ? (tp.Result["pillars"] as JArray)?.OfType<JObject>().ToList() ?? new() : new();
        }

        // ------------------------------------------------------------------------------------------- fog map
        async Task Fog()
        {
            await LoadBase();
            if (!Alive) return;
            body.Clear();
            if (pillars.Count == 0) { body.Add(Ui.Empty("Your vault isn't connected", "Install the Monosapiens profile, then come back.")); return; }

            var sorted = pillars.OrderBy(p => (int?)p["pct"] ?? 0).ToList();
            gap = (gap != null ? pillars.FirstOrDefault(p => (string)p["id"] == (string)gap["id"]) : null) ?? sorted[0];
            int avg = Mathf.RoundToInt((float)pillars.Average(p => (int?)p["pct"] ?? 0));
            int well = pillars.Count(p => ((int?)p["pct"] ?? 0) >= 50);
            int needs = pillars.Count(p => ((int?)p["pct"] ?? 0) < 50);
            int locked = pillars.Count(p => ((int?)p["pct"] ?? 0) < 25);

            var det = await Api.Get($"/api/vault/pillars/{Api.Q((string)gap["id"])}");
            if (!Alive) return;
            var open = det.ok ? (det["onboarding"] as JArray)?.OfType<JObject>().Where(x => string.IsNullOrEmpty((string)x["a"])).ToList() ?? new() : new List<JObject>();

            var sw = Ui.Row("kn-fogsw");
            var hubBtn = Ui.Pill("Hub", view == "hub", () => { Sfx.Play("tick"); view = "hub"; PlayerPrefs.SetString("ms.view.knowledge", "hub"); PlayerPrefs.Save(); _ = Fog(); });
            var classicBtn = Ui.Pill("Classic", view == "classic", () => { Sfx.Play("tick"); view = "classic"; PlayerPrefs.SetString("ms.view.knowledge", "classic"); PlayerPrefs.Save(); _ = Fog(); });
            sw.Add(hubBtn); sw.Add(classicBtn);

            var left = Ui.Col("kn-fogleft", Ui.Row("kn-fogheadrow", Ui.L("Knowledge Map", "h3"), Ui.Grow(), sw),
                view == "hub" ? FogHub() : FogClassic(sorted), CoverageCard(avg, well, needs, locked));
            var right = GapCard(gap, open);
            body.Add(Ui.Row("cols kn-foggrid", left, right));
        }

        VisualElement FogHub()
        {
            var stage = Ui.E("kn-map");
            var glow = Ui.E("kn-coreglow"); Gfx.Bg(glow, Gfx.Glow(220, 1.6f)); stage.Add(glow);
            var lines = new FogLines(); stage.Add(lines);
            var avatar = Ui.Avatar(120); avatar.AddToClassList("kn-core"); stage.Add(avatar);
            stage.Add(Ui.Col("kn-corelabel", Ui.L("Monosapiens", "b"), Ui.L("Your Knowledge Core", "s")));
            for (int i = 0; i < pillars.Count && i < POS.Length; i++)
            {
                var p = pillars[i]; int pct = (int?)p["pct"] ?? 0; bool known = pct >= 25;
                var (x, y) = POS[i];
                lines.Nodes.Add((x, y, known));
                bool sel = gap != null && (string)gap["id"] == (string)p["id"];
                VisualElement node = known ? KnownIsland(p, pct, sel) : FoggedCloud(p, pct, sel);
                node.style.left = Length.Percent(x); node.style.top = Length.Percent(y);
                var pp = p;
                node.AddToClassList("clickable"); node.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); gap = pp; _ = Fog(); });
                stage.Add(node);
            }
            return stage;
        }

        /// <summary>Known pillar: its painted island, a coverage % chip pinned to the corner, name and level.</summary>
        VisualElement KnownIsland(JObject p, int pct, bool sel)
        {
            var wrap = Ui.Col("kn-isle" + (sel ? " sel" : ""));
            var art = Ui.E("kn-isle-art");
            art.Add(Art.Img(Art.Island((string)p["id"]), "kn-isle-img"));
            var chip = Ui.Tag($"{pct}%", "ok"); chip.AddToClassList("kn-isle-chip");
            art.Add(chip);
            wrap.Add(art);
            wrap.Add(Ui.Row("kn-isle-name", Ui.Ic(Icon(p), 13, "gold"), Ui.L(Name(p), "b")));
            wrap.Add(Ui.L($"Lv.{LvOf((string)p["id"])}", "s"));
            return wrap;
        }

        /// <summary>Little-known pillar: a fogged cloud with a drawn lock, name and %.</summary>
        VisualElement FoggedCloud(JObject p, int pct, bool sel)
        {
            var wrap = Ui.Col("kn-fog" + (sel ? " sel" : ""));
            var art = Ui.E("kn-fog-art");
            art.Add(Ui.Ic("cloud", 54, "kn-fog-cloudic"));
            art.Add(new LockIcon(16));
            wrap.Add(art);
            wrap.Add(Ui.L(Name(p), "b"));
            wrap.Add(Ui.Tag($"{pct}%"));
            return wrap;
        }

        VisualElement FogClassic(List<JObject> sorted)
        {
            var card = Ui.Card("kn-foglist", Ui.Head("compass", "Pillars by coverage"));
            var list = Ui.Scroll();
            void Group(string title, string icon, IEnumerable<JObject> items)
            {
                var items2 = items.ToList();
                if (items2.Count == 0) return;
                list.Add(Ui.Row("kn-fogglabel", Ui.Ic(icon, 14, "gold"), Ui.L(title, "field-label")));
                foreach (var p in items2)
                {
                    int pct = (int?)p["pct"] ?? 0;
                    bool sel = gap != null && (string)gap["id"] == (string)p["id"];
                    var row = Ui.Row("mrow click" + (sel ? " on" : ""), Ui.Ic(Icon(p), 16, "gold"), Ui.Col("grow", Ui.L(Name(p), "b"), Ui.Bar(pct)), Ui.L($"{pct}%", "s"));
                    var pp = p;
                    row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); gap = pp; _ = Fog(); });
                    list.Add(row);
                }
            }
            Group("What Monosapiens knows well", "check", sorted.Where(p => ((int?)p["pct"] ?? 0) >= 50).OrderByDescending(p => (int?)p["pct"] ?? 0));
            Group("Where it needs you", "bulb", sorted.Where(p => ((int?)p["pct"] ?? 0) < 50));
            Ui.Put(card, list);
            return card;
        }

        VisualElement CoverageCard(int avg, int well, int needs, int locked) => Ui.Card("kn-cover",
            new Ring(90, avg), Ui.Col("kn-covertext grow", Ui.L("Overall Knowledge Coverage", "h3"), Ui.L($"{well} of {pillars.Count} areas are well understood.", "s")),
            Ui.Stat("layers", well.ToString(), "Well Covered"), Ui.Stat("tree", needs.ToString(), "Needs Context"), Ui.Stat("cloud", locked.ToString(), "Locked"), Ui.Stat("book", notes.Count.ToString(), "Notes"));

        VisualElement GapCard(JObject g, List<JObject> open)
        {
            int pct = (int?)g["pct"] ?? 0; string nm = Name(g);
            var card = Ui.Card("kn-gap", Ui.Tag("● KNOWLEDGE GAP", "gold"),
                Ui.Row("", Ui.Ic(Icon(g), 22, "gold"), Ui.L(nm, "h2")),
                Ui.L($"I know {pct}% about this area.", "sub"), Ui.Bar(pct),
                Ui.Note(pct < 25 ? $"My understanding of your {nm.ToLowerInvariant()} is still limited. Teach me more so I can give better recommendations." : "I have a good start here. A few more answers will sharpen my advice."));
            var why = Ui.Card("", Ui.Head("star", "What I'd like to know"));
            var whyList = Ui.Col("kn-why");
            foreach (var qx in open.Take(5)) whyList.Add(Ui.Row("", Ui.Ic("check", 14, "ok"), Ui.L((string)qx["q"], "grow")));
            if (open.Count == 0) whyList.Add(Ui.Note("All of this pillar's questions are answered. Notes and conversation keep adding to it."));
            Ui.Put(why, whyList);
            Ui.Put(card, why);
            Ui.Put(card, Ui.Primary("Teach Monosapiens More →", () => { Sfx.Play("tick"); App.Ask(open.Count > 0 ? $"Ask me about my {nm.ToLowerInvariant()}. Start with: {(string)open[0]["q"]}" : $"Help me deepen my {nm} pillar."); }, "book"));
            Ui.Put(card, Ui.L("Suggested ways to add context", "field-label"));
            Ui.Put(card, Ui.Row("kn-ways",
                Ui.Btn("Chat & Share", () => { Sfx.Play("tick"); App.Ask($"Here's something about my {nm.ToLowerInvariant()}: "); }, "btn", "chat"),
                Ui.Btn("Upload Files", () => { Sfx.Play("tick"); _ = Show("files"); }, "btn", "folder"),
                Ui.Btn("Connect Sources", () => { Sfx.Play("tick"); Router.Go("plugins/connectors"); }, "btn", "compass")));
            return card;
        }

        // ------------------------------------------------------------------------------------------- notes / inbox
        async Task Notes(bool inbox)
        {
            await LoadBase();
            if (!Alive) return;
            body.Clear();
            var card = Ui.Card("kn-list");
            var bar = Ui.Row("kn-bar");
            var listHost = Ui.Scroll("kn-listhost");
            var searchF = Ui.Field(q, "Search notes…", false, "kn-search");
            searchF.RegisterValueChangedCallback(e => { q = (e.newValue ?? "").Trim().ToLowerInvariant(); RenderNoteList(inbox, listHost); });
            var addBtn = Ui.Btn(inbox ? "New capture" : "New note", () => { Sfx.Play("tick"); NewNote(inbox ? "inbox" : null); }, "btn gold", "plus");
            bar.Add(searchF); bar.Add(Ui.Grow()); bar.Add(addBtn);
            Ui.Put(card, bar, listHost);
            body.Add(card);
            RenderNoteList(inbox, listHost);
        }

        void RenderNoteList(bool inbox, VisualElement host)
        {
            host.Clear();
            var list = notes.Where(n => (((string)n["folder"]) == "inbox") == inbox && (q == "" || ((string)n["title"] ?? "").ToLowerInvariant().Contains(q))).ToList();
            if (list.Count == 0)
            {
                host.Add(Ui.Empty(inbox ? "Inbox is empty" : (notes.Count > 0 ? "Nothing matches" : "No notes yet"),
                    inbox ? "Quick captures land here until they're filed into a pillar." : "Notes live inside your pillars. Write one, or tell Monosapiens something worth keeping.", inbox ? "mail" : "book"));
                host.Add(Ui.Btn(inbox ? "Remember this →" : "Make a note →", () => { Sfx.Play("tick"); App.Ask(inbox ? "Remember this: " : "Make a note: "); }, "link"));
                return;
            }
            foreach (var g in list.GroupBy(n => (string)n["folder"]).OrderBy(x => x.Key))
            {
                host.Add(Ui.L(Folder(g.Key), "field-label"));
                foreach (var n in g)
                {
                    var nn = n;
                    var row = Ui.Row("mrow kn-noterow");
                    row.Add(Ui.Ic("book", 16));
                    var title = Ui.L((string)nn["title"], "grow click");
                    title.AddToClassList("clickable"); title.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); OpenNote((string)nn["id"]); });
                    row.Add(title);
                    row.Add(Ui.L(string.IsNullOrEmpty((string)nn["updated"]) ? "" : Ui.When((string)nn["updated"]), "s"));
                    if (inbox)
                    {
                        var options = new List<(string value, string label)> { ("", "File to…") };
                        options.AddRange(pillars.Select(p => ((string)p["id"], (string)p["title"])));
                        var dd = new DropdownField(options.Select(o => o.label).ToList(), 0);
                        Ui.Cls(dd, "field select kn-filesel");
                        dd.RegisterValueChangedCallback(e => { if (dd.index > 0) { Sfx.Play("tick"); _ = MoveNote(nn, options[dd.index].value); } });
                        row.Add(dd);
                    }
                    host.Add(row);
                }
            }
        }

        async void OpenNote(string id)
        {
            var parts = (id ?? "").Split('/'); if (parts.Length < 2) return;
            var folder = parts[0]; var name = parts[1];
            var r = await Api.Get($"/api/vault/notes/{Api.Q(folder)}/{Api.Q(name)}");
            if (!Alive) return;
            if (!r.ok) { Toasts.Show(r.message, true); return; }
            var n = r.data as JObject;
            var fields = new List<DrawerField> {
                new DrawerField { id = "title", label = "Title", value = (string)n["title"] },
                new DrawerField { id = "body", label = "Note", type = "textarea", rows = 18, value = (string)n["body"] },
            };
            Drawer.Open(Folder(folder), fields,
                async vals =>
                {
                    var res = await Api.Put($"/api/vault/notes/{Api.Q(folder)}/{Api.Q(name)}", new JObject { ["title"] = vals["title"], ["body"] = vals["body"], ["version"] = (string)n["version"] });
                    if (!Alive) return true;
                    if (!res.ok) { if (!res.conflict) Toasts.Show(res.message, true); return res.conflict; }
                    Toasts.Show("Saved"); await Show(tab); return true;
                },
                async () =>
                {
                    var res = await Api.Delete($"/api/vault/notes/{Api.Q(folder)}/{Api.Q(name)}?version={Api.Q((string)n["version"])}");
                    Toasts.Show(res.ok ? "Moved to the vault's trash" : res.message, !res.ok);
                    await Show(tab);
                },
                deleteConfirm: "Delete this note? It moves to the vault's .trash folder.");
        }

        async void NewNote(string folder)
        {
            if (pillars.Count == 0) await LoadBase();
            if (!Alive) return;
            var options = new List<(string, string)> { ("inbox", "Inbox (file it later)") };
            options.AddRange(pillars.Select(p => ((string)p["id"], (string)p["title"])));
            var fields = new List<DrawerField> {
                new DrawerField { id = "folder", label = "Where", type = "select", value = folder ?? "inbox", options = options },
                new DrawerField { id = "title", label = "Title", value = "", placeholder = "Sleep experiment" },
                new DrawerField { id = "body", label = "Note", type = "textarea", rows = 14, value = "" },
            };
            Drawer.Open("New note", fields,
                async vals =>
                {
                    if (string.IsNullOrWhiteSpace(vals["title"])) { Toasts.Show("Give the note a title.", true); return false; }
                    var r = await Api.Post("/api/vault/notes", new JObject { ["folder"] = vals["folder"], ["title"] = vals["title"], ["body"] = vals["body"] });
                    if (!Alive) return true;
                    if (!r.ok) { Toasts.Show(r.message, true); return false; }
                    Toasts.Show("Note saved"); await Show(tab); return true;
                });
        }

        async Task MoveNote(JObject n, string to)
        {
            var parts = ((string)n["id"]).Split('/'); var folder = parts[0]; var name = parts.Length > 1 ? parts[1] : "";
            var cur = await Api.Get($"/api/vault/notes/{Api.Q(folder)}/{Api.Q(name)}");
            if (!Alive) return;
            if (!cur.ok) { Toasts.Show(cur.message, true); return; }
            var r = await Api.Post($"/api/vault/notes/{Api.Q(folder)}/{Api.Q(name)}/move", new JObject { ["to"] = to, ["version"] = (string)cur["version"] });
            if (!Alive) return;
            Toasts.Show(r.ok ? $"Filed into {Folder(to)}" : r.message, !r.ok);
            await Show("inbox");
        }

        // ------------------------------------------------------------------------------------------- memory
        async Task Memory()
        {
            var r = await Api.Get("/api/memory");
            if (!Alive) return;
            body.Clear();
            if (!r.ok) { body.Add(Ui.Empty("Couldn't read Monosapiens's memory", r.message)); return; }
            mem = r.data as JObject ?? mem;
            body.Add(Ui.Row("cols kn-memgrid", MemBlock("user", "About you", "What Monosapiens keeps in mind about you in every conversation."),
                MemBlock("memory", "Monosapiens's own notes", "Things it noted to work better with you.")));
        }

        VisualElement MemBlock(string target, string title, string hint)
        {
            var card = Ui.Card("kn-memblock", Ui.Head(target == "user" ? "user" : "brain", title, Ui.Btn("Add", () => { Sfx.Play("tick"); EditMem(target, null); }, "btn", "plus")));
            Ui.Put(card, Ui.Note(hint));
            var list = Ui.Scroll();
            var arr = (mem[target] as JArray)?.ToList() ?? new List<JToken>();
            foreach (var m in arr)
            {
                var mm = (string)m;
                var row = Ui.Row("mrow click", Ui.L(mm, "grow"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); EditMem(target, mm); });
                list.Add(row);
            }
            if (arr.Count == 0) list.Add(Ui.Note("Nothing yet."));
            Ui.Put(card, list);
            return card;
        }

        void EditMem(string target, string old)
        {
            var fields = new List<DrawerField> { new DrawerField { id = "content", label = target == "user" ? "About you" : "Note for Monosapiens", type = "textarea", rows = 5, value = old ?? "" } };
            Drawer.Open(old != null ? "Edit memory" : "Add to memory", fields,
                async vals =>
                {
                    var content = (vals["content"] ?? "").Trim();
                    if (content == "") { Toasts.Show("Write something to remember.", true); return false; }
                    var r = old != null ? await Api.Put("/api/memory", new JObject { ["target"] = target, ["old"] = old, ["content"] = content })
                                        : await Api.Post("/api/memory", new JObject { ["target"] = target, ["content"] = content });
                    if (!Alive) return true;
                    if (!r.ok) { if (!r.conflict) Toasts.Show(r.message, true); await Memory(); return r.conflict; }
                    Toasts.Show("Memory updated"); await Memory(); return true;
                },
                old != null ? (Func<Task>)(async () =>
                {
                    var r = await Api.Delete("/api/memory", new JObject { ["target"] = target, ["old"] = old });
                    Toasts.Show(r.ok ? "Forgotten" : r.message, !r.ok);
                    await Memory();
                }) : null,
                deleteLabel: "Forget", deleteConfirm: old != null ? "Make Monosapiens forget this?" : null);
        }

        // ------------------------------------------------------------------------------------------- files
        async Task Files()
        {
            var r = await Api.Get($"/api/vault/files?dir={Api.Q(dir)}");
            if (!Alive) return;
            body.Clear();
            if (!r.ok) { dir = ""; body.Add(Ui.Empty("Couldn't open that folder", r.message)); return; }

            var card = Ui.Card("kn-files");
            var bar = Ui.Row("kn-bar");
            var crumbs = Ui.Row("kn-crumbs");
            crumbs.Add(CrumbBtn("Vault", ""));
            var rd = (string)r["dir"] ?? "";
            if (!string.IsNullOrEmpty(rd))
            {
                var acc = "";
                foreach (var part in rd.Split('/')) { acc = acc == "" ? part : acc + "/" + part; crumbs.Add(CrumbBtn(part, acc)); }
            }
            bar.Add(crumbs); bar.Add(Ui.Grow());
            var pathField = Ui.Field("", "Paste a file path to upload…", false, "kn-uploadpath");
            var uploadBtn = Ui.Btn("Upload", null, "btn gold", "plus");
            uploadBtn.clicked += async () =>
            {
                Sfx.Play("tick");
                var path = pathField.value.Trim().Trim('"');
                if (path == "" || !System.IO.File.Exists(path)) { Toasts.Show("That file path doesn't exist.", true); return; }
                try
                {
                    var bytes = System.IO.File.ReadAllBytes(path);
                    var name = System.IO.Path.GetFileName(path);
                    var res = await Api.Call("POST", "/api/vault/upload?name=" + Api.Q(name), null, bytes);
                    if (!Alive) return;
                    Toasts.Show(res.ok ? $"Uploaded {name}" : res.message, !res.ok);
                    if (res.ok) { dir = "inbox/files"; await Files(); }
                }
                catch (Exception ex) { Toasts.Show("Upload failed: " + ex.Message, true); }
            };
            bar.Add(pathField); bar.Add(uploadBtn);
            Ui.Put(card, bar);

            var list = Ui.Scroll();
            var files = (r["files"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            foreach (var f in files)
            {
                bool isDir = (bool?)f["dir"] == true;
                var row = Ui.Row("mrow" + (isDir ? " click" : ""), Ui.Ic(isDir ? "folder" : "book", 16), Ui.L((string)f["name"], "grow"));
                var size = (long?)f["size"];
                if (size != null) row.Add(Ui.L(size.Value < 10240 ? $"{size.Value / 1024f:0.0} KB" : $"{size.Value / 1024} KB", "s"));
                if (isDir) { var path = (string)f["path"]; row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); dir = path; _ = Files(); }); }
                list.Add(row);
            }
            if (files.Count == 0) list.Add(Ui.Note("Empty folder."));
            Ui.Put(card, list);
            Ui.Put(card, Ui.Note("Uploads go to inbox/files, where Monosapiens can read them."));
            body.Add(card);
        }

        VisualElement CrumbBtn(string label, string path) => Ui.Btn(label, () => { Sfx.Play("tick"); dir = path; _ = Files(); }, "pill");

        // ------------------------------------------------------------------------------------------- inventory
        async Task Inventory()
        {
            await LoadBase();
            if (!Alive) return;
            var tpl = Api.Get("/api/plugins"); var ta = Api.Get("/api/automations"); var tf = Api.Get("/api/vault/files?dir=inbox/files"); var tpp = Api.Get("/api/vault/people");
            await Task.WhenAll(tpl, ta, tf, tpp);
            if (!Alive) return;
            int skills = tpl.Result.ok ? (tpl.Result["skills"] as JArray)?.OfType<JObject>().Count(s => (bool?)s["enabled"] == true) ?? 0 : 0;
            int tools = tpl.Result.ok ? (tpl.Result["tools"] as JArray)?.OfType<JObject>().Count(s => (bool?)s["enabled"] == true) ?? 0 : 0;
            int fileCount = tf.Result.ok ? (tf.Result["files"] as JArray)?.Count ?? 0 : 0;
            int autos = ta.Result.ok ? (ta.Result["automations"] as JArray)?.Count ?? 0 : 0;
            int people = tpp.Result.ok ? (tpp.Result["people"] as JArray)?.Count ?? 0 : 0;

            body.Clear();
            var tiles = new (string icon, string label, int n, Action go)[] {
                ("book", "Notes", notes.Count, () => { Sfx.Play("tick"); _ = Show("notes"); }),
                ("folder", "Documents", fileCount, () => { Sfx.Play("tick"); _ = Show("files"); }),
                ("tool", "Tools", tools, () => { Sfx.Play("tick"); Router.Go("plugins/tools"); }),
                ("zap", "Skills", skills, () => { Sfx.Play("tick"); Router.Go("plugins/skills"); }),
                ("clock", "Automations", autos, () => { Sfx.Play("tick"); Router.Go("automations"); }),
                ("users", "People", people, () => { Sfx.Play("tick"); Router.Go("people"); }),
            };
            var hero = Ui.Card("kn-ivhero", Ui.Ic("book", 50, "gold"), Ui.L("Monosapiens Knowledge Library", "b"), Ui.L($"{notes.Count + fileCount} items", "s"),
                Ui.Primary("Open →", () => { Sfx.Play("tick"); _ = Show("notes"); }));
            var grid = Ui.E("kn-ivtiles");
            foreach (var (icon, label, n, go) in tiles)
            {
                var t = Ui.Card("kn-ivtile", Ui.Ic(icon, 26, "gold"), Ui.L(label, "b"), Ui.L(n.ToString(), "s"));
                t.AddToClassList("clickable"); t.RegisterCallback<ClickEvent>(ev => go());
                grid.Add(t);
            }
            var recentNote = notes.OrderByDescending(n => (string)n["updated"] ?? "").FirstOrDefault();
            var recent = Ui.Card("kn-ivrecent", Ui.Head("book", "Recent Acquisition"));
            if (recentNote != null)
            {
                var rn = recentNote;
                Ui.Put(recent, Ui.Ic("book", 40, "gold"), Ui.L((string)rn["title"], "b"),
                    Ui.L(Folder((string)rn["folder"]) + (string.IsNullOrEmpty((string)rn["updated"]) ? "" : " · " + Ui.When((string)rn["updated"])), "s"),
                    Ui.Btn("View →", () => { Sfx.Play("tick"); OpenNote((string)rn["id"]); }, "btn"));
            }
            else Ui.Put(recent, Ui.Note("Your newest note shows here."));
            body.Add(Ui.Row("cols kn-ivgrid", hero, grid, recent));
        }

        // ------------------------------------------------------------------------------------------- drawn fog-map pieces
        /// <summary>Small drawn padlock for fogged knowledge areas (there's no "lock" glyph in the v0 icon set).</summary>
        class LockIcon : VisualElement
        {
            public LockIcon(float size = 16)
            {
                style.width = size; style.height = size;
                AddToClassList("kn-lock");
                pickingMode = PickingMode.Ignore;
                generateVisualContent += Draw;
            }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0) return;
                var p = mgc.painter2D;
                var c = new Color(1f, 0.87f, 0.68f, 0.95f);
                p.strokeColor = c; p.fillColor = c; p.lineWidth = Mathf.Max(1f, r.width * 0.13f);
                var shackle = new Vector2(r.center.x, r.y + r.height * 0.38f);
                p.BeginPath(); Svg.Ellipse(p, shackle, r.width * 0.24f, r.height * 0.26f); p.Stroke();
                var body = new Rect(r.x + r.width * 0.12f, r.y + r.height * 0.42f, r.width * 0.76f, r.height * 0.52f);
                p.BeginPath(); Svg.RoundRect(p, body, r.width * 0.16f); p.Fill();
            }
        }

        /// <summary>Faint lines from the avatar core to every island / fog node, so the map reads as one linked whole.</summary>
        class FogLines : VisualElement
        {
            public List<(float x, float y, bool known)> Nodes = new();
            public FogLines() { pickingMode = PickingMode.Ignore; AddToClassList("kn-fog-lines"); generateVisualContent += Draw; }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0) return;
                var p = mgc.painter2D;
                var center = new Vector2(r.width * 0.5f, r.height * 0.5f);
                foreach (var n in Nodes)
                {
                    p.strokeColor = n.known ? new Color(1f, .82f, .56f, .4f) : new Color(.79f, .70f, 1f, .22f);
                    p.lineWidth = 1.5f;
                    p.BeginPath(); p.MoveTo(center); p.LineTo(new Vector2(r.width * n.x / 100f, r.height * n.y / 100f)); p.Stroke();
                }
            }
        }
    }
}
