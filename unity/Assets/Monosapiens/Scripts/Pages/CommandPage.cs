// Command Centre (NEW page, docs/design-refs/v1/command-centre.jpg): operations hub. Real data only — automations
// (GET /api/automations), Hermes skills (GET /api/plugins), LifeState activity + AI Noticed, chats (GET /api/chats).
// Approvals: live approval_request events over the socket while mounted, plus Demo.Approvals() when there are none
// live (demo decisions are never sent to the server). Anything without data gets an honest empty state.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class CommandPage : Page
    {
        static readonly (string key, string label)[] TABS =
        {
            ("operations", "Operations"), ("agents", "Agents"), ("workflows", "Workflows"),
            ("schedules", "Schedules"), ("logs", "Logs"), ("insights", "Insights"),
        };
        static readonly Dictionary<string, string> NICE = new()
        {
            ["ms-calendar-sync"] = "Calendar sync", ["ms-noticed"] = "Nightly review (AI Noticed)",
            ["ms-morning-brief"] = "Morning brief", ["ms-evening-checkin"] = "Evening check-in",
        };
        static string AutoName(JObject a) { var n = (string)a["name"]; return n != null && NICE.TryGetValue(n, out var v) ? v : n; }
        static bool IsOk(string s) => s == "ok" || s == "success";
        static bool IsToday(string iso) => !string.IsNullOrEmpty(iso) && DateTime.TryParse(iso, out var t) && t.Date == DateTime.Today;
        static int UsesOf(JObject s) { var m = Regex.Match((string)s["note"] ?? "", @"used (\d+)"); return m.Success ? int.Parse(m.Groups[1].Value) : 0; }
        static string NiceSkill(JObject s)
        {
            var n = Regex.Replace((string)s["name"] ?? "", "^ms-", "").Replace("-", " ").Replace("_", " ");
            return CultureInfo.InvariantCulture.TextInfo.ToTitleCase(n.ToLowerInvariant());
        }

        List<JObject> automations = new();
        List<JObject> chats = new();
        JArray skills;
        readonly List<JObject> approvals = new();          // live approval_request events
        readonly HashSet<string> dismissedDemo = new();
        string tab = "operations";
        VisualElement content;
        Action<JObject> onLive;

        public override void Mount()
        {
            Root.Add(Pages.Title("sliders", "Command Centre", "Your AI operations hub — plan, execute and keep everything moving."));
            Root.Add(Pages.Tabs(TABS, tab, k => { tab = k; Draw(); }, out _));
            content = Ui.Col("fill command-content");
            Root.Add(content);
            content.Add(Pages.Loading());

            onLive = e => { if ((string)e["type"] == "approval_request") { approvals.Insert(0, Moments.NormalizeApproval(e)); Draw(); } };
            Live.Message += onLive;

            _ = Load();
            Poll(Load, 15000);
        }

        public override void Unmount() => Live.Message -= onLive;

        async Task Load()
        {
            var t = new[] { Api.Get("/api/automations"), Api.Get("/api/plugins"), Api.Get("/api/chats") };
            await Task.WhenAll(t);
            if (!Alive) return;
            automations = (t[0].Result["automations"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            skills = t[1].Result.ok ? t[1].Result["skills"] as JArray : null;
            chats = (t[2].Result["chats"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            Draw();
        }

        List<JObject> ShownApprovals()
        {
            if (approvals.Count > 0) return approvals;
            if (!Demo.On) return new List<JObject>();
            return Demo.Approvals().OfType<JObject>().Where(x => !dismissedDemo.Contains((string)x["approval_id"])).ToList();
        }

        void Decide(JObject item, string decision)
        {
            Sfx.Play("tick");
            bool demo = (bool?)item["demo"] == true;
            var apId = (string)item["approval_id"];
            if (demo)
            {
                if (apId != null) dismissedDemo.Add(apId);
                Toasts.Show("That's demo data — nothing was sent.");
            }
            else
            {
                _ = Live.Send(new JObject { ["type"] = "approval_decision", ["run_id"] = item["run_id"], ["approval_id"] = item["approval_id"] ?? item["id"], ["decision"] = decision });
                approvals.RemoveAll(x => x == item || (apId != null && (string)x["approval_id"] == apId));
                Toasts.Show(decision == "allow" ? "Approved" : "Rejected");
            }
            Draw();
        }

        void Draw()
        {
            content.Clear();
            content.Add(StatsRow());
            content.Add(tab switch
            {
                "agents" => AgentsTab(),
                "workflows" => WorkflowsTab(),
                "schedules" => SchedulesTab(),
                "logs" => LogsTab(),
                "insights" => InsightsTab(),
                _ => OperationsTab(),
            });
        }

        VisualElement StatsRow()
        {
            int agentsActive = skills?.OfType<JObject>().Count(s => (bool?)s["enabled"] == true) ?? 0;
            int running = automations.Count(a => (string)a["state"] == "running");
            int awaiting = ShownApprovals().Count;
            var withStatus = automations.Where(a => !string.IsNullOrEmpty((string)a["last_status"])).ToList();
            int okCount = withStatus.Count(a => IsOk((string)a["last_status"]));
            string rate = withStatus.Count > 0 ? $"{Mathf.RoundToInt(okCount * 100f / withStatus.Count)}%" : "—";
            return Ui.Row("command-stats",
                Ui.Card("command-stat", Ui.Ic("wave", 20, "gold"), Ui.Col("", Ui.L(agentsActive.ToString(), "h2"), Ui.L("Agents Active", "s"))),
                Ui.Card("command-stat", Ui.Ic("refresh", 20, "gold"), Ui.Col("", Ui.L(running.ToString(), "h2"), Ui.L("Tasks Running", "s"))),
                Ui.Card("command-stat", Ui.Ic("bell", 20, "gold"), Ui.Col("", Ui.L(awaiting.ToString(), "h2"), Ui.L("Awaiting Approval", "s"))),
                Ui.Card("command-stat", Ui.Ic("zap", 20, "gold"), Ui.Col("", Ui.L(rate, "h2"), Ui.L("Success Rate", "s"))));
        }

        // ---------------------------------------------------------------------------------------- operations
        VisualElement OperationsTab()
        {
            var inProgress = automations.Where(a => (string)a["state"] == "running").ToList();
            var completedToday = automations.Where(a => IsToday((string)a["last_run_at"]) && IsOk((string)a["last_status"])).ToList();
            var failed = automations.Where(a => !string.IsNullOrEmpty((string)a["last_status"]) && !IsOk((string)a["last_status"])).ToList();
            var shownApprovals = ShownApprovals();

            var inCol = Ui.Card("command-col", Ui.Head("refresh", $"In Progress ({inProgress.Count})"));
            var inList = Ui.Scroll(); Ui.Put(inCol, inList);
            if (inProgress.Count == 0) inList.Add(Ui.Note("Nothing running right now."));
            else foreach (var a in inProgress) inList.Add(GoRow(Ui.Ic("refresh", 14, "gold"), AutoName(a), (string)a["schedule_words"], "automations"));

            var apCol = Ui.Card("command-col", Ui.Head("bell", $"Awaiting Approval ({shownApprovals.Count})"));
            var apList = Ui.Scroll(); Ui.Put(apCol, apList);
            if (shownApprovals.Count == 0) apList.Add(Ui.Note("Nothing waiting on you."));
            else foreach (var item in shownApprovals)
            {
                var it = item;
                var card = Ui.Col("command-approval");
                card.Add(Ui.L((string)it["title"] ?? (string)it["tool"] ?? "An action", "b"));
                var preview = (string)it["preview"] ?? (string)it["description"];
                if (!string.IsNullOrEmpty(preview)) card.Add(Ui.L(preview, "s"));
                card.Add(Ui.Row("", Ui.Btn("Reject", () => Decide(it, "deny"), "btn danger"), Ui.Primary("Approve", () => Decide(it, "allow"))));
                apList.Add(card);
            }

            var doneCol = Ui.Card("command-col", Ui.Head("check", $"Completed Today ({completedToday.Count})"));
            var doneList = Ui.Scroll(); Ui.Put(doneCol, doneList);
            if (completedToday.Count == 0) doneList.Add(Ui.Note("Nothing completed yet today."));
            else foreach (var a in completedToday) doneList.Add(GoRow(Ui.Ic("check", 14, "ok"), AutoName(a), Ui.When((string)a["last_run_at"]), "automations"));

            var failCol = Ui.Card("command-col", Ui.Head("bell", $"Failed ({failed.Count})"));
            var failList = Ui.Scroll(); Ui.Put(failCol, failList);
            if (failed.Count == 0) failList.Add(Ui.Note("Nothing failed. Good."));
            else foreach (var a in failed)
            {
                var aa = a;
                var err = (string)aa["last_error"];
                var row = Ui.Col("command-fail");
                row.Add(Ui.L(AutoName(aa), "b"));
                if (!string.IsNullOrEmpty(err)) row.Add(Ui.L(err.Split('\n')[0], "s"));
                var retry = Ui.Btn("Retry", null, "btn");
                retry.clicked += async () =>
                {
                    Sfx.Play("tick"); retry.SetEnabled(false);
                    var r = await Api.Post($"/api/automations/{Api.Q((string)aa["id"])}/run");
                    if (!Alive) return;
                    retry.SetEnabled(true);
                    Toasts.Show(r.ok ? $"{AutoName(aa)} is running now" : r.message, !r.ok);
                    await Load();
                };
                row.Add(retry);
                failList.Add(row);
            }

            var columns = Ui.Row("command-cols", inCol, apCol, doneCol, failCol);

            var feedCard = Ui.Card("command-feed", Ui.Head("zap", "Live Activity Feed"));
            var feedList = Ui.Scroll(); Ui.Put(feedCard, feedList);
            var activity = (LifeState.Data?["activity"] as JArray)?.OfType<JObject>().Take(10).ToList() ?? new List<JObject>();
            if (activity.Count == 0) feedList.Add(Ui.Note("Nothing yet."));
            else foreach (var e in activity)
            {
                var note = (string)e["note"]; if (string.IsNullOrEmpty(note)) note = ((string)e["kind"] ?? "").Replace("_", " ");
                feedList.Add(Ui.Row("mrow", Ui.Ic("check", 14, "gold"), Ui.Col("grow", Ui.L(note, "b"), Ui.L(Ui.When((string)e["ts"]), "s")), Ui.L($"+{(int?)e["xp"] ?? 0} XP", "xp-gain")));
            }
            Ui.Put(feedCard, Ui.Btn("View Full Activity Log →", () => { Sfx.Play("tick"); Router.Go("chronicle"); }, "btn"));

            return Ui.Col("fill", Ui.Row("command-main", columns, feedCard), AgentsStrip());
        }

        VisualElement GoRow(VisualElement icon, string title, string sub, string go)
        {
            var row = Ui.Row("mrow click", icon, Ui.Col("grow", Ui.L(title, "b"), Ui.L(sub, "s")));
            row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go(go); });
            return row;
        }

        VisualElement AgentsStrip()
        {
            var active = skills?.OfType<JObject>().Where(s => (bool?)s["enabled"] == true).ToList() ?? new List<JObject>();
            var strip = Ui.Card("command-strip", Ui.L($"Active AI Agents ({active.Count})", "b"));
            if (active.Count == 0) Ui.Put(strip, Ui.Note("No agents switched on yet."));
            else foreach (var s in active.Take(8))
            {
                var chip = Ui.Row("command-agent-chip", Ui.Ic("zap", 14, "gold"), Ui.L(NiceSkill(s), "s"));
                chip.AddToClassList("clickable"); chip.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("guild"); });
                Ui.Put(strip, chip);
            }
            Ui.Put(strip, Ui.Btn("+ Add Agent", () => { Sfx.Play("tick"); Router.Go("plugins/hub"); }, "btn gold"));
            return strip;
        }

        // ---------------------------------------------------------------------------------------- agents
        VisualElement AgentsTab()
        {
            var grid = Ui.E("command-grid");
            var list = skills?.OfType<JObject>().ToList() ?? new List<JObject>();
            if (list.Count == 0)
            {
                grid.Add(Ui.Empty("No agents yet", "Install skills from the catalogue and they join your guild.", "users", "Discover agents", () => { Sfx.Play("tick"); Router.Go("plugins/hub"); }));
                return grid;
            }
            foreach (var s in list)
            {
                bool enabled = (bool?)s["enabled"] == true;
                int uses = UsesOf(s);
                var card = Ui.Card("command-agent-card" + (enabled ? "" : " off"), Ui.Ic("zap", 22, "gold"), Ui.L(NiceSkill(s), "b"),
                    Ui.Tag(enabled ? "Active" : "Paused", enabled ? "ok" : "bad"), Ui.L(uses > 0 ? $"used {uses}×" : "new", "s"));
                card.AddToClassList("clickable"); card.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("guild"); });
                grid.Add(card);
            }
            return grid;
        }

        // ---------------------------------------------------------------------------------------- workflows
        VisualElement WorkflowsTab()
        {
            var col = Ui.Col("fill");
            if (automations.Count == 0)
            {
                col.Add(Ui.Empty("No workflows yet", "Automations you create show up here as workflows.", "sliders", "New automation", () => { Sfx.Play("tick"); Router.Go("automations"); }));
                return col;
            }
            var scroll = Ui.Scroll();
            foreach (var a in automations)
            {
                var prompt = (string)a["prompt"];
                if (string.IsNullOrEmpty(prompt)) prompt = !string.IsNullOrEmpty((string)a["script"]) ? "Runs a built-in script" : "";
                bool on = (bool?)a["enabled"] == true;
                var card = Ui.Card("command-workflow", Ui.Head("sliders", AutoName(a)), Ui.L(prompt, "note"),
                    Ui.Row("", Ui.Tag((string)a["schedule_words"], "gold"), Ui.Tag(on ? "On" : "Paused", on ? "ok" : "bad")));
                Ui.Put(card, Ui.Btn("Open in Automations →", () => { Sfx.Play("tick"); Router.Go("automations"); }, "btn"));
                scroll.Add(card);
            }
            col.Add(scroll);
            return col;
        }

        // ---------------------------------------------------------------------------------------- schedules
        VisualElement SchedulesTab()
        {
            var col = Ui.Col("fill");
            var scheduled = automations.Where(a => (bool?)a["enabled"] == true && !string.IsNullOrEmpty((string)a["next_run_at"]))
                .OrderBy(a => (string)a["next_run_at"]).ToList();
            if (scheduled.Count == 0) { col.Add(Ui.Note("Nothing scheduled.")); return col; }
            var scroll = Ui.Scroll();
            foreach (var a in scheduled)
                scroll.Add(GoRow(Ui.Ic("clock", 16, "gold"), AutoName(a), "Next: " + Ui.When((string)a["next_run_at"]), "automations"));
            col.Add(scroll);
            return col;
        }

        // ---------------------------------------------------------------------------------------- logs
        VisualElement LogsTab()
        {
            var items = new List<(DateTime ts, VisualElement row)>();
            foreach (var a in automations.Where(a => !string.IsNullOrEmpty((string)a["last_run_at"])))
                if (DateTime.TryParse((string)a["last_run_at"], out var t))
                {
                    bool ok = IsOk((string)a["last_status"]);
                    items.Add((t, GoRow(Ui.Ic(ok ? "check" : "bell", 14, ok ? "ok" : "bad"), AutoName(a), "Automation · " + Ui.When((string)a["last_run_at"]), "automations")));
                }
            foreach (var c in chats)
                if (DateTime.TryParse((string)c["updated"], out var t))
                    items.Add((t, GoRow(Ui.Ic("chat", 14, "gold"), (string)c["title"], "Chat · " + Ui.When((string)c["updated"]), "chat")));

            var scroll = Ui.Scroll();
            if (items.Count == 0) scroll.Add(Ui.Note("Nothing logged yet."));
            else foreach (var (_, row) in items.OrderByDescending(x => x.ts).Take(30)) scroll.Add(row);
            return scroll;
        }

        // ---------------------------------------------------------------------------------------- insights
        VisualElement InsightsTab()
        {
            var col = Ui.Col("fill");
            var withStatus = automations.Where(a => !string.IsNullOrEmpty((string)a["last_status"])).ToList();
            int okCount = withStatus.Count(a => IsOk((string)a["last_status"]));
            int pct = withStatus.Count > 0 ? Mathf.RoundToInt(okCount * 100f / withStatus.Count) : 0;
            var ring = new Ring(100, pct, withStatus.Count > 0 ? Gfx.Ok : Gfx.Dim);
            var ringCard = Ui.Card("command-ring-card", Ui.Head("trend", "Success Rate"),
                Ui.Row("", ring, Ui.Col("command-ring-text", Ui.L(withStatus.Count > 0 ? $"{pct}%" : "—", "h1"), Ui.L($"{okCount} of {withStatus.Count} runs ok", "s"))));

            var noticedCard = Ui.Card("command-col", Ui.Head("bulb", "AI Noticed"));
            var noticedList = Ui.Scroll(); Ui.Put(noticedCard, noticedList);
            var items = LifeState.Data?["noticed"]?["items"] as JArray ?? new JArray();
            if (items.Count == 0) noticedList.Add(Ui.Note("Nothing needs you right now."));
            else foreach (JObject it in items)
            {
                var kind = (string)it["kind"] ?? "Note";
                var text = (string)it["text"];
                var row = Ui.Row("mrow click", Ui.Tag(kind, kind == "Missing" ? "bad" : kind == "Opportunity" ? "ok" : "gold"), Ui.L(text, "grow"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); App.Ask("Look into: " + text); });
                noticedList.Add(row);
            }

            var skillsCard = Ui.Card("command-col", Ui.Head("star", "Top Skills"));
            var skillsList = Ui.Scroll(); Ui.Put(skillsCard, skillsList);
            var top = skills?.OfType<JObject>().OrderByDescending(UsesOf).Take(6).ToList() ?? new List<JObject>();
            if (top.Count == 0) skillsList.Add(Ui.Note("No skills yet."));
            else foreach (var s in top)
            {
                int uses = UsesOf(s);
                var row = Ui.Row("mrow click", Ui.Col("grow", Ui.L(NiceSkill(s), "b"), Ui.Bar(Mathf.Min(100, uses), 160)), Ui.L($"{uses}×", "s"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("guild"); });
                skillsList.Add(row);
            }

            col.Add(ringCard);
            col.Add(Ui.Row("command-cols", noticedCard, skillsCard));
            return col;
        }
    }
}
