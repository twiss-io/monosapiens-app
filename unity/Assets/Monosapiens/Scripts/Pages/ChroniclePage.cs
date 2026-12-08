// Chronicle (server/hud/pages/chronicle.js, docs/design-refs/chronicle.png + v1/chronicle.jpg): the story of your
// journey, built only from what's actually in the vault. Career eras come from lines like
//   - 2014 – 2017 · TWISS — Brand and technology studio founded #brand #technology
// in a note under 07-career; recent months come from activity + journal; nothing is invented.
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
    public class ChroniclePage : Page
    {
        class Item { public string era, sub, when, title, desc, icon, go; public List<string> tags = new(); }
        class Era { public int from; public string to, title, desc; public List<string> tags; }

        static readonly Regex LineRe = new(
            @"^[-*]\s*(\d{4})(?:\s*[–-]\s*(\d{4}|now))?\s*[·:|]\s*(.+?)(?:\s+[—–-]\s+(.+?))?((?:\s+#[\w-]+)*)\s*$",
            RegexOptions.IgnoreCase);
        static readonly (string key, string label)[] TABS =
        {
            ("chronicle", "My Chronicle"), ("milestones", "Milestones"), ("projects", "Projects"), ("people", "People"), ("discoveries", "Discoveries"),
        };

        string tab = "chronicle";
        bool loaded;
        VisualElement grid;

        JObject life = new JObject();
        JObject profMeta = new JObject();
        string profBody = "", nsBody = "";
        List<JObject> projects = new(), people = new(), notes = new(), ventures = new();
        List<Era> eras = new();
        List<(string day, List<string> lines)> journal = new();
        int journalCount;

        public override void Mount()
        {
            var p0 = Param(0);
            var validTabs = new[] { "milestones", "projects", "people", "discoveries" };
            tab = (p0 != null && Array.IndexOf(validTabs, p0) >= 0) ? p0 : "chronicle";

            var tabsRow = Pages.Tabs(TABS, tab, t => { tab = t; if (loaded) Draw(); }, out _);
            Root.Add(Pages.Title("bookopen", "Timeline / Chronicle", "A living story of your journey: life, work, people and purpose.", tabsRow));
            grid = Ui.Row("cr-grid fill");
            Root.Add(grid);
            grid.Add(Ui.Note("Reading your story…"));
            _ = LoadAll();
        }

        public override void Refresh()
        {
            life = LifeState.Data ?? life;
            if (loaded) Draw();
        }

        void Ask(string text) { Sfx.Play("tick"); App.Ask(text); }

        async Task LoadAll()
        {
            var profT = Api.Get("/api/vault/doc/profile");
            var nsT = Api.Get("/api/vault/doc/north-star");
            var pjT = Api.Get("/api/vault/projects");
            var ppT = Api.Get("/api/vault/people");
            var ntT = Api.Get("/api/vault/notes");
            var jrT = Api.Get("/api/vault/journal");
            var bzT = Api.Get("/api/vault/business");
            await Task.WhenAll(profT, nsT, pjT, ppT, ntT, jrT, bzT);
            if (!Alive) return;

            var prof = profT.Result; var ns = nsT.Result; var pj = pjT.Result; var pp = ppT.Result;
            var nt = ntT.Result; var jr = jrT.Result; var bz = bzT.Result;

            life = LifeState.Data ?? new JObject();
            profMeta = prof.ok ? prof["meta"] as JObject ?? new JObject() : new JObject();
            profBody = prof.ok ? (string)prof["body"] ?? "" : "";
            nsBody = ns.ok ? (string)ns["body"] ?? "" : "";
            projects = pj.ok ? (pj["projects"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            people = pp.ok ? (pp["people"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            notes = nt.ok ? (nt["notes"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            ventures = bz.ok ? (bz["ventures"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();

            var careerNotes = notes.Where(n => (string)n["folder"] == "07-career").ToList();
            var bodyCalls = careerNotes.Select(n => Api.Get("/api/vault/notes/" + string.Join("/", ((string)n["id"] ?? "").Split('/').Select(Api.Q)))).ToArray();
            var bodies = await Task.WhenAll(bodyCalls);
            if (!Alive) return;
            eras = bodies.Where(r => r.ok).SelectMany(r => CareerEras((string)r["body"] ?? "")).OrderByDescending(e => e.from).ToList();

            var days = jr.ok ? (jr["days"] as JArray)?.Select(d => (string)d).Take(31).ToList() ?? new List<string>() : new List<string>();
            var entryCalls = days.Select(d => Api.Get("/api/vault/journal/" + d)).ToArray();
            var entries = await Task.WhenAll(entryCalls);
            if (!Alive) return;
            journal = new List<(string, List<string>)>();
            for (int i = 0; i < days.Count; i++)
            {
                var r = entries[i];
                if (!r.ok) continue;
                var lines = ((string)r["body"] ?? "").Split('\n').Select(x => x.Trim())
                    .Where(x => x != "" && !x.StartsWith("#") && !Regex.IsMatch(x, "^Check-in:", RegexOptions.IgnoreCase)).ToList();
                journal.Add((days[i], lines));
            }
            journalCount = jr.ok ? (jr["days"] as JArray)?.Count ?? 0 : 0;

            loaded = true;
            Draw();
        }

        static List<Era> CareerEras(string body)
        {
            var list = new List<Era>();
            foreach (var raw in body.Split('\n'))
            {
                var line = raw.Trim();
                var m = LineRe.Match(line);
                if (!m.Success) continue;
                string to = m.Groups[2].Success ? (Regex.IsMatch(m.Groups[2].Value, "now", RegexOptions.IgnoreCase) ? "Now" : m.Groups[2].Value) : null;
                string tagsRaw = m.Groups[5].Value.Trim();
                var tags = tagsRaw.Length == 0 ? new List<string>() : tagsRaw.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries).Select(t => t.TrimStart('#')).ToList();
                list.Add(new Era
                {
                    from = int.Parse(m.Groups[1].Value), to = to, title = m.Groups[3].Value.Trim(),
                    desc = m.Groups[4].Success ? m.Groups[4].Value.Trim() : "", tags = tags,
                });
            }
            return list;
        }

        static string Month(string iso) =>
            DateTime.TryParse(iso, CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var d) ? d.ToString("MMMM yyyy", CultureInfo.InvariantCulture) : iso;

        // ---------------------------------------------------------------------------------------------- items
        List<Item> Items()
        {
            var M = profMeta;
            if (tab == "projects")
                return projects.Select(p =>
                {
                    var pt = (p["tasks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
                    int done = pt.Count(t => (bool?)t["done"] == true);
                    string status = (string)p["status"];
                    return new Item
                    {
                        era = status == "done" ? "Shipped" : status == "doing" ? "In progress" : "Planned",
                        when = $"{done}/{pt.Count} tasks", title = (string)p["name"],
                        desc = (string)(p["notes"] as JArray)?.FirstOrDefault() ?? "",
                        tags = new List<string> { status }, icon = "clipboard", go = "projects/" + (string)p["id"],
                    };
                }).ToList();

            if (tab == "people")
                return people.OrderByDescending(p => (string)p["last_met"] ?? "").Select(p =>
                {
                    string lm = (string)p["last_met"];
                    return new Item
                    {
                        era = lm != null ? Month(lm) : "Not met yet", when = lm != null ? $"Last met {Ui.When(lm)}" : "",
                        title = (string)p["name"], desc = "", tags = new List<string> { (string)p["circle"] ?? "other" },
                        icon = "user", go = "people/" + (string)p["id"],
                    };
                }).ToList();

            if (tab == "discoveries")
                return notes.Where(n => (string)n["folder"] != "inbox").OrderByDescending(n => (string)n["updated"] ?? "").Take(30).Select(n =>
                {
                    string upd = (string)n["updated"]; string folder = (string)n["folder"] ?? "";
                    return new Item
                    {
                        era = upd != null ? Month(upd) : "", when = upd != null ? Ui.When(upd) : "", title = (string)n["title"], desc = "",
                        tags = new List<string> { Regex.Replace(folder, @"^\d+-", "") }, icon = "bulb", go = "knowledge/note/" + (string)n["id"],
                    };
                }).ToList();

            var earned = (((string)M["achievements"]) ?? "").Split(',').Select(s => s.Trim()).Where(s => s != "").ToHashSet();
            var achs = Moments.Achievements(new Moments.Ctx()).Where(a => earned.Contains(a.id)).ToList();
            var milestones = new List<Item>();
            milestones.AddRange(achs.Select(a => new Item { era = "Achievement", when = "", title = a.name, desc = a.sub ?? "", tags = new List<string> { "achievement" }, icon = a.icon }));
            milestones.AddRange(projects.Where(p => (string)p["status"] == "done").Select(p => new Item
            {
                era = "Shipped", when = "", title = (string)p["name"], desc = (string)(p["notes"] as JArray)?.FirstOrDefault() ?? "",
                tags = new List<string> { "project" }, icon = "clipboard", go = "projects/" + (string)p["id"],
            }));
            var activity = (life?["activity"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            milestones.AddRange(activity.Where(e => (string)e["kind"] == "onboarding_complete").Select(e =>
            {
                string note = (string)e["note"];
                return new Item
                {
                    era = Month((string)e["ts"]), when = Ui.When((string)e["ts"]), title = !string.IsNullOrEmpty(note) ? note : "Pillar onboarding finished",
                    desc = "", tags = (e["pillars"] as JArray)?.Select(x => (string)x).ToList() ?? new List<string>(), icon = "award",
                };
            }));
            if (M["onboarded"] != null)
            {
                string ob = (string)M["onboarded"]; string focus = (string)M["focus"];
                milestones.Add(new Item { era = Month(ob), when = Ui.When(ob), title = "Started with Monosapiens", desc = !string.IsNullOrEmpty(focus) ? $"Focus: {focus}" : "", tags = new List<string> { "start" }, icon = "star" });
            }
            if (tab == "milestones") return milestones;

            // "My Chronicle": this month and the ones before (from activity + journal), then career eras.
            var months = new Dictionary<string, (List<JObject> acts, List<(string day, List<string> lines)> journal)>();
            foreach (var e in activity)
            {
                var ts = (string)e["ts"]; if (string.IsNullOrEmpty(ts) || ts.Length < 7) continue;
                var k = ts.Substring(0, 7);
                if (!months.TryGetValue(k, out var v)) { v = (new List<JObject>(), new List<(string, List<string>)>()); months[k] = v; }
                v.acts.Add(e);
            }
            foreach (var j in journal)
            {
                var k = j.day.Substring(0, 7);
                if (!months.TryGetValue(k, out var v)) { v = (new List<JObject>(), new List<(string, List<string>)>()); months[k] = v; }
                v.journal.Add(j);
            }
            string nowKey = ((string)life?["today"] ?? "");
            nowKey = nowKey.Length >= 7 ? nowKey.Substring(0, 7) : "";
            var recent = months.Keys.OrderByDescending(k => k).Select(k =>
            {
                var (acts, js) = months[k];
                var noteTexts = acts.Select(e => (string)e["note"]).Where(s => !string.IsNullOrEmpty(s)).ToList();
                var pcount = new Dictionary<string, int>();
                foreach (var e in acts)
                    foreach (var p in (e["pillars"] as JArray)?.Select(x => (string)x) ?? Enumerable.Empty<string>())
                        pcount[p] = pcount.GetValueOrDefault(p) + 1;
                var top = pcount.OrderByDescending(kv => kv.Value).Take(3).Select(kv =>
                {
                    var pl = (life?["pillars"] as JArray)?.OfType<JObject>().FirstOrDefault(x => (string)x["id"] == kv.Key);
                    return (string)pl?["title"] ?? kv.Key;
                }).ToList();
                var lines = noteTexts.Take(2).Concat(js.SelectMany(j => j.lines).Take(2)).ToList();
                return new Item
                {
                    era = Month(k + "-01"), sub = $"{acts.Count + js.Count} moments", when = k == nowKey ? "Now" : "",
                    title = lines.Count > 0 ? lines[0] : "A quiet month", desc = string.Join(" · ", lines.Skip(1).Take(2)),
                    tags = top.Select(t => t.Split(' ')[0]).ToList(), icon = "pin",
                };
            }).ToList();
            var erasItems = eras.Select(e => new Item { era = e.to != null ? $"{e.from} – {e.to}" : $"{e.from}", when = "", title = e.title, desc = e.desc, tags = e.tags, icon = "trend" }).ToList();
            return recent.Concat(erasItems).ToList();
        }

        // ---------------------------------------------------------------------------------------------- draw
        void Draw()
        {
            var name = (string)life?["person"]?["name"] ?? (string)profMeta["alias"] ?? "Your";
            string onboarded = (string)profMeta["onboarded"];
            int? since = onboarded != null && DateTime.TryParse(onboarded, out var obDate) ? Math.Max(1, (int)(DateTime.Today - obDate.Date).TotalDays) : (int?)null;
            int? firstYear = eras.Count > 0 ? eras.Min(e => e.from) : (int?)null;

            var stats = new List<(string icon, string big, string small)>();
            if (firstYear.HasValue) stats.Add(("award", $"{DateTime.Today.Year - firstYear.Value}+ years", "Professional journey"));
            if (since.HasValue) stats.Add(("star", $"{since.Value} days", "With Monosapiens"));
            int ventureItems = ventures.Sum(v => (v["items"] as JArray)?.Count ?? 0);
            stats.Add(("layers", (ventureItems != 0 ? ventureItems : ventures.Count).ToString(), "Ventures & units"));
            stats.Add(("users", people.Count.ToString(), "People in your network"));
            stats.Add(("clipboard", projects.Count.ToString(), "Projects"));
            stats.Add(("book", journalCount.ToString(), "Journal entries"));

            var pillars = (life?["pillars"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var themes = pillars.OrderByDescending(p => (int?)p["xp"] ?? 0).Take(5).ToList();
            var list = Items();
            var nsText = string.Join(" ", nsBody.Split('\n').Select(x => x.Trim()).Where(x => x != "" && !x.StartsWith("#")));

            grid.Clear();
            grid.Add(BuildHero(name, stats));
            grid.Add(BuildTimeline(list));
            grid.Add(BuildSide(themes, nsText));
        }

        VisualElement BuildHero(string name, List<(string icon, string big, string small)> stats)
        {
            var card = Ui.Card("cr-hero");
            var tagline = profBody.Split('\n').Select(x => x.Trim()).FirstOrDefault(x => x != "" && !x.StartsWith("#")) ?? "A journey of growth, creation and impact.";
            Ui.Put(card, Ui.Avatar(88), Ui.L((name == "Your" ? "Your" : name + "'s") + " Chronicle", "h2"), Ui.L(tagline, "sub"));
            var statsCol = Ui.Col("cr-stats");
            foreach (var (icon, big, small) in stats) statsCol.Add(Ui.Row("cr-stat-row", Ui.Ic(icon, 18, "gold"), Ui.Col("", Ui.L(big, "b"), Ui.L(small, "s"))));
            Ui.Put(card, statsCol);
            Ui.Put(card, Art.Img(Art.Scene("hero-hiker"), "cr-heroart", ScaleMode.ScaleAndCrop));
            return card;
        }

        VisualElement BuildTimeline(List<Item> list)
        {
            var col = Ui.Scroll("cr-timeline");
            if (list.Count == 0)
            {
                string emptyText = tab == "chronicle"
                    ? "Your chronicle fills in as you use Monosapiens. For earlier years, add a note in Career called Career milestones with lines like \"- 2014 · TWISS — Founded a brand studio #brand\"."
                    : "This fills in as your vault grows.";
                col.Add(Ui.Empty("Nothing here yet", emptyText, "bookopen"));
                return col;
            }
            bool first = true;
            foreach (var it in list)
            {
                var row = Ui.Row("cr-item" + (it.go != null ? " click" : ""));
                row.Add(Ui.Col("cr-era", Ui.L(it.era, "b"), it.sub != null ? Ui.L(it.sub, "s") : null));
                row.Add(Ui.E("cr-dot" + (first ? " now" : "")));
                row.Add(Ui.E("cr-node", Ui.Ic(it.icon ?? "dot", 16, "gold")));
                var card = Ui.Card("cr-card");
                var textCol = Ui.Col("grow");
                textCol.Add(Ui.L(it.when ?? "", "cr-when"));
                textCol.Add(Ui.L(it.title, "b"));
                if (!string.IsNullOrEmpty(it.desc)) textCol.Add(Ui.L(it.desc, "s"));
                var tagsRow = Ui.Row("cr-tags");
                foreach (var t in it.tags.Where(t => !string.IsNullOrEmpty(t))) tagsRow.Add(Ui.Tag(t));
                textCol.Add(tagsRow);
                var thumb = Art.Img(Art.Cover(it.title, it.icon), "cr-thumb", ScaleMode.ScaleAndCrop);
                Ui.Put(card, Ui.Row("cr-cardrow", textCol, thumb));
                row.Add(card);
                if (it.go != null) { var go = it.go; row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go(go); }); }
                col.Add(row);
                first = false;
            }
            return col;
        }

        VisualElement BuildSide(List<JObject> themes, string nsText)
        {
            var col = Ui.Col("cr-side");

            var insights = Ui.Card("cr-insights", Ui.Head("star", "AI Insights"));
            Ui.Put(insights, Ui.Note("Monosapiens can read your whole chronicle and tell you the pattern it sees."),
                Ui.Btn("Read my chronicle →", () => Ask("Read my chronicle (career milestones, projects, journal and activity) and tell me the pattern you see in my journey."), "btn gold"));
            col.Add(insights);

            var themesCard = Ui.Card("cr-themes", Ui.Head("layers", "Key Themes"));
            if (themes.Count > 0)
            {
                foreach (var p in themes)
                    Ui.Put(themesCard, Ui.Row("mrow", Ui.L((string)p["title"], "grow"), Ui.L($"Lv.{(int?)p["level"] ?? 1}", "s"), ((int?)p["pct"] ?? 0) >= 60 ? Ui.Ic("check", 14, "ok") : null));
            }
            else Ui.Put(themesCard, Ui.Note("Your strongest pillars show here."));
            col.Add(themesCard);

            var next = Ui.Card("cr-next", Ui.Head("target", "Next Chapter"));
            Ui.Put(next, !string.IsNullOrEmpty(nsText) ? (VisualElement)Ui.L(nsText, "s") : Ui.Note("Write your north star and it becomes your next chapter."),
                Ui.Primary("Define next chapter →", () => Ask("Help me define my next chapter: where I want to be in 2–3 years, based on my north star and chronicle.")));
            col.Add(next);

            return col;
        }
    }
}
