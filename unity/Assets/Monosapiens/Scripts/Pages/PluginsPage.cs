// Plugins: everything Monosapiens can use. Same data/actions as server/hud/pages/plugins.js (+ the PP_TABS/cx*
// functions in index.html): Connectors (via Nous Portal), Skills, Skill catalogue (hub), Tools, MCP servers,
// Add-ons (plugins). Mockup fidelity pass: the overview is now the compact grid (docs/design-refs/v1 grid) — a
// category sidebar and a grid of individual app/skill/tool tiles — instead of the 6-tile Inventory-style hero.
// The sidebar categories are our real taxonomy (Skills/Tools/Connectors/Add-ons), not the mockup's invented
// Productivity/Business/Finance groups: nothing in the API classifies a plugin that way, so inventing it would be
// fabricated data. Every tile still does something real: connectors connect/manage inline, skills/tools/add-ons
// toggle inline (same /api/plugins/toggle as the detail pages), and MCP servers (which don't fit a toggle tile)
// get their own sidebar row straight to the existing MCP page. All detail pages (DrawList/DrawConnectors/DrawHub/
// DrawMcp) are unchanged.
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
        static readonly (string key, string label)[] CATEGORIES = { ("all", "All"), ("skills", "Skills"), ("tools", "Tools"), ("connector", "Connectors"), ("plugins", "Add-ons") };
        // id/name keyword → (icon, colour) for the tile grid. Falls back to a colour per kind when nothing matches.
        static readonly (string[] keys, string icon, string hex)[] TILE_LOOK =
        {
            (new[] { "notion" }, "bookopen", "#f5ebe1"), (new[] { "google" }, "mail", "#4ade80"), (new[] { "slack" }, "chat", "#ff7eb3"),
            (new[] { "trading", "chart" }, "trend", "#5b9dff"), (new[] { "xero" }, "bars", "#38bdf8"), (new[] { "stripe" }, "card", "#c084fc"),
            (new[] { "fomapay", "fomo", "pay" }, "card", "#ff6a8a"), (new[] { "openai", "gpt" }, "zap", "#34d399"),
            (new[] { "github" }, "cube", "#b9a9b4"), (new[] { "gmail", "mail" }, "mail", "#4ade80"), (new[] { "calendar" }, "calendar", "#5b8cff"),
        };
        static (string icon, string hex) TileLook(string kind, string idOrName)
        {
            var s = (idOrName ?? "").ToLowerInvariant();
            foreach (var l in TILE_LOOK) if (l.keys.Any(k => s.Contains(k))) return (l.icon, l.hex);
            return kind switch { "connector" => ("compass", "#7bdff2"), "tools" => ("tool", "#ffb347"), "plugins" => ("cube", "#c9b3ff"), _ => ("zap", "#ffd166") };
        }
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
        string topTab = "all";       // all | connected (Marketplace just navigates away)
        string category = "all";     // sidebar: all | skills | tools | connector | plugins
        string query = "";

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
        List<JObject> ovConnectors = new();
        int ovMcp;

        async void BuildOverview()
        {
            Root.Clear();
            var topTabsRow = Ui.Row("tabs plugins-toptabs");
            foreach (var (key, label) in new (string, string)[] { ("all", "All Plugins"), ("connected", "Connected"), ("marketplace", "Marketplace") })
            {
                var k = key;
                var pill = Ui.Pill(label, topTab == key, null);
                pill.clicked += () => { Sfx.Play("tick"); if (k == "marketplace") { Router.Go("plugins/hub"); return; } topTab = k; DrawOverview(); };
                topTabsRow.Add(pill);
            }
            var search = Ui.Field("", "Search plugins…", false, "plugins-search");
            search.RegisterValueChangedCallback(e => { query = (e.newValue ?? "").Trim().ToLowerInvariant(); DrawOverview(); });
            var addBtn = Ui.Btn("+ Add Plugin", () => { Sfx.Play("tick"); Router.Go("plugins/hub"); }, "btn gold");
            Root.Add(Pages.Title("cube", "Plugins", "Extend Monosapiens with powerful integrations.", topTabsRow, search, addBtn));
            Root.Add(body);
            body.Add(Pages.Loading());

            var t = new[] { Api.Get("/api/plugins"), Api.Get("/api/connectors"), Api.Get("/api/mcp") };
            await System.Threading.Tasks.Task.WhenAll(t);
            if (!Alive) return;
            var (pr, cr, mr) = (t[0].Result, t[1].Result, t[2].Result);
            ovSkills = pr.ok ? pr["skills"] as JArray ?? new JArray() : new JArray();
            ovTools = pr.ok ? pr["tools"] as JArray ?? new JArray() : new JArray();
            ovAddons = pr.ok ? pr["plugins"] as JArray ?? new JArray() : new JArray();
            ovConnectors = cr.ok ? (cr["connectors"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            ovMcp = mr.ok ? (mr["servers"] as JArray)?.Count ?? 0 : 0;
            ovLoaded = true;
            DrawOverview();
        }

        // one row per connector/skill/tool/add-on, the unit the grid shows (matches the mockup's per-app tiles)
        IEnumerable<(JObject row, string kind, string label, bool on)> Entries()
        {
            foreach (var c in ovConnectors) yield return (c, "connector", NiceId((string)c["id"]), (bool?)c["connected"] == true);
            foreach (JObject s in ovSkills ?? new JArray()) yield return (s, "skills", (string)s["name"], (bool?)s["enabled"] == true);
            foreach (JObject tl in ovTools ?? new JArray()) yield return (tl, "tools", (string)tl["name"], (bool?)tl["enabled"] == true);
            foreach (JObject p in ovAddons ?? new JArray()) yield return (p, "plugins", (string)p["name"], (bool?)p["enabled"] == true);
        }

        async System.Threading.Tasks.Task RefreshOverviewData()
        {
            var t = new[] { Api.Get("/api/plugins"), Api.Get("/api/connectors") };
            await System.Threading.Tasks.Task.WhenAll(t);
            if (!Alive) return;
            var (pr, cr) = (t[0].Result, t[1].Result);
            if (pr.ok) { ovSkills = pr["skills"] as JArray ?? new JArray(); ovTools = pr["tools"] as JArray ?? new JArray(); ovAddons = pr["plugins"] as JArray ?? new JArray(); }
            if (cr.ok) ovConnectors = (cr["connectors"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            DrawOverview();
        }

        void DrawOverview()
        {
            body.Clear();
            if (!ovLoaded) { body.Add(Pages.Loading()); return; }

            var all = Entries().ToList();
            string LabelOf((JObject row, string kind, string label, bool on) e) => e.kind == "skills" ? Regex.Replace(e.label ?? "", "^ms-", "") : e.label;

            var sidebar = Ui.Col("plugins-sidebar");
            foreach (var (key, label) in CATEGORIES)
            {
                int n = key == "all" ? all.Count : all.Count(e => e.kind == key);
                var row = Ui.Row("mrow click plugins-cat" + (category == key ? " on" : ""), Ui.L(label, "grow"), Ui.L(n.ToString(), "s"));
                var k = key;
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); category = k; DrawOverview(); });
                sidebar.Add(row);
            }
            var mcpRow = Ui.Row("mrow click plugins-cat", Ui.L("MCP servers", "grow"), Ui.L(ovMcp.ToString(), "s"));
            mcpRow.AddToClassList("clickable"); mcpRow.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("plugins/mcp"); });
            sidebar.Add(mcpRow);

            var shown = all.Where(e => category == "all" || e.kind == category)
                .Where(e => topTab != "connected" || e.on)
                .Where(e => string.IsNullOrEmpty(query) || LabelOf(e).ToLowerInvariant().Contains(query))
                .ToList();

            var grid = Ui.E("plugins-tilegrid");
            if (shown.Count == 0) grid.Add(Ui.Note(all.Count == 0 ? "Nothing here yet." : "Nothing matches."));
            else foreach (var e in shown) grid.Add(Tile(e));

            body.Add(Ui.Row("plugins-overview", sidebar, Ui.Col("grow", grid)));
        }

        VisualElement Tile((JObject row, string kind, string label, bool on) e)
        {
            var label = e.kind == "skills" ? CultureInfo.InvariantCulture.TextInfo.ToTitleCase(Regex.Replace(e.label ?? "", "^ms-", "").Replace("-", " ").Replace("_", " ").ToLowerInvariant()) : e.label;
            var (icon, hex) = TileLook(e.kind, (string)e.row["id"] ?? e.label);
            var iconBox = Ui.E("plugins-tile-icon");
            iconBox.style.backgroundColor = new StyleColor(Gfx.Hex(hex, 0.16f));
            iconBox.style.borderTopColor = iconBox.style.borderRightColor = iconBox.style.borderBottomColor = iconBox.style.borderLeftColor = new StyleColor(Gfx.Hex(hex, 0.4f));
            var ic = Ui.Ic(icon, 24); ic.tint = Gfx.Hex(hex);
            iconBox.Add(ic);

            var tile = Ui.Card("plugins-tile" + (e.on ? "" : " off"), iconBox, Ui.L(label, "b"));

            if (e.kind == "connector")
            {
                var id = (string)e.row["id"];
                Ui.Put(tile, Ui.Tag(e.on ? "Connected" : "Not connected", e.on ? "ok" : null));
                if (e.on)
                {
                    var manage = Ui.Btn("Manage", () => { Sfx.Play("tick"); Router.Go("plugins/connectors"); }, "btn");
                    Ui.Put(tile, manage);
                }
                else
                {
                    var connect = Ui.Btn("Connect", null, "btn gold");
                    connect.clicked += async () =>
                    {
                        Sfx.Play("tick");
                        var res = await Api.Post($"/api/connectors/{Api.Q(id)}/connect", new JObject());
                        if (!Alive) return;
                        if (res.ok) Toasts.Show($"Sign in to {NiceId(id)} in the browser window that just opened. This page updates when you're done.");
                        else Toasts.Show((string)res["needs"] == "nous" ? "Sign in to Nous Portal first (Plugins → Connectors)." : res.message, true);
                    };
                    Ui.Put(tile, connect);
                }
            }
            else
            {
                Ui.Put(tile, Ui.Tag(e.on ? "On" : "Off", e.on ? "ok" : null));
                var sw = new Button(null); Ui.Cls(sw, "plugins-switch" + (e.on ? " on" : "")); sw.Add(Ui.E("plugins-thumb"));
                sw.clicked += async () =>
                {
                    Sfx.Play("tick"); sw.SetEnabled(false);
                    var r = await Api.Post("/api/plugins/toggle", new JObject { ["kind"] = KIND[e.kind], ["id"] = (string)e.row["id"], ["enabled"] = !e.on });
                    if (!Alive) return;
                    if (!r.ok) { sw.SetEnabled(true); Toasts.Show(r.message ?? "Hermes didn't make that change.", true); return; }
                    Toasts.Show($"{label} {(!e.on ? "on" : "off")}");
                    await RefreshOverviewData();
                };
                Ui.Put(tile, sw);
            }
            return tile;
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
