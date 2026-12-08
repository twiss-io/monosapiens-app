// Building blocks for every page: the v0 game kit (gold-corner panels, gem pills/buttons, glowing XP bars, tags,
// uncharted empty states, fields) made from UI Toolkit elements, plus generated gradient/glow textures because
// USS has no gradients or shadows.
using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public static class Gfx
    {
        static readonly Dictionary<string, Texture2D> cache = new();

        public static Color Hex(string h, float a = 1)
        {
            ColorUtility.TryParseHtmlString(h.StartsWith("#") ? h : "#" + h, out var c);
            c.a = a; return c;
        }

        /// <summary>Gradient texture: vertical (top→bottom) or horizontal (left→right), with optional mid stop.</summary>
        public static Texture2D Grad(Color a, Color b, bool vertical = true, Color? mid = null, float midAt = 0.5f)
        {
            var key = $"g{a}{b}{vertical}{mid}{midAt}";
            if (cache.TryGetValue(key, out var t) && t) return t;
            const int n = 64;
            t = vertical ? new Texture2D(1, n, TextureFormat.RGBA32, false) : new Texture2D(n, 1, TextureFormat.RGBA32, false);
            t.wrapMode = TextureWrapMode.Clamp; t.filterMode = FilterMode.Bilinear;
            for (int i = 0; i < n; i++)
            {
                float f = i / (n - 1f);
                Color c = mid.HasValue
                    ? (f < midAt ? Color.Lerp(a, mid.Value, f / midAt) : Color.Lerp(mid.Value, b, (f - midAt) / (1 - midAt)))
                    : Color.Lerp(a, b, f);
                if (vertical) t.SetPixel(0, n - 1 - i, c); else t.SetPixel(i, 0, c);
            }
            t.Apply();
            return cache[key] = t;
        }

        /// <summary>A soft white radial glow, tint it with -unity-background-image-tint-color.</summary>
        public static Texture2D Glow(int size = 128, float power = 2f)
        {
            var key = $"glow{size}{power}";
            if (cache.TryGetValue(key, out var t) && t) return t;
            t = new Texture2D(size, size, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            float h = size / 2f;
            for (int y = 0; y < size; y++)
                for (int x = 0; x < size; x++)
                {
                    float d = Mathf.Clamp01(Vector2.Distance(new Vector2(x + .5f, y + .5f), new Vector2(h, h)) / h);
                    float a = Mathf.Pow(1 - d, power);
                    t.SetPixel(x, y, new Color(1, 1, 1, a));
                }
            t.Apply();
            return cache[key] = t;
        }

        public static void Bg(VisualElement e, Texture2D tex)
        {
            e.style.backgroundImage = new StyleBackground(tex);
            e.style.backgroundSize = new StyleBackgroundSize(new BackgroundSize(Length.Percent(100), Length.Percent(100)));
        }

        public static readonly Color Gold = Hex("#ffd18a");
        public static readonly Color GoldHi = Hex("#fff0c8");
        public static readonly Color GoldLo = Hex("#d9862f");
        public static readonly Color Txt = Hex("#f5ebe1");
        public static readonly Color Dim = Hex("#b3a5ad");
        public static readonly Color Ok = Hex("#4cc77f");
        public static readonly Color Bad = Hex("#ef4d55");
        public static readonly Color Lav = Hex("#c9b3ff");

        public static Texture2D Panel => Grad(Hex("#33224a", .74f), Hex("#1b1228", .86f), true, Hex("#24183a", .80f), .5f);   // glassy plum, as in the v1 mockups
        public static Texture2D GoldBtn => Grad(Hex("#ffe6ad"), Hex("#d98a35"), true, Hex("#f2b35e"), .55f);
        /// <summary>Gold-glass sheet: the active sidebar item is translucent bronze-gold (not a solid gold block).</summary>
        public static Texture2D NavOn => Grad(Hex("#8c6a3c", .62f), Hex("#4a3420", .58f), false);
        public static Texture2D Clear => Grad(Color.clear, Color.clear);
        public static Texture2D GemChip => Grad(new Color(1f, .9f, .75f, .10f), new Color(1f, .9f, .75f, .02f));
        public static Texture2D XpFill => Grad(Hex("#c9772c"), Hex("#fff0c8"), false, Hex("#ffc768"), .55f);
        public static Texture2D Track => Grad(new Color(0, 0, 0, .45f), new Color(1, 1, 1, .06f));
        public static Texture2D TopLine => Grad(new Color(1, .89f, .66f, 0), new Color(1, .89f, .66f, 0), false, new Color(1, .89f, .66f, .85f));
    }

    public static class Ui
    {
        // ---- plain elements -------------------------------------------------------------------------------
        public static VisualElement E(string cls = null, params VisualElement[] kids)
        {
            var e = new VisualElement();
            Cls(e, cls);
            if (kids != null) foreach (var k in kids) if (k != null) e.Add(k);
            return e;
        }

        public static Label L(string text, string cls = null)
        {
            var l = new Label(text ?? "") { enableRichText = false };
            Cls(l, cls);
            return l;
        }

        public static T Cls<T>(T e, string cls) where T : VisualElement
        {
            if (!string.IsNullOrEmpty(cls)) foreach (var c in cls.Split(' ')) if (c != "") e.AddToClassList(c);
            return e;
        }

        public static VisualElement Row(string cls = null, params VisualElement[] kids) => E("row " + (cls ?? ""), kids);
        public static VisualElement Col(string cls = null, params VisualElement[] kids) => E("col " + (cls ?? ""), kids);
        public static VisualElement Grow() => E("grow");

        public static ScrollView Scroll(string cls = null)
        {
            var s = new ScrollView(ScrollViewMode.Vertical) { horizontalScrollerVisibility = ScrollerVisibility.Hidden };
            Cls(s, "scroll " + (cls ?? ""));
            return s;
        }

        // ---- game kit -------------------------------------------------------------------------------------
        /// <summary>The ornate panel: gradient body, gold rim, four drawn corners, lit top edge.</summary>
        public static VisualElement Card(string cls = null, params VisualElement[] kids)
        {
            var c = E("card " + (cls ?? ""));
            // floating: a soft shadow beneath and a slow, per-panel bob, so panels hover over the scene like game HUD pieces
            // (children paint over their parent, so the panel fill is its own layer above the shadow)
            var shadow = E("card-shadow"); Gfx.Bg(shadow, Gfx.Glow(96, 1.2f)); c.Add(shadow);
            // only top-level panels cast a shadow: a nested card's shadow would darken its parent's contents
            c.RegisterCallback<AttachToPanelEvent>(_ =>
            {
                for (var a = c.parent; a != null; a = a.parent)
                    if (a.ClassListContains("card")) { shadow.style.display = DisplayStyle.None; c.userData = "nofloat"; break; }
            });
            var fill = E("card-bg"); Gfx.Bg(fill, Gfx.Panel); c.Add(fill);
            Float(c);
            var top = E("card-top"); Gfx.Bg(top, Gfx.TopLine); c.Add(top);
            if (kids != null) foreach (var k in kids) if (k != null) c.Add(k);
            for (int i = 0; i < 4; i++) c.Add(new Corner(i));
            return c;
        }

        static int floatSeed;
        /// <summary>Gentle ambient bob (±3px, 5–7s period, phase per element). Keeps any translate the element's USS
        /// already gives it (centred overlays etc.) and only adds the drift on top.</summary>
        public static void Float(VisualElement el, float amp = 3f)
        {
            float ph = (floatSeed++ % 17) * .73f, speed = 0.55f + (floatSeed % 5) * 0.06f;
            float t0 = -1; Translate? mine = null;
            el.schedule.Execute(() =>
            {
                if (el.panel == null || el.userData as string == "nofloat") return;
                if (t0 < 0) { t0 = Time.time; return; }
                if (Time.time - t0 < 0.6f) return;                       // let the page's own layout/animations claim it first
                var cur = el.style.translate;
                bool ownedElsewhere = mine == null
                    ? cur.keyword != StyleKeyword.Undefined || el.resolvedStyle.translate.sqrMagnitude > 0.01f
                    : !cur.value.Equals(mine.Value);
                if (ownedElsewhere) { el.userData = "nofloat"; return; } // someone else moves this element: never fight it
                var t = new Translate(0, Mathf.Sin(Time.time * speed + ph) * amp);
                el.style.translate = t; mine = t;
            }).Every(33);
        }

        /// <summary>Adds kids to a card before its corner ornaments so the corners stay on top.</summary>
        public static void Put(VisualElement card, params VisualElement[] kids)
        {
            int at = card.childCount;
            for (int i = 0; i < card.childCount; i++) if (card[i] is Corner) { at = i; break; }
            if (kids != null) foreach (var k in kids) if (k != null) card.Insert(at++, k);
        }

        public static VisualElement Head(string icon, string title, VisualElement right = null, string sub = null)
        {
            var h = Row("head");
            if (icon != null) h.Add(Ic(icon, 18, "gold"));
            else h.Add(L("◆", "diamond"));
            var t = L(title, "h3");
            h.Add(t);
            if (sub != null) h.Add(L(sub, "head-sub"));
            h.Add(Grow());
            if (right != null) h.Add(right);
            return h;
        }

        public static Icon Ic(string name, float size = 18, string cls = null) => Cls(new Icon(name, size), cls);

        public static Button Btn(string text, Action click, string cls = "btn", string icon = null)
        {
            var b = new Button(click);
            Cls(b, cls);
            if (cls != null && (cls.Contains("gold") || cls.Contains("primary"))) Gfx.Bg(b, Gfx.GoldBtn);
            else if (cls == null || !(cls.StartsWith("nav") || cls.StartsWith("link") || cls.StartsWith("menu-item"))) Gfx.Bg(b, Gfx.GemChip);
            if (icon != null) b.Add(Ic(icon, 16));
            if (!string.IsNullOrEmpty(text)) b.Add(L(text, "btn-label"));
            return b;
        }

        public static Button Primary(string text, Action click, string icon = null) => Btn(text, click, "btn primary", icon);

        public static Button Pill(string text, bool on, Action click, string icon = null)
        {
            var b = Btn(text, click, "pill" + (on ? " on" : ""), icon);
            if (on) Gfx.Bg(b, Gfx.GoldBtn);
            return b;
        }

        public static void SetOn(Button pill, bool on)
        {
            pill.EnableInClassList("on", on);
            Gfx.Bg(pill, on ? Gfx.GoldBtn : Gfx.GemChip);
        }

        public static Label Tag(string text, string cls = null) => L(text, "tag " + (cls ?? ""));

        public static VisualElement Bar(float pct, float width = -1, string cls = null)
        {
            var track = E("bar " + (cls ?? "")); Gfx.Bg(track, Gfx.Track);
            if (width > 0) track.style.width = width;
            var fill = E("bar-fill"); Gfx.Bg(fill, Gfx.XpFill);
            fill.style.width = Length.Percent(Mathf.Clamp(pct, 0, 100));
            var shine = E("bar-shine"); Gfx.Bg(shine, Gfx.Grad(new Color(1, 1, 1, 0), new Color(1, 1, 1, 0), false, new Color(1, 1, 1, .55f)));
            fill.Add(shine);
            track.Add(fill);
            // travelling shine
            float x = -60;
            shine.schedule.Execute(() => { x += 2.4f; if (x > 160) x = -60; shine.style.left = Length.Percent(x); }).Every(16);
            return track;
        }

        public static void SetBar(VisualElement bar, float pct) => bar.Q(className: "bar-fill").style.width = Length.Percent(Mathf.Clamp(pct, 0, 100));

        public static VisualElement Stat(string icon, string value, string label)
        {
            var s = Col("stat");
            if (icon != null) s.Add(Ic(icon, 20, "gold"));
            s.Add(L(value, "stat-value"));
            s.Add(L(label, "stat-label"));
            return s;
        }

        public static VisualElement Empty(string title, string text = null, string icon = "compass", string action = null, Action onAction = null)
        {
            var e = Col("empty");
            e.Add(L("UNCHARTED", "empty-kicker"));
            if (icon != null) e.Add(Ic(icon, 26, "gold"));
            e.Add(L(title, "empty-title"));
            if (text != null) e.Add(L(text, "empty-text"));
            if (action != null) e.Add(Btn(action, onAction, "btn"));
            return e;
        }

        public static Label Note(string text) => L(text, "note");

        public static VisualElement Avatar(float size, string initials = null)
        {
            var a = E("avatar");
            a.style.width = size; a.style.height = size;
            a.style.borderTopLeftRadius = a.style.borderTopRightRadius = a.style.borderBottomLeftRadius = a.style.borderBottomRightRadius = size / 2;
            if (initials == null)
            {
                var tex = Resources.Load<Texture2D>("avatar");
                a.style.backgroundImage = new StyleBackground(tex);
                a.style.backgroundSize = new StyleBackgroundSize(new BackgroundSize(BackgroundSizeType.Cover));
            }
            else
            {
                Gfx.Bg(a, Gfx.GoldBtn);
                var l = L(initials, "initials"); l.style.fontSize = size * .36f; a.Add(l);
            }
            return a;
        }

        public static string Initials(string name)
        {
            if (string.IsNullOrWhiteSpace(name)) return "?";
            var parts = name.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries);
            return (parts[0].Substring(0, 1) + (parts.Length > 1 ? parts[^1].Substring(0, 1) : "")).ToUpperInvariant();
        }

        // ---- form fields ----------------------------------------------------------------------------------
        public static TextField Field(string value = "", string placeholder = null, bool multiline = false, string cls = null)
        {
            var f = new TextField { value = value ?? "", multiline = multiline };
            Cls(f, "field " + (multiline ? "multi " : "") + (cls ?? ""));
            if (placeholder != null) { f.textEdition.placeholder = placeholder; f.textEdition.hidePlaceholderOnFocus = true; }
            if (multiline) f.verticalScrollerVisibility = ScrollerVisibility.Auto;
            return f;
        }

        public static VisualElement Labeled(string label, VisualElement field, string help = null)
        {
            var c = Col("labeled");
            c.Add(L(label, "field-label"));
            c.Add(field);
            if (help != null) c.Add(L(help, "field-help"));
            return c;
        }

        // ---- time -----------------------------------------------------------------------------------------
        public static string When(string iso)
        {
            if (string.IsNullOrEmpty(iso)) return "";
            if (!DateTime.TryParse(iso, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AssumeLocal, out var t)) return iso;
            var today = DateTime.Today; var d = t.Date;
            int days = (int)(today - d).TotalDays;
            if (days == 0) return iso.Length > 10 ? t.ToString("HH:mm") : "Today";
            if (days == 1) return "Yesterday";
            if (days == -1) return "Tomorrow";
            if (days > 1 && days < 7) return t.ToString("ddd");
            return t.ToString(t.Year == today.Year ? "d MMM" : "d MMM yyyy");
        }
    }
}
