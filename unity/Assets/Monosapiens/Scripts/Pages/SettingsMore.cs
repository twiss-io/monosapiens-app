// Settings tabs added with the settings work on main (server/hud/pages/settings.js has the web versions):
//   hermes     Everything in Hermes: Hermes's own dashboard pages, opened in the browser through the HUD's :9443 proxy
//   app        Monosapiens's own settings (/api/settings/app), grouped: voice, speech (Soniox / Whisper), notifications
//              and quiet hours (+ the morning brief and evening check-in), backup (+ Back up now, download), appearance…
//   providers  AI providers: signed-in accounts, the model in use, fallbacks, and API keys (/api/providers)
// plus the Updates card on the System tab (/api/update).
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Networking;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public partial class SettingsPage
    {
        static readonly (string route, string title, string desc)[] HERMES_PAGES =
        {
            ("models", "Models", "Main, voice-free, background and mixture-of-agents models; reasoning; cost"),
            ("env", "Keys & logins", "Every provider's API key and OAuth sign-in, secrets"),
            ("mcp", "MCP servers", "Add by URL or command, OAuth, test connection, per-server tools"),
            ("channels", "Channels", "Telegram, WhatsApp, Slack, Discord, Signal, email… live status"),
            ("pairing", "Pairing", "Approve who can message your agent on each channel"),
            ("webhooks", "Webhooks", "Let other apps trigger your agent"),
            ("skills", "Skills", "Installed skills, the hub, safety ratings, edit and lock"),
            ("plugins", "Plugins", "Install, update, enable and configure plugins"),
            ("config", "All configuration", "Agent, terminal, display, delegation, memory, compression, security, browser, voice, speech, logging"),
            ("cron", "Scheduled jobs", "Every job, schedule, delivery and run history"),
            ("sessions", "Sessions", "Every conversation: search, rename, export, import"),
            ("analytics", "Analytics", "Tokens, cost and activity over time"),
            ("logs", "Logs", "Gateway, agent and error logs"),
            ("system", "System", "Update Hermes, backup and restore, memory reset, hooks, debug report"),
            ("profiles", "Profiles", "The monosapiens profile and any others"),
            ("files", "Files", "Files your agent can see"),
        };

        static string ServerHost => Uri.TryCreate(Api.Server, UriKind.Absolute, out var u) ? u.Host : "localhost";

        void HermesTab()
        {
            body.Clear();
            body.Add(Ui.Note("Every Hermes setting, in Hermes's own dashboard (profile monosapiens is preselected). It opens in your browser " +
                             "through the HUD's secure proxy. If the browser asks for the HUD code, open the HUD once and enter it."));
            var scroll = Ui.Scroll();
            scroll.Add(Ui.Card("settings-cx-card", Ui.Row("", Ui.Col("grow", Ui.L("Sign this browser in", "b"),
                Ui.L("Opens the HUD; enter your HUD code there once and every page below opens straight away.", "s")),
                Ui.Btn("Open HUD →", () => { Sfx.Play("tick"); Application.OpenURL($"https://{ServerHost}:8766/#/settings/hermes"); }, "btn"))));
            foreach (var (route, title, desc) in HERMES_PAGES)
            {
                var r = route;
                scroll.Add(Ui.Card("settings-cx-card", Ui.Row("", Ui.Col("grow", Ui.L(title, "b"), Ui.L(desc, "s")),
                    Ui.Btn("Open →", () => { Sfx.Play("tick"); Application.OpenURL($"https://{ServerHost}:9443/{r}"); }, "btn"))));
            }
            body.Add(scroll);
        }

        // ------------------------------------------------------------------------------------- Monosapiens settings
        async Task AppTab()
        {
            var t = new[] { Api.Get("/api/settings/app"), Api.Get("/api/automations") };
            await Task.WhenAll(t);
            if (!Alive) return;
            var (r, au) = (t[0].Result, t[1].Result);
            body.Clear();
            if (!r.ok) { body.Add(Ui.Empty("Couldn't read the settings", r.message)); return; }
            var settings = (r["settings"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            JToken Val(string key) => settings.FirstOrDefault(s => (string)s["key"] == key)?["value"];
            body.Add(Ui.Note("Settings that belong to Monosapiens itself: the voice server, the HUD and your vault. Everything Hermes does is under Everything in Hermes."));
            var scroll = Ui.Scroll();
            var groups = settings.Select(s => (string)s["group"] ?? "Other").Distinct().ToList();
            foreach (var g in groups)
            {
                scroll.Add(Ui.L(g, "settings-group"));
                foreach (var s in settings.Where(x => ((string)x["group"] ?? "Other") == g)) scroll.Add(SettingCard(s));
                if (g == "Notifications & quiet hours") Rhythms(scroll, au, Val);
                if (g == "Backup") { var bk = Ui.Card("settings-cx-card"); scroll.Add(bk); _ = BackupCard(bk); }
                if (g == "Appearance") scroll.Add(Ui.Note("Appearance applies to the web HUD; this app keeps its own look."));
            }
            body.Add(scroll);
        }

        VisualElement SettingCard(JObject s)
        {
            string key = (string)s["key"], type = (string)s["type"];
            var v = s["value"];
            Func<string> read;
            VisualElement input;
            if (type == "bool" || type == "enum")
            {
                var opts = type == "bool" ? new List<string> { "On", "Off" } : (s["options"] as JArray)?.Select(x => (string)x).ToList() ?? new List<string>();
                string cur = type == "bool" ? ((bool?)v == true ? "On" : "Off") : (string)v;
                var dd = new DropdownField(opts, Math.Max(0, opts.IndexOf(cur)));
                Ui.Cls(dd, "field select");
                read = () => type == "bool" ? (dd.value == "On" ? "true" : "false") : dd.value;
                input = dd;
            }
            else
            {
                string text = v is JArray a ? string.Join(", ", a.Select(x => (string)x)) : (string)v ?? "";
                var f = Ui.Field(text, type == "time" ? "HH:MM" : null, type == "longtext");
                read = () => f.value;
                input = f;
            }
            var save = Ui.Btn("Save", null, "btn gold");
            save.clicked += async () =>
            {
                Sfx.Play("tick");
                var res = await Api.Put("/api/settings/app", new JObject { ["key"] = key, ["value"] = read() });
                if (!Alive) return;
                Toasts.Show(res.ok ? (string)res["message"] ?? "Saved." : res.message, !res.ok);
                if (res.ok && (string)res["restart"] == "voice" && await Confirm.Ask("Restart the voice server now to apply it?"))
                    await Api.Post("/api/system/restart", new JObject { ["what"] = "voice" });
            };
            var head = Ui.Col("grow", Ui.L((string)s["label"] + ((bool?)s["restart"] == true ? "  (needs a restart)" : ""), "b"), Ui.L((string)s["help"], "s"));
            return Ui.Card("settings-cx-card", head, Ui.Row("", input, save));
        }

        static int Mins(string hhmm)
        {
            var p = (hhmm ?? "0:0").Split(':');
            return p.Length == 2 && int.TryParse(p[0], out var h) && int.TryParse(p[1], out var m) ? h * 60 + m : 0;
        }

        // The morning brief and evening check-in are Hermes jobs (also on Automations): on/off, time, where.
        void Rhythms(VisualElement scroll, ApiResult au, Func<string, JToken> val)
        {
            var jobs = (au.ok ? au["automations"] as JArray : null)?.OfType<JObject>().ToList() ?? new List<JObject>();
            bool Quiet(string t)
            {
                if ((bool?)val("notify.quiet_hours") != true) return false;
                int a = Mins((string)val("notify.quiet_start")), b = Mins((string)val("notify.quiet_end")), x = Mins(t);
                return a <= b ? a <= x && x < b : x >= a || x < b;
            }
            scroll.Add(Ui.L("Scheduled messages", "settings-group"));
            foreach (var (name, label, help) in new[] {
                ("ms-morning-brief", "Morning brief", "Your day ahead: calendar, tasks, what needs attention."),
                ("ms-evening-checkin", "Evening check-in", "A short look back at the day, filed into your pillars.") })
            {
                var j = jobs.FirstOrDefault(x => (string)x["name"] == name);
                if (j == null) continue;
                var parts = ((string)j["schedule"] ?? "").Split(' ');
                string time = parts.Length == 5 && int.TryParse(parts[1], out var hh) && int.TryParse(parts[0], out var mm) ? $"{hh:00}:{mm:00}" : "";
                bool on = (bool?)j["enabled"] == true;
                var onDd = new DropdownField(new List<string> { "On", "Off" }, on ? 0 : 1); Ui.Cls(onDd, "field select");
                var where = new DropdownField(new List<string> { "Telegram", "HUD only" }, (string)j["deliver"] == "telegram" ? 0 : 1); Ui.Cls(where, "field select");
                var timeF = Ui.Field(time, "HH:MM");
                var save = Ui.Btn("Save", null, "btn gold");
                string id = (string)j["id"];
                save.clicked += async () =>
                {
                    Sfx.Play("tick");
                    var res = await Api.Patch($"/api/automations/{Api.Q(id)}", new JObject {
                        ["preset"] = new JObject { ["kind"] = "daily", ["time"] = timeF.value.Trim() },
                        ["deliver"] = where.value == "Telegram" ? "telegram" : "local" });
                    if (res.ok) res = await Api.Post($"/api/automations/{Api.Q(id)}/{(onDd.value == "On" ? "resume" : "pause")}");
                    if (!Alive) return;
                    Toasts.Show(res.ok ? "Saved." : res.message, !res.ok);
                    if (res.ok) await AppTab();
                };
                var card = Ui.Card("settings-cx-card", Ui.Row("", Ui.Col("grow", Ui.L(label, "b"), Ui.L(help, "s")), Ui.Tag(on ? "On" : "Off", on ? "ok" : null)));
                if (on && time != "" && Quiet(time)) Ui.Put(card, Ui.L("This is inside your quiet hours, so it won't reach your phone.", "s bad"));
                Ui.Put(card, Ui.Row("", onDd, timeF, where, save));
                scroll.Add(card);
            }
        }

        async Task BackupCard(VisualElement card)
        {
            var b = await Api.Get("/api/backup");
            if (!Alive) return;
            card.Clear();
            if (!b.ok) { Ui.Put(card, Ui.Note(b.message)); return; }
            var last = b["last"] as JObject;
            int changed = (int?)b["uncommitted"] ?? 0;
            string line = last != null
                ? $"Last backup {DateTimeOffset.FromUnixTimeSeconds((long)(double)last["at"]).ToLocalTime():d MMM HH:mm}: {(string)last["message"]}"
                : "No backup yet.";
            if (changed > 0) line += $" · {changed} file{(changed == 1 ? "" : "s")} changed since";
            if ((bool?)b["remote"] != true) line += " · no GitHub remote";
            Ui.Put(card, Ui.Row("", Ui.Col("grow", Ui.L("Your vault's backups", "b"), Ui.L(line, "s")),
                Ui.Tag(last != null && (bool?)last["ok"] == true ? "OK" : "—", last != null && (bool?)last["ok"] == true ? "ok" : null)));
            var now = Ui.Btn("Back up now", null, "btn gold");
            now.clicked += async () =>
            {
                Sfx.Play("tick"); now.SetEnabled(false); now.text = "Backing up…";
                var res = await Api.Post("/api/backup");
                if (!Alive) return;
                Toasts.Show(res.ok ? (string)res["message"] : res.message, !res.ok);
                await BackupCard(card);
            };
            var dl = Ui.Btn("Download a copy (.zip)", () => { Sfx.Play("tick"); _ = DownloadVault(); }, "btn");
            Ui.Put(card, Ui.Row("", now, dl));
            Ui.Put(card, Ui.Note("The download has every note plus entities.json: every entry with its links and pillars, for other tools. It's saved to your Downloads folder."));
        }

        static async Task DownloadVault()
        {
            using var req = UnityWebRequest.Get(Api.Server + "/api/vault/export");
            if (Api.Token != "") req.SetRequestHeader("x-jarvis-token", Api.Token);
            req.timeout = 120;
            var op = req.SendWebRequest();
            while (!op.isDone) await Task.Yield();
            if (req.result != UnityWebRequest.Result.Success) { Toasts.Show("The download failed: " + req.error, true); return; }
            var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
            var path = Path.Combine(dir, $"monosapiens-vault-{DateTime.Now:yyyy-MM-dd}.zip");
            File.WriteAllBytes(path, req.downloadHandler.data);
            Toasts.Show("Saved to Downloads: " + Path.GetFileName(path));
        }

        // ------------------------------------------------------------------------------------- AI providers
        async Task ProvidersTab()
        {
            var r = await Api.Get("/api/providers");
            if (!Alive) return;
            body.Clear();
            if (!r.ok) { body.Add(Ui.Empty("Couldn't read your AI providers", r.message)); return; }
            var providers = (r["providers"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var acc = r["accounts"] as JObject ?? new JObject();
            var typing = r["typing"] as JObject ?? new JObject();
            var fallbacks = (r["fallbacks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            string Name(string id) => (string)providers.FirstOrDefault(p => (string)p["id"] == id)?["name"] ?? id;

            body.Add(Ui.Note($"In use: {Name((string)typing["provider"])} · {(string)typing["model"] ?? "no model chosen"}. " +
                             (fallbacks.Count > 0 ? "If it fails: " + string.Join(" → ", fallbacks.Select(f => $"{Name((string)f["provider"])} {(string)f["model"]}")) + "."
                                                  : "No fallback: if this provider is down, replies stop until it's back.")));
            var scroll = Ui.Scroll();
            scroll.Add(Ui.L("Signed in", "settings-group"));
            var signed = acc.Properties().Where(p => (p.Value as JArray)?.Count > 0).ToList();
            if (signed.Count == 0) scroll.Add(Ui.Note("No accounts yet."));
            foreach (var p in signed)
            {
                var list = (JArray)p.Value;
                var card = Ui.Card("settings-cx-card", Ui.Row("", Ui.L(Name(p.Name), "b"), Ui.Grow(), Ui.Tag($"{list.Count} account{(list.Count == 1 ? "" : "s")}", "ok")));
                foreach (JObject a in list)
                    Ui.Put(card, Ui.Row("mrow", Ui.L((string)a["label"] ?? "", "grow"), Ui.L((string)a["type"] ?? "", "s"), (bool?)a["active"] == true ? Ui.Tag("in use", "gold") : null));
                scroll.Add(card);
            }
            scroll.Add(Ui.L("Add an API key", "settings-group"));
            scroll.Add(Ui.Note("Providers that sign in with an account (Claude, ChatGPT…) are connected from Everything in Hermes → Keys & logins."));
            foreach (var p in providers.Where(p => (bool?)p["local"] != true && !string.IsNullOrEmpty((string)p["key_env"])))
            {
                string id = (string)p["id"];
                var field = Ui.Field("", "Paste API key"); field.isPasswordField = true;
                var save = Ui.Btn("Add", null, "btn gold");
                save.clicked += async () =>
                {
                    Sfx.Play("tick");
                    if (string.IsNullOrWhiteSpace(field.value)) { Toasts.Show("Paste the key first.", true); return; }
                    var res = await Api.Post($"/api/providers/{Api.Q(id)}/key", new JObject { ["key"] = field.value.Trim() });
                    field.value = "";
                    if (!Alive) return;
                    Toasts.Show(res.ok ? (string)res["message"] ?? "Added." : res.message, !res.ok);
                    if (res.ok) await ProvidersTab();
                };
                bool has = acc[id] is JArray al && al.Count > 0;
                scroll.Add(Ui.Card("settings-cx-card", Ui.Row("", Ui.Col("grow", Ui.L((string)p["name"] ?? id, "b"), Ui.L((string)p["base_url"] ?? "", "s")), has ? Ui.Tag("Connected", "ok") : null),
                    Ui.Row("", field, save)));
            }
            body.Add(scroll);
        }

        // ------------------------------------------------------------------------------------- Updates (System tab)
        async Task UpdatesCard(VisualElement card)
        {
            var u = await Api.Get("/api/update");
            if (!Alive) return;
            card.Clear();
            if (!u.ok) { Ui.Put(card, Ui.Note(u.message)); return; }
            var m = u["monosapiens"] as JObject ?? new JObject();
            var h = u["hermes"] as JObject ?? new JObject();
            var run = u["run"] as JObject;
            bool running = (string)run?["status"] == "running";
            int behind = (int?)m["behind"] ?? 0;
            bool hermesBehind = (string)h["installed"] != (string)h["tested"];
            bool avail = behind > 0 || hermesBehind, dirty = (bool?)m["dirty"] == true;
            string hNote = !string.IsNullOrEmpty((string)h["latest"]) && (string)h["latest"] != (string)h["tested"] && (string)h["latest"] != (string)h["installed"]
                ? $" · Hermes {(string)h["latest"]} is out; Monosapiens moves to it once it's been tested with it." : "";
            Ui.Put(card, Ui.Row("", Ui.Col("grow", Ui.L($"Monosapiens {(string)m["commit"]}  {(string)m["date"]}", "b"),
                    Ui.L($"Hermes {(string)h["installed"]} · tested with {(string)h["tested"]}{hNote}", "s")),
                Ui.Tag(running ? "Updating…" : avail ? $"{behind} new change{(behind == 1 ? "" : "s")}" : "Up to date", avail ? null : "ok")));
            if (run != null && (string)run["message"] != null && (string)run["status"] != null) Ui.Put(card, Ui.L((string)run["message"], "s"));
            if (dirty) Ui.Put(card, Ui.Note("The code folder has changes that aren't saved to git, so updating is paused until they are."));
            var go = Ui.Btn("Update now", null, "btn gold");
            go.SetEnabled(avail && !running && !dirty);
            go.clicked += async () =>
            {
                if (!await Confirm.Ask("Update now? Monosapiens restarts near the end (about a minute).")) return;
                var res = await Api.Post("/api/update");
                Toasts.Show(res.ok ? (string)res["message"] : res.message, !res.ok);
                for (int i = 0; res.ok && i < 60 && Alive; i++)          // follow it through the restart
                {
                    await Task.Delay(4000);
                    var s = await Api.Get("/api/update");
                    if (s.ok && (string)s["run"]?["status"] != "running") break;
                }
                if (Alive) await UpdatesCard(card);
            };
            var check = Ui.Btn("Check again", async () => { await Api.Get("/api/update?refresh=1"); if (Alive) await UpdatesCard(card); }, "btn");
            Ui.Put(card, Ui.Row("", go, check));
        }
    }
}
