// People: "Your Party" ring + Relationship Insights, a flat contact list, or (ms.view.people) the Universe
// overview — a stats/health header, the same party ring, and a People grid with relationship% (last-met
// recency) and follow-ups (open tasks mentioning the person). Cards live in 05-people/people/
// (server/hud/pages/people.js is the spec for data/behaviour).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class PeoplePage : Page
    {
        List<JObject> people = new();
        List<JObject> tasks = new();
        string uiMode;                 // "classic" | "universe" — PlayerPrefs "ms.view.people"
        string classicView = "party";  // party | list
        string circle = "all";
        string universeTab = "party";  // party | network | interactions | followups | insights
        string universeFilter = "all"; // all | collaborators | team | advisors | family
        string q = "";

        VisualElement body;
        readonly Dictionary<string, Button> modeBtns = new();

        public override void Mount()
        {
            uiMode = PlayerPrefs.GetString("ms.view.people", "universe");   // the mockup view is the default

            var modeRow = Ui.Row("pp-mode");
            foreach (var (key, label) in new (string, string)[] { ("universe", "Universe"), ("classic", "Classic") })
            {
                var k = key;
                var b = Ui.Pill(label, uiMode == k, () =>
                {
                    uiMode = k; PlayerPrefs.SetString("ms.view.people", k); PlayerPrefs.Save();
                    Sfx.Play("tick");
                    foreach (var kv in modeBtns) Ui.SetOn(kv.Value, kv.Key == uiMode);
                    Draw();
                });
                modeBtns[key] = b; modeRow.Add(b);
            }
            var searchField = Ui.Field("", "Search people…", false, "pp-search");
            searchField.RegisterValueChangedCallback(e => { q = (e.newValue ?? "").Trim().ToLowerInvariant(); Draw(); });
            var addBtn = Ui.Btn("Add", () => { Sfx.Play("tick"); Edit(null); }, "btn gold", "plus");
            Root.Add(Pages.Title("user", "People", "Your network, teams and relationships.", modeRow, searchField, addBtn));

            body = Ui.E("fill");
            Root.Add(body);

            _ = Load();
            Poll(Load, 8000);

            var pid = Param(0);
            if (!string.IsNullOrEmpty(pid)) Open(pid);
        }

        public override void Refresh() => _ = Load();

        async Task Load()
        {
            var r = await Api.Get("/api/vault/people");
            if (!Alive) return;
            if (r.ok) people = (r["people"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var tr = await Api.Get("/api/vault/tasks");
            if (!Alive) return;
            tasks = tr.ok ? (tr["tasks"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            Draw();
        }

        // ---------------------------------------------------------------------------------------- helpers
        static int DaysSince(string iso)
        {
            if (string.IsNullOrEmpty(iso)) return 0;
            if (!DateTime.TryParse(iso, CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var d)) return 0;
            return Math.Max(0, (int)(DateTime.Now - d).TotalDays);
        }

        static int RelPct(JObject p)
        {
            var lm = (string)p["last_met"];
            if (string.IsNullOrEmpty(lm)) return 20;
            return Mathf.Clamp(100 - DaysSince(lm) * 2, 8, 98);
        }

        int FollowUps(JObject p)
        {
            var name = (string)p["name"]; if (string.IsNullOrEmpty(name)) return 0;
            var first = name.Split(' ')[0].ToLowerInvariant();
            return tasks.Count(t => (bool?)t["done"] != true && (((string)t["text"]) ?? "").ToLowerInvariant().Contains(first));
        }

        static string Bucket(JObject p)
        {
            var c = ((string)p["circle"] ?? "").ToLowerInvariant();
            if (c.Contains("team") || c.Contains("work") || c.Contains("colleague")) return "Team";
            if (c.Contains("famil") || c.Contains("friend")) return "Family & Close";
            if (c.Contains("advis") || c.Contains("invest") || c.Contains("mentor")) return "Advisors";
            return "Collaborators";
        }

        static readonly Dictionary<string, string> BUCKET_KEYS = new() { ["collaborators"] = "Collaborators", ["team"] = "Team", ["advisors"] = "Advisors", ["family"] = "Family & Close" };
        static List<JObject> FilterBucket(List<JObject> list, string key) =>
            key == "all" || !BUCKET_KEYS.TryGetValue(key, out var label) ? list : list.Where(p => Bucket(p) == label).ToList();

        // ---------------------------------------------------------------------------------------- draw
        void Draw()
        {
            body.Clear();
            var list = people.Where(p => q == "" || (((string)p["name"] ?? "") + " " + ((string)p["circle"] ?? "")).ToLowerInvariant().Contains(q)).ToList();
            if (uiMode == "universe") BuildUniverse(list); else BuildClassic(list);
        }

        void BuildClassic(List<JObject> list)
        {
            var tabsRow = Ui.Row("pp-views");
            var circles = people.Select(p => (string)p["circle"]).Where(c => !string.IsNullOrEmpty(c)).Distinct().OrderBy(c => c, StringComparer.OrdinalIgnoreCase).ToList();
            var items = new List<(string key, string label)> { ("party", "Your Party"), ("all", "All Contacts") };
            foreach (var c in circles) items.Add(("c:" + c, char.ToUpperInvariant(c[0]) + c.Substring(1)));
            foreach (var (key, label) in items)
            {
                bool on = classicView == "party" ? key == "party" : (key == "all" ? circle == "all" : key == "c:" + circle);
                var k = key;
                tabsRow.Add(Ui.Pill(label, on, () =>
                {
                    Sfx.Play("tick");
                    if (k == "party") classicView = "party"; else { classicView = "list"; circle = k == "all" ? "all" : k.Substring(2); }
                    Draw();
                }));
            }
            body.Add(tabsRow);

            if (classicView == "party") body.Add(Ui.Row("cols pp-grid", BuildPartyCard(list), BuildInsightsCard()));
            else BuildList(list);
        }

        void BuildList(List<JObject> list)
        {
            var rows = list.Where(p => circle == "all" || (string)p["circle"] == circle).ToList();
            int circlesCount = people.Select(p => (string)p["circle"]).Where(c => !string.IsNullOrEmpty(c)).Distinct().Count();
            int metMonth = people.Count(p => !string.IsNullOrEmpty((string)p["last_met"]) && DaysSince((string)p["last_met"]) <= 30);
            int toCatchUp = people.Count(p => !string.IsNullOrEmpty((string)p["last_met"]) && DaysSince((string)p["last_met"]) > 30);

            var stats = Ui.Col("stack pp-stats");
            foreach (var (icon, n, l) in new (string, int, string)[] { ("users", people.Count, "Contacts"), ("layers", circlesCount, "Circles"),
                     ("calendar", metMonth, "Met this month"), ("clock", toCatchUp, "To catch up") })
                stats.Add(Ui.Card("pp-stat", Ui.Row("", Ui.Ic(icon, 20, "gold"), Ui.Col("", Ui.L(n.ToString(), "b"), Ui.L(l, "s")))));

            var listCard = Ui.Card("fill pp-list");
            var scroll = Ui.Scroll();
            if (rows.Count == 0)
                scroll.Add(Ui.Empty(people.Count > 0 ? "No one matches" : "No one yet", "Add someone, or tell Monosapiens about a person you met.",
                    "user", "Add", () => { Sfx.Play("tick"); Edit(null); }));
            else foreach (var p in rows)
            {
                var pid = (string)p["id"]; var name = (string)p["name"];
                var row = Ui.Row("mrow click", Ui.Avatar(34, Ui.Initials(name)),
                    Ui.Col("grow", Ui.L(name, "b"), Ui.L(!string.IsNullOrEmpty((string)p["last_met"]) ? "Met " + Ui.When((string)p["last_met"]) : "Not met yet", "s")));
                if (!string.IsNullOrEmpty((string)p["circle"])) row.Add(Ui.Tag((string)p["circle"]));
                var askBtn = Ui.Btn("", null, "btn icon", "chat");
                askBtn.AddToClassList("clickable"); askBtn.RegisterCallback<ClickEvent>(e => e.StopPropagation());
                askBtn.clicked += () => { Sfx.Play("tick"); App.Ask($"What do I know about {name}?"); };
                row.Add(askBtn);
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Open(pid); });
                scroll.Add(row);
            }
            Ui.Put(listCard, scroll);
            body.Add(Ui.Row("cols pp-grid2", stats, listCard));
        }

        void BuildUniverse(List<JObject> list)
        {
            int collab = people.Count(p => Bucket(p) == "Collaborators");
            int team = people.Count(p => Bucket(p) == "Team");
            int advisors = people.Count(p => Bucket(p) == "Advisors");
            int family = people.Count(p => Bucket(p) == "Family & Close");
            int followDue = people.Count(p => FollowUps(p) > 0);

            var tabsRow = Ui.Row("pp-utabs");
            foreach (var (key, label, count) in new (string, string, int)[] { ("party", "Party", -1), ("network", "Network", -1),
                     ("interactions", "Interactions", -1), ("followups", "Follow-ups", followDue), ("insights", "Insights", -1) })
            {
                var k = key;
                var lbl = count > 0 ? $"{label} ({count})" : label;
                tabsRow.Add(Ui.Pill(lbl, universeTab == k, () => { Sfx.Play("tick"); universeTab = k; Draw(); }));
            }
            body.Add(tabsRow);

            var statsRow = Ui.Row("cols pp-ustats");
            statsRow.Add(Ui.Card("pp-utotal", Ui.Row("", Ui.Avatar(46), Ui.Col("", Ui.L(people.Count.ToString(), "h2"), Ui.L("My People Universe", "s")))));
            void Tile(string icon, int n, string label, string key)
            {
                var tile = Ui.Card("pp-utile click" + (universeFilter == key ? " on" : ""), Ui.Row("", Ui.Ic(icon, 18, "gold"), Ui.Col("", Ui.L(n.ToString(), "b"), Ui.L(label, "s"))));
                tile.AddToClassList("clickable"); tile.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); universeFilter = key; universeTab = "network"; Draw(); });
                statsRow.Add(tile);
            }
            Tile("briefcase", collab, "Collaborators", "collaborators");
            Tile("users", team, "Team", "team");
            Tile("star", advisors, "Advisors", "advisors");
            Tile("heart", family, "Family & Close", "family");
            int health = people.Count > 0 ? Mathf.RoundToInt((float)people.Average(p => RelPct(p))) : 0;
            var healthCard = Ui.Card("pp-uhealth click", Ui.L("Relationship Health", "s"), Ui.L($"{health}%", "h2"), new HealthWave(health / 100f));
            healthCard.AddToClassList("clickable"); healthCard.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); universeTab = "insights"; Draw(); });
            statsRow.Add(healthCard);
            body.Add(statsRow);

            switch (universeTab)
            {
                case "network":
                {
                    var bucketRow = Ui.Row("pp-ubuckets");
                    foreach (var (key, label, n) in new (string, string, int)[] { ("all", "All", people.Count), ("collaborators", "Collaborators", collab),
                             ("team", "Team", team), ("advisors", "Advisors", advisors), ("family", "Family & Close", family) })
                    {
                        var kk = key;
                        bucketRow.Add(Ui.Pill($"{label} ({n})", universeFilter == kk, () => { Sfx.Play("tick"); universeFilter = kk; Draw(); }));
                    }
                    body.Add(bucketRow);
                    body.Add(BuildUniverseGrid(FilterBucket(list, universeFilter)));
                    break;
                }
                case "interactions":
                    body.Add(BuildUniverseGrid(list.Where(p => !string.IsNullOrEmpty((string)p["last_met"])).OrderByDescending(p => (string)p["last_met"]).ToList()));
                    break;
                case "followups":
                    body.Add(BuildUniverseGrid(list.Where(p => FollowUps(p) > 0).OrderByDescending(FollowUps).ToList()));
                    break;
                case "insights":
                    body.Add(BuildInsightsCard());
                    break;
                default:
                {
                    // Party tab: the orbit + relationship insights beside the full "My People" grid, like the mockup.
                    var leftCol = Ui.Scroll("pp-partycol stack"); leftCol.Add(BuildPartyCard(list)); leftCol.Add(BuildInsightsCard());
                    var bucketRow = Ui.Row("pp-ubuckets");
                    foreach (var (key, label, n) in new (string, string, int)[] { ("all", "All", people.Count), ("collaborators", "Collaborators", collab),
                             ("team", "Team", team), ("advisors", "Advisors", advisors), ("family", "Family & Close", family) })
                    {
                        var kk = key;
                        bucketRow.Add(Ui.Pill($"{label} ({n})", universeFilter == kk, () => { Sfx.Play("tick"); universeFilter = kk; Draw(); }));
                    }
                    var rightCol = Ui.Col("pp-peoplecol fill", Ui.Row("pp-myhead", Ui.L("My People", "h3"), Ui.Grow(), bucketRow), BuildUniverseGrid(FilterBucket(list, universeFilter)));
                    body.Add(Ui.Row("cols pp-party-row fill", leftCol, rightCol));
                    break;
                }
            }
        }

        VisualElement BuildUniverseGrid(List<JObject> rows)
        {
            var card = Ui.Card("fill pp-ugridcard");
            var scroll = Ui.Scroll();
            var grid = Ui.E("pp-ugrid");
            scroll.Add(grid);
            if (rows.Count == 0)
                grid.Add(Ui.Empty(people.Count > 0 ? "No one matches" : "No one yet", "Add someone, or tell Monosapiens about a person you met.",
                    "user", "Add", () => { Sfx.Play("tick"); Edit(null); }));
            else foreach (var p in rows) grid.Add(BuildUniverseCard(p));
            Ui.Put(card, scroll);
            return card;
        }

        /// <summary>A party member as a game medallion: initials disc inside a rank frame (frame tier = relationship
        /// strength), with a soft glow. Mockup: people-universe / game-moments "Party".</summary>
        static VisualElement Medallion(string name, int pct, float size)
        {
            var m = Ui.E("pp-medal"); m.style.width = size; m.style.height = size;
            var glow = Ui.E("pp-medal-glow"); Gfx.Bg(glow, Gfx.Glow(96, 1.4f)); m.Add(glow);
            var av = Ui.Avatar(size * .7f, Ui.Initials(name)); av.AddToClassList("pp-medal-av"); m.Add(av);
            var tier = pct >= 85 ? 60 : pct >= 70 ? 30 : pct >= 40 ? 12 : 1;   // RankFrame tiers by level number
            m.Add(Art.Img(Art.RankFrame(tier), "pp-medal-frame"));
            return m;
        }

        VisualElement BuildUniverseCard(JObject p)
        {
            var id = (string)p["id"]; var name = (string)p["name"];
            int pct = RelPct(p), fu = FollowUps(p);
            var ring = new Ring(44, pct, Gfx.Hex(pct >= 70 ? "#4cc77f" : pct >= 40 ? "#f0b44e" : "#ef4d55"));
            Ui.Cls(ring, "pp-uring");
            ring.Add(Ui.L($"{pct}%", "s"));
            var card = Ui.Card("pp-ucard click",
                Ui.Row("", Medallion(name, pct, 58), Ui.Col("grow pp-uname", Ui.L(name, "b"), Ui.L((string)p["circle"] ?? "", "s")), ring),
                Ui.L(!string.IsNullOrEmpty((string)p["last_met"]) ? "Met " + Ui.When((string)p["last_met"]) : "Not met yet", "s"),
                Ui.L(fu > 0 ? $"{fu} follow-up{(fu > 1 ? "s" : "")}" : "No follow-up", "s" + (fu > 0 ? " gold" : "")));
            card.AddToClassList("clickable"); card.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Open(id); });
            return card;
        }

        VisualElement BuildPartyCard(List<JObject> list)
        {
            var ring = list.Take(6).ToList();
            int more = Math.Max(0, list.Count - 6);
            var positions = Enumerable.Range(0, 6).Select(i => { float a = (-90 + 30 + i * 60) * Mathf.Deg2Rad; return (x: 50 + 36 * Mathf.Cos(a), y: 50 + 38 * Mathf.Sin(a)); }).ToArray();
            var partyCard = Ui.Card("fill pp-party", Ui.Head("users", "Your Party"));
            var ringArea = Ui.E("pp-ring");
            ringArea.Add(Ui.E("pp-orbitring"));
            var you = Ui.E("pp-medal pp-youmedal", Ui.Avatar(76), Art.Img(Art.RankFrame(LifeState.Level), "pp-medal-frame"));
            ringArea.Add(Ui.Col("pp-you", you, Ui.L($"You · Lv.{LifeState.Level}", "pp-youlbl")));
            for (int i = 0; i < ring.Count; i++)
            {
                var p = ring[i]; var pos = positions[i]; var pid = (string)p["id"];
                var mate = Ui.Col("pp-mate click", Medallion((string)p["name"], RelPct(p), 62), Ui.L(((string)p["name"] ?? "").Split(' ')[0], "pp-matename"));
                mate.tooltip = $"{(string)p["name"]} · {(string)p["circle"]}";
                float ph = i * .8f; var mm = mate;
                mate.schedule.Execute(() => { float k = 1 + Mathf.Sin(Time.time * 1.2f + ph) * .04f; mm.style.scale = new Scale(new Vector3(k, k, 1)); }).Every(33);
                mate.style.left = Length.Percent(pos.x); mate.style.top = Length.Percent(pos.y);
                mate.AddToClassList("clickable"); mate.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Open(pid); });
                ringArea.Add(mate);
            }
            if (more > 0)
            {
                var moreEl = Ui.Col("pp-more click", Ui.L("+" + more, "h3"), Ui.L("More", "s"));
                moreEl.AddToClassList("clickable"); moreEl.RegisterCallback<ClickEvent>(ev =>
                {
                    Sfx.Play("tick");
                    if (uiMode == "universe") { universeTab = "network"; universeFilter = "all"; } else { classicView = "list"; circle = "all"; }
                    Draw();
                });
                ringArea.Add(moreEl);
            }
            if (ring.Count == 0) ringArea.Add(Ui.L("Your party is empty. Add someone, or tell Monosapiens about a person you met.", "note pp-empty"));
            Ui.Put(partyCard, ringArea);
            return partyCard;
        }

        VisualElement BuildInsightsCard()
        {
            var insCard = Ui.Card("fill pp-ins", Ui.Head("heart", "Relationship Insights"));
            var insList = Ui.Col();
            var recent = people.Where(p => !string.IsNullOrEmpty((string)p["last_met"])).OrderByDescending(p => (string)p["last_met"]).ToList();
            var stale = people.Where(p => !string.IsNullOrEmpty((string)p["last_met"]) && DaysSince((string)p["last_met"]) > 30).ToList();
            if (recent.Count > 0)
            {
                var r0 = recent[0]; var pid = (string)r0["id"];
                var row = Ui.Row("mrow click", Ui.Ic("heart", 16, "gold"), Ui.Col("grow", Ui.L("Most recent", "b"), Ui.L($"with {(string)r0["name"]} · {Ui.When((string)r0["last_met"])}", "s")));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Open(pid); });
                insList.Add(row);
            }
            if (stale.Count > 0)
            {
                var s0 = stale[0]; var pid = (string)s0["id"];
                var row = Ui.Row("mrow click", Ui.Ic("calendar", 16, "gold"), Ui.Col("grow", Ui.L("Time to catch up", "b"), Ui.L($"with {(string)s0["name"]}: {DaysSince((string)s0["last_met"])} days since you met", "s")));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Open(pid); });
                insList.Add(row);
            }
            if (people.Count > 0)
            {
                int circleCount = people.Select(p => (string)p["circle"]).Where(c => !string.IsNullOrEmpty(c)).Distinct().Count();
                insList.Add(Ui.Row("mrow", Ui.Ic("bulb", 16, "gold"), Ui.Col("grow", Ui.L($"{people.Count} {(people.Count == 1 ? "person" : "people")} in your network", "b"), Ui.L($"{circleCount} circles", "s"))));
            }
            else insList.Add(Ui.Note("Insights appear as you add people and log when you meet them."));
            var viewNetBtn = Ui.Primary("View Network →", () =>
            {
                Sfx.Play("tick");
                if (uiMode == "universe") universeTab = "network"; else { classicView = "list"; circle = "all"; }
                Draw();
            });
            Ui.Put(insCard, insList, viewNetBtn);
            return insCard;
        }

        // ---------------------------------------------------------------------------------------- edit
        async void Open(string id)
        {
            var r = await Api.Get($"/api/vault/people/{Api.Q(id)}");
            if (!Alive) return;
            if (r.ok) Edit(r.data as JObject); else Toasts.Show(r.message, true);
        }

        void Edit(JObject p)
        {
            var fields = new List<DrawerField>
            {
                new DrawerField { id = "name", label = "Name", value = p != null ? (string)p["name"] : "", placeholder = "Sarah Lee" },
                new DrawerField { id = "circle", label = "Circle", value = p != null ? (string)p["circle"] : "", placeholder = "family, friends, work…" },
                new DrawerField { id = "last_met", label = "Last met", value = p != null ? (string)p["last_met"] : "", placeholder = "YYYY-MM-DD" },
                new DrawerField { id = "notes", label = "Notes", type = "textarea", rows = 14, value = p != null ? (string)p["notes"] : "## Notes from meetings\n" },
            };
            Func<Task> onDelete = p != null ? async () =>
            {
                var r = await Api.Delete($"/api/vault/people/{Api.Q((string)p["id"])}?version={Api.Q((string)p["version"])}");
                if (!Alive) return;
                await Load();
                Toasts.Show(r.ok ? $"{(string)p["name"]} removed (kept in the vault's .trash)" : r.message, !r.ok);
            } : null;

            Drawer.Open(p != null ? (string)p["name"] : "New person", fields, async vals =>
            {
                var name = (vals["name"] ?? "").Trim();
                if (name == "") { Toasts.Show("Add a name first.", true); return false; }
                var body = new JObject { ["name"] = name, ["circle"] = vals["circle"] ?? "", ["last_met"] = vals["last_met"] ?? "", ["notes"] = vals["notes"] ?? "" };
                ApiResult r;
                if (p != null) { body["version"] = (string)p["version"]; r = await Api.Put($"/api/vault/people/{Api.Q((string)p["id"])}", body); }
                else r = await Api.Post("/api/vault/people", body);
                if (!Alive) return true;
                await Load();
                if (!r.ok) { if (!r.conflict) Toasts.Show(r.message, true); return false; }
                Toasts.Show(p != null ? "Saved" : $"{name} joined your party");
                return true;
            },
            onDelete: onDelete, deleteLabel: "Delete",
            deleteConfirm: p != null ? $"Remove {(string)p["name"]}? Their card moves to the vault's trash folder." : null);
        }

        /// <summary>A small drawn sparkline for the Relationship Health stat, coloured by the health band.</summary>
        class HealthWave : VisualElement
        {
            readonly float health;
            public HealthWave(float health01)
            {
                health = Mathf.Clamp01(health01);
                AddToClassList("pp-healthwave");
                pickingMode = PickingMode.Ignore;
                generateVisualContent += Draw;
            }
            void Draw(MeshGenerationContext mgc)
            {
                var r = contentRect; if (r.width <= 0) return;
                var p = mgc.painter2D;
                var col = Gfx.Hex(health >= 0.7f ? "#4cc77f" : health >= 0.4f ? "#f0b44e" : "#ef4d55");
                p.strokeColor = new Color(col.r, col.g, col.b, 0.9f); p.lineWidth = 2.2f; p.lineJoin = LineJoin.Round; p.lineCap = LineCap.Round;
                p.BeginPath();
                const int n = 20;
                for (int i = 0; i <= n; i++)
                {
                    float t = i / (float)n;
                    float x = r.width * t;
                    float y = r.height * 0.55f - Mathf.Sin(t * Mathf.PI * 2.4f + health * 3f) * r.height * 0.35f * (0.35f + health);
                    if (i == 0) p.MoveTo(new Vector2(x, y)); else p.LineTo(new Vector2(x, y));
                }
                p.Stroke();
            }
        }
    }
}
