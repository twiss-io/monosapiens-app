// Demo data: fills the gaps the server can't (no Google calendar, no chats yet, no MCP servers, no files, no live
// approvals) so every page can be seen in action. Real data always wins: a mock is used only when the real answer is
// empty or "not connected". Everything mocked carries "demo": true; writes to demo items are blocked politely.
// Off by default (real data only; gaps stay empty); switch on in Settings → Sound & demo, e.g. for a product video.
using System;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace Monosapiens
{
    public static class Demo
    {
        public static bool On
        {
            // new key: installs that had the old on-by-default setting start with demo data off too
            get => PlayerPrefs.GetInt("ms.demo.v2", 0) == 1 || DemoTour.Active;
            set { PlayerPrefs.SetInt("ms.demo.v2", value ? 1 : 0); PlayerPrefs.Save(); }
        }

        public static bool IsDemoId(string id) => id != null && id.StartsWith("demo-");

        /// <summary>Called by Api for GET responses. Returns the mock to use instead, or null to keep the real one.</summary>
        public static JToken Fill(string path, ApiResult real)
        {
            if (!On) return null;
            var p = path.Split('?')[0];
            var d = real.data as JObject;
            try
            {
                if (p == "/api/calendar")
                {
                    bool connected = real.ok && (bool?)d?["connected"] != false && (d?["events"] as JArray)?.Count > 0;
                    return connected ? null : Calendar();
                }
                if (p == "/api/chats" && real.ok && ((d?["chats"] as JArray)?.Count ?? 0) == 0) return Chats(d);
                if (p.StartsWith("/api/chats/demo-") && p.EndsWith("/messages")) return Messages(p.Split('/')[3]);
                if (p == "/api/mcp" && real.ok && ((d?["servers"] as JArray)?.Count ?? 0) == 0)
                    return new JObject { ["ok"] = true, ["demo"] = true, ["servers"] = new JArray(
                        new JObject { ["name"] = "linear", ["kind"] = "url", ["target"] = "https://mcp.linear.app/sse", ["url"] = "https://mcp.linear.app/sse", ["demo"] = true },
                        new JObject { ["name"] = "notion", ["kind"] = "url", ["target"] = "https://mcp.notion.com/mcp", ["url"] = "https://mcp.notion.com/mcp", ["demo"] = true }) };
                if (p == "/api/connectors" && real.ok && d?["connectors"] is JArray cons && !cons.Any(c => (bool?)c["connected"] == true))
                {
                    var copy = (JObject)d.DeepClone();
                    foreach (var c in ((JArray)copy["connectors"]).Where(c => new[] { "gmail", "notion", "slack", "github" }.Any(k => ((string)c["id"] ?? "").Contains(k))).Take(4))
                    { c["connected"] = true; c["demo"] = true; }
                    copy["nous"] = true; copy["demo"] = true;
                    return copy;
                }
                if (p == "/api/vault/files" && real.ok && ((d?["files"] as JArray)?.Count ?? 0) == 0 || (p == "/api/vault/files" && !real.ok))
                    return new JObject { ["ok"] = true, ["demo"] = true, ["dir"] = "inbox/files", ["files"] = new JArray(
                        F("SuperCane retainer v3.pdf", 284_000), F("Q4 board deck.pptx", 4_120_000), F("Esperanza MAS sandbox notes.docx", 96_000), F("Health check Nov 2026.pdf", 512_000)) };
                if (p == "/api/usage" && real.ok && (d?["llm"]?["total"]?["turns"] == null))
                    return new JObject { ["ok"] = true, ["demo"] = true, ["llm"] = new JObject { ["total"] = new JObject { ["turns"] = 412, ["llm_in"] = 1_840_000, ["llm_out"] = 362_000, ["tts_chars"] = 88_000 } } };
            }
            catch (Exception e) { Debug.LogWarning("[Demo] " + e.Message); }
            return null;
        }

        static JObject F(string name, long size) => new() { ["name"] = name, ["path"] = "inbox/files/" + name, ["size"] = size, ["dir"] = false, ["demo"] = true };

        /// <summary>This week's sample events (Mon–Fri), like a busy founder's week.</summary>
        static JObject Calendar()
        {
            var mon = DateTime.Today.AddDays(-(((int)DateTime.Today.DayOfWeek + 6) % 7));
            JObject E(int day, int h, int m, int mins, string title, string loc = "")
            {
                var s = mon.AddDays(day).AddHours(h).AddMinutes(m);
                return new JObject { ["id"] = $"demo-{day}-{h}{m}", ["title"] = title, ["start"] = s.ToString("yyyy-MM-ddTHH:mm:ss"), ["end"] = s.AddMinutes(mins).ToString("yyyy-MM-ddTHH:mm:ss"), ["all_day"] = false, ["location"] = loc, ["description"] = "", ["demo"] = true };
            }
            var ev = new JArray(
                E(0, 9, 30, 60, "Axcel Partners – Team Sync", "Boardroom"), E(0, 12, 30, 75, "Lunch with Xavier", "Burnt Ends"), E(0, 15, 0, 60, "Esperanza – Product / AI Review"),
                E(1, 9, 0, 60, "AIB Unit Alignment"), E(1, 11, 0, 90, "Focus Time · SuperCane proposal"), E(1, 16, 0, 45, "1:1 – Jeremy"),
                E(2, 9, 0, 120, "Focus Time · Strategy"), E(2, 14, 0, 60, "Biohackk rebrand workshop"),
                E(3, 10, 0, 60, "ESPE Compliance"), E(3, 13, 0, 60, "Investor call – Tony Chen"), E(3, 18, 30, 90, "Gym · legs"),
                E(4, 9, 30, 30, "Weekly review"), E(4, 14, 0, 60, "1:1 Jeremy"), E(4, 19, 0, 120, "Family dinner"));
            var day0 = new JObject { ["id"] = "demo-allday", ["title"] = "Singapore FinTech Week", ["start"] = mon.AddDays(2).ToString("yyyy-MM-dd"), ["end"] = mon.AddDays(3).ToString("yyyy-MM-dd"), ["all_day"] = true, ["demo"] = true };
            ev.Add(day0);
            return new JObject { ["ok"] = true, ["connected"] = true, ["demo"] = true, ["calendars"] = new JArray(new JObject { ["id"] = "primary", ["name"] = "Google (primary) · demo" }), ["events"] = ev };
        }

        static JObject Chats(JObject real)
        {
            var copy = real != null ? (JObject)real.DeepClone() : new JObject { ["ok"] = true };
            var now = DateTime.Now;
            copy["chats"] = new JArray(
                new JObject { ["id"] = "demo-japan", ["title"] = "Japan trip in March", ["updated"] = now.AddHours(-3).ToString("s"), ["preview"] = "Three nights in Kyoto, then Tokyo…", ["demo"] = true },
                new JObject { ["id"] = "demo-supercane", ["title"] = "SuperCane retainer terms", ["updated"] = now.AddDays(-1).ToString("s"), ["preview"] = "Draft the P2 scope with Xavier…", ["demo"] = true },
                new JObject { ["id"] = "demo-health", ["title"] = "Training plan Q1", ["updated"] = now.AddDays(-4).ToString("s"), ["preview"] = "4x a week, legs on Thursdays…", ["demo"] = true });
            copy["demo"] = true;
            return copy;
        }

        static JObject Messages(string id)
        {
            var m = id switch
            {
                "demo-japan" => new[] { ("user", "Plan a 7-day Japan trip in March, mostly food and design."), ("assistant", "Here's a shape: 3 nights Kyoto (Nishiki market, Kanazawa day trip), 4 nights Tokyo (Daikanyama, 21_21 Design Sight). Want me to block the dates on your calendar and add flights to your tasks?"), ("user", "Yes, and remind me to renew my passport first."), ("assistant", "Done: 'Renew passport' is in Tasks with #Admin, due before 1 Feb. I added 'Book flights for Japan trip' under #Personal.") },
                "demo-supercane" => new[] { ("user", "Summarise where the SuperCane retainer stands."), ("assistant", "P2 is 25% done: the membership module is in UAT, the ad network rollout and Xero scope are open. Xavier prefers short decks, so I'd send a one-page update before Thursday's call.") },
                _ => new[] { ("user", "Build me a training plan for Q1."), ("assistant", "4 sessions a week: two strength (legs Thursday), one zone-2 run, one mobility. I logged it under Health and will check in every Sunday in your weekly review.") },
            };
            var arr = new JArray();
            int i = 0;
            foreach (var (role, text) in m) arr.Add(new JObject { ["role"] = role, ["content"] = text, ["ts"] = DateTime.Now.AddMinutes(-60 + i++ * 4).ToString("s") });
            return new JObject { ["ok"] = true, ["demo"] = true, ["messages"] = arr };
        }

        /// <summary>Sample approval requests for the Command Centre (decisions on these are not sent).</summary>
        public static JArray Approvals() => !On ? new JArray() : new JArray(
            new JObject { ["type"] = "approval_request", ["run_id"] = "demo-run-1", ["approval_id"] = "demo-ap-1", ["title"] = "Send follow-up email to Xavier", ["tool"] = "gmail.send", ["preview"] = "Hi Xavier, great lunch today. Attached is the one-page P2 update…", ["demo"] = true },
            new JObject { ["type"] = "approval_request", ["run_id"] = "demo-run-2", ["approval_id"] = "demo-ap-2", ["title"] = "Move 'Focus Time · Strategy' to Thursday 9:00", ["tool"] = "calendar.update", ["preview"] = "Frees Wednesday morning for the Biohackk workshop.", ["demo"] = true });

        /// <summary>Weekly Boss and Campaigns for the Quests tab when there's no real quest data yet.</summary>
        public static JObject Quests()
        {
            if (!On) return null;
            return new JObject
            {
                ["boss"] = new JObject { ["title"] = "The Growth Challenge", ["text"] = "Close the SuperCane retainer and ship the ESPE feature list before Friday.", ["days_left"] = 4,
                    ["objectives"] = new JArray(new JObject { ["text"] = "Draft SuperCane proposal (final)", ["done"] = false }, new JObject { ["text"] = "Ship ESPE AI feature list v2", ["done"] = true }, new JObject { ["text"] = "Share insights with Jeremy", ["done"] = false }),
                    ["rewards"] = new JArray("+500 XP", "New skill: Strategist", "Epic badge") },
                ["campaigns"] = new JArray(
                    new JObject { ["title"] = "Scale SuperCane", ["pct"] = 68, ["ends"] = "in 23 days", ["icon"] = "trend", ["cover"] = "tech" },
                    new JObject { ["title"] = "2027 Personal Brand", ["pct"] = 42, ["ends"] = "in 77 days", ["icon"] = "award", ["cover"] = "brand" },
                    new JObject { ["title"] = "Improve Fitness", ["pct"] = 25, ["ends"] = "in 120 days", ["icon"] = "heart", ["cover"] = "health" },
                    new JObject { ["title"] = "Build AP Tech Capability", ["pct"] = 30, ["ends"] = "in 180 days", ["icon"] = "cube", ["cover"] = "tech" }),
                ["demo"] = true,
            };
        }
    }
}
