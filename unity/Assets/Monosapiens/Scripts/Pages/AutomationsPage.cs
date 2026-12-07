// Automations: jobs Monosapiens runs on its own (Hermes's scheduler). Same data/actions as server/hud/pages/automations.js:
// GET /api/automations, POST .../run, POST .../pause|resume, PATCH/POST for edit/new, DELETE for delete.
// Each automation is a "clockwork" card: a slowly turning gear while it's on, a status glow (ok/bad/off).
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class AutomationsPage : Page
    {
        static readonly Dictionary<string, string> NICE = new()
        {
            ["ms-calendar-sync"] = "Calendar sync", ["ms-noticed"] = "Nightly review (AI Noticed)",
            ["ms-morning-brief"] = "Morning brief", ["ms-evening-checkin"] = "Evening check-in",
        };
        static string Nice(string n) => n != null && NICE.TryGetValue(n, out var v) ? v : n;

        static readonly string[] KIND_KEYS = { "daily", "weekdays", "weekly", "every", "cron" };
        static readonly string[] KIND_LABELS = { "Every day", "Weekdays (Mon to Fri)", "Once a week", "Every few minutes", "Custom (schedule code)" };
        static readonly string[] DAY_KEYS = { "mon", "tue", "wed", "thu", "fri", "sat", "sun" };
        static readonly string[] DAY_LABELS = { "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday" };

        List<JObject> rows = new();
        string tab = "scheduled";
        string query = "";
        VisualElement body;

        public override void Mount()
        {
            var search = Ui.Field("", "Search automations…", false, "automations-search");
            search.RegisterValueChangedCallback(e => { query = (e.newValue ?? "").ToLowerInvariant(); Draw(); });
            var addBtn = Ui.Primary("New automation", () => { Sfx.Play("tick"); Edit(null); }, "plus");
            Root.Add(Pages.Title("clock", "Automations", "Things Monosapiens does on its own, on a schedule", search, addBtn));

            var tabsRow = Pages.Tabs(new (string, string)[] { ("scheduled", "Scheduled"), ("history", "Last results"), ("webhooks", "Webhooks") },
                tab, k => { tab = k; Draw(); }, out _);
            Root.Add(tabsRow);

            body = Ui.E("automations-body fill");
            Root.Add(body);

            body.Add(Pages.Loading());
            _ = Load();
            Poll(Load, 15000);
        }

        async System.Threading.Tasks.Task Load()
        {
            var r = await Api.Get("/api/automations");
            if (!Alive) return;
            if (!r.ok) { body.Clear(); body.Add(Ui.Empty("Couldn't load automations", r.message, "clock")); return; }
            rows = (r["automations"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            Draw();
        }

        void Draw()
        {
            body.Clear();
            if (tab == "webhooks") { DrawWebhooks(); return; }
            if (tab == "history") { DrawHistory(); return; }
            DrawScheduled();
        }

        List<JObject> Filtered() => string.IsNullOrEmpty(query) ? rows
            : rows.Where(a => (Nice((string)a["name"]) + " " + (string)a["prompt"]).ToLowerInvariant().Contains(query)).ToList();

        void DrawWebhooks()
        {
            body.Add(Ui.Empty("Webhooks are off",
                "Webhooks let other apps (a form, GitHub, your website) wake Monosapiens up with a link. Switching them on opens a door on your network, so it stays off until you ask. Tell Monosapiens what you want to connect and it will walk you through it.",
                "zap", "Ask Monosapiens", () => { Sfx.Play("tick"); App.Ask("I want another app to trigger you with a webhook. "); }));
        }

        void DrawHistory()
        {
            var list = Filtered();
            if (list.Count == 0) { body.Add(Ui.Empty("Nothing has run yet")); return; }
            var scroll = Ui.Scroll();
            foreach (var a in list)
            {
                string ls = (string)a["last_status"];
                bool ok = ls == "ok" || ls == "success";
                var statusIc = string.IsNullOrEmpty(ls) ? "·" : ok ? "✓" : "✕";
                var when = !string.IsNullOrEmpty((string)a["last_run_at"]) ? "Last ran " + Ui.When((string)a["last_run_at"]) : "Hasn't run yet";
                var err = (string)a["last_error"];
                if (!string.IsNullOrEmpty(err)) when += " · " + err.Split('\n')[0];
                var tag = Ui.L(statusIc, "automations-stat " + (string.IsNullOrEmpty(ls) ? "" : ok ? "ok" : "bad"));
                scroll.Add(Ui.Row("mrow", tag, Ui.Col("grow", Ui.L(Nice((string)a["name"]), "b"), Ui.L(when, "s"))));
            }
            body.Add(scroll);
        }

        void DrawScheduled()
        {
            var list = Filtered();
            if (list.Count == 0)
            {
                body.Add(rows.Count > 0 ? Ui.Empty("Nothing matches")
                    : Ui.Empty("No automations yet", "Set one up here, or just ask: \"every Sunday at 6pm, review my week with me\".", "clock",
                        "New automation", () => { Sfx.Play("tick"); Edit(null); }));
                return;
            }
            var scroll = Ui.Scroll();
            var grid = Ui.E("automations-grid");
            scroll.Add(grid);
            int i = 0;
            foreach (var a in list) { grid.Add(Card(a, i)); i++; }
            body.Add(scroll);
        }

        string Status(JObject a)
        {
            bool enabled = (bool?)a["enabled"] == true;
            if (!enabled) return "off";
            var ls = (string)a["last_status"];
            if (!string.IsNullOrEmpty(ls) && ls != "ok" && ls != "success") return "bad";
            return "ok";
        }

        VisualElement Card(JObject a, int index)
        {
            bool enabled = (bool?)a["enabled"] == true;
            string status = Status(a);
            var glow = Ui.E("automations-glow " + status);
            Gfx.Bg(glow, Gfx.Glow(150, 1.8f));

            var gear = Ui.Ic("gear", 22, "gold automations-gear" + (enabled ? " spin" : ""));
            if (enabled)
            {
                float rot = 0;
                gear.schedule.Execute(() => { rot += 0.6f; gear.style.rotate = new Rotate(rot); }).Every(33);
            }

            var sw = SwitchEl(enabled, async () =>
            {
                Sfx.Play("tick");
                var r = await Api.Post($"/api/automations/{Api.Q((string)a["id"])}/{(enabled ? "pause" : "resume")}");
                if (!Alive) return;
                Toasts.Show(r.ok ? $"{Nice((string)a["name"])} {(enabled ? "paused" : "is on")}" : r.message, !r.ok);
                await Load();
            });

            var top = Ui.Row("automations-top", gear, Ui.L(Nice((string)a["name"]), "b grow"), sw);
            var promptText = (string)a["prompt"];
            if (string.IsNullOrEmpty(promptText)) promptText = !string.IsNullOrEmpty((string)a["script"]) ? "Runs a built-in script" : "";
            var prompt = Ui.L(promptText, "note automations-prompt");

            var meta = Ui.Row("automations-meta");
            meta.Add(Ui.Tag((string)a["schedule_words"], "gold"));
            meta.Add(Ui.Tag((string)a["deliver"] == "telegram" ? "📱 Telegram" : "🖥 HUD"));
            if (enabled && !string.IsNullOrEmpty((string)a["next_run_at"])) meta.Add(Ui.Tag("Next: " + Ui.When((string)a["next_run_at"])));
            var lastStatus = (string)a["last_status"];
            if (!string.IsNullOrEmpty(lastStatus) && lastStatus != "ok" && lastStatus != "success") meta.Add(Ui.Tag("Last run failed", "bad"));

            var runBtn = Ui.Btn("Run now", null, "btn");
            runBtn.clicked += async () =>
            {
                Sfx.Play("tick"); runBtn.SetEnabled(false);
                var r = await Api.Post($"/api/automations/{Api.Q((string)a["id"])}/run");
                if (!Alive) return;
                runBtn.SetEnabled(true);
                Toasts.Show(r.ok ? $"{Nice((string)a["name"])} is running now" : r.message, !r.ok);
                await Load();
            };
            var editBtn = Ui.Btn("Edit", () => { Sfx.Play("tick"); Edit(a); }, "btn");
            var btns = Ui.Row("automations-btns", runBtn, editBtn);

            var card = Ui.Card("automations-card" + (enabled ? "" : " off"), glow, top, prompt, meta, btns);
            card.style.opacity = 0; card.style.translate = new Translate(0, 10);
            card.schedule.Execute(() => { card.style.opacity = 1; card.style.translate = new Translate(0, 0); }).StartingIn(20 + index * 35);
            return card;
        }

        VisualElement SwitchEl(bool on, Action onClick)
        {
            var sw = new Button(onClick);
            Ui.Cls(sw, "automations-switch" + (on ? " on" : ""));
            sw.Add(Ui.E("automations-thumb"));
            sw.tooltip = on ? "On: click to pause" : "Paused: click to turn on";
            return sw;
        }

        // ---- edit / new drawer -----------------------------------------------------------------------
        static (string kind, string time, string day, int minutes, string expr) PresetOf(string expr0)
        {
            var e = (expr0 ?? "").Trim();
            var m = Regex.Match(e, @"^\*/(\d+) \* \* \* \*$");
            if (m.Success) return ("every", "09:00", "mon", int.Parse(m.Groups[1].Value), "");
            m = Regex.Match(e, @"^(\d+) (\d+) \* \* (\*|1-5|[0-6])$");
            if (m.Success)
            {
                var time = $"{int.Parse(m.Groups[2].Value):00}:{int.Parse(m.Groups[1].Value):00}";
                var dow = m.Groups[3].Value;
                if (dow == "*") return ("daily", time, "mon", 30, "");
                if (dow == "1-5") return ("weekdays", time, "mon", 30, "");
                string[] map = { "sun", "mon", "tue", "wed", "thu", "fri", "sat" };
                return ("weekly", time, map[int.Parse(dow)], 30, "");
            }
            return ("cron", "09:00", "mon", 30, e);
        }

        void Edit(JObject a)
        {
            var preset = PresetOf(a != null ? (string)a["schedule"] : null);
            bool builtIn = a != null && !string.IsNullOrEmpty((string)a["script"]) && string.IsNullOrEmpty((string)a["prompt"]);

            var fields = new List<DrawerField> { new DrawerField { id = "name", label = "Name", value = a != null ? (string)a["name"] : "", placeholder = "Weekly review" } };
            if (!builtIn)
                fields.Add(new DrawerField
                {
                    id = "prompt", label = "What should Monosapiens do?", type = "textarea", rows = 5,
                    value = a != null ? (string)a["prompt"] : "",
                    placeholder = "Review my week: what went well, what slipped, and the 3 things that matter next week.",
                });
            fields.Add(new DrawerField
            {
                id = "deliver", label = "Send the result to", type = "select",
                value = a != null ? (string)a["deliver"] : "telegram",
                options = new List<(string, string)> { ("telegram", "📱 Telegram"), ("local", "🖥 HUD only") },
            });

            string kind = preset.kind, time = preset.time, day = preset.day, expr = preset.expr;
            int minutes = preset.minutes;

            Drawer.Open(a != null ? $"Edit {Nice((string)a["name"])}" : "New automation", fields,
                onSave: async vals =>
                {
                    var presetBody = new JObject { ["kind"] = kind, ["time"] = time, ["day"] = day, ["minutes"] = minutes, ["expr"] = expr };
                    var body = new JObject { ["name"] = vals["name"], ["deliver"] = vals["deliver"], ["preset"] = presetBody };
                    if (!builtIn) body["prompt"] = vals.TryGetValue("prompt", out var p) ? p : "";
                    var r = a != null ? await Api.Patch($"/api/automations/{Api.Q((string)a["id"])}", body) : await Api.Post("/api/automations", body);
                    if (!r.ok) { Toasts.Show(r.message, true); return false; }
                    Toasts.Show(a != null ? "Saved" : "Automation created");
                    if (Alive) await Load();
                    return true;
                },
                onDelete: a != null ? async () =>
                {
                    var r = await Api.Delete($"/api/automations/{Api.Q((string)a["id"])}");
                    Toasts.Show(r.ok ? "Deleted" : r.message, !r.ok);
                    if (Alive) await Load();
                } : (Func<System.Threading.Tasks.Task>)null,
                deleteLabel: "Delete",
                deleteConfirm: a != null ? $"Delete \"{Nice((string)a["name"])}\"? It stops running for good." : null,
                extra: panel =>
                {
                    var kindDD = new DropdownField(KIND_LABELS.ToList(), Array.IndexOf(KIND_KEYS, kind));
                    Ui.Cls(kindDD, "field select");
                    var dayDD = new DropdownField(DAY_LABELS.ToList(), Math.Max(0, Array.IndexOf(DAY_KEYS, day)));
                    Ui.Cls(dayDD, "field select");
                    var timeField = Ui.Field(time, "09:00");
                    var minutesField = Ui.Field(minutes.ToString(), "30");
                    var exprField = Ui.Field(expr, "30 7 * * *");

                    var timeLabeled = Ui.Labeled("At", timeField);
                    var dayLabeled = Ui.Labeled("On", dayDD);
                    var minutesLabeled = Ui.Labeled("Every how many minutes", minutesField);
                    var exprLabeled = Ui.Labeled("Schedule code", exprField, "Minute, hour, day of month, month, day of week.");

                    void Sync()
                    {
                        timeLabeled.style.display = (kind == "daily" || kind == "weekdays" || kind == "weekly") ? DisplayStyle.Flex : DisplayStyle.None;
                        dayLabeled.style.display = kind == "weekly" ? DisplayStyle.Flex : DisplayStyle.None;
                        minutesLabeled.style.display = kind == "every" ? DisplayStyle.Flex : DisplayStyle.None;
                        exprLabeled.style.display = kind == "cron" ? DisplayStyle.Flex : DisplayStyle.None;
                    }

                    kindDD.RegisterValueChangedCallback(e => { kind = KIND_KEYS[Math.Max(0, KIND_LABELS.ToList().IndexOf(e.newValue))]; Sync(); });
                    dayDD.RegisterValueChangedCallback(e => day = DAY_KEYS[Math.Max(0, DAY_LABELS.ToList().IndexOf(e.newValue))]);
                    timeField.RegisterValueChangedCallback(e => time = e.newValue);
                    minutesField.RegisterValueChangedCallback(e => { if (int.TryParse(e.newValue, out var n)) minutes = n; });
                    exprField.RegisterValueChangedCallback(e => expr = e.newValue);

                    panel.Add(Ui.Labeled("How often", kindDD));
                    panel.Add(timeLabeled); panel.Add(dayLabeled); panel.Add(minutesLabeled); panel.Add(exprLabeled);
                    Sync();
                });
        }
    }
}
