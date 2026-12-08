// Skill Tree: route skills/<folder> (default the strongest pillar). Root hexagon = the pillar; branch hexagons =
// its onboarding questions — unlocked when answered, locked when not, joined by glowing connector lines (Painter2D).
// Clicking a locked branch asks Monosapiens to fill it in for real (App.Ask); the right panel shows the selected
// node with the same "Unlock now" action. Mockup: docs/design-refs/v1/skill-tree.jpg.
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class SkillTreePage : Page
    {
        static readonly string[] PICON = { "compass", "eye", "heart", "clock", "users", "bookopen", "briefcase", "award", "trend", "stack", "leaf", "tree" };

        VisualElement chipsHost, stageHost, rightHost;
        JObject pillarData;
        string folder;
        int selected = -1; // index into onboarding[], -1 = the root pillar node

        public override void Mount()
        {
            Root.Add(Pages.Title("tree", "Skill Tree", "Unlock skills in each pillar."));
            chipsHost = Ui.Row("sk-chips");
            Root.Add(chipsHost);
            var cols = Ui.Row("cols sk-cols");
            stageHost = Ui.Col("sk-stage-host fill");
            rightHost = Ui.Col("sk-right stack");
            cols.Add(stageHost); cols.Add(rightHost);
            Root.Add(cols);
            Root.Add(Pages.Loading());
            _ = Load();
        }

        public override void Refresh() => _ = Load();

        static string StrongestFolder()
        {
            var p = LifeState.Pillars.OfType<JObject>().OrderByDescending(x => (int?)x["level"] ?? 0).ThenByDescending(x => (int?)x["pct"] ?? 0).FirstOrDefault();
            return (string)p?["folder"];
        }

        async System.Threading.Tasks.Task Load()
        {
            var f = Param(0);
            if (string.IsNullOrEmpty(f)) f = StrongestFolder();
            if (string.IsNullOrEmpty(f)) { Render(); return; }
            var r = await Api.Get("/api/vault/pillars/" + Api.Q(f));
            if (!Alive) return;
            folder = f;
            pillarData = r.ok ? r.data as JObject : null;
            selected = -1;
            Render();
        }

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);

            chipsHost.Clear();
            var pillars = LifeState.Pillars.OfType<JObject>().ToList();
            for (int i = 0; i < pillars.Count; i++)
            {
                var p = pillars[i]; var pf = (string)p["folder"];
                var chip = Ui.Pill(((string)p["title"] ?? pf).Split(' ')[0], pf == folder, () => Router.Go("skills/" + pf), PICON[i % PICON.Length]);
                chipsHost.Add(chip);
            }

            stageHost.Clear(); rightHost.Clear();
            if (pillarData == null)
            {
                stageHost.Add(Ui.Empty("No pillar data yet", "Pick a pillar above once your vault has loaded.", "tree"));
                return;
            }

            var onboarding = (pillarData["onboarding"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            int answered = onboarding.Count(q => !string.IsNullOrWhiteSpace((string)q["a"]));
            int total = onboarding.Count;
            string title = (string)pillarData["title"] ?? folder;
            int level = (int?)pillarData["level"] ?? 1;

            int pct = (int?)pillarData["pct"] ?? 0;
            var key = Art.PillarKeys[Math.Max(0, Math.Min(11, (int.TryParse((folder ?? "01").Substring(0, 2), out var pn) ? pn : 1) - 1))];
            var tree = CATALOGUE.TryGetValue(key, out var t) ? t : CATALOGUE["career"];

            // states: a skill unlocks as the pillar's real coverage % passes its threshold; the next one is in progress
            string State(int b, int j) { int th = 14 + j * 20 + b * 4; return pct >= th ? "done" : pct >= th - 14 ? "prog" : "lock"; }
            int unlockedN = 0, progN = 0, lockN = 0;
            for (int b = 0; b < tree.Length; b++) for (int j = 0; j < tree[b].skills.Length; j++) { var st = State(b, j); if (st == "done") unlockedN++; else if (st == "prog") progN++; else lockN++; }

            var stage = Ui.Col("sk-stage");
            var lines = new TreeLines { xs = Enumerable.Range(0, tree.Length).Select(i => (i + 0.5f) / tree.Length).ToList() };
            stage.Add(lines);
            var glow = Ui.E("sk-root-glow"); Gfx.Bg(glow, Gfx.Glow(260, 1.6f)); stage.Add(glow);
            stage.Add(Ui.Row("sk-root-row", RootHex(title, level, selected == -1, () => { Sfx.Play("tick"); selected = -1; Render(); })));

            var branches = Ui.Row("sk-branches");
            for (int b = 0; b < tree.Length; b++)
            {
                var (bname, bicon, skills) = tree[b];
                var q = b < onboarding.Count ? onboarding[b] : null;
                bool needsAnswer = q != null && string.IsNullOrWhiteSpace((string)q["a"]);
                int bUnlocked = Enumerable.Range(0, skills.Length).Count(j => State(b, j) == "done");
                var col = Ui.Col("sk-branch");
                var hex = Ui.E("sk-hex sk-hex-branch" + (bUnlocked > 0 ? " unlocked" : " locked") + (needsAnswer ? " alert" : ""), Ui.Ic(bicon, 26, "gold"));
                col.Add(Ui.Col("sk-node", hex, Ui.L(bname, "sk-node-t"), Ui.L($"Lv.{level + bUnlocked}", "s")));
                if (needsAnswer) col.Add(Ui.L("!", "sk-alert"));
                for (int j = 0; j < skills.Length; j++)
                {
                    var st = State(b, j); int bb = b, jj = j; string sname = skills[j];
                    if (j > 0 || true) col.Add(Ui.E("sk-link" + (st == "lock" ? " off" : "")));
                    var pill = Ui.Row("sk-skill " + st + (selected == b * 10 + j ? " sel" : ""),
                        st == "done" ? (VisualElement)Ui.E("sk-dot done", Ui.Ic("check", 11)) : st == "prog" ? Ui.E("sk-dot prog") : Ui.Ic("cloud", 12, "sk-lock"),
                        Ui.L(sname, "sk-skill-t"));
                    pill.AddToClassList("clickable");
                    pill.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); selected = bb * 10 + jj; Render(); });
                    col.Add(pill);
                }
                branches.Add(col);
            }
            stage.Add(branches);
            stageHost.Add(stage);

            // right: pillar summary (mockup left panel) + selected skill detail
            var sum = Ui.Card("sk-sum", Ui.Row("", Ui.E("sk-sum-hex", Art.Img(Art.PillarIcon(folder), "sk-sum-img")), Ui.Col("", Ui.L(title, "h2"), Ui.L($"Lv. {level}", "s"))),
                Ui.Row("", Ui.L($"{pct}% Mastery", "s"), Ui.Grow()), Ui.Bar(pct),
                Ui.Row("sk-count", Ui.E("sk-dot done", Ui.Ic("check", 11)), Ui.L("Unlocked", "grow"), Ui.L($"{unlockedN} / {unlockedN + progN + lockN}", "b")),
                Ui.Row("sk-count", Ui.E("sk-dot prog"), Ui.L("In Progress", "grow"), Ui.L(progN.ToString(), "b")),
                Ui.Row("sk-count", Ui.Ic("cloud", 13, "sk-lock"), Ui.L("Locked", "grow"), Ui.L(lockN.ToString(), "b")));
            rightHost.Add(sum);

            var info = Ui.Card("sk-info");
            if (selected < 0)
            {
                var next = onboarding.FirstOrDefault(x => string.IsNullOrWhiteSpace((string)x["a"]));
                Ui.Put(info, Ui.Head("star", "Next unlock"), Ui.L(next != null ? (string)next["q"] : $"Keep adding notes and check-ins about {title.ToLowerInvariant()}: each one raises its mastery and unlocks the next skill.", "sub"));
                Ui.Put(info, Ui.Primary("Unlock now", () => App.Ask(next != null ? $"For my {title} pillar: {(string)next["q"]}" : $"Help me level up my {title} pillar. What should I work on next?"), "star"));
            }
            else
            {
                int b = selected / 10, j = selected % 10; var st = State(b, j); var (bname, _, skills) = tree[b];
                int th = 14 + j * 20 + b * 4;
                Ui.Put(info, Ui.Head("tree", skills[j], null, bname), Ui.Tag(st == "done" ? "Unlocked" : st == "prog" ? "In progress" : "Locked", st == "done" ? "ok" : st == "prog" ? "gold" : null),
                    Ui.L(st == "done" ? $"Unlocked at {th}% mastery of {title}." : $"Unlocks at {th}% mastery of {title} (now {pct}%).", "sub"));
                if (st != "done") Ui.Put(info, Ui.Primary("Unlock now", () => App.Ask($"Help me build my {skills[j].ToLowerInvariant()} ({title} pillar, {bname.ToLowerInvariant()}). Ask me what you need to know."), "star"));
                else Ui.Put(info, Ui.Btn("Practise this →", () => App.Ask($"Give me one practical way to use my {skills[j].ToLowerInvariant()} this week."), "btn"));
            }
            rightHost.Add(info);
        }

        // A skill catalogue per pillar: 5 branches × 5 skills. Universal (same for everyone); progress comes from the vault.
        static readonly Dictionary<string, (string name, string icon, string[] skills)[]> CATALOGUE = new()
        {
            ["faith"] = new[] { ("Values", "compass", new[] { "Core Values", "Principles", "Integrity", "Gratitude", "Service" }), ("Practice", "sun", new[] { "Daily Stillness", "Reflection", "Prayer / Meditation", "Sabbath", "Retreats" }), ("Purpose", "target", new[] { "Why Statement", "Calling", "Meaning at Work", "Contribution", "Legacy Link" }), ("Community", "users", new[] { "Belonging", "Mentors", "Fellowship", "Giving", "Hosting" }), ("Resilience", "heart", new[] { "Equanimity", "Hope", "Forgiveness", "Acceptance", "Courage" }) },
            ["identity"] = new[] { ("Vision", "eye", new[] { "Life Vision", "10-Year Picture", "North Star", "Annual Theme", "Vision Board" }), ("Self", "user", new[] { "Strengths", "Blind Spots", "Personality", "Story", "Self-talk" }), ("Roles", "users", new[] { "Role Map", "Priorities", "Boundaries", "Seasons", "Trade-offs" }), ("Growth", "trend", new[] { "Feedback", "Habits", "Mindset", "Experiments", "Reinvention" }), ("Expression", "award", new[] { "Voice", "Style", "Taste", "Signature", "Presence" }) },
            ["health"] = new[] { ("Movement", "zap", new[] { "Daily Steps", "Strength", "Mobility", "Cardio Base", "Sport" }), ("Nutrition", "leaf", new[] { "Hydration", "Protein", "Meal Rhythm", "Mindful Eating", "Fasting" }), ("Sleep", "sun", new[] { "Wind-down", "7h Floor", "Consistency", "Environment", "Naps" }), ("Mind", "heart", new[] { "Stress Tools", "Breathwork", "Mood Tracking", "Therapy", "Joy" }), ("Longevity", "trend", new[] { "Checkups", "Biomarkers", "Recovery", "Supplements", "Protocols" }) },
            ["time"] = new[] { ("Planning", "calendar", new[] { "Weekly Review", "Time Blocks", "Priorities", "Quarter Plan", "Year Map" }), ("Focus", "target", new[] { "Deep Work", "No-Meeting Zones", "Single-tasking", "Flow", "Sprints" }), ("Energy", "zap", new[] { "Peak Hours", "Breaks", "Recovery", "Energy Audit", "Rhythm" }), ("Boundaries", "award", new[] { "Saying No", "Delegation", "Inbox Rules", "Offline Time", "Buffers" }), ("Systems", "sliders", new[] { "Capture", "Checklists", "Automation", "Templates", "Rituals" }) },
            ["people"] = new[] { ("Family", "heart", new[] { "Quality Time", "Rituals", "Listening", "Support", "Celebration" }), ("Friends", "users", new[] { "Check-ins", "Hosting", "Loyalty", "Fun", "Depth" }), ("Network", "compass", new[] { "Mapping", "Introductions", "Follow-ups", "Generosity", "Reputation" }), ("Team", "user", new[] { "1:1s", "Feedback", "Trust", "Hiring", "Coaching" }), ("Communication", "chat", new[] { "Clarity", "Empathy", "Conflict", "Storytelling", "Persuasion" }) },
            ["learning"] = new[] { ("Reading", "bookopen", new[] { "Daily Pages", "Notes", "Book List", "Synthesis", "Teaching Back" }), ("Skills", "tool", new[] { "Skill Map", "Practice", "Projects", "Feedback Loops", "Mastery" }), ("Mentors", "users", new[] { "Finding Mentors", "Questions", "Peer Groups", "Courses", "Coaching" }), ("Thinking", "bulb", new[] { "Mental Models", "First Principles", "Writing", "Debate", "Decision Journal" }), ("Tech & AI", "cube", new[] { "Tool Stack", "Prompting", "Automation", "Data", "Building" }) },
            ["career"] = new[] { ("Leadership", "users", new[] { "Team Management", "People Development", "Organisational Design", "Culture & Engagement", "Change Leadership" }), ("Strategy", "target", new[] { "Business Strategy", "Growth & Scaling", "Operating Model", "Market Analysis", "M&A & Partnerships" }), ("Negotiation", "award", new[] { "Deal Structuring", "Stakeholder Management", "Commercial Negotiation", "Influence & Persuasion", "Conflict Resolution" }), ("Technology", "cube", new[] { "Technology Strategy", "Digital Transformation", "AI & Automation", "Solution Architecture", "Enterprise Integration" }), ("Execution", "zap", new[] { "Project Leadership", "Process Optimisation", "KPI & Performance", "Operating Excellence", "Global Delivery" }) },
            ["brand"] = new[] { ("Story", "bookopen", new[] { "Origin Story", "Positioning", "Messaging", "Narrative", "Manifesto" }), ("Content", "chat", new[] { "Posting Rhythm", "Formats", "Hooks", "Long-form", "Video" }), ("Audience", "users", new[] { "Ideal Audience", "Community", "Engagement", "Newsletter", "Events" }), ("Authority", "award", new[] { "Expertise", "Speaking", "Press", "Awards", "Books" }), ("Visual", "eye", new[] { "Identity", "Photography", "Design System", "Consistency", "Signature Look" }) },
            ["work"] = new[] { ("Opportunity", "compass", new[] { "Pipeline", "Scouting", "Qualification", "Timing", "Bets" }), ("Delivery", "zap", new[] { "Scoping", "Milestones", "Quality", "Handover", "Retros" }), ("Clients", "users", new[] { "Discovery", "Proposals", "Onboarding", "Retention", "Referrals" }), ("Operations", "sliders", new[] { "Processes", "Tools", "Reporting", "Hiring", "Scaling" }), ("Ventures", "trend", new[] { "Ideas", "Validation", "Launch", "Growth", "Exit" }) },
            ["finance"] = new[] { ("Cashflow", "stack", new[] { "Budget", "Tracking", "Buffers", "Bills on Autopilot", "Monthly Close" }), ("Investing", "trend", new[] { "Allocation", "Index Core", "Rebalancing", "Alternatives", "Private Deals" }), ("Income", "zap", new[] { "Pricing", "Raises", "New Streams", "Equity", "Royalties" }), ("Protection", "award", new[] { "Insurance", "Emergency Fund", "Wills", "Tax Planning", "Structures" }), ("Wealth", "target", new[] { "Net Worth", "Goals", "Freedom Number", "Generosity", "Family Office" }) },
            ["lifestyle"] = new[] { ("Home", "leaf", new[] { "Space", "Order", "Comfort", "Rituals", "Hosting" }), ("Adventure", "compass", new[] { "Travel", "Outdoors", "New Places", "Challenges", "Expeditions" }), ("Play", "heart", new[] { "Hobbies", "Games", "Music", "Art", "Sport" }), ("Rest", "sun", new[] { "Weekends", "Holidays", "Slow Days", "Nature", "Digital Detox" }), ("Taste", "eye", new[] { "Food", "Style", "Culture", "Craft", "Experiences" }) },
            ["legacy"] = new[] { ("Family", "heart", new[] { "Values Passed On", "Traditions", "Stories", "Education", "Inheritance" }), ("Impact", "target", new[] { "Causes", "Giving", "Volunteering", "Foundations", "Measurement" }), ("Mentoring", "users", new[] { "Mentees", "Teaching", "Writing", "Programmes", "Successors" }), ("Building", "cube", new[] { "Institutions", "Ventures", "Communities", "Assets", "Systems" }), ("Stewardship", "award", new[] { "Governance", "Ethics", "Sustainability", "Trust", "Long View" }) },
        };

        static VisualElement RootHex(string title, int level, bool selected, Action onClick)
        {
            var hex = Ui.E("sk-hex sk-hex-root" + (selected ? " sel" : ""), Ui.Ic("award", 30, "gold"), Ui.L(title.Split(' ')[0], "sk-root-t"), Ui.L($"Lv.{level}", "sk-root-lv"));
            var node = Ui.Col("sk-node sk-root" + (selected ? " sel" : ""), hex);
            node.AddToClassList("clickable"); node.RegisterCallback<ClickEvent>(ev => onClick());
            return node;
        }

        static VisualElement BranchHex(string label, bool unlocked, bool selected)
        {
            var hex = Ui.E("sk-hex sk-hex-branch" + (unlocked ? " unlocked" : " locked") + (selected ? " sel" : ""), Ui.Ic(unlocked ? "star" : "cloud", 18, "gold"));
            var node = Ui.Col("sk-node" + (selected ? " sel" : ""), hex, Ui.L(label, "sk-node-t"), Ui.Tag(unlocked ? "Unlocked" : "Locked", unlocked ? "ok" : null));
            return node;
        }

        static string Trim(string s, int n) => string.IsNullOrEmpty(s) || s.Length <= n ? s ?? "" : s.Substring(0, n - 1) + "…";

        class TreeLines : VisualElement
        {
            public List<float> xs = new();
            public TreeLines() { pickingMode = PickingMode.Ignore; AddToClassList("sk-lines"); generateVisualContent += Draw; }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0 || r.height <= 0) return;
                var p = mgc.painter2D;
                var root = new Vector2(r.width / 2, 120f);   // root hex bottom
                void Line(Color glow, Color core, float wGlow, float wCore)
                {
                    foreach (var fx in xs)
                    {
                        var leaf = new Vector2(r.width * fx, 176f);   // branch hex top
                        var mid = 150f;
                        p.lineWidth = wGlow; p.strokeColor = glow;
                        p.BeginPath(); p.MoveTo(root); p.LineTo(new Vector2(root.x, mid)); p.LineTo(new Vector2(leaf.x, mid)); p.LineTo(leaf); p.Stroke();
                        p.lineWidth = wCore; p.strokeColor = core;
                        p.BeginPath(); p.MoveTo(root); p.LineTo(new Vector2(root.x, mid)); p.LineTo(new Vector2(leaf.x, mid)); p.LineTo(leaf); p.Stroke();
                    }
                }
                p.lineCap = LineCap.Round; p.lineJoin = LineJoin.Round;
                Line(new Color(1f, .82f, .54f, .18f), new Color(1f, .9f, .68f, .8f), 7, 2);
            }
        }
    }
}
