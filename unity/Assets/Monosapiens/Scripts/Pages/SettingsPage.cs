// Settings: profile, Control Panel (live connection LEDs), vault, System Health (overview, server/hud/pages/settings.js
// overview()), plus detail tabs settings/<tab>: connections (models/voice/Google/Telegram, the cx* functions in
// index.html), keys, profile, usage, system. Also: Sound effects (Sfx.Muted) and Demo data (Demo.On) toggles.
// Mockup fidelity pass: the overview is now a General/Accounts & Integrations/API keys/Usage/System sidebar (our
// five real tabs — the mockup's extra Workspace/Notifications/Privacy/Appearance/About sections have no page behind
// them here, so adding them would be dead nav) beside a Profile card and a Monosapiens Preferences card, matching
// the mockup's top two-card layout. All five detail tabs — including Risky actions / LoadRisk under Accounts &
// Integrations, keys, profile, usage and system — are unchanged.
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
    public partial class SettingsPage : Page
    {
        static readonly (string key, string label)[] TABS =
        {
            ("hermes", "Everything in Hermes"), ("app", "Monosapiens"), ("providers", "AI providers"),
            ("connections", "Models & connections"), ("keys", "API keys"), ("profile", "Profile"), ("usage", "Usage"), ("system", "System"),
        };
        static string Fmt(long n) => n >= 1_000_000 ? (n / 1_000_000.0).ToString("0.0") + "M" : n >= 1000 ? Mathf.RoundToInt(n / 1000f) + "k" : n.ToString();

        VisualElement body;

        public override void Mount()
        {
            var t = Param(0);
            if (t == null || !TABS.Any(x => x.key == t)) BuildOverview();
            else BuildDetail(t);
        }

        static readonly (string key, string label, string icon)[] NAV =
        {
            ("", "General", "gear"), ("hermes", "Everything in Hermes", "sliders"), ("app", "Monosapiens", "star"),
            ("providers", "AI providers", "cube"), ("connections", "Accounts & Integrations", "compass"),
            ("keys", "API keys", "tool"), ("usage", "Usage", "bars"), ("system", "System", "heartpulse"),
        };

        // ---------------------------------------------------------------------------------------- overview
        async void BuildOverview()
        {
            Root.Clear();
            Root.Add(Pages.Title("gear", "Settings", "Configure Monosapiens to fit your workflow."));
            var layout = Ui.Row("fill settings-layout");
            var nav = Ui.Col("settings-nav");
            foreach (var (key, label, icon) in NAV)
            {
                var row = Ui.Row("mrow click settings-navitem" + (key == "" ? " on" : ""), Ui.Ic(icon, 16, "gold"), Ui.L(label, "grow"));
                var k = key;
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); if (k != "") Router.Go("settings/" + k); });
                nav.Add(row);
            }
            layout.Add(nav);
            body = Ui.Col("grow settings-body");
            layout.Add(body);
            Root.Add(layout);
            body.Add(Ui.Note("Checking everything…"));

            var t = new[] { Api.Get("/api/vault/doc/profile"), Api.Get("/api/connections"), Api.Get("/api/system"), Api.Get("/api/settings/keys"), Api.Get("/api/usage") };
            await Task.WhenAll(t);
            if (!Alive) return;
            var (pf, cx, sy, ky, us) = (t[0].Result, t[1].Result, t[2].Result, t[3].Result, t[4].Result);
            var meta = pf.ok ? pf["meta"] as JObject ?? new JObject() : new JObject();
            var c = cx.ok ? cx.data as JObject ?? new JObject() : new JObject();
            var S = sy.ok ? sy.data as JObject : null;
            var keys = (ky.ok ? ky["keys"] as JArray : null) ?? new JArray();

            int lv = LifeState.Level;
            string levelTitle = lv >= 10 ? "Strategist" : lv >= 5 ? "Pathfinder" : "Explorer";
            string model = (string)c["models"]?["typing"]?["model"];
            if (string.IsNullOrEmpty(model)) model = "Not chosen";
            var tot = us.ok ? us["llm"]?["total"] as JObject ?? new JObject() : new JObject();
            string googleState = (string)c["google"]?["state"];
            bool gOn = !string.IsNullOrEmpty(googleState) && googleState != "new" && googleState != "none" && googleState != "missing";
            bool tgOn = (bool?)c["telegram"]?["connected"] == true;
            bool evOn = (bool?)c["elevenlabs"]?["key"] == true;
            string evName = evOn ? ((string)c["elevenlabs"]["voice_name"] ?? "ElevenLabs") : "Not set";
            int keysSet = keys.OfType<JObject>().Count(k => (bool?)k["set"] == true);
            bool soniox = (string)c["stt"]?["provider"] == "soniox", sttKeyMissing = soniox && (bool?)c["stt"]?["soniox_key"] != true;
            string sttName = soniox ? (sttKeyMissing ? "Soniox · key missing" : "Soniox") : "Whisper on this Mac";

            var tiles = new List<(string icon, string title, string value, string sub, string go, bool on)>
            {
                ("brain", "AI model", model, !string.IsNullOrEmpty((string)c["models"]?["voice"]?["model"]) ? $"Voice: {(string)c["models"]["voice"]["model"]}" : "Typing and voice", "connections", !string.IsNullOrEmpty((string)c["models"]?["typing"]?["model"])),
                ("mic", "Voice", evName, "Spoken replies", "connections", evOn),
                ("mic", "Speech", sttName, "Recognising your voice", sttKeyMissing ? "keys" : "app", !sttKeyMissing),
                ("mail", "Google", gOn ? "Connected" : "Not linked", "Calendar, Gmail, Drive", "connections", gOn),
                ("send", "Telegram", tgOn ? "Connected" : "Not connected", "Talk from your phone", "connections", tgOn),
                ("tool", "API keys", $"{keysSet} of {keys.Count} saved", "Extra services", "keys", keysSet > 0),
                ("bars", "Usage", $"{Fmt((long?)tot["turns"] ?? 0)} turns", $"{Fmt(((long?)tot["llm_in"] ?? 0) + ((long?)tot["llm_out"] ?? 0))} tokens so far", "usage", true),
            };

            var svc = S != null ? new (string name, bool ok, string detail)[]
            {
                ("Hermes", (bool?)S["hermes"]?["running"] == true, (bool?)S["hermes"]?["running"] == true ? "Running" : "Not running"),
                ("Voice server", (bool?)S["voice"]?["running"] == true, $"Up {Mathf.RoundToInt(((int?)S["voice"]?["uptime_s"] ?? 0) / 60f)} min"),
                ("Telegram", (bool?)S["telegram"]?["connected"] == true, (bool?)S["telegram"]?["connected"] == true ? "Bot connected" : "Not connected"),
                ("Your vault", (bool?)S["vault"]?["ok"] == true, (bool?)S["vault"]?["ok"] == true ? "Readable" : "Missing"),
            } : Array.Empty<(string name, bool ok, string detail)>();
            int healthy = svc.Count(x => x.ok);
            int pct = svc.Length > 0 ? Mathf.RoundToInt(healthy * 100f / svc.Length) : 0;
            bool demoVault = S != null && Regex.IsMatch((string)S["vault"]?["path"] ?? "", "-demo/?$");

            body.Clear();

            // ---- Profile card (mockup's "Profile": avatar, name, Edit) --------------------------------
            var editBtn = Ui.Btn("✎ Edit", () => { Sfx.Play("tick"); Router.Go("settings/profile"); }, "btn");
            var profileCard = Ui.Card("settings-profile2", Ui.Head("user", "Profile", editBtn));
            Ui.Put(profileCard, Ui.Row("settings-profile2-row",
                Ui.Avatar(64),
                Ui.Col("grow", Ui.L(string.IsNullOrEmpty((string)meta["alias"]) ? "You" : (string)meta["alias"], "h2"), Ui.Tag($"Lv. {lv} · {levelTitle}", "gold"))));
            var focusList = ((string)meta["focus"] ?? "").Split(',').Select(x => x.Trim()).Where(x => x != "").ToList();
            var chips = Ui.Row("settings-chips");
            if (focusList.Count > 0) foreach (var f in focusList) chips.Add(Ui.Tag(f));
            else chips.Add(Ui.Note("No focus areas yet"));
            Ui.Put(profileCard, chips);
            Ui.Put(profileCard, Ui.Col("settings-rows",
                SettingsRow("Initials", string.IsNullOrEmpty((string)meta["initials"]) ? "—" : (string)meta["initials"]),
                SettingsRow("Time zone", string.IsNullOrEmpty((string)meta["timezone"]) ? TimeZoneInfo.Local.Id : (string)meta["timezone"]),
                SettingsRow("With Monosapiens since", string.IsNullOrEmpty((string)meta["onboarded"]) ? "—" : Ui.When((string)meta["onboarded"]))));
            Ui.Put(profileCard, Ui.Btn("Run onboarding again", () => { Sfx.Play("tick"); Moments.Onboarding(); }, "btn"));

            // ---- Monosapiens Preferences card (mockup's "Jem OS Preferences": info left, toggles right) -----
            var prefsCard = Ui.Card("settings-prefs2", Ui.Head("sliders", "Monosapiens Preferences"));
            var prefsLeft = Ui.Col("grow",
                InfoRow("Default AI model", model, () => { Sfx.Play("tick"); Router.Go("settings/connections"); }),
                InfoRow("Voice", evName, () => { Sfx.Play("tick"); Router.Go("settings/connections"); }),
                InfoRow("API keys", $"{keysSet} of {keys.Count} saved", () => { Sfx.Play("tick"); Router.Go("settings/keys"); }));
            var prefsRight = Ui.Col("grow",
                ToggleRow("Sound effects", !Sfx.Muted, v => Sfx.Muted = !v),
                ToggleRow("Demo data", Demo.On, v => { Demo.On = v; Toasts.Show(v ? "Demo data fills the gaps until you connect the real thing." : "Demo data is off."); }));
            Ui.Put(prefsCard, Ui.Row("settings-prefs2-row", prefsLeft, prefsRight));

            // ---- secondary status row: the real tiles that don't fit the two cards above (Google/Telegram/Usage) ----
            var tilesGrid = Ui.E("settings-tiles");
            foreach (var (icon, title, value, sub, go, on) in tiles.Where(x => x.title == "Google" || x.title == "Telegram" || x.title == "Usage"))
            {
                var g = go;
                var tile = Ui.Card("settings-tile" + (on ? " on" : ""), Ui.E("settings-led" + (on ? " on" : "")), Ui.Ic(icon, 20, "gold"), Ui.L(title, "b"), Ui.L(value, "settings-tile-val"), Ui.L(sub, "s"));
                tile.AddToClassList("clickable"); tile.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("settings/" + g); });
                tilesGrid.Add(tile);
            }

            var vaultCard = Ui.Card("settings-vault", Ui.Head("folder", "Your vault", demoVault ? Ui.Tag("Demo data", "gold") : null));
            Ui.Put(vaultCard, Ui.L(S != null ? (string)S["vault"]?["path"] : "—", "settings-path"));
            Ui.Put(vaultCard, Ui.Note(demoVault ? "The HUD is showing the demo vault. To go back to yours, run install/demo-vault.sh off." : "Everything Monosapiens knows lives here as plain files you own."));

            var ring = new Ring(96, pct, pct == 100 ? Gfx.Ok : Gfx.Gold);
            var healthCard = Ui.Card("settings-health", Ui.Head("heartpulse", "System Health"));
            Ui.Put(healthCard, Ui.Row("settings-ring-row", ring, Ui.Col("settings-ring-text", Ui.L($"{healthy}/{svc.Length}", "b"), Ui.L("running", "s"))));
            var svcList = Ui.Col("");
            if (svc.Length == 0) svcList.Add(Ui.Note(S == null ? (sy.message ?? "Couldn't check.") : ""));
            else foreach (var (name, ok, detail) in svc) svcList.Add(Ui.Row("mrow", ok ? Ui.Ic("check", 14, "ok") : Ui.Ic("bell", 14, "bad"), Ui.Col("grow", Ui.L(name, "b"), Ui.L(detail, "s"))));
            Ui.Put(healthCard, svcList);
            Ui.Put(healthCard, Ui.Row("settings-health-btns", RestartBtn("Restart Hermes", "hermes", "Restart Hermes? Telegram pauses for about 20 seconds."),
                RestartBtn("Restart voice", "voice", "Restart the voice server? The HUD reconnects by itself.")));
            var warnRow = Ui.Row("mrow click", Ui.Ic("bell", 14, "gold"), Ui.L("Recent warnings", "grow"), Ui.L(((S?["errors"] as JArray)?.Count ?? 0).ToString(), "b"));
            warnRow.AddToClassList("clickable"); warnRow.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("settings/system"); });
            Ui.Put(healthCard, warnRow);

            body.Add(Ui.Row("settings-top", profileCard, prefsCard));
            body.Add(tilesGrid);
            body.Add(Ui.Row("settings-bottom", vaultCard, healthCard));
        }

        static VisualElement InfoRow(string k, string v, Action onClick)
        {
            var row = Ui.Row("mrow click settings-inforow", Ui.Col("grow", Ui.L(k, "s"), Ui.L(v, "b")), Ui.Ic("arrow", 14, "gold"));
            row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => onClick());
            return row;
        }

        static VisualElement SettingsRow(string k, string v) => Ui.Col("settings-row", Ui.L(k, "s"), Ui.L(v, "b"));

        static VisualElement ToggleRow(string label, bool initialOn, Action<bool> onChange)
        {
            bool state = initialOn;
            var sw = new Button(null);
            Ui.Cls(sw, "settings-switch" + (state ? " on" : ""));
            sw.Add(Ui.E("settings-thumb"));
            sw.clicked += () => { Sfx.Play("tick"); state = !state; sw.EnableInClassList("on", state); onChange(state); };
            return Ui.Row("settings-toggle-row", Ui.L(label, "grow"), sw);
        }

        static VisualElement RestartBtn(string label, string what, string confirmText)
        {
            var btn = Ui.Btn(label, null, "btn");
            btn.clicked += async () =>
            {
                Sfx.Play("tick");
                if (!await Confirm.Ask(confirmText)) return;
                var r = await Api.Post("/api/system/restart", new JObject { ["what"] = what });
                Toasts.Show(r.ok ? (string)r["message"] ?? "Restarting…" : r.message, !r.ok);
            };
            return btn;
        }

        static async void OpenSetup(string screen)
        {
            var r = await Api.Post("/api/connections/open-setup", new JObject { ["screen"] = screen });
            Toasts.Show(r.ok ? "Monosapiens Setup is open. Finish there; this page updates by itself." : (r.message ?? "Couldn't open Setup."), !r.ok);
        }

        // ---------------------------------------------------------------------------------------- detail
        void BuildDetail(string tab)
        {
            Root.Clear();
            var back = Ui.Btn("← Settings", () => { Sfx.Play("tick"); Router.Go("settings"); }, "btn");
            Root.Add(Pages.Title("gear", "Settings", "Models, voice, connections, keys and system", back));
            Root.Add(Pages.Tabs(TABS, tab, k => Router.Go("settings/" + k), out _));
            body = Ui.Col("fill settings-detail-body");
            Root.Add(body);
            body.Add(Pages.Loading());
            switch (tab)
            {
                case "hermes": HermesTab(); break;
                case "app": _ = AppTab(); break;
                case "providers": _ = ProvidersTab(); break;
                case "connections": _ = ConnectionsTab(); break;
                case "keys": _ = KeysTab(); break;
                case "profile": _ = ProfileTab(); break;
                case "usage": _ = UsageTab(); break;
                case "system": _ = SystemTab(); break;
            }
        }

        async Task ConnectionsTab()
        {
            var r = await Api.Get("/api/connections");
            if (!Alive) return;
            body.Clear();
            if (!r.ok) { body.Add(Ui.Empty("Couldn't reach connections", r.message)); return; }
            var c = r.data as JObject ?? new JObject();
            var scroll = Ui.Scroll();
            body.Add(scroll);

            var M = c["models"] as JObject ?? new JObject();
            var Tt = M["typing"] as JObject ?? new JObject();
            var V = M["voice"] as JObject ?? new JObject();
            var subs = (M["subscriptions"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var E = c["elevenlabs"] as JObject ?? new JObject();
            var G = c["google"] as JObject ?? new JObject();
            var TG = c["telegram"] as JObject ?? new JObject();

            var modelsCard = Ui.Card("settings-cx-card", Ui.Head("brain", "AI models"));
            Ui.Put(modelsCard, Ui.Note(subs.Count > 0 ? "Signed in: " + string.Join(" · ", subs.Select(s => (string)s["label"])) : "none yet"));
            if (subs.Count > 0)
            {
                var provLabels = subs.Select(s => (string)s["label"] ?? (string)s["provider"]).ToList();
                List<string> ModelsFor(string provider) => (subs.FirstOrDefault(s => (string)s["provider"] == provider)?["models"] as JArray)
                    ?.Select(x => x is JObject mo ? (string)mo["id"] ?? (string)mo["model"] : (string)x).ToList() ?? new List<string>();

                var typingProvIdx = Math.Max(0, subs.FindIndex(s => (string)s["provider"] == (string)Tt["provider"]));
                var typingProvDD = new DropdownField(provLabels, typingProvIdx); Ui.Cls(typingProvDD, "field select");
                var typingModels0 = ModelsFor((string)Tt["provider"]);
                var typingModelDD = new DropdownField(typingModels0.Count > 0 ? typingModels0 : new List<string> { "—" }, Math.Max(0, typingModels0.IndexOf((string)Tt["model"])));
                Ui.Cls(typingModelDD, "field select");
                typingProvDD.RegisterValueChangedCallback(e =>
                {
                    var idx = provLabels.IndexOf(e.newValue);
                    var ms = idx >= 0 ? ModelsFor((string)subs[idx]["provider"]) : new List<string>();
                    typingModelDD.choices = ms.Count > 0 ? ms : new List<string> { "—" };
                    typingModelDD.value = typingModelDD.choices[0];
                });
                Ui.Put(modelsCard, Ui.Labeled("Typing", typingProvDD));
                Ui.Put(modelsCard, typingModelDD);

                var voiceProvOptions = new List<string> { "Same as typing" }.Concat(provLabels).ToList();
                var voiceStartIdx = string.IsNullOrEmpty((string)V["provider"]) ? 0 : Math.Max(0, 1 + subs.FindIndex(s => (string)s["provider"] == (string)V["provider"]));
                var voiceProvDD = new DropdownField(voiceProvOptions, voiceStartIdx); Ui.Cls(voiceProvDD, "field select");
                var voiceModels0 = !string.IsNullOrEmpty((string)V["provider"]) ? ModelsFor((string)V["provider"]) : new List<string>();
                var voiceModelDD = new DropdownField(voiceModels0.Count > 0 ? voiceModels0 : new List<string> { "—" }, Math.Max(0, voiceModels0.IndexOf((string)V["model"])));
                Ui.Cls(voiceModelDD, "field select");
                voiceModelDD.SetEnabled(!string.IsNullOrEmpty((string)V["provider"]));
                voiceProvDD.RegisterValueChangedCallback(e =>
                {
                    if (e.newValue == "Same as typing") { voiceModelDD.SetEnabled(false); voiceModelDD.choices = new List<string> { "—" }; voiceModelDD.value = "—"; return; }
                    var idx = provLabels.IndexOf(e.newValue);
                    var ms = idx >= 0 ? ModelsFor((string)subs[idx]["provider"]) : new List<string>();
                    voiceModelDD.SetEnabled(true);
                    voiceModelDD.choices = ms.Count > 0 ? ms : new List<string> { "—" };
                    voiceModelDD.value = voiceModelDD.choices[0];
                });
                Ui.Put(modelsCard, Ui.Labeled("Voice", voiceProvDD));
                Ui.Put(modelsCard, voiceModelDD);

                var msg = Ui.L("", "s");
                var saveBtn = Ui.Btn("Save models", null, "btn gold");
                saveBtn.clicked += async () =>
                {
                    Sfx.Play("tick"); msg.text = "Saving…";
                    var tIdx = provLabels.IndexOf(typingProvDD.value);
                    var tProv = tIdx >= 0 ? (string)subs[tIdx]["provider"] : "";
                    int vIdx = provLabels.IndexOf(voiceProvDD.value);
                    var vProv = voiceProvDD.value == "Same as typing" ? "" : (vIdx >= 0 ? (string)subs[vIdx]["provider"] : "");
                    var rr = await Api.Post("/api/connections/models", new JObject
                    {
                        ["typing"] = new JObject { ["provider"] = tProv, ["model"] = typingModelDD.value },
                        ["voice"] = new JObject { ["provider"] = vProv, ["model"] = vProv != "" ? voiceModelDD.value : "" },
                    });
                    if (!Alive) return;
                    msg.text = rr.ok ? "Saved. Next message uses it." : (rr.message ?? "Couldn't save.");
                };
                Ui.Put(modelsCard, Ui.Row("", saveBtn, msg));
            }
            Ui.Put(modelsCard, Ui.Btn("Add a subscription", () => { Sfx.Play("tick"); OpenSetup("models"); }, "btn"));
            scroll.Add(modelsCard);

            // Risky actions: how Hermes treats commands that could change or delete things (Hermes approvals.mode)
            var riskCard = Ui.Card("settings-cx-card", Ui.Head("sliders", "Risky actions"));
            var riskNote = Ui.Note("");
            var riskRow = Ui.Row("");
            Ui.Put(riskCard, riskRow);
            Ui.Put(riskCard, riskNote);
            scroll.Add(riskCard);
            _ = LoadRisk(riskRow, riskNote);

            bool evOn = (bool?)E["key"] == true && !string.IsNullOrEmpty((string)E["voice_id"]);
            var voiceCard = Ui.Card("settings-cx-card", Ui.Head("mic", "Spoken replies (ElevenLabs)", Ui.Tag(evOn ? "On" : "Off", evOn ? "ok" : null)));
            Ui.Put(voiceCard, Ui.Note(evOn ? $"Voice: {(string)E["voice_name"] ?? (string)E["voice_id"]}" : "Monosapiens hears you; add a key so it can talk back."));
            var keyField = Ui.Field("", (bool?)E["key"] == true ? "Saved · paste to replace" : "Paste your ElevenLabs key"); keyField.isPasswordField = true;
            var voiceIdField = Ui.Field("", !string.IsNullOrEmpty((string)E["voice_id"]) ? (string)E["voice_id"] : "Optional: we pick a ready-made voice");
            Ui.Put(voiceCard, Ui.Labeled("API key", keyField));
            Ui.Put(voiceCard, Ui.Labeled("Voice ID", voiceIdField));
            var evMsg = Ui.L("", "s");
            var evSave = Ui.Btn("Save voice", null, "btn gold");
            evSave.clicked += async () =>
            {
                Sfx.Play("tick");
                var k = keyField.value.Trim(); var v = voiceIdField.value.Trim();
                if (k == "" && v == "" && (bool?)E["key"] != true) { evMsg.text = "Paste your ElevenLabs key first."; return; }
                evMsg.text = "Saving…";
                var rr = await Api.Post("/api/connections/elevenlabs", new JObject { ["key"] = k, ["voice_id"] = v });
                keyField.value = "";
                if (!Alive) return;
                evMsg.text = rr.ok && (bool?)rr["voice_id"] == true ? "Saved. Replies are spoken from now on." : (rr.ok ? "Key saved, but no voice was found. Paste a voice ID." : "Couldn't save.");
            };
            Ui.Put(voiceCard, Ui.Row("", evSave, evMsg));
            scroll.Add(voiceCard);

            bool gOn = !string.IsNullOrEmpty((string)G["state"]) && (string)G["state"] != "new" && (string)G["state"] != "none" && (string)G["state"] != "missing";
            var googleCard = Ui.Card("settings-cx-card", Ui.Head("mail", "Google", Ui.Tag(gOn ? "Connected" : ((string)G["state"] == "has_client" ? "Sign-in needed" : "Not connected"), gOn ? "ok" : null)), Ui.Note("Calendar, Gmail and Drive, through Hermes"));
            Ui.Put(googleCard, Ui.Btn(gOn ? "Reconnect" : "Connect Google", () => { Sfx.Play("tick"); OpenSetup("google"); }, gOn ? "btn" : "btn gold"));
            scroll.Add(googleCard);

            bool tgOn = (bool?)TG["connected"] == true;
            var tgCard = Ui.Card("settings-cx-card", Ui.Head("send", "Telegram", Ui.Tag(tgOn ? "Connected" : "Not connected", tgOn ? "ok" : null)), Ui.Note("Talk to Monosapiens from your phone"));
            if (tgOn)
            {
                async Task SetCopy(bool on) { var rr = await Api.Post("/api/connections/telegram-copy", new JObject { ["on"] = on }); if (Alive && !rr.ok) Toasts.Show(rr.message, true); }
                Ui.Put(tgCard, ToggleRow("Copy desk chats to Telegram", (bool?)TG["copy_desk"] == true, v => { _ = SetCopy(v); }));
            }
            Ui.Put(tgCard, Ui.Btn(tgOn ? "Change bot" : "Connect Telegram", () => { Sfx.Play("tick"); OpenSetup("telegram"); }, tgOn ? "btn" : "btn gold"));
            scroll.Add(tgCard);

            scroll.Add(Ui.Note((bool?)c["setup_app"] == true ? "Google, Telegram and new sign-ins open Monosapiens Setup, since they need a browser or your phone. This page updates by itself." : "Open Monosapiens Setup once from Finder so this page can open it for you."));
        }

static readonly (string mode, string label, string note)[] RiskModes =
        {
            ("manual", "Ask me first", "Monosapiens stops and asks you before any risky command. You approve or reject it in the app."),
            ("smart", "Smart", "An AI reviewer lets low-risk commands through and asks you about the rest."),
            ("off", "Let it run", "Risky commands run without asking. Fastest, but nothing stops a mistake."),
        };

        async Task LoadRisk(VisualElement row, Label note)
        {
            var r = await Api.Get("/api/settings/approvals");
            if (!Alive) return;
            row.Clear();
            var current = r.ok ? (string)r["mode"] ?? "smart" : "smart";
            foreach (var (mode, label, text) in RiskModes)
            {
                var m = mode;
                row.Add(Ui.Pill(label, m == current, async () =>
                {
                    Sfx.Play("tick");
                    note.text = "Saving…";
                    var w = await Api.Put("/api/settings/approvals", new JObject { ["mode"] = m });
                    if (!Alive) return;
                    if (!w.ok) { Toasts.Show(w.message ?? "Couldn't change that.", true); }
                    else Toasts.Show($"Risky actions: {RiskModes.First(x => x.mode == m).label}");
                    await LoadRisk(row, note);
                }));
            }
            note.text = RiskModes.FirstOrDefault(x => x.mode == current).note ?? "";
            if (!r.ok) note.text = "Couldn't read the setting from Hermes.";
        }

        async Task KeysTab()
        {
            var r = await Api.Get("/api/settings/keys");
            if (!Alive) return;
            body.Clear();
            if (!r.ok) { body.Add(Ui.Empty("Couldn't read keys", r.message)); return; }
            body.Add(Ui.Note("Keys for extra services. They're saved on this Mac only and never shown again. Your Claude and ChatGPT sign-ins don't need keys."));
            var scroll = Ui.Scroll();
            body.Add(scroll);
            foreach (var k in (r["keys"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>())
            {
                var name = (string)k["name"];
                bool set = (bool?)k["set"] == true;
                var card = Ui.Card("settings-cx-card", Ui.Row("", Ui.L(name, "b"), Ui.Grow(), Ui.Tag(set ? "Saved" : "Not set", set ? "ok" : null)));
                var field = Ui.Field("", set ? "Paste to replace" : "Paste key"); field.isPasswordField = true;
                var save = Ui.Btn("Save", null, "btn gold");
                save.clicked += async () =>
                {
                    Sfx.Play("tick");
                    if (string.IsNullOrWhiteSpace(field.value)) { Toasts.Show("Paste the key first.", true); return; }
                    var rr = await Api.Put("/api/settings/keys", new JObject { ["name"] = name, ["value"] = field.value.Trim() });
                    if (!Alive) return;
                    Toasts.Show(rr.ok ? (string)rr["message"] ?? "Saved." : rr.message, !rr.ok);
                    if (rr.ok && (string)rr["restart"] == "hermes" && await Confirm.Ask("Restart Hermes now so Monosapiens can use the new key?"))
                        await Api.Post("/api/system/restart", new JObject { ["what"] = "hermes" });
                    if (Alive) await KeysTab();
                };
                Ui.Put(card, Ui.Row("", field, save));
                scroll.Add(card);
            }
        }

        async Task ProfileTab()
        {
            var r = await Api.Get("/api/vault/doc/profile");
            if (!Alive) return;
            body.Clear();
            if (!r.ok) { body.Add(Ui.Empty("Couldn't read your profile", r.message)); return; }
            var m = r["meta"] as JObject ?? new JObject();
            var scroll = Ui.Scroll();
            var aliasF = Ui.Field((string)m["alias"] ?? "", "First name or nickname");
            var initialsF = Ui.Field((string)m["initials"] ?? "");
            var tzF = Ui.Field(string.IsNullOrEmpty((string)m["timezone"]) ? TimeZoneInfo.Local.Id : (string)m["timezone"]);
            var bodyF = Ui.Field((string)r["body"] ?? "", null, true); bodyF.style.height = 220;
            scroll.Add(Ui.Labeled("What Monosapiens calls you", aliasF));
            scroll.Add(Ui.Labeled("Initials (top-right badge)", initialsF));
            scroll.Add(Ui.Labeled("Time zone", tzF));
            scroll.Add(Ui.Labeled("About you", bodyF));
            var onbBtn = Ui.Btn("Run onboarding again", () => { Sfx.Play("tick"); Moments.Onboarding(); }, "btn");
            var save = Ui.Btn("Save", null, "btn gold");
            save.clicked += async () =>
            {
                Sfx.Play("tick");
                var rr = await Api.Put("/api/vault/doc/profile", new JObject
                {
                    ["body"] = bodyF.value, ["version"] = r["version"],
                    ["meta"] = new JObject { ["alias"] = aliasF.value, ["initials"] = initialsF.value.ToUpperInvariant(), ["timezone"] = tzF.value },
                });
                Toasts.Show(rr.ok ? "Profile saved" : rr.message, !rr.ok);
                if (Alive) await ProfileTab();
            };
            scroll.Add(Ui.Row("", onbBtn, save));
            body.Add(scroll);
        }

        async Task UsageTab()
        {
            var r = await Api.Get("/api/usage");
            if (!Alive) return;
            body.Clear();
            if (!r.ok) { body.Add(Ui.Empty("Usage isn't available", r.message)); return; }
            var scroll = Ui.Scroll();
            void Flat(JObject o, string pre)
            {
                foreach (var kv in o)
                {
                    if (kv.Key == "ok") continue;
                    if (kv.Value is JObject sub) Flat(sub, pre + kv.Key + " · ");
                    else scroll.Add(Ui.Row("mrow", Ui.L((pre + kv.Key).Replace("_", " "), "grow"), Ui.L(kv.Value?.ToString() ?? "", "b")));
                }
            }
            if (r.data is JObject o2) Flat(o2, "");
            body.Add(scroll);
        }

        async Task SystemTab()
        {
            var r = await Api.Get("/api/system");
            if (!Alive) return;
            body.Clear();
            if (!r.ok) { body.Add(Ui.Empty("Couldn't check the system", r.message)); return; }
            var s = r.data as JObject;
            var scroll = Ui.Scroll();
            VisualElement Line(bool ok, string name, string detail) => Ui.Row("mrow", ok ? Ui.Ic("check", 14, "ok") : Ui.Ic("bell", 14, "bad"), Ui.Col("grow", Ui.L(name, "b"), Ui.L(detail, "s")));
            scroll.Add(Line((bool?)s["hermes"]?["running"] == true, "Hermes", (bool?)s["hermes"]?["running"] == true ? $"Running (process {(int?)s["hermes"]?["pid"]})" : "Not running"));
            scroll.Add(Line((bool?)s["telegram"]?["connected"] == true, "Telegram", (bool?)s["telegram"]?["connected"] == true ? "Bot connected" : "Not connected"));
            scroll.Add(Line((bool?)s["voice"]?["running"] == true, "Voice server", $"Up for {Mathf.RoundToInt(((int?)s["voice"]?["uptime_s"] ?? 0) / 60f)} minutes"));
            scroll.Add(Line((bool?)s["vault"]?["ok"] == true, "Your vault", (string)s["vault"]?["path"]));
            scroll.Add(Ui.Row("", RestartBtn("Restart Hermes", "hermes", "Restart Hermes? Telegram pauses for about 20 seconds."),
                RestartBtn("Restart voice server", "voice", "Restart the voice server? The HUD reconnects by itself.")));
            scroll.Add(Ui.L("Updates", "settings-group"));
            var upCard = Ui.Card("settings-cx-card", Ui.Note("Checking for updates…"));
            scroll.Add(upCard);
            _ = UpdatesCard(upCard);
            scroll.Add(Ui.L("Recent warnings and errors", "settings-group"));
            var errors = (s["errors"] as JArray)?.Select(x => (string)x).ToList() ?? new List<string>();
            if (errors.Count == 0) scroll.Add(Ui.Note("Nothing recent."));
            else foreach (var e in errors) scroll.Add(Ui.L(e, "settings-log-line"));
            body.Add(scroll);
        }
    }
}
