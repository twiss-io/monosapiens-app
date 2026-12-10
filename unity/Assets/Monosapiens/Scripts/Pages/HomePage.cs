// Home: the command deck. Left: AI activity + ecosystem. Centre: the avatar core (voice) inside a ring of the 12
// pillar orbs. Right: today's calendar, my tasks, approvals, AI noticed. All from /api/life.
using System;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class HomePage : Page
    {
        static readonly string[] PICON = { "compass", "eye", "heart", "clock", "users", "bookopen", "briefcase", "award", "trend", "stack", "leaf", "tree" };
        VisualElement left, center, right;

        // Home has several dashboards; the choice is remembered.
        static readonly (string key, string label, string icon)[] DASH =
        {
            ("deck", "Command Deck", "home"), ("world", "World Map", "compass"), ("missions", "Daily Missions", "target"), ("profile", "Character", "user"),
        };
        Page inner;

        public override void Mount()
        {
            var dash = Param(0) ?? PlayerPrefs.GetString("ms.dash", "deck");
            var sw = Ui.Row("dash-switch");
            foreach (var (key, label, icon) in DASH)
            {
                var k = key;
                sw.Add(Ui.Pill(label, k == dash, () => { Sfx.Play("tick"); PlayerPrefs.SetString("ms.dash", k); PlayerPrefs.Save(); Router.Go("home/" + k, false); }, icon));
            }
            Root.Add(sw);
            if (dash != "deck")
            {
                inner = dash switch { "world" => new WorldMapPage(), "missions" => new MissionsPage(), "profile" => new ProfilePage(), _ => null };
                if (inner != null)
                {
                    inner.Root = Ui.E("page page-" + dash + " dash-inner"); Root.Add(inner.Root);
                    try { inner.Mount(); } catch (Exception e) { Debug.LogException(e); inner.Root.Add(Ui.Empty("This dashboard hit a problem.", e.Message, "bell")); }
                    return;
                }
            }
            var cols = Ui.Row("cols home");
            left = Ui.Col("home-left stack"); center = Ui.E("home-center"); right = Ui.Col("home-right stack");
            cols.Add(left); cols.Add(center); cols.Add(right);
            Root.Add(cols);
            Refresh();
        }

        public override void Unmount() { inner?.Unmount(); }

        public override void Refresh()
        {
            if (inner != null) { inner.Refresh(); return; }
            var L = LifeState.Data;
            if (L == null) { left.Clear(); left.Add(Pages.Loading()); return; }
            BuildLeft(L); BuildCenter(L); BuildRight(L);
        }

        void BuildLeft(JObject L)
        {
            left.Clear();
            left.Add(Suggest(L));
            var feed = Ui.Card("fill", Ui.Head("zap", "AI Activity", Ui.Btn("View All →", () => Router.Go("chronicle"), "link"), "Recent"));
            var list = Ui.Scroll();
            foreach (JObject e in (L["activity"] as JArray ?? new JArray()).Take(12))
            {
                var note = (string)e["note"]; if (string.IsNullOrEmpty(note)) note = ((string)e["kind"] ?? "").Replace("_", " ");
                var tags = Ui.Row("");
                foreach (var p in (e["pillars"] as JArray ?? new JArray()).Take(3))
                {
                    var pil = LifeState.Pillar((string)p);
                    tags.Add(Ui.Tag(LifeState.Short((string)p, (string)pil?["title"])));
                }
                list.Add(Ui.Row("mrow", Ui.Ic("check", 16), Ui.Col("grow", Ui.L(note, "b"), tags), Ui.Col("meta", Ui.L(Ui.When((string)e["ts"]), "s"), Ui.L($"+{(int?)e["xp"] ?? 0} XP", "xp-gain"))));
            }
            if (list.childCount == 0) list.Add(Ui.Empty("No activity yet", "Tell Monosapiens about your day and it shows up here.", "zap"));
            Ui.Put(feed, list);
            left.Add(feed);

            var eco = Ui.Card("eco", Ui.Head("layers", "Ecosystem Overview", Ui.Btn("Open →", () => Router.Go("business"), "link")));
            var ecoList = Ui.Scroll(); Ui.Put(eco, ecoList);
            foreach (JObject g in (L["ecosystem"] as JArray ?? new JArray()).Take(4))
            {
                var items = (g["items"] as JArray ?? new JArray()).Select(x => (string)x).ToList();
                ecoList.Add(Ui.Row("mrow click", Ui.Avatar(30, ((string)g["name"] ?? "?").Substring(0, Math.Min(2, ((string)g["name"] ?? "?").Length)).ToUpperInvariant()),
                    Ui.Col("grow", Ui.L((string)g["name"], "b"), Ui.L(items.Count > 0 ? string.Join(" · ", items.Take(5)) : (string)g["sub"] ?? "", "s"))));
            }
            if ((L["ecosystem"] as JArray)?.Count == 0) Ui.Put(eco, Ui.Note("Add your ventures on the Business page."));
            left.Add(eco);
        }

        // The "Monosapiens" nudge card at the top of the left column (mockup: levelup.jpg background / Command Deck).
        // Surfaces the top AI-noticed item (real data) with one real action: jump to Daily Missions.
        VisualElement Suggest(JObject L)
        {
            var first = (L["noticed"]?["items"] as JArray)?.OfType<JObject>().FirstOrDefault();
            string text = first != null ? (string)first["text"] : "Here's your Command Deck. Want me to open today's missions?";
            var card = Ui.Card("hm-suggest", Ui.Row("", Ui.Avatar(44, null), Ui.Col("grow", Ui.L("Monosapiens", "b"), Ui.L(text, "s"))));
            Ui.Put(card, Ui.Primary("Yes, let's do it", () =>
            {
                Sfx.Play("tick"); PlayerPrefs.SetString("ms.dash", "missions"); PlayerPrefs.Save(); Router.Go("home/missions", false);
            }));
            return card;
        }

        void BuildCenter(JObject L)
        {
            center.Clear();
            var stage = Ui.E("core-stage");
            center.Add(stage);
            // orbit rings
            for (int i = 0; i < 3; i++)
            {
                var ring = Ui.E("orbit orbit" + i);
                float speed = i == 1 ? -0.12f : 0.18f + i * .05f, a = i * 40;
                ring.schedule.Execute(() => { a += speed; ring.style.rotate = new Rotate(a); }).Every(16);
                stage.Add(ring);
            }
            var glow = Ui.E("core-glow"); Gfx.Bg(glow, Gfx.Glow(256, 1.6f)); stage.Add(glow);
            var core = Ui.Avatar(230); core.AddToClassList("core");
            core.AddToClassList("clickable"); core.RegisterCallback<ClickEvent>(ev => Voice.Toggle());
            core.schedule.Execute(() =>
            {
                float lv = Mathf.Max(Voice.Level, Voice.OutLevel);
                float s = 1 + lv * .08f + Mathf.Sin(Time.time * 1.6f) * .012f;
                core.style.scale = new Scale(new Vector3(s, s, 1));
                glow.style.opacity = .55f + lv * .45f + Mathf.Sin(Time.time * 1.2f) * .08f;
            }).Every(33);
            stage.Add(core);

            // the 12 pillar orbs around the core
            var pillars = LifeState.Pillars.OfType<JObject>().ToList();
            int n = pillars.Count;
            for (int i = 0; i < n; i++)
            {
                var p = pillars[i];
                float ang = (-90 + (i + .5f) * 360f / n) * Mathf.Deg2Rad;   // half-step offset: nothing sits behind the core label
                float x = 50 + 39 * Mathf.Cos(ang), y = 42 + 33 * Mathf.Sin(ang);   // flatter ring keeps the bottom clear for the core label
                int pct = (int?)p["pct"] ?? 0, lv = (int?)p["level"] ?? 1;
                var title = (string)p["title"] ?? "";
                // game emblem node (sprite sheet): coloured hex emblem, name, Lv and % plate, progress bar
                var orb = Ui.Col("orb2",
                    Art.Img(Art.Emblem((string)p["id"] ?? (string)p["folder"]), "orb2-em"),
                    Ui.Col("orb2-plate", Ui.L(LifeState.Short(p), "orb2-name"), Ui.Row("orb2-row", Ui.L($"Lv.{lv}", "orb2-lv"), Ui.L($"{pct}%", "orb2-pct")), Ui.Bar(pct)));
                orb.style.left = Length.Percent(x); orb.style.top = Length.Percent(y);
                var folder = (string)p["folder"];
                var pp = p;
                orb.AddToClassList("clickable"); orb.RegisterCallback<ClickEvent>(ev => Moments.PillarPopup(pp));
                // breathing: slow drift plus a soft scale pulse, each pillar on its own rhythm
                float ph = i * .7f, br = 1.1f + (i % 4) * .12f;
                orb.schedule.Execute(() =>
                {
                    orb.style.translate = new Translate(Length.Percent(-50), Length.Percent(-50 + Mathf.Sin(Time.time * .8f + ph) * 3));
                    float k = 1 + Mathf.Sin(Time.time * br + ph) * .035f; orb.style.scale = new Scale(new Vector3(k, k, 1));
                }).Every(33);
                stage.Add(orb);
            }
            var lbl = Ui.Card("core-label", Ui.L("✦ Monosapiens", "core-name"), Ui.L("Your AI Chief of Staff", "s"),
                Ui.Row("", Ui.L($"Lv.{LifeState.Level}", "b"), Ui.Bar((float)((int?)L["overall"]?["into"] ?? 0) * 100 / Math.Max(1, (int?)L["overall"]?["need"] ?? 1), 140), Ui.L($"{(int?)L["overall"]?["into"] ?? 0} / {(int?)L["overall"]?["need"] ?? 0} XP", "s")));
            stage.Add(lbl);
            var hint = Ui.L("Press Space or tap the core to talk", "core-hint");
            center.Add(hint);
        }

        void BuildRight(JObject L)
        {
            right.Clear();
            var cal = Ui.Card("keep", Ui.Head("calendar", "Today's Calendar", Ui.Btn("View All →", () => Router.Go("calendar"), "link")));
            var evs = L["calendar"]?["events"] as JArray ?? new JArray();
            foreach (JObject e in evs.Take(5))
                Ui.Put(cal, Ui.Row("mrow" + ((bool?)e["now"] == true ? " now" : ""), Ui.L((string)e["start"], "time"), Ui.L((string)e["title"], "grow"), (bool?)e["done"] == true ? Ui.Ic("check", 14, "ok") : null));
            if (evs.Count == 0) Ui.Put(cal, Ui.Note((string)L["calendar"]?["synced"] == null ? "Connect Google to see your day here." : "Nothing scheduled today."));
            right.Add(cal);

            var tasks = Ui.Card("keep", Ui.Head("checksq", "My Tasks", Ui.Btn("View All →", () => Router.Go("tasks"), "link")));
            var open = (L["tasks"] as JArray ?? new JArray()).OfType<JObject>().OrderBy(t => (bool?)t["done"] == true).ThenByDescending(t => (bool?)t["star"] == true).Take(5);
            foreach (var t in open)
            {
                bool done = (bool?)t["done"] == true;
                Ui.Put(tasks, Ui.Row("mrow", Ui.E("check" + (done ? " on" : "")), Ui.L((string)t["text"], "grow" + (done ? " done" : "")), (bool?)t["star"] == true ? Ui.Ic("star", 14, "gold") : null, !string.IsNullOrEmpty((string)t["tag"]) ? Ui.Tag((string)t["tag"]) : null));
            }
            right.Add(tasks);

            var noticed = Ui.Card("fill", Ui.Head("bulb", "AI Noticed", Ui.Btn("Command Centre →", () => Router.Go("command"), "link")));
            var items = L["noticed"]?["items"] as JArray ?? new JArray();
            var nList = Ui.Scroll(); Ui.Put(noticed, nList);
            foreach (JObject it in items.Take(6))
            {
                var kind = (string)it["kind"] ?? "Note";
                nList.Add(Ui.Row("mrow", Ui.Tag(kind, kind == "Missing" ? "bad" : kind == "Opportunity" ? "ok" : "gold"), Ui.L((string)it["text"], "grow")));
            }
            if (items.Count == 0) Ui.Put(noticed, Ui.Note("Nothing needs you right now."));
            right.Add(noticed);
        }
    }
}
