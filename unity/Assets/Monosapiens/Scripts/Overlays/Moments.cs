// Game moments: onboarding (6 steps), level-up, achievement unlocked, new connection; plus the assistant's live
// presence (reply bubble, live transcript, agent status, approvals). Same data and writes as v0's moments.js.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class Achievement
    {
        public string id, name, sub, icon, rarity; public bool got;
    }

    public static class Moments
    {
        // ------------------------------------------------------------------------------------ achievements
        public class Ctx { public string onboarded; public List<string> seen = new(); public int streak, projects, notesWeek, journal; public JObject profile; }

        public static List<Achievement> Achievements(Ctx c) => new()
        {
            new() { id = "first-steps", name = "First Steps", sub = "Lv.1", icon = "star", rarity = "common", got = !string.IsNullOrEmpty(c.onboarded) },
            new() { id = "consistent", name = "Consistent Learner", sub = "7-day streak", icon = "zap", rarity = "rare", got = c.streak >= 7 },
            new() { id = "catalyst", name = "Project Catalyst", sub = "3 projects", icon = "cube", rarity = "rare", got = c.projects >= 3 },
            new() { id = "explorer", name = "Knowledge Explorer", sub = "5 notes in a week", icon = "compass", rarity = "epic", got = c.notesWeek >= 5 },
            new() { id = "thinker", name = "Strategic Thinker", sub = "10 journal entries", icon = "bulb", rarity = "epic", got = c.journal >= 10 },
            new() { id = "devoted", name = "Devoted", sub = "30-day streak", icon = "heart", rarity = "legendary", got = c.streak >= 30 },
        };

        public static async Task<Ctx> Context()
        {
            var t = new[] { Api.Get("/api/vault/doc/profile"), Api.Get("/api/vault/projects"), Api.Get("/api/vault/notes"), Api.Get("/api/vault/journal") };
            await Task.WhenAll(t);
            var (pr, pj, nt, jr) = (t[0].Result, t[1].Result, t[2].Result, t[3].Result);
            var weekAgo = DateTime.Today.AddDays(-7).ToString("yyyy-MM-dd");
            var meta = pr.ok ? pr["meta"] as JObject : null;
            return new Ctx
            {
                onboarded = (string)meta?["onboarded"],
                seen = ((string)meta?["achievements"] ?? "").Split(',').Select(x => x.Trim()).Where(x => x != "").ToList(),
                streak = (int?)LifeState.Data?["streak"]?["days"] ?? 0,
                projects = pj.ok ? (pj["projects"] as JArray)?.Count ?? 0 : 0,
                notesWeek = nt.ok ? (nt["notes"] as JArray)?.Count(n => string.CompareOrdinal((string)n["updated"] ?? "", weekAgo) >= 0) ?? 0 : 0,
                journal = jr.ok ? (jr["days"] as JArray)?.Count ?? 0 : 0,
                profile = pr.ok ? pr.data as JObject : null,
            };
        }

        public static void StartWatching()
        {
            App.Frame.schedule.Execute(() => _ = Check()).StartingIn(12000).Every(30000);
        }

        static bool Busy => Layers.Root.Q(className: "moment") != null || Layers.Root.Q(className: "veil") != null;

        static async Task Check()
        {
            if (DemoTour.Active) return;   // the recorded tour shows moments on cue only
            if (Busy) return;
            var pr = await Api.Get("/api/vault/people");
            if (pr.ok && pr["people"] is JArray people)
            {
                var ids = people.Select(p => (string)p["id"]).ToList();
                var known = PlayerPrefs.GetString("ms.people", "");
                PlayerPrefs.SetString("ms.people", string.Join("\n", ids)); PlayerPrefs.Save();
                if (known != "")
                {
                    var k = known.Split('\n').ToHashSet();
                    var fresh = people.OfType<JObject>().LastOrDefault(p => !k.Contains((string)p["id"]));
                    if (fresh != null) { Connection(fresh, ids.Count - 1); return; }
                }
            }
            var ctx = await Context();
            var all = Achievements(ctx);
            var a = all.FirstOrDefault(x => x.got && !ctx.seen.Contains(x.id));
            if (a != null && ctx.profile != null)
            {
                var seen = string.Join(", ", ctx.seen.Append(a.id));
                var r = await Api.Put("/api/vault/doc/profile", new JObject { ["meta"] = new JObject { ["achievements"] = seen }, ["body"] = ctx.profile["body"], ["version"] = ctx.profile["version"] });
                if (r.ok) ShowAchievement(a, all);
            }
        }

        // ------------------------------------------------------------------------------------ stage
        /// <summary>The pillar card that pops up from the Home ring / World Map: emblem, level and XP, how well
        /// Monosapiens knows it, what's missing, and "More →" into the pillar in Life OS.</summary>
        public static void PillarPopup(JObject p)
        {
            if (p == null) return;
            Sfx.Play("tick"); World.Pulse(0.5f, "#ffd27a");
            var stage = Stage("pillar-pop", out var close);
            string title = (string)p["title"] ?? "", folder = (string)p["folder"] ?? "", id = (string)p["id"] ?? folder;
            int pct = (int?)p["pct"] ?? 0, lv = (int?)p["level"] ?? 1, into = (int?)p["into"] ?? 0, need = Math.Max(1, (int?)p["need"] ?? 1);
            int answered = (int?)p["answered"] ?? 0, total = (int?)p["total"] ?? 0, notes = (int?)p["notes"] ?? 0;
            var card = Ui.Card("pp-card");
            var x = Ui.Btn("", close, "btn icon pp-close", "plus"); x.style.rotate = new Rotate(45);
            var em = Ui.E("pp-em", Rays(), Art.Img(Art.Emblem(id), "pp-em-img"));
            em.schedule.Execute(() => { float k = 1 + Mathf.Sin(Time.time * 1.6f) * .04f; em.style.scale = new Scale(new Vector3(k, k, 1)); }).Every(33);
            Ui.Put(card, x, Ui.Row("pp-top", em, Ui.Col("pp-head",
                Ui.L(title, "pp-title"), Ui.L(string.IsNullOrEmpty((string)p["gives"]) ? "One of your 12 pillars" : $"Gives you {(string)p["gives"]}", "sub"),
                Ui.Row("pp-lvrow", Ui.E("pp-lvbadge", Art.Img(Art.LevelBadge(lv), "pp-lvbadge-img"), Ui.L(lv.ToString(), "pp-lvnum")),
                    Ui.Col("grow", Ui.Row("", Ui.L($"Lv.{lv}", "b"), Ui.Grow(), Ui.L($"{into} / {need} XP", "s")), Ui.Bar(into * 100 / need), Ui.L($"{need - into} XP to Lv.{lv + 1}", "s"))))));
            Ui.Put(card, Ui.Row("pp-stats",
                Ui.Col("pp-stat", Ui.L($"{pct}%", "pp-big"), Ui.L("Known", "s")),
                Ui.Col("pp-stat", Ui.L($"{answered}/{total}", "pp-big"), Ui.L("Questions", "s")),
                Ui.Col("pp-stat", Ui.L(notes.ToString(), "pp-big"), Ui.L("Notes", "s")),
                Ui.Col("pp-stat", Ui.L(Ui.When((string)p["updated"]), "pp-big"), Ui.L("Last touched", "s"))));
            Ui.Put(card, Ui.Note(pct < 25 ? "Still foggy: Monosapiens knows little here yet. A few answers will reveal it." : answered < total ? $"{total - answered} question{(total - answered == 1 ? "" : "s")} left to unlock the next level of insight." : "Well mapped. Keep logging notes and check-ins to keep it fresh."));
            Ui.Put(card, Ui.Row("pp-actions",
                Ui.Btn("Ask me about it", () => { close(); App.Ask($"Help me with my {title} pillar. Ask me what you still need to know."); }, "btn", "chat"),
                Ui.Btn("Skill tree", () => { close(); Router.Go("skills/" + folder); }, "btn", "tree"),
                Ui.Grow(),
                Ui.Primary("More →", () => { close(); Router.Go("lifeos/" + folder); })));
            stage.Add(card);
        }

        /// <summary>Closes every open moment / pop-up (voice "close it", "dismiss").</summary>
        public static void CloseAll()
        {
            foreach (var v in Layers.Root.Query(className: "moment").ToList()) { v.style.opacity = 0; var vv = v; v.schedule.Execute(() => vv.RemoveFromHierarchy()).StartingIn(250); }
        }

        /// <summary>Hermes "summon" (POST /api/summon): an image is shown in a holographic panel; video / web pages get
        /// a panel with an Open button (the native app has no embedded browser).</summary>
        public static async void Summon(JObject e)
        {
            string media = (string)e["media"] ?? "iframe", src = (string)e["src"] ?? "", title = (string)e["title"] ?? "Incoming feed";
            if (!SafeUrl(src, out var uri)) { Toasts.Show("Ignored a panel with an unsafe link.", true); return; }
            Sfx.Play("connect"); World.Pulse(0.8f, "#7bdff2");
            var stage = Stage("summon", out var close);
            var card = Ui.Card("summon-card", Ui.Head("image", title, Ui.Btn("Close", close, "btn")));
            stage.Add(card);
            if (media == "image" && PublicHost(uri) && await ResolvesPublic(uri.Host))
            {
                using var req = UnityEngine.Networking.UnityWebRequestTexture.GetTexture(uri.AbsoluteUri);
                req.timeout = 15; req.redirectLimit = 0;   // a redirect could hop to a private address: don't follow any
                var op = req.SendWebRequest();
                while (!op.isDone) await Task.Yield();
                if (req.result == UnityEngine.Networking.UnityWebRequest.Result.Success)
                {
                    Ui.Put(card, Art.Img(UnityEngine.Networking.DownloadHandlerTexture.GetContent(req), "summon-img"));
                    return;
                }
            }
            Ui.Put(card, Ui.Note($"Opens {uri.Host} in your browser."), Ui.Primary("Open", () => { Application.OpenURL(uri.AbsoluteUri); close(); }));
        }

        /// <summary>Only absolute https links (no file:, javascript:, smb:, custom schemes, credentials in the URL).</summary>
        static bool SafeUrl(string src, out Uri uri)
            => Uri.TryCreate(src, UriKind.Absolute, out uri) && uri.Scheme == Uri.UriSchemeHttps && string.IsNullOrEmpty(uri.UserInfo) && !string.IsNullOrEmpty(uri.Host);

        /// <summary>Resolve the host and require every address to be public (a public name can point at a private IP).</summary>
        static async Task<bool> ResolvesPublic(string host)
        {
            try
            {
                var addrs = await System.Net.Dns.GetHostAddressesAsync(host);
                return addrs.Length > 0 && addrs.All(a => PublicIp(a.IsIPv4MappedToIPv6 ? a.MapToIPv4() : a));
            }
            catch { return false; }
        }

        /// <summary>Never auto-fetch from this machine or a private network (loopback, link-local, RFC1918, .local).</summary>
        static bool PublicHost(Uri uri)
        {
            var h = uri.Host.ToLowerInvariant();
            if (h == "localhost" || h.EndsWith(".local") || h.EndsWith(".localhost") || h.EndsWith(".internal")) return false;
            if (System.Net.IPAddress.TryParse(h.Trim('[', ']'), out var ip0)) return PublicIp(ip0.IsIPv4MappedToIPv6 ? ip0.MapToIPv4() : ip0);
            return true;
        }

        static bool PublicIp(System.Net.IPAddress ip)
        {
            {
                if (System.Net.IPAddress.IsLoopback(ip) || ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal) return false;
                var b = ip.GetAddressBytes();
                if (b.Length == 4 && (b[0] == 10 || b[0] == 127 || b[0] == 0 || (b[0] == 169 && b[1] == 254) || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) || (b[0] == 192 && b[1] == 168) || (b[0] == 100 && b[1] >= 64 && b[1] <= 127))) return false;
                if (b.Length == 16 && (b[0] & 0xfe) == 0xfc) return false;   // fc00::/7 unique-local
            }
            return !ip.Equals(System.Net.IPAddress.Any) && !ip.Equals(System.Net.IPAddress.IPv6Any);
        }

        /// <summary>Sprite-kit ribbon banner with its title on the face (LEVEL UP!, QUEST COMPLETE, …).</summary>
        public static VisualElement Ribbon(string text, string colour)
        {
            var t = Ui.L(text, "ribbon-t"); if (text.Length > 12) t.style.fontSize = 34f * 12f / text.Length + 4f;   // long titles stay on the ribbon face
            var r = Ui.E("ribbon", Art.Img(Art.Ribbon(colour), "ribbon-img"), t);
            r.schedule.Execute(() => { float k = 1 + Mathf.Sin(Time.time * 2.2f) * .025f; r.style.scale = new Scale(new Vector3(k, k, 1)); }).Every(33);
            return r;
        }

        static VisualElement Stage(string cls, out Action close)
        {
            var veil = Ui.E("moment " + cls);
            var stage = Ui.Col("stage");
            veil.Add(stage);
            Layers.Add(veil);
            veil.style.opacity = 0; stage.style.scale = new Scale(new Vector3(.85f, .85f, 1));
            veil.schedule.Execute(() => { veil.style.opacity = 1; stage.style.scale = new Scale(Vector3.one); }).StartingIn(10);
            close = () => { veil.style.opacity = 0; veil.schedule.Execute(() => veil.RemoveFromHierarchy()).StartingIn(300); };
            var c = close;
            veil.RegisterCallback<PointerDownEvent>(e => { if (e.target == veil) c(); });
            return stage;
        }

        static VisualElement Rays()
        {
            var r = Ui.E("rays");
            Gfx.Bg(r, Gfx.Glow(256, 1.4f));
            float a = 0; r.schedule.Execute(() => { a += .25f; r.style.rotate = new Rotate(a); }).Every(16);
            return r;
        }

        public static void LevelUp(JObject p)
        {
            bool overall = (bool?)p["overall"] == true;
            int lv = (int?)p["level"] ?? LifeState.Level;
            World.Pulse(2.2f); World.Pulse(1.2f, "#c9b3ff");
            Sfx.Play("levelup");
            var stage = Stage("levelup", out var close);
            var acts = (LifeState.Data?["activity"] as JArray)?.OfType<JObject>().Where(e => overall || ((e["pillars"] as JArray)?.Any(x => (string)x == ((string)p["id"])?.Substring(0, 2)) ?? false)).Take(4).ToList() ?? new();
            var hero = Ui.Col("lvl-hero", Rays(), Ui.Avatar(190), Ribbon(overall ? "LEVEL UP!" : "SKILL LEVEL UP!", "gold"), Ui.L($"Level {lv}", "lvl-big"), Ui.L(overall ? "All 12 pillars" : (string)p["title"], "lvl-what"));
            var log = Ui.Card("lvl-log", Ui.Head("trend", "What earned it"));
            foreach (var e in acts) Ui.Put(log, Ui.Row("mrow", Ui.E("dot on"), Ui.L((string)e["note"] ?? (string)e["kind"], "grow"), Ui.L($"+{(int?)e["xp"] ?? 0} XP", "xp-gain")));
            if (acts.Count == 0) Ui.Put(log, Ui.Note("Keep logging your day to see what moves you up."));
            var rewards = Ui.Row("lvl-rewards",
                Ui.Card("reward", Ui.Ic("star", 26, "gold"), Ui.L($"Level {lv}", "reward-name"), Ui.L(overall ? "Overall" : "Pillar", "reward-sub")),
                Ui.Card("reward", Ui.Ic("award", 26, "gold"), Ui.L("Unlocked", "reward-name"), Ui.L(Unlock(lv), "reward-sub")),
                Ui.Card("reward", Ui.Ic("gift", 26, "gold"), Ui.L("New Rewards", "reward-sub")));
            stage.Add(hero); stage.Add(Ui.Row("lvl-side", log, rewards));
            stage.Add(Ui.Primary("Continue →", close));
        }

        static string Unlock(int lv) => lv switch { <= 2 => "Daily rituals", <= 4 => "Weekly Boss", <= 6 => "Campaigns", <= 9 => "Agent Guild perks", _ => "Legendary badges" };

