// Plugins: everything Monosapiens can use. Same data/actions as server/hud/pages/plugins.js (+ the PP_TABS/cx*
// functions in index.html): Connectors (via Nous Portal), Skills, Skill catalogue (hub), Tools, MCP servers,
// Add-ons (plugins). Overview mirrors the Inventory mockup: a toolkit hero, 6 tiles with live counts, a spotlight.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class PluginsPage : Page
    {
        static readonly (string key, string label, string icon, string sub)[] TILES =
        {
            ("skills", "Skills", "zap", "What it knows how to do"),
            ("hub", "Skill catalogue", "bookopen", "Find and install more"),
            ("tools", "Tools", "tool", "What it can reach"),
            ("connectors", "Connectors", "compass", "Your apps, via Nous Portal"),
            ("mcp", "MCP servers", "layers", "Your own tool servers"),
            ("plugins", "Add-ons", "cube", "Back-ends inside Hermes"),
        };
        static readonly (string key, string label)[] FILTERS = { ("all", "All"), ("skills", "Skills"), ("tools", "Tools"), ("connections", "Connections"), ("addons", "Add-ons") };
        static readonly Dictionary<string, string[]> GROUPS = new()
        {
            ["all"] = null, ["skills"] = new[] { "skills", "hub" }, ["tools"] = new[] { "tools", "mcp" },
            ["connections"] = new[] { "connectors" }, ["addons"] = new[] { "plugins" },
        };
        static readonly (string key, string label)[] TABS =
        {
            ("connectors", "Connectors"), ("skills", "Skills"), ("hub", "Skill catalogue"),
            ("tools", "Tools"), ("mcp", "MCP servers"), ("plugins", "Add-ons"),
        };
        static readonly Dictionary<string, string> KIND = new() { ["skills"] = "skill", ["tools"] = "tool", ["plugins"] = "plugin" };
        static readonly Dictionary<string, string> HELP = new()
        {
            ["skills"] = "What Monosapiens knows how to do. Switch one off and it stops using it.",
            ["tools"] = "What Monosapiens can reach: the web, files, images, your Mac. Off means it can't use that at all.",
            ["plugins"] = "Add-ons inside Hermes. Most are back-ends that switch on by themselves when you add their key.",
        };

        static string NiceId(string id)
        {
            var s = Regex.Replace(id ?? "", "_mcp$", "");
            s = s.Replace("_", " ");
            return CultureInfo.InvariantCulture.TextInfo.ToTitleCase(s.ToLowerInvariant());
        }

        VisualElement body;
        string filter = "all";

        public override void Mount()
        {
            body = Ui.E("plugins-body fill");
            var tab = Param(0);
            if (tab == null || !TABS.Any(t => t.key == tab)) BuildOverview();
            else BuildDetail(tab);
        }

        // ---------------------------------------------------------------------------------------- overview
        bool ovLoaded;
        JArray ovSkills, ovTools, ovAddons;
        int ovConn, ovConnTotal, ovMcp;
        bool ovOk;
        JObject ovSpot;
        Dictionary<string, Button> filterPills;

        async void BuildOverview()
        {
            Root.Clear();
            filterPills = new Dictionary<string, Button>();
            var filterRow = Ui.Row("plugins-filters");
            foreach (var (key, label) in FILTERS)
            {
                var k = key;
                var pill = Ui.Pill(label, filter == key, null);
                pill.clicked += () => { Sfx.Play("tick"); filter = k; foreach (var kv in filterPills) Ui.SetOn(kv.Value, kv.Key == k); DrawOverview(); };
                filterPills[key] = pill;
                filterRow.Add(pill);
            }
            Root.Add(Pages.Title("cube", "Plugins", "Your skills, tools and connections.", filterRow));
            Root.Add(body);
            body.Add(Pages.Loading());

            var t = new[] { Api.Get("/api/plugins"), Api.Get("/api/connectors"), Api.Get("/api/mcp") };
            await System.Threading.Tasks.Task.WhenAll(t);
            if (!Alive) return;
            var (pr, cr, mr) = (t[0].Result, t[1].Result, t[2].Result);
            ovOk = pr.ok;
            ovSkills = pr.ok ? pr["skills"] as JArray ?? new JArray() : null;
            ovTools = pr.ok ? pr["tools"] as JArray ?? new JArray() : null;
            ovAddons = pr.ok ? pr["plugins"] as JArray ?? new JArray() : null;
            ovConn = cr.ok ? (cr["connectors"] as JArray)?.Count(c => (bool?)c["connected"] == true) ?? 0 : 0;
            ovConnTotal = cr.ok ? (cr["connectors"] as JArray)?.Count ?? 0 : 0;
            ovMcp = mr.ok ? (mr["servers"] as JArray)?.Count ?? 0 : 0;
            var mine = ovSkills?.OfType<JObject>().Where(s => (string)s["group"] == "monosapiens").ToList();
            ovSpot = mine != null && mine.Count > 0 ? mine[DateTime.Today.Day % mine.Count] : null;
            ovLoaded = true;
            DrawOverview();
        }

        void DrawOverview()
        {
            body.Clear();
            if (!ovLoaded) { body.Add(Pages.Loading()); return; }

            string On(JArray arr) => arr == null ? "…" : $"{arr.Count(x => (bool?)x["enabled"] == true)} on";
            var counts = new Dictionary<string, string>
            {
                ["skills"] = On(ovSkills), ["tools"] = On(ovTools), ["plugins"] = On(ovAddons),
                ["hub"] = "Browse", ["connectors"] = ovConnTotal > 0 || ovConn > 0 ? $"{ovConn} of {ovConnTotal}" : "—", ["mcp"] = $"{ovMcp} added",
            };
            int total = (ovSkills?.Count(x => (bool?)x["enabled"] == true) ?? 0) + (ovTools?.Count(x => (bool?)x["enabled"] == true) ?? 0)
                + (ovAddons?.Count(x => (bool?)x["enabled"] == true) ?? 0) + ovConn + ovMcp;

            var hero = Ui.Card("plugins-hero", Ui.Ic("cube", 40, "gold"), Ui.L("Monosapiens Toolkit", "h2"),
                Ui.L(ovOk ? $"{total} switched on" : "Loading…", "s"),
                Ui.Btn("Open →", () => { Sfx.Play("tick"); Router.Go("plugins/skills"); }, "btn gold"));

            var tiles = Ui.E("plugins-tiles");
            var show = GROUPS[filter];
            foreach (var (key, label, icon, sub) in TILES)
            {
                if (show != null && !show.Contains(key)) continue;
                var k = key;
                var tile = Ui.Card("plugins-tile", Ui.Ic(icon, 22, "gold"), Ui.L(label, "b"), Ui.L(counts.TryGetValue(k, out var c) ? c : "…", "s"), Ui.L(sub, "note"));
                tile.AddToClassList("clickable"); tile.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("plugins/" + k); });
                tiles.Add(tile);
            }

            VisualElement spotBody;
            if (ovSpot != null)
            {
                var name = Regex.Replace((string)ovSpot["name"] ?? "", "^ms-", "").Replace("-", " ");
                name = CultureInfo.InvariantCulture.TextInfo.ToTitleCase(name);
                bool spotOn = (bool?)ovSpot["enabled"] == true;
                spotBody = Ui.Col("", Ui.Ic("zap", 36, "gold"), Ui.L(name, "b"), Ui.L((string)ovSpot["description"], "note"),
                    Ui.Tag(spotOn ? "Switched on" : "Switched off", spotOn ? "ok" : "bad"),
                    Ui.Btn("View all skills →", () => { Sfx.Play("tick"); Router.Go("plugins/skills"); }, "btn"));
            }
            else spotBody = Ui.Note("One of Monosapiens's own skills shows here.");
            var spotlight = Ui.Card("plugins-spotlight", Ui.Head("star", "Spotlight"), spotBody);

            body.Add(Ui.Row("plugins-overview", Ui.Col("plugins-main grow", hero, tiles), spotlight));
        }

        // ---------------------------------------------------------------------------------------- detail
        JObject pluginsData;

        async void BuildDetail(string tab)
        {
            Root.Clear();
            var back = Ui.Btn("← All plugins", () => { Sfx.Play("tick"); Router.Go("plugins"); }, "btn");
            Root.Add(Pages.Title("cube", TABS.First(t => t.key == tab).label, "Your skills, tools and connections.", back));
            var tabsRow = Pages.Tabs(TABS, tab, k => Router.Go("plugins/" + k), out _);
            Root.Add(tabsRow);
            Root.Add(body);
            body.Clear();
            body.Add(Pages.Loading());

            switch (tab)
            {
                case "connectors": await DrawConnectors(); break;
                case "hub": DrawHub(); break;
                case "mcp": await DrawMcp(); break;
                default: await DrawList(tab); break;
            }
        }

        async System.Threading.Tasks.Task DrawList(string tab)
        {
            var r = await Api.Get("/api/plugins");
            if (!Alive) return;
            if (!r.ok) { body.Clear(); body.Add(Ui.Empty("Couldn't reach Hermes", r.message)); return; }
            pluginsData = r.data as JObject;
            var search = Ui.Field("", "Search…", false, "plugins-search");
            var list = Ui.Scroll();

            void Draw()
            {
                list.Clear();
                var q = (search.value ?? "").ToLowerInvariant();
                var rows = (pluginsData?[tab] as JArray)?.OfType<JObject>()
                    .Where(x => string.IsNullOrEmpty(q) || ((string)x["name"] + " " + (string)x["description"] + " " + (string)x["group"]).ToLowerInvariant().Contains(q))
                    .ToList() ?? new List<JObject>();
                if (rows.Count == 0) { list.Add(Ui.Note($"Nothing matches \"{search.value}\".")); return; }
                foreach (var g in rows.GroupBy(x => (string)x["group"] ?? "").OrderBy(g => g.Key == "monosapiens" || g.Key == "user" ? 0 : 1).ThenBy(g => g.Key))
                {
                    list.Add(Ui.L(g.Key, "plugins-group"));
                    var grid = Ui.E("plugins-grid");
                    foreach (var row in g) grid.Add(PluginRow(row, tab, Draw));
                    list.Add(grid);
                }
            }
            search.RegisterValueChangedCallback(_ => Draw());
            body.Clear();
            body.Add(Ui.Note(HELP.TryGetValue(tab, out var h) ? h : ""));
            body.Add(search);
            body.Add(list);
            Draw();
        }

        VisualElement PluginRow(JObject row, string tab, Action onChanged)
        {
            bool enabled = (bool?)row["enabled"] == true;
            var card = Ui.Col("plugins-item" + (enabled ? "" : " off"));
            card.Add(Ui.L((string)row["name"], "b"));
            var desc = (string)row["description"];
            if (!string.IsNullOrEmpty(desc)) card.Add(Ui.L(desc.Length > 170 ? desc.Substring(0, 167) + "…" : desc, "note"));
            var note = (string)row["note"];
            if (!string.IsNullOrEmpty(note)) card.Add(Ui.Tag(note, "gold"));
            var sw = new Button(null); Ui.Cls(sw, "plugins-switch" + (enabled ? " on" : "")); sw.Add(Ui.E("plugins-thumb"));
            sw.clicked += async () =>
            {
                Sfx.Play("tick"); sw.SetEnabled(false);
                var r = await Api.Post("/api/plugins/toggle", new JObject { ["kind"] = KIND[tab], ["id"] = (string)row["id"], ["enabled"] = !enabled });
                if (!Alive) return;
                sw.SetEnabled(true);
                if (r.ok) { row["enabled"] = !enabled; Toasts.Show($"{(string)row["name"]} {(!enabled ? "on" : "off")}"); onChanged(); }
                else Toasts.Show(r.message ?? "Hermes didn't make that change.", true);
            };
            card.Add(sw);
            return card;
        }

        async System.Threading.Tasks.Task DrawConnectors()
        {
            var r = await Api.Get("/api/connectors");
            if (!Alive) return;
            body.Clear();
            if (!r.ok) { body.Add(Ui.Empty("Couldn't list connectors", r.message)); return; }
            bool nous = (bool?)r["nous"] == true;
            var cons = (r["connectors"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            if (!nous)
            {
                var signIn = Ui.Btn("Sign in to Nous Portal", async () =>
                {
                    Sfx.Play("tick");
                    var res = await Api.Post("/api/connections/open-setup", new JObject { ["screen"] = "models" });
                    Toasts.Show(res.ok ? "Monosapiens Setup opened: choose Nous Portal." : res.message, !res.ok);
                }, "btn gold");
                body.Add(Ui.Card("plugins-nous", Ui.Row("", Ui.Ic("zap", 20, "gold"), Ui.Col("grow", Ui.L("Sign in to Nous Portal to use connectors", "b"),
                    Ui.L($"These {cons.Count} app connectors run through Nous Portal, from the makers of Hermes. Sign in once, then connect any app below.", "note"))), signIn));
            }
            var grid = Ui.E("plugins-grid");
            foreach (var c in cons)
            {
                bool connected = (bool?)c["connected"] == true;
                var id = (string)c["id"];
                var item = Ui.Col("plugins-item" + (connected ? "" : " off"), Ui.L(NiceId(id), "b"), Ui.Tag(connected ? "Connected" : "Not connected", connected ? "ok" : null));
                var btn = Ui.Btn(connected ? "Manage" : "Connect", null, connected ? "btn" : "btn gold");
                btn.clicked += async () =>
                {
                    Sfx.Play("tick");
                    if (connected) { ManageConnector(id); return; }
                    var res = await Api.Post($"/api/connectors/{Api.Q(id)}/connect", new JObject());
                    if (!Alive) return;
                    if (res.ok) Toasts.Show($"Sign in to {NiceId(id)} in the browser window that just opened. This page updates when you're done.");
                    else Toasts.Show((string)res["needs"] == "nous" ? "Sign in to Nous Portal first (button at the top)." : res.message, true);
                };
                item.Add(btn);
                grid.Add(item);
            }
            body.Add(grid);
        }

        void ManageConnector(string app)
        {
            var fields = new List<DrawerField>
            {
                new DrawerField { id = "alias", label = "Account name (leave empty for the main one)", value = "" },
                new DrawerField { id = "to", label = "Rename it to", value = "", placeholder = "work" },
            };
            Drawer.Open(NiceId(app), fields,
                onSave: async v =>
                {
                    var r = await Api.Post($"/api/connectors/{Api.Q(app)}/rename", new JObject { ["name"] = string.IsNullOrEmpty(v["alias"]) ? "default" : v["alias"], ["to"] = v["to"] });
                    if (!r.ok) { Toasts.Show(r.message, true); return false; }
                    Toasts.Show("Renamed"); if (Alive) await DrawConnectors();
                    return true;
                },
                onDelete: async () =>
                {
                    var r = await Api.Post($"/api/connectors/{Api.Q(app)}/disconnect", new JObject());
                    Toasts.Show(r.ok ? $"{NiceId(app)} disconnected" : r.message, !r.ok);
                    if (Alive) await DrawConnectors();
                },
                deleteLabel: "Disconnect", deleteConfirm: $"Disconnect {NiceId(app)}? Monosapiens loses access to it.",
                extra: panel =>
                {
                    panel.Add(Ui.Note("Add another account: press Connect again with a different name. Disconnect removes the named account (or the main one)."));
                    panel.Add(Ui.Btn("Connect another account", async () =>
                    {
                        Sfx.Play("tick");
                        var r = await Api.Post($"/api/connectors/{Api.Q(app)}/connect", new JObject { ["alias"] = "second" });
                        Toasts.Show(r.ok ? "Finish signing in in your browser." : r.message, !r.ok);
                    }, "btn"));
                });
        }

        void DrawHub()
        {
            body.Clear();
            body.Add(Ui.Note("Skills teach Monosapiens new abilities. Search thousands from skills.sh, GitHub and other catalogues; Hermes scans each one before installing."));
            var bar = Ui.Row("plugins-hub-bar");
            var q = Ui.Field("", "Search the skill catalogue: notion, invoices, travel…", false, "grow");
            var go = Ui.Btn("Search", null, "btn gold");
            bar.Add(q); bar.Add(go);
            body.Add(bar);
            var results = Ui.E("plugins-grid");
            body.Add(results);

            async void Search()
            {
                var query = (q.value ?? "").Trim();
                if (query.Length < 2) return;
                Sfx.Play("tick");
                results.Clear(); results.Add(Ui.Note("Searching…"));
                var r = await Api.Get("/api/skills/hub?q=" + Uri.EscapeDataString(query));
                if (!Alive) return;
                results.Clear();
                if (!r.ok) { results.Add(Ui.Empty("Search failed", r.message)); return; }
                var rows = (r["results"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
                if (rows.Count == 0) { results.Add(Ui.Note("No skills found.")); return; }
                foreach (var x in rows)
                {
                    var id = (string)x["id"];
                    var item = Ui.Col("plugins-item", Ui.L((string)x["name"], "b"), Ui.L((string)x["description"], "note"),
                        Ui.Tag((string)x["source"] + (!string.IsNullOrEmpty((string)x["trust"]) ? " · " + (string)x["trust"] : "")));
                    var install = Ui.Btn("Install", null, "btn gold");
                    install.clicked += async () =>
                    {
                        Sfx.Play("tick");
                        if (!await Confirm.Ask($"Install \"{id}\"? Skills can run code. Hermes scans it first.")) return;
                        var lbl = install.Q<Label>(className: "btn-label");
                        install.SetEnabled(false); if (lbl != null) lbl.text = "Installing…";
                        var res = await Api.Post("/api/skills/hub/install", new JObject { ["id"] = id });
                        if (!Alive) return;
                        install.SetEnabled(true); if (lbl != null) lbl.text = res.ok ? "Installed ✓" : "Install";
                        Toasts.Show(res.ok ? "Installed. It shows under Skills." : res.message, !res.ok);
                    };
                    item.Add(install);
                    results.Add(item);
                }
            }
            go.clicked += Search;
            q.RegisterCallback<KeyDownEvent>(e => { if (e.keyCode == KeyCode.Return || e.keyCode == KeyCode.KeypadEnter) Search(); });
        }

        async System.Threading.Tasks.Task DrawMcp()
        {
            var r = await Api.Get("/api/mcp");
            if (!Alive) return;
            body.Clear();
            body.Add(Ui.Note("MCP servers plug outside tools into Monosapiens (a database, GitHub, your own service). Add one by its web address."));
            var rows = r.ok ? (r["servers"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            if (rows.Count == 0) body.Add(Ui.Note("No MCP servers yet."));
            else
            {
                var grid = Ui.E("plugins-grid");
                foreach (var x in rows)
                {
                    var name = (string)x["name"];
                    var target = (string)x["target"] ?? (string)x["url"] ?? "";
                    var kind = (string)x["kind"];
                    var item = Ui.Col("plugins-item", Ui.L(name, "b"), Ui.L(target, "note"), Ui.Tag(kind == "command" ? "command" : "web"));
                    var rm = Ui.Btn("Remove", null, "btn");
                    rm.clicked += async () =>
                    {
                        Sfx.Play("tick");
                        if (!await Confirm.Ask($"Remove the MCP server \"{name}\"?")) return;
                        var res = await Api.Delete("/api/mcp/" + Api.Q(name));
                        Toasts.Show(res.ok ? "Removed" : res.message, !res.ok);
                        if (Alive) await DrawMcp();
                    };
                    item.Add(rm);
                    grid.Add(item);
                }
                body.Add(grid);
            }
            var nameF = Ui.Field("", "Name (e.g. github)");
            var urlF = Ui.Field("", "https://…/mcp", false, "grow");
            var add = Ui.Btn("Add server", null, "btn gold");
            add.clicked += async () =>
            {
                Sfx.Play("tick");
                var res = await Api.Post("/api/mcp", new JObject { ["name"] = nameF.value.Trim(), ["url"] = urlF.value.Trim() });
                Toasts.Show(res.ok ? "Added. Restart Hermes (Settings → System) to load it." : res.message, !res.ok);
                if (res.ok && Alive) await DrawMcp();
            };
            body.Add(Ui.Row("plugins-hub-bar", nameF, urlF, add));
        }
    }
}
