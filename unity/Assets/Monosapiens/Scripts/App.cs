// Monosapiens v1: the app. Builds the shell (header, sidebar, page host, chat bar, model switcher, dock) in a
// fixed 1672×941 frame that scales to the window (same layout system as v0), registers every page, and wires
// live updates, XP/level-up and the shared chat.
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    [RequireComponent(typeof(UIDocument))]
    public class App : MonoBehaviour
    {
        public static App I;
        public static VisualElement Frame;
        VisualElement header, sidebar, host, chatRow, dock;
        Label greet, dateLbl, lvLbl, xpLbl, streakLbl, badge, hexNum;
        Image hexImg, rankImg;
        VisualElement xpBar, streakDots;
        TextField chatInput;
        Button modelBtn;
        readonly Dictionary<string, Button> nav = new();

        static readonly (string route, string icon, string label)[] NAV =
        {
            ("home", "home", "Home"), ("chat", "chat", "Chat"), ("checkin", "checkc", "Check-in"), ("lifeos", "sun", "Life OS"),
            ("chronicle", "bookopen", "Chronicle"), ("business", "briefcase", "Business"), ("projects", "clipboard", "Projects"),
            ("calendar", "calendar", "Calendar"), ("tasks", "checksq", "Tasks"), ("people", "user", "People"),
            ("quests", "target", "Quest Board"), ("knowledge", "book", "Knowledge"), ("inventory", "cube", "Inventory"), ("automations", "clock", "Automations"), ("command", "sliders", "Command Centre"),
            ("plugins", "cube", "Plugins"), ("guild", "users", "Agent Guild"), ("settings", "gear", "Settings"),
        };

        void Awake()
        {
            I = this; Application.targetFrameRate = 60; Application.runInBackground = true;
            new GameObject("World").AddComponent<World>();
            new GameObject("Voice").AddComponent<Voice>();
            Sfx.Init(gameObject);
            SelfTest.MaybeStart(gameObject);   // only with -selftest <dir>
            DemoTour.MaybeStart(gameObject);   // only with -demotour (records the product video)
        }

        void Start()
        {
            var doc = GetComponent<UIDocument>();
            if (doc.panelSettings == null) doc.panelSettings = Resources.Load<PanelSettings>("PanelSettings");
            var root = doc.rootVisualElement;
            root.styleSheets.Add(Resources.Load<StyleSheet>("Theme"));
            foreach (var ss in Resources.LoadAll<StyleSheet>("Styles")) root.styleSheets.Add(ss);   // one sheet per page
            root.AddToClassList("root");

            Frame = Ui.E("frame");
            root.Add(Frame);
            BuildShell();
            Layers.Root = Ui.E("layers");
            Layers.Root.pickingMode = PickingMode.Ignore;
            Frame.Add(Layers.Root);

            Pages.Register();
            Router.Host = host;
            Router.Navigated += OnNavigated;

            Api.Unauthorized += () => SignIn.Show(Boot);
            Api.Conflicted += m => Toasts.Show(m, true);
            Live.Message += OnLive;
            Live.ConnectedChanged += _ => RefreshDock();
            LifeState.Changed += RenderLife;
            LifeState.LeveledUp += p => { if (!DemoTour.Active) Moments.LevelUp(p); };

            if (string.IsNullOrEmpty(Api.Token)) SignIn.Show(Boot);
            else { Live.Start(); Boot(); }

            root.schedule.Execute(() => { _ = LifeState.Load(); }).Every(15000);
            root.schedule.Execute(UpdateClock).Every(30000);
            root.RegisterCallback<KeyDownEvent>(OnKey, TrickleDown.TrickleDown);
        }

        async void Boot()
        {
            await LifeState.Load();
            LoadModels();
            Router.Go(PlayerPrefs.GetString("ms.route", "home"), false);   // reopen where you left off
            Moments.MaybeOnboard();
            Moments.StartWatching();
        }

        void Update() => Live.Pump();
        void OnDestroy() => Live.Stop();

        // ------------------------------------------------------------------------------------------ shell
        void BuildShell()
        {
            // header
            header = Ui.Row("header");
            var brand = Ui.Row("brand", Ui.Ic("star", 36, "brand-mark"), Ui.Col("brand-text", Ui.L("Monosapiens", "brand-name"), Ui.L("Your life, gamified.", "brand-tag")));
            dateLbl = Ui.L("", "date");
            greet = Ui.L("Welcome.", "greet");
            var demoTag = Ui.Tag("DEMO DATA", "gold demo-tag");
            demoTag.AddToClassList("clickable"); demoTag.RegisterCallback<ClickEvent>(_ => Router.Go("settings"));
            demoTag.schedule.Execute(() => demoTag.style.display = Demo.On ? DisplayStyle.Flex : DisplayStyle.None).Every(1000);
            var g = Ui.Col("greeting", Ui.Row("", dateLbl, demoTag), greet);
            lvLbl = Ui.L("Lv. 1", "xp-lv"); xpLbl = Ui.L("", "xp-num"); xpBar = Ui.Bar(0, -1, "xp-bar");
            // sprite kit: hexagon level badge (tier by level) with the number on it
            hexImg = Art.Img(Art.LevelBadge(1), "hdr-hex-img"); hexNum = Ui.L("1", "hdr-hex-num");
            var hex = Ui.E("hdr-hex", hexImg, hexNum);
            var xp = Ui.Card("xp-pill", Ui.Row("", hex, Ui.Col("grow", Ui.Row("", lvLbl, Ui.Grow(), xpLbl), xpBar)));
            xp.AddToClassList("clickable"); xp.RegisterCallback<ClickEvent>(_ => Router.Go("lifeos"));
            streakLbl = Ui.L("0 Day Streak", "streak-lbl"); streakDots = Ui.Row("streak-dots");
            var streak = Ui.Card("streak-pill", Ui.Row("", Art.Img(Art.Icon("streak"), "hdr-flame"), Ui.Col("", streakLbl, streakDots)));
            streak.AddToClassList("clickable"); streak.RegisterCallback<ClickEvent>(_ => Router.Go("checkin"));
            badge = Ui.L("", "bell-badge");
            var bell = Ui.E("bell", Ui.Ic("bell", 22), badge);
            bell.AddToClassList("clickable"); bell.RegisterCallback<ClickEvent>(_ => Router.Go("command"));
            // sprite kit: the avatar sits in a rank frame that upgrades with the overall level
            rankImg = Art.Img(Art.RankFrame(1), "me-rank");
            var me = Ui.E("me-wrap", Ui.Avatar(42), rankImg);
            me.AddToClassList("clickable"); me.RegisterCallback<ClickEvent>(_ => Router.Go("profile"));
            header.Add(brand); header.Add(g); header.Add(Ui.Grow()); header.Add(xp); header.Add(streak); header.Add(bell); header.Add(me);
            Frame.Add(header);

            var body = Ui.Row("body");
            sidebar = Ui.Col("sidebar");
            foreach (var (route, icon, label) in NAV)
            {
                var b = Ui.Btn(label, () => Router.Go(route), "nav", icon);
                if (route == "tasks") b.Add(Ui.L("", "nav-badge"));
                nav[route] = b; sidebar.Add(b);
            }
            sidebar.Add(Ui.Grow());
            sidebar.Add(Ui.Col("sidebar-foot", Ui.L("Your life,", "foot-1"), Ui.L("gamified.", "foot-2")));
            body.Add(sidebar);

            var main = Ui.Col("main");
            host = Ui.E("host");
            main.Add(host);

            chatRow = Ui.Row("chatrow");
            chatInput = Ui.Field("", "Tell Monosapiens anything… (e.g. \"Lunch with Xavier went well, I paid S$324\")", false, "chat-input");
            chatInput.RegisterCallback<KeyDownEvent>(e => { if (e.keyCode == KeyCode.Return || e.keyCode == KeyCode.KeypadEnter) { SendChat(); e.StopPropagation(); } }, TrickleDown.TrickleDown);
            var mic = Ui.Btn("", () => Voice.Toggle(), "round mic", "mic");
            var send = Ui.Btn("", SendChat, "round primary send", "send");
            var bar = Ui.Card("chatbar", Ui.Row("", Ui.Ic("wave", 22, "gold"), chatInput, mic, send));
            modelBtn = Ui.Btn("Model…", OpenModelMenu, "model-pill", "brain");
            chatRow.Add(bar); chatRow.Add(modelBtn);
            main.Add(chatRow);

            dock = Ui.Row("dock");
            Gfx.Bg(dock, Gfx.Panel);
            main.Add(dock);
            body.Add(main);
            Frame.Add(body);
            UpdateClock();
            RefreshDock();
        }

        void UpdateClock()
        {
            dateLbl.text = DateTime.Now.ToString("ddd, d MMM yyyy");
            var h = DateTime.Now.Hour;
            var part = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
            greet.text = LifeState.Name != null ? $"{part}, {LifeState.Name}." : $"{part}.";
        }

        void RenderLife()
        {
            var L = LifeState.Data; if (L == null) return;
            var o = L["overall"];
            lvLbl.text = $"Lv. {(int?)o?["level"] ?? 1}";
            { int lvNow = (int?)o?["level"] ?? 1; hexNum.text = lvNow.ToString(); hexImg.image = Art.LevelBadge(lvNow); rankImg.image = Art.RankFrame(lvNow); }
            int into = (int?)o?["into"] ?? 0, need = Math.Max(1, (int?)o?["need"] ?? 1);
            xpLbl.text = $"{into:N0} / {need:N0} XP";
            Ui.SetBar(xpBar, into * 100f / need);
            int days = (int?)L["streak"]?["days"] ?? 0;
            streakLbl.text = $"{days} Day Streak";
            streakDots.Clear();
            for (int i = 0; i < 9; i++) streakDots.Add(Ui.E("sdot" + (i < Math.Min(days, 9) ? " on" : "")));
            var open = (L["tasks"] as JArray)?.Count(t => !(bool)(t["done"] ?? false)) ?? 0;
            var nb = nav["tasks"].Q<Label>(className: "nav-badge"); nb.text = open > 0 ? open.ToString() : ""; nb.style.display = open > 0 ? DisplayStyle.Flex : DisplayStyle.None;
            var me = header.Q(className: "me"); var ini = me?.Q<Label>();
            var pi = (string)L["person"]?["initials"]; if (ini != null && !string.IsNullOrEmpty(pi)) ini.text = pi;
            var noticed = (L["noticed"]?["items"] as JArray)?.Count ?? 0;
            badge.text = noticed > 0 ? noticed.ToString() : ""; badge.style.display = noticed > 0 ? DisplayStyle.Flex : DisplayStyle.None;
            UpdateClock();
            RefreshDock();
            try { Router.Current?.Refresh(); } catch (Exception e) { Debug.LogException(e); }
        }

        void RefreshDock()
        {
            if (dock == null) return;
            var L = LifeState.Data;
            string Pct(string id) => $"{(int?)LifeState.Pillar(id)?["pct"] ?? 0}% known";
            string synced = (string)L?["calendar"]?["synced"];          // JSON null when Google isn't connected
            if (synced != null && synced.Length < 16) synced = null;
            var items = new (string icon, string color, string name, string sub, bool on, string go)[]
            {
                ("calendar", "#3d7bf5", "Calendar", synced != null ? $"Synced {synced.Substring(11, 5)}" : "Not linked", synced != null, "calendar"),
                ("checksq", "#8b6cf0", "Tasks", L != null ? $"{(L["tasks"] as JArray)?.Count(t => !(bool)(t["done"] ?? false)) ?? 0} open" : "–", L != null, "tasks"),
                ("checkc", "#3fb871", "Check-in", (bool?)L?["streak"]?["checked_in_today"] == true ? "Done today" : "Due tonight", L != null, "checkin"),
                ("book", "#9b6cf0", "Vault", L != null ? $"{LifeState.Pillars.Sum(p => (int?)p["notes"] ?? 0)} notes" : "Not found", L != null, "knowledge"),
                ("users", "#c77a4a", "People", L != null ? Pct("05") : "–", L != null, "people"),
                ("stack", "#d9a441", "Finance", L != null ? Pct("10") : "–", L != null, "lifeos/10"),
                ("cube", "#6d7b92", "Hermes", Live.Connected ? "Connected" : "Offline", Live.Connected, "settings/system"),
                ("mic", "#b0864a", "Voice", Voice.Listening ? "Listening" : "Ask · Dictate", Live.Connected, null),
            };
            dock.Clear();
            var src = Ui.Row("dock-src", Ui.E("live-dot" + (Live.Connected ? " on" : "")), Ui.Col("", Ui.L("Connected Sources", "dock-name"), Ui.L(Live.Connected ? "Live & Syncing" : "Reconnecting…", "dock-sub")));
            dock.Add(src);
            foreach (var it in items)
            {
                var chip = Ui.E("dock-ic", Ui.Ic(it.icon, 16)); chip.style.backgroundColor = Gfx.Hex(it.color);
                var d = Ui.Row("dock-item" + (it.on ? "" : " off"), chip, Ui.Col("", Ui.L(it.name, "dock-name"), Ui.L(it.sub, "dock-sub")));
                var go = it.go;
                d.AddToClassList("clickable"); d.RegisterCallback<ClickEvent>(_ => { if (go != null) Router.Go(go); else Voice.Toggle(); });
                dock.Add(d);
            }
        }

        void OnNavigated(string name)
        {
            PlayerPrefs.SetString("ms.route", Router.CurrentPath); PlayerPrefs.Save();
            foreach (var kv in nav) { kv.Value.EnableInClassList("on", kv.Key == name); Gfx.Bg(kv.Value, kv.Key == name ? Gfx.NavOn : Gfx.Grad(Color.clear, Color.clear)); }
            World.SetRealm(name);
        }

        // ------------------------------------------------------------------------------------------ chat
        public static void Ask(string text)
        {
            I.chatInput.value = text;
            I.chatInput.Focus();
            I.chatInput.SelectRange(text.Length, text.Length);
        }

        /// <summary>Pages (Chat) can take over the shared chat bar while they're open.</summary>
        public static Func<string, bool> ChatOverride;

        async void SendChat()
        {
            var text = chatInput.value.Trim();
            if (text == "") return;
            chatInput.value = "";
            if (ChatOverride != null && ChatOverride(text)) return;
            Toasts.Show("Sent to Monosapiens");
            World.Pulse();
            var r = await Api.Post("/api/chat", new JObject { ["input"] = text, ["conversation"] = "monosapiens-main" });
            if (!r.ok) { Toasts.Show(r.message, true); return; }
            var reply = (string)r["text"];
            if (!string.IsNullOrEmpty(reply)) Moments.Reply(reply);
            _ = LifeState.Load();
        }

        // ------------------------------------------------------------------------------------------ models
        JObject conn;
        async void LoadModels()
        {
            var r = await Api.Get("/api/connections");
            Debug.Log($"[models] ok={r.ok} status={r.status} {r.message}");
            if (!r.ok) return;
            conn = r.data as JObject;
            var typing = conn?["models"]?["typing"];
            var label = (string)typing?["model"];
            var prov = (string)typing?["provider"];
            var subs = conn?["models"]?["subscriptions"] as JArray;
            var provLabel = subs?.OfType<JObject>().FirstOrDefault(s => (string)s["provider"] == prov)?["label"]?.ToString() ?? prov;
            modelBtn.Q<Label>().text = string.IsNullOrEmpty(label) ? "Model…" : $"{provLabel} · {label}";
        }

        void OpenModelMenu()
        {
            var subs = conn?["models"]?["subscriptions"] as JArray;
            if (subs == null || subs.Count == 0) { Router.Go("settings/connections"); return; }
            var veil = Ui.E("veil");
            var menu = Ui.Card("model-menu");
            var list = Ui.Scroll("model-list");
            foreach (JObject s in subs)
            {
                list.Add(Ui.L((string)s["label"] ?? (string)s["provider"], "menu-group"));
                foreach (var m in (s["models"] as JArray) ?? new JArray())
                {
                    var id = m is JObject mo ? (string)mo["id"] ?? (string)mo["model"] : (string)m;
                    var prov = (string)s["provider"];
                    list.Add(Ui.Btn(id, async () =>
                    {
                        veil.RemoveFromHierarchy();
                        var r = await Api.Post("/api/connections/models", new JObject { ["typing"] = new JObject { ["provider"] = prov, ["model"] = id } });
                        Toasts.Show(r.ok ? $"Now typing with {id}" : r.message, !r.ok);
                        LoadModels();
                    }, "menu-item"));
                }
            }
            Ui.Put(menu, Ui.Head("brain", "Model for typing"), list, Ui.Btn("All models & voice →", () => { veil.RemoveFromHierarchy(); Router.Go("settings/connections"); }, "btn"));
            veil.Add(menu);
            veil.RegisterCallback<PointerDownEvent>(e => { if (e.target == veil) veil.RemoveFromHierarchy(); });
            Layers.Add(veil);
        }

        // ------------------------------------------------------------------------------------------ live
        void OnLive(JObject e)
        {
            switch ((string)e["type"])
            {
                case "life_changed": _ = LifeState.Load(); break;
                case "open_view":
                    {
                        // same as v0: voice opens a pop-up over whatever is on screen (pillar card), or the page itself
                        var view = (string)e["view"]; var id = (string)e["id"];
                        if (view == "pillar") { Moments.CloseAll(); Moments.PillarPopup(LifeState.Pillar(id)); break; }
                        var route = view switch { "person" => "people/" + id, "project" => "projects/" + id, "calendar" => "calendar", "tasks" => "tasks", "streak" => "checkin", _ => view };
                        if (Router.Has(route.Split('/')[0])) Router.Go(route);
                        break;
                    }
                case "close_view": case "dismiss_panels": Moments.CloseAll(); break;
                case "summon_panel": Moments.Summon(e); break;
                case "partial_transcript": Moments.Live((string)e["text"]); break;
                case "transcript": Moments.Live(null); break;
                case "agent_status": Moments.Agent((string)e["state"], (string)e["tool"]); break;
                case "approval_request": Moments.Approval(e); break;
                case "done":
                    {
                        var t = (string)e["timing"]?["response_text"];
                        if (!string.IsNullOrEmpty(t)) Moments.Reply(t);
                        Moments.Agent("idle", null);
                        break;
                    }
                case "error": Toasts.Show((string)e["message"], true); Moments.Agent("idle", null); break;
            }
        }

        void OnKey(KeyDownEvent e)
        {
            if (e.keyCode == KeyCode.Escape) { Layers.Root.Query(className: "veil").ToList().LastOrDefault()?.RemoveFromHierarchy(); }
            var focused = Frame.panel?.focusController?.focusedElement;
            bool typing = focused is TextField || (focused as VisualElement)?.GetFirstAncestorOfType<TextField>() != null;
            if (e.keyCode == KeyCode.Space && !typing) { Voice.Toggle(); e.StopPropagation(); }
        }
    }
}