static readonly Dictionary<string, string> PAINTED = new()
        { ["star"] = "xp", ["zap"] = "skill", ["cube"] = "resource", ["compass"] = "learning", ["bulb"] = "identity", ["heart"] = "streak", ["award"] = "credential", ["trophy"] = "work" };

        /// <summary>A painted medal: the gold laurel hexagon with the achievement's painted emblem; dimmed while locked.</summary>
        public static VisualElement Medal(Achievement a, float size, bool lit = true)
        {
            var m = Ui.E("medal"); m.style.width = size; m.style.height = size;
            var frame = Art.Img(Art.Icon("badge"), "medal-frame"); var emblem = Art.Img(Art.Icon(PAINTED.TryGetValue(a.icon ?? "", out var k) ? k : "xp"), "medal-emblem");
            emblem.style.width = size * .46f; emblem.style.height = size * .46f;
            if (!lit) { frame.tintColor = new Color(.45f, .42f, .5f, .8f); emblem.tintColor = new Color(.4f, .38f, .45f, .7f); }
            m.Add(frame); m.Add(emblem);
            return m;
        }

        public static void ShowAchievement(Achievement a, List<Achievement> all)
        {
            Sfx.Play("achievement"); World.Pulse(1.6f, "#ffb347");
            var stage = Stage("achievement", out var close);
            stage.Add(Ui.Col("ach-head", Ribbon("ACHIEVEMENT UNLOCKED!", "violet"), Ui.L("A milestone in your journey", "sub")));
            var badge = Ui.E("ach-badge r-" + a.rarity, Rays(), Medal(a, 230));
            stage.Add(Ui.Row("ach-main", badge, Ui.Card("ach-text", Ui.L(a.rarity.ToUpperInvariant(), "rarity r-" + a.rarity), Ui.L(a.name, "h2"), Ui.L(a.sub, "sub"), Ui.Tag("Unlocked", "gold"))));
            var row = Ui.Row("ach-row");
            foreach (var x in all) row.Add(Ui.Col("ach-mini" + (x.got ? " got" : "") + (x.id == a.id ? " now" : "") + " r-" + x.rarity, Medal(x, 74, x.got), Ui.L(x.name, "b"), Ui.L(x.sub, "s")));
            stage.Add(Ui.Card("ach-all", Ui.Head("award", "Your Achievements", Ui.Btn("View All →", () => { close(); Router.Go("lifeos/quests"); }, "link")), row));
            stage.Add(Ui.Primary("Continue →", close));
        }

        public static void Connection(JObject person, int others)
        {
            Sfx.Play("connect"); World.Pulse(1.3f, "#ff9ec7");
            var stage = Stage("connection", out var close);
            var name = (string)person["name"];
            stage.Add(Ui.L("✦ New Connection Discovered!", "cn-banner"));
            var line = Ui.E("cn-line"); Gfx.Bg(line, Gfx.TopLine);
            stage.Add(Ui.Row("cn-net", Ui.Col("cn-node", Ui.Avatar(130), Ui.L("You", "b")), line, Ui.Col("cn-node", Ui.Avatar(130, Ui.Initials(name)), Ui.L(name, "b"), Ui.L((string)person["circle"] ?? "", "s"))));
            stage.Add(Ui.L($"You ↔ {name}", "h1 center"));
            stage.Add(Ui.L($"{name} has been added to your network{(others > 0 ? $", joining {others} other{(others == 1 ? "" : "s")}" : "")}.", "sub center"));
            stage.Add(Ui.Primary("Explore Connection →", () => { close(); Router.Go("people/" + (string)person["id"]); }));
        }

        // ------------------------------------------------------------------------------------ onboarding
        static readonly (string, string)[] AREAS = { ("Health", "heart"), ("Mind", "brain"), ("Learning", "bookopen"), ("Career", "briefcase"), ("Finance", "stack"), ("Productivity", "layers"), ("Lifestyle", "leaf"), ("Environment", "home"), ("Creativity", "palette"), ("Relationships", "heartpulse"), ("Social", "users"), ("Spirituality", "lotus") };
        static readonly (string, string)[] GOALS = { ("Grow my business / projects", "trend"), ("Improve health & energy", "heart"), ("Learn a new skill", "bookopen"), ("Be more productive", "layers"), ("Strengthen key relationships", "users") };
        static readonly (string, string, string)[] NODES = { ("Calendar", "calendar", "calendar"), ("Tasks", "checksq", "tasks"), ("Files", "folder", "knowledge/files"), ("Email", "mail", "plugins/connectors"), ("CRM", "users", "plugins/connectors"), ("Projects", "clipboard", "projects"), ("Finance", "stack", "plugins/connectors"), ("Knowledge", "book", "knowledge") };
        static readonly (string, string)[] PILOT = { ("Plan my day", "calendar"), ("Turn ideas into actions", "zap"), ("Follow up on my projects", "checksq"), ("Keep me accountable", "bars"), ("Find and summarise insights", "search"), ("Connect the dots across my work", "compass") };

        public static async void MaybeOnboard()
        {
            var r = await Api.Get("/api/vault/doc/profile");
            if (r.ok && string.IsNullOrEmpty((string)r["meta"]?["onboarded"])) Onboarding();
        }

        public static void Onboarding()
        {
            int step = 0;
            var areas = new HashSet<string> { "Health", "Learning", "Productivity", "Relationships" };
            var goals = new HashSet<int> { 0, 1, 2 };
            string custom = "";
            var stage = Stage("onboarding", out var close);
            var card = Ui.Card("onb-card");
            stage.Add(card);

            async void Finish(bool skipped)
            {
                close();
                var prof = await Api.Get("/api/vault/doc/profile");
                var meta = new JObject { ["onboarded"] = DateTime.Today.ToString("yyyy-MM-dd") };
                if (!skipped) meta["focus"] = string.Join(", ", areas);
                if (prof.ok) await Api.Put("/api/vault/doc/profile", new JObject { ["meta"] = meta, ["body"] = prof["body"], ["version"] = prof["version"] });
                if (skipped) return;
                var g = goals.OrderBy(x => x).Select(k => GOALS[k].Item1).ToList();
                if (custom.Trim() != "") g.Add(custom.Trim());
                var se = await Api.Get("/api/vault/doc/current-season");
                if (se.ok && g.Count > 0)
                {
                    var body = ((string)se["body"] ?? "# Current season\n").TrimEnd() + "\n\n## Goals (next 30 / 90 days)\n" + string.Join("\n", g.Select(x => "- [ ] " + x)) + "\n";
                    await Api.Put("/api/vault/doc/current-season", new JObject { ["body"] = body, ["version"] = se["version"] });
                }
                Toasts.Show("You're set. Monosapiens knows your focus areas and goals.");
                World.Pulse(1.5f);
            }

            void Render()
            {
                card.Clear();
                var top = Ui.Row("onb-top", Ui.L(step == 0 ? "" : $"Step {(step == 5 ? 6 : step)} of 6", "onb-step"), Ui.Grow(), Ui.Btn("Skip", () => Finish(true), "link"));
                var body = Ui.Col("onb-body");
                switch (step)
                {
                    case 0:
                        body.Add(Ui.Row("onb-welcome", Ui.Col("grow", Ui.L("Welcome to", "onb-h1"), Ui.L("Monosapiens ✦", "onb-brand"), Ui.L("Your life, gamified.", "onb-tag"),
                            Ui.L("Bring your life, work and ecosystem into one intelligent command centre.", "sub")), Ui.Avatar(260)));
                        break;
                    case 1:
                        body.Add(Ui.L("Unify Your World", "onb-h2")); body.Add(Ui.L("Connect the apps, data and tools you use daily.", "sub"));
                        var hub = Ui.E("onb-hub", Ui.E("onb-center", Ui.Ic("layers", 40, "gold")));
                        foreach (var (n, i, go) in NODES) hub.Add(Ui.Btn(n, () => { Finish(true); Router.Go(go); }, "onb-node", i));
                        body.Add(hub);
                        body.Add(Ui.Note("Tap any to set it up now, or later from Plugins and Settings."));
                        break;
                    case 2:
                        body.Add(Ui.L("Build Your Personal OS", "onb-h2")); body.Add(Ui.L("Choose your focus areas. You can update anytime.", "sub"));
                        var grid = Ui.E("onb-grid");
                        foreach (var (n, i) in AREAS)
                        {
                            var name = n;
                            var b = Ui.Btn(n, null, "onb-area" + (areas.Contains(n) ? " on" : ""), i);
                            b.clicked += () => { if (!areas.Remove(name)) areas.Add(name); b.EnableInClassList("on", areas.Contains(name)); Sfx.Play("tick"); };
                            grid.Add(b);
                        }
                        body.Add(grid);
                        break;
                    case 3:
                        body.Add(Ui.L("Set Your Goals", "onb-h2")); body.Add(Ui.L("Tell Monosapiens what you want to achieve in the next 30 / 90 days.", "sub"));
                        var list = Ui.Col("onb-goals");
                        for (int k = 0; k < GOALS.Length; k++)
                        {
                            int kk = k;
                            var b = Ui.Btn(GOALS[k].Item1, null, "onb-goal" + (goals.Contains(k) ? " on" : ""), GOALS[k].Item2);
                            b.clicked += () => { if (!goals.Remove(kk)) goals.Add(kk); b.EnableInClassList("on", goals.Contains(kk)); Sfx.Play("tick"); };
                            list.Add(b);
                        }
                        var cf = Ui.Field(custom, "Other (custom)"); cf.RegisterValueChangedCallback(e => custom = e.newValue);
                        list.Add(cf);
                        body.Add(Ui.Row("", list, Ui.Avatar(200)));
                        break;
                    case 4:
                        body.Add(Ui.L("Meet Your AI Co-Pilot", "onb-h2")); body.Add(Ui.L("Monosapiens understands your context, plans, and works with you to get things done.", "sub"));
                        var pilot = Ui.E("onb-pilot", Ui.Avatar(200));
                        foreach (var (t, i) in PILOT) pilot.Add(Ui.Row("onb-bubble", Ui.Ic(i, 16, "gold"), Ui.L(t)));
                        body.Add(pilot);
                        break;
                    default:
                        body.Add(Ui.L("You're All Set!", "onb-h2")); body.Add(Ui.L("Monosapiens is ready. Start your journey, level up and unlock more capabilities over time.", "sub"));
                        body.Add(Ui.Row("onb-done",
                            Ui.Card("onb-level", Ui.Row("", Ui.Avatar(64), Ui.Col("", Ui.L("Level 1", "b"), Ui.L("Explorer", "s"))), Ui.Bar(2), Ui.L("0 / 300 XP", "s"),
                                Ui.L("Next Unlocks", "h3"), Ui.Row("un", Ui.Ic("zap", 16, "gold"), Ui.L("AI Automations")), Ui.Row("un", Ui.Ic("bars", 16, "gold"), Ui.L("Advanced Analytics")), Ui.Row("un", Ui.Ic("cube", 16, "gold"), Ui.L("More Integrations"))),
                            Ui.E("onb-island", Ui.Ic("tree", 120, "gold"))));
                        break;
                }
                var dots = Ui.Row("onb-dots");
                for (int i = 0; i < 5; i++) dots.Add(Ui.E("odot" + (i == Math.Min(step, 4) ? " on" : "")));
                var foot = Ui.Row("onb-foot");
                foot.Add(step > 0 ? Ui.Btn("← Back", () => { step = step == 5 ? 4 : step - 1; Render(); }) : Ui.E());
                foot.Add(Ui.Grow()); foot.Add(dots); foot.Add(Ui.Grow());
                foot.Add(Ui.Primary(step == 0 ? "Get Started →" : step == 5 ? "Enter Monosapiens →" : "Next →", () => { Sfx.Play("tick"); if (step == 5) Finish(false); else { step++; Render(); } }));
                Ui.Put(card, top, body, foot);
                body.style.opacity = 0; body.style.translate = new Translate(24, 0);
                body.schedule.Execute(() => { body.style.opacity = 1; body.style.translate = new Translate(0, 0); }).StartingIn(10);
            }
            Render();
        }

        // ------------------------------------------------------------------------------------ assistant presence
        static VisualElement bubble; static Label bubbleText, liveText, stateLbl;

        static void EnsureBubble()
        {
            if (bubble != null && bubble.panel != null) return;
            bubbleText = Ui.L("", "bubble-text"); liveText = Ui.L("", "bubble-live"); stateLbl = Ui.L("", "bubble-state");
            bubble = Ui.Card("bubble", Ui.Row("", Ui.Avatar(38), Ui.Col("grow", Ui.Row("", Ui.L("Monosapiens", "b"), Ui.Grow(), stateLbl), liveText, bubbleText)));
            bubble.AddToClassList("clickable"); bubble.RegisterCallback<ClickEvent>(_ => { Router.Go("chat"); Hide(); });
            Layers.Add(bubble);
            bubble.style.display = DisplayStyle.None;
        }

        static void ShowBubble() { EnsureBubble(); bubble.style.display = DisplayStyle.Flex; bubble.BringToFront(); }
        static void Hide() { if (bubble != null) bubble.style.display = DisplayStyle.None; }

        public static void Reply(string text)
        {
            if (Router.CurrentName == "chat") { Router.Current?.Refresh(); return; }
            ShowBubble(); liveText.text = ""; bubbleText.text = text.Length > 280 ? text.Substring(0, 277) + "…" : text;
            Sfx.Play("reply");
            bubble.schedule.Execute(Hide).StartingIn(14000);
        }

        public static void Live(string partial)
        {
            if (partial == null) { if (liveText != null) liveText.text = ""; return; }
            ShowBubble(); liveText.text = "“" + partial + "”";
        }

        public static void Agent(string state, string tool)
        {
            if (state == "idle" || state == "stopped") { if (stateLbl != null) stateLbl.text = ""; return; }
            ShowBubble();
            stateLbl.text = state switch { "listening" => "● Listening", "thinking" => "Thinking…", "tool_use" => "Using " + (tool ?? "a tool"), "speaking" => "Speaking", _ => state };
        }

        /// <summary>The server forwards Hermes's approval.request inside "data"; flatten it to {title, preview, approval_id, run_id}.</summary>
        public static JObject NormalizeApproval(JObject e)
        {
            var d = e["data"] as JObject ?? new JObject();
            var o = (JObject)e.DeepClone();
            foreach (var kv in d) if (o[kv.Key] == null) o[kv.Key] = kv.Value;
            o["title"] ??= d["description"] ?? d["title"] ?? (d["command"] != null ? "Run a command" : null) ?? d["tool"] ?? "An action";
            o["preview"] ??= d["command"] ?? d["preview"] ?? d["description"];
            o["approval_id"] ??= d["request_id"] ?? d["approval_id"] ?? d["id"];
            o["run_id"] ??= d["run_id"];
            return o;
        }

        public static void Approval(JObject e)
        {
            e = NormalizeApproval(e);
            Sfx.Play("alert");
            var stage = Stage("approval", out var close);
            void Send(string d) { _ = global::Monosapiens.Live.Send(new JObject { ["type"] = "approval_decision", ["run_id"] = e["run_id"], ["approval_id"] = e["approval_id"] ?? e["id"], ["decision"] = d }); close(); }
            stage.Add(Ui.Card("approve-card", Ui.Head("bell", "Monosapiens needs your OK"),
                Ui.L((string)e["title"] ?? (string)e["tool"] ?? "An action", "h2"),
                Ui.L((string)e["preview"] ?? (string)e["description"] ?? "", "sub"),
                Ui.Row("", Ui.Grow(), Ui.Btn("Reject", () => Send("deny"), "btn danger"), Ui.Primary("Approve", () => Send("allow")))));
        }
    }
}
