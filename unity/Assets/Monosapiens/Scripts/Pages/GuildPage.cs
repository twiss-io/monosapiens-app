// AI Agent Guild (docs/design-refs/v1/agent-guild.jpg): Monosapiens's skills shown as a team of agents. Same data
// as server/hud/pages/guild.js: an agent = one Hermes skill (GET /api/plugins). Level/XP come from "used N times"
// in the skill's note (10 XP per use, 30 XP per level). Nothing here is made up.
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
    public class GuildPage : Page
    {
        static readonly (string key, string icon, string hex)[] LOOK =
        {
            ("calendar", "calendar", "#5b8cff"), ("capture", "clip", "#ffb347"), ("onboarding", "compass", "#43c6ac"), ("people", "users", "#ff7eb3"),
            ("pillar", "layers", "#b07cff"), ("rhythm", "wave", "#ffd166"), ("vault", "folder", "#7bdff2"), ("xp", "star", "#ffc857"),
            ("google", "mail", "#4ade80"), ("research", "search", "#c084fc"), ("finance", "card", "#facc15"), ("health", "heartpulse", "#34d399"),
        };
        static (string icon, string hex) Look(string id)
        {
            id = (id ?? "").ToLowerInvariant();
            foreach (var l in LOOK) if (id.Contains(l.key)) return (l.icon, l.hex);
            return ("zap", "#ffb347");
        }
        static string TitleOf(JObject a)
        {
            var n = Regex.Replace((string)a["name"] ?? "", "^ms-", "").Replace("-", " ").Replace("_", " ");
            return CultureInfo.InvariantCulture.TextInfo.ToTitleCase(n.ToLowerInvariant());
        }
        static int Uses(JObject a)
        {
            var m = Regex.Match((string)a["note"] ?? "", @"used (\d+)");
            return m.Success ? int.Parse(m.Groups[1].Value) : 0;
        }
        static (int xp, int level, int into, int need) Stats(JObject a)
        {
            int xp = Uses(a) * 10;
            return (xp, xp / 30 + 1, xp % 30, 30);
        }
        static List<string> Caps(JObject a)
        {
            var desc = (string)a["description"] ?? "";
            return Regex.Split(desc, @"(?<=[.;])\s+").Select(x => Regex.Replace(x, @"[.;:]$", "").Trim()).Where(x => x.Length > 3).Take(5).ToList();
        }

        List<JObject> agents = new();
        List<JObject> schedules = new();
        string sel, tab = "guild";
        VisualElement content;

        public override void Mount()
        {
            var discBtn = Ui.Primary("Discover Agents", () => { Sfx.Play("tick"); Router.Go("plugins/hub"); }, "plus");
            Root.Add(Pages.Title("users", "AI Agent Guild", "Your specialist AI team. Each agent is a skill Monosapiens uses for you.", discBtn));
            content = Ui.Col("fill guild-content");
            Root.Add(content);
            content.Add(Pages.Loading("Gathering your guild…"));
            _ = Load();
        }

        async System.Threading.Tasks.Task Load()
        {
            var r = await Api.Get("/api/plugins");
            if (!Alive) return;
            if (!r.ok) { content.Clear(); content.Add(Ui.Empty("Couldn't reach Hermes", r.message)); return; }
            agents = (r["skills"] as JArray)?.OfType<JObject>()
                .OrderByDescending(a => (string)a["group"] == "monosapiens")
                .ThenByDescending(Uses).ToList() ?? new List<JObject>();
            schedules = (r["schedules"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            if (sel == null || !agents.Any(a => (string)a["id"] == sel)) sel = agents.Count > 0 ? (string)agents[0]["id"] : null;
            Draw();
        }

        void Draw()
        {
            content.Clear();
            var on = agents.Where(a => (bool?)a["enabled"] == true).ToList();
            int near = agents.Count(a => Stats(a).into >= 20);
            content.Add(Ui.Card("guild-stats",
                Ui.Row("", Ui.Stat("users", agents.Count.ToString(), "Agents"), Ui.Stat("refresh", on.Count.ToString(), "Active"),
                    Ui.Stat("trend", near.ToString(), "Near level-up"), Ui.Stat("dot", (agents.Count - on.Count).ToString(), "Paused"))));

            var tabsRow = Ui.Row("tabs guild-tabs");
            foreach (var (key, label) in new[] { ("guild", $"My Guild ({agents.Count})"), ("discover", "Discover"), ("logs", "Logs") })
            {
                var k = key;
                var pill = Ui.Pill(label, tab == key, null);
                pill.clicked += () => { Sfx.Play("tick"); if (k == "discover") { Router.Go("plugins/hub"); return; } tab = k; Draw(); };
                tabsRow.Add(pill);
            }
            content.Add(tabsRow);

            var gridRow = Ui.Row("guild-grid");
            var cardsScroll = Ui.Scroll("guild-cards-scroll");
            var cards = Ui.E("guild-cards");
            if (tab == "logs") cards.Add(LogsCard());
            else if (agents.Count == 0) cards.Add(Ui.Empty("No agents yet", "Install skills from the catalogue and they join your guild.", "users", "Discover agents", () => { Sfx.Play("tick"); Router.Go("plugins/hub"); }));
            else foreach (var a in agents) cards.Add(Card(a));
            cardsScroll.Add(cards);
            gridRow.Add(cardsScroll);
            gridRow.Add(Detail());
            content.Add(gridRow);

            content.Add(Strip(on));
        }

        VisualElement Orb(string icon, string hex, string sizeCls = "")
        {
            var col = Gfx.Hex(hex);
            float size = sizeCls == "big" ? 34 : sizeCls == "sm" ? 16 : 22;
            var ic = Ui.Ic(icon, size);
            ic.tint = col;
            var orb = Ui.E(("guild-orb " + sizeCls).Trim(), ic);
            orb.style.backgroundColor = new StyleColor(Gfx.Hex(hex, 0.22f));
            orb.style.borderTopColor = orb.style.borderRightColor = orb.style.borderBottomColor = orb.style.borderLeftColor = new StyleColor(col);
            return orb;
        }

        VisualElement Card(JObject a)
        {
            var id = (string)a["id"];
            bool enabled = (bool?)a["enabled"] == true;
            var (icon, hex) = Look(id);
            var (_, level, into, need) = Stats(a);
            var caps = Caps(a);
            var card = Ui.Card("guild-card" + (id == sel ? " sel" : "") + (enabled ? "" : " off"),
                Ui.L(enabled ? "● Active" : "Paused", "guild-state" + (enabled ? " on" : "")),
                Ui.Col("guild-port", Orb(icon, hex)),
                Ui.Row("guild-name", Ui.Ic(icon, 16, "gold"), Ui.L(TitleOf(a), "b"), Ui.Grow(), Ui.L($"Lv.{level}", "guild-lv")),
                Ui.L(caps.Count > 0 ? caps[0] : (string)a["description"], "note"),
                Ui.Row("guild-tags", Ui.Tag((string)a["group"]), Uses(a) > 0 ? Ui.Tag($"used {Uses(a)}×") : Ui.Tag("new")),
                Ui.L($"{into} / {need} XP", "s"),
                Ui.Bar(into * 100f / need));
            card.AddToClassList("clickable"); card.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); sel = id; tab = "guild"; Draw(); });
            return card;
        }

        VisualElement Detail()
        {
            var aside = Ui.Scroll("guild-detail");
            var a = agents.FirstOrDefault(x => (string)x["id"] == sel);
            if (a == null) { aside.Add(Ui.Note("Pick an agent.")); return aside; }
            var id = (string)a["id"];
            bool enabled = (bool?)a["enabled"] == true;
            var (icon, hex) = Look(id);
            var (_, level, into, need) = Stats(a);
            var caps = Caps(a);

            aside.Add(Ui.Row("guild-dhead", Orb(icon, hex, "big"),
                Ui.Col("", Ui.L(TitleOf(a), "h2"), Ui.Row("", Ui.L($"Lv.{level}", "guild-lv"), Ui.Tag((string)a["group"] == "monosapiens" ? "Core Agent" : (string)a["group"], "gold")))));
            aside.Add(Ui.L((string)a["description"], "note guild-desc"));
            aside.Add(Ui.Col("guild-xp", Ui.L($"{into} / {need} XP", "s"), Ui.Bar(into * 100f / need)));

            var capsCard = Ui.Card("guild-box", Ui.Head("star", "Core Capabilities"));
            if (caps.Count == 0) Ui.Put(capsCard, Ui.Note("No capabilities listed."));
            else foreach (var c in caps) Ui.Put(capsCard, Ui.Row("guild-cap", Ui.Ic("check", 14, "ok"), Ui.L(c, "grow")));
            aside.Add(capsCard);

            int toGo = need - into;
            int usesNeeded = Mathf.CeilToInt(toGo / 10f);
            aside.Add(Ui.Card("guild-box", Ui.Head("target", $"Next Level (Lv. {level + 1})", Ui.L($"{toGo} XP to go", "s")),
                Ui.Note($"Every time Monosapiens uses this agent it earns 10 XP. {usesNeeded} more {(usesNeeded == 1 ? "use" : "uses")} to level up.")));

            aside.Add(Ui.Primary("▷ Assign Task", () => { Sfx.Play("tick"); App.Ask($"Use your {TitleOf(a)} skill ({(string)a["name"]}) to: "); }));

            var toggle = Ui.Btn(enabled ? "Pause this agent" : "Activate this agent", null, "btn");
            toggle.clicked += async () =>
            {
                Sfx.Play("tick");
                var lbl = toggle.Q<Label>(className: "btn-label");
                toggle.SetEnabled(false); if (lbl != null) lbl.text = "Asking Hermes…";
                var r = await Api.Post("/api/plugins/toggle", new JObject { ["kind"] = "skill", ["id"] = id, ["enabled"] = !enabled });
                if (!Alive) return;
                Toasts.Show(r.ok ? (enabled ? $"{TitleOf(a)} paused" : $"{TitleOf(a)} is active") : r.message, !r.ok);
                await Load();
            };
            aside.Add(toggle);
            return aside;
        }

        VisualElement LogsCard()
        {
            var card = Ui.Card("guild-logscard", Ui.Head("clock", "Scheduled work"), Ui.Note("Jobs your agents run on their own."));
            var list = Ui.Scroll();
            if (schedules.Count == 0) list.Add(Ui.Note("No scheduled jobs."));
            else foreach (var j in schedules)
            {
                bool on = (bool?)j["enabled"] == true;
                var row = Ui.Row("mrow click", Ui.E("dot" + (on ? " on" : "")), Ui.L((string)j["name"], "grow"), Ui.L((string)j["note"] ?? "", "s"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go("automations"); });
                list.Add(row);
            }
            Ui.Put(card, list);
            return card;
        }

        VisualElement Strip(List<JObject> on)
        {
            var strip = Ui.Card("guild-strip", Ui.L($"Active Agents ({on.Count})", "guild-strip-h"));
            foreach (var a in on.Take(4))
            {
                var id = (string)a["id"];
                var (icon, hex) = Look(id);
                var mini = Ui.Row("guild-mini", Orb(icon, hex, "sm"), Ui.Col("", Ui.L(TitleOf(a), "b"), Ui.L("● Ready", "s")));
                mini.AddToClassList("clickable"); mini.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); sel = id; tab = "guild"; Draw(); });
                Ui.Put(strip, mini);
            }
            if (on.Count > 4) Ui.Put(strip, Ui.Tag($"+{on.Count - 4} more"));
            Ui.Put(strip, Ui.Btn("View All →", () => { Sfx.Play("tick"); Router.Go("plugins/skills"); }, "link"));
            return strip;
        }
    }
}
