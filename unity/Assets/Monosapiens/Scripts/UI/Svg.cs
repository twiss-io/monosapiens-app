// Draws the v0 SVG icon set (and any small SVG shape list) with UI Toolkit's Painter2D, so v1 keeps the same icons.
// Supports <path> (M L H V C S Q T A Z, absolute and relative), <circle>, <ellipse>, <rect rx>.
using System;
using System.Collections.Generic;
using System.Globalization;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public static class Svg
    {
        static Dictionary<string, JArray> icons;

        public static JArray Shapes(string name)
        {
            if (icons == null)
            {
                icons = new Dictionary<string, JArray>();
                var ta = Resources.Load<TextAsset>("icons");
                if (ta != null)
                    foreach (var kv in JObject.Parse(ta.text)) icons[kv.Key] = (JArray)kv.Value;
            }
            return name != null && icons.TryGetValue(name, out var s) ? s : null;
        }

        /// <summary>Draws shapes in a (vb × vb) viewBox scaled into rect. Stroke uses the painter's current settings.</summary>
        public static void Draw(Painter2D p, JArray shapes, Rect rect, float vb, bool fill)
        {
            if (shapes == null) return;
            float s = Mathf.Min(rect.width, rect.height) / vb;
            var o = new Vector2(rect.x + (rect.width - vb * s) / 2, rect.y + (rect.height - vb * s) / 2);
            Vector2 T(float x, float y) => o + new Vector2(x * s, y * s);
            foreach (JObject sh in shapes)
            {
                var kind = (string)sh["_"];
                p.BeginPath();
                if (kind == "circle" || kind == "ellipse")
                {
                    float cx = F(sh["cx"]), cy = F(sh["cy"]);
                    float rx = kind == "circle" ? F(sh["r"]) : F(sh["rx"]), ry = kind == "circle" ? rx : F(sh["ry"]);
                    Ellipse(p, T(cx, cy), rx * s, ry * s);
                }
                else if (kind == "rect")
                {
                    float x = F(sh["x"]), y = F(sh["y"]), w = F(sh["width"]), h = F(sh["height"]), r = Mathf.Min(F(sh["rx"]), w / 2, h / 2);
                    RoundRect(p, new Rect(T(x, y), new Vector2(w * s, h * s)), r * s);
                }
                else if (kind == "path") Path(p, (string)sh["d"], T, s);
                if (fill) p.Fill(); else p.Stroke();
            }
        }

        static float F(JToken t) => t == null ? 0 : float.Parse((string)t, CultureInfo.InvariantCulture);

        public static void Ellipse(Painter2D p, Vector2 c, float rx, float ry)
        {
            const float k = 0.5522848f;
            p.MoveTo(c + new Vector2(rx, 0));
            p.BezierCurveTo(c + new Vector2(rx, ry * k), c + new Vector2(rx * k, ry), c + new Vector2(0, ry));
            p.BezierCurveTo(c + new Vector2(-rx * k, ry), c + new Vector2(-rx, ry * k), c + new Vector2(-rx, 0));
            p.BezierCurveTo(c + new Vector2(-rx, -ry * k), c + new Vector2(-rx * k, -ry), c + new Vector2(0, -ry));
            p.BezierCurveTo(c + new Vector2(rx * k, -ry), c + new Vector2(rx, -ry * k), c + new Vector2(rx, 0));
            p.ClosePath();
        }

        public static void RoundRect(Painter2D p, Rect r, float rad)
        {
            if (rad <= 0)
            {
                p.MoveTo(r.min); p.LineTo(new Vector2(r.xMax, r.yMin)); p.LineTo(r.max); p.LineTo(new Vector2(r.xMin, r.yMax)); p.ClosePath();
                return;
            }
            p.MoveTo(new Vector2(r.xMin + rad, r.yMin));
            p.LineTo(new Vector2(r.xMax - rad, r.yMin)); p.ArcTo(new Vector2(r.xMax, r.yMin), new Vector2(r.xMax, r.yMin + rad), rad);
            p.LineTo(new Vector2(r.xMax, r.yMax - rad)); p.ArcTo(new Vector2(r.xMax, r.yMax), new Vector2(r.xMax - rad, r.yMax), rad);
            p.LineTo(new Vector2(r.xMin + rad, r.yMax)); p.ArcTo(new Vector2(r.xMin, r.yMax), new Vector2(r.xMin, r.yMax - rad), rad);
            p.LineTo(new Vector2(r.xMin, r.yMin + rad)); p.ArcTo(new Vector2(r.xMin, r.yMin), new Vector2(r.xMin + rad, r.yMin), rad);
            p.ClosePath();
        }

        // ---- path data ---------------------------------------------------------------------------------
        static void Path(Painter2D p, string d, Func<float, float, Vector2> T, float scale)
        {
            int i = 0;
            char cmd = 'M';
            Vector2 cur = Vector2.zero, start = Vector2.zero, lastCtl = Vector2.zero;
            char prev = ' ';
            while (true)
            {
                SkipSep(d, ref i);
                if (i >= d.Length) break;
                if (char.IsLetter(d[i])) cmd = d[i++];
                bool rel = char.IsLower(cmd);
                char C = char.ToUpperInvariant(cmd);
                Vector2 Pt(float x, float y) => rel ? cur + new Vector2(x, y) : new Vector2(x, y);
                switch (C)
                {
                    case 'M':
                        cur = Pt(Num(d, ref i), Num(d, ref i)); start = cur; p.MoveTo(T(cur.x, cur.y));
                        cmd = rel ? 'l' : 'L'; break;
                    case 'L':
                        cur = Pt(Num(d, ref i), Num(d, ref i)); p.LineTo(T(cur.x, cur.y)); break;
                    case 'H':
                        { float x = Num(d, ref i); cur = new Vector2(rel ? cur.x + x : x, cur.y); p.LineTo(T(cur.x, cur.y)); }
                        break;
                    case 'V':
                        { float y = Num(d, ref i); cur = new Vector2(cur.x, rel ? cur.y + y : y); p.LineTo(T(cur.x, cur.y)); }
                        break;
                    case 'C':
                        {
                            var c1 = Pt(Num(d, ref i), Num(d, ref i)); var c2 = Pt(Num(d, ref i), Num(d, ref i)); var e = Pt(Num(d, ref i), Num(d, ref i));
                            p.BezierCurveTo(T(c1.x, c1.y), T(c2.x, c2.y), T(e.x, e.y)); lastCtl = c2; cur = e;
                        }
                        break;
                    case 'S':
                        {
                            var c1 = (prev == 'C' || prev == 'S') ? cur * 2 - lastCtl : cur;
                            var c2 = Pt(Num(d, ref i), Num(d, ref i)); var e = Pt(Num(d, ref i), Num(d, ref i));
                            p.BezierCurveTo(T(c1.x, c1.y), T(c2.x, c2.y), T(e.x, e.y)); lastCtl = c2; cur = e;
                        }
                        break;
                    case 'Q':
                        {
                            var c1 = Pt(Num(d, ref i), Num(d, ref i)); var e = Pt(Num(d, ref i), Num(d, ref i));
                            p.QuadraticCurveTo(T(c1.x, c1.y), T(e.x, e.y)); lastCtl = c1; cur = e;
                        }
                        break;
                    case 'T':
                        {
                            var c1 = (prev == 'Q' || prev == 'T') ? cur * 2 - lastCtl : cur;
                            var e = Pt(Num(d, ref i), Num(d, ref i));
                            p.QuadraticCurveTo(T(c1.x, c1.y), T(e.x, e.y)); lastCtl = c1; cur = e;
                        }
                        break;
                    case 'A':
                        {
                            float rx = Num(d, ref i), ry = Num(d, ref i), rot = Num(d, ref i);
                            bool large = Flag(d, ref i), sweep = Flag(d, ref i);
                            var e = Pt(Num(d, ref i), Num(d, ref i));
                            ArcTo(p, T, cur, e, rx, ry, rot, large, sweep); cur = e;
                        }
                        break;
                    case 'Z':
                        p.ClosePath(); cur = start; break;
                    default: i++; break;
                }
                prev = C;
            }
        }

        static void SkipSep(string d, ref int i) { while (i < d.Length && (d[i] == ' ' || d[i] == ',' || d[i] == '\n' || d[i] == '\t')) i++; }

        static float Num(string d, ref int i)
        {
            SkipSep(d, ref i);
            int st = i;
            if (i < d.Length && (d[i] == '-' || d[i] == '+')) i++;
            bool dot = false;
            while (i < d.Length && (char.IsDigit(d[i]) || (d[i] == '.' && !dot)))
            {
                if (d[i] == '.') dot = true;
                i++;
            }
            if (i < d.Length && (d[i] == 'e' || d[i] == 'E')) { i++; if (d[i] == '-' || d[i] == '+') i++; while (i < d.Length && char.IsDigit(d[i])) i++; }
            return st == i ? 0 : float.Parse(d.Substring(st, i - st), CultureInfo.InvariantCulture);
        }

        static bool Flag(string d, ref int i) { SkipSep(d, ref i); bool f = i < d.Length && d[i] == '1'; i++; return f; }

        // SVG elliptical arc → cubic béziers (endpoint to center parameterisation).
        static void ArcTo(Painter2D p, Func<float, float, Vector2> T, Vector2 a, Vector2 b, float rx, float ry, float rotDeg, bool large, bool sweep)
        {
            if (rx == 0 || ry == 0 || a == b) { p.LineTo(T(b.x, b.y)); return; }
            rx = Mathf.Abs(rx); ry = Mathf.Abs(ry);
            float phi = rotDeg * Mathf.Deg2Rad, cos = Mathf.Cos(phi), sin = Mathf.Sin(phi);
            float dx = (a.x - b.x) / 2, dy = (a.y - b.y) / 2;
            float x1 = cos * dx + sin * dy, y1 = -sin * dx + cos * dy;
            float lam = x1 * x1 / (rx * rx) + y1 * y1 / (ry * ry);
            if (lam > 1) { float sq = Mathf.Sqrt(lam); rx *= sq; ry *= sq; }
            float num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1, den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
            float co = Mathf.Sqrt(Mathf.Max(0, num / den)) * (large == sweep ? -1 : 1);
            float cxp = co * rx * y1 / ry, cyp = -co * ry * x1 / rx;
            float cx = cos * cxp - sin * cyp + (a.x + b.x) / 2, cy = sin * cxp + cos * cyp + (a.y + b.y) / 2;
            float Ang(float ux, float uy, float vx, float vy) { float an = Mathf.Atan2(ux * vy - uy * vx, ux * vx + uy * vy); return an; }
            float t1 = Ang(1, 0, (x1 - cxp) / rx, (y1 - cyp) / ry);
            float dt = Ang((x1 - cxp) / rx, (y1 - cyp) / ry, (-x1 - cxp) / rx, (-y1 - cyp) / ry);
            if (!sweep && dt > 0) dt -= 2 * Mathf.PI; else if (sweep && dt < 0) dt += 2 * Mathf.PI;
            int segs = Mathf.CeilToInt(Mathf.Abs(dt) / (Mathf.PI / 2));
            float step = dt / segs, k = 4f / 3f * Mathf.Tan(step / 4);
            Vector2 E(float t) => new Vector2(cx + rx * Mathf.Cos(t) * cos - ry * Mathf.Sin(t) * sin, cy + rx * Mathf.Cos(t) * sin + ry * Mathf.Sin(t) * cos);
            Vector2 D(float t) => new Vector2(-rx * Mathf.Sin(t) * cos - ry * Mathf.Cos(t) * sin, -rx * Mathf.Sin(t) * sin + ry * Mathf.Cos(t) * cos);
            float t0 = t1;
            for (int s = 0; s < segs; s++)
            {
                float ta = t0 + s * step, tb = ta + step;
                var p0 = E(ta); var p3 = E(tb); var c1 = p0 + D(ta) * k; var c2 = p3 - D(tb) * k;
                p.BezierCurveTo(T(c1.x, c1.y), T(c2.x, c2.y), T(p3.x, p3.y));
            }
        }
    }

    /// <summary>A v0 icon (stroke follows the element's resolved text colour).</summary>
    public class Icon : VisualElement
    {
        JArray shapes;
        public float strokeWidth = 1.7f;
        public bool fill;
        public Color? tint;

        /// <summary>Icons drawn at this size or larger use the painted 3D art when there is one (the game look);
        /// smaller ones stay crisp line icons (inline in lists, buttons and headings, as in the mockups).</summary>
        public const float PaintedFrom = 22f;
        public bool painted;

        public Icon(string name, float size = 18)
        {
            AddToClassList("ic");
            style.width = size; style.height = size; style.flexShrink = 0;
            var tex = size >= PaintedFrom ? Art.Painted(name) : null;
            if (tex != null)
            {
                painted = true; AddToClassList("ic-painted");
                float s2 = size * 1.35f; style.width = s2; style.height = s2;
                style.backgroundImage = new StyleBackground(tex);
                style.backgroundSize = new StyleBackgroundSize(new BackgroundSize(BackgroundSizeType.Contain));
            }
            else shapes = Svg.Shapes(name);
            pickingMode = PickingMode.Ignore;
            generateVisualContent += Draw;
            RegisterCallback<CustomStyleResolvedEvent>(_ => MarkDirtyRepaint());
        }

        public void Set(string name) { if (painted) { var t = Art.Painted(name); if (t != null) { style.backgroundImage = new StyleBackground(t); return; } } shapes = Svg.Shapes(name); MarkDirtyRepaint(); }

        void Draw(MeshGenerationContext mgc)
        {
            var r = contentRect;
            if (shapes == null || r.width <= 0) return;
            var p = mgc.painter2D;
            var c = tint ?? resolvedStyle.color;
            p.strokeColor = c; p.fillColor = c;
            p.lineWidth = strokeWidth * Mathf.Min(r.width, r.height) / 24f;
            p.lineCap = LineCap.Round; p.lineJoin = LineJoin.Round;
            Svg.Draw(p, shapes, r, 24, fill);
        }
    }

    /// <summary>The ornate gold corner from the v0 game kit (drawn, mirrored per corner).</summary>
    public class Corner : VisualElement
    {
        readonly int which; // 0 TL, 1 TR, 2 BL, 3 BR
        public Corner(int which)
        {
            this.which = which;
            AddToClassList("corner"); AddToClassList("corner" + which);
            pickingMode = PickingMode.Ignore;
            generateVisualContent += Draw;
        }

        void Draw(MeshGenerationContext mgc)
        {
            var r = contentRect; float s = r.width / 26f;
            Vector2 T(float x, float y)
            {
                if (which == 1 || which == 3) x = 26 - x;
                if (which == 2 || which == 3) y = 26 - y;
                return r.min + new Vector2(x * s, y * s);
            }
            var p = mgc.painter2D;
            var gold = new Color(1f, 0.82f, 0.54f);
            p.lineCap = LineCap.Round; p.lineJoin = LineJoin.Round;
            p.strokeColor = gold; p.lineWidth = 1.6f * s;
            p.BeginPath(); p.MoveTo(T(1.5f, 24)); p.LineTo(T(1.5f, 9)); p.QuadraticCurveTo(T(1.5f, 1.5f), T(9, 1.5f)); p.LineTo(T(24, 1.5f)); p.Stroke();
            p.strokeColor = new Color(gold.r, gold.g, gold.b, 0.45f); p.lineWidth = 1f * s;
            p.BeginPath(); p.MoveTo(T(5, 18)); p.LineTo(T(5, 10)); p.QuadraticCurveTo(T(5, 5), T(10, 5)); p.LineTo(T(18, 5)); p.Stroke();
            p.fillColor = new Color(1f, 0.89f, 0.66f);
            p.BeginPath(); p.MoveTo(T(6.5f, 6.5f)); p.LineTo(T(8.7f, 4.3f)); p.LineTo(T(10.9f, 6.5f)); p.LineTo(T(8.7f, 8.7f)); p.ClosePath(); p.Fill();
        }
    }

    /// <summary>A circular progress ring (Today ring, coverage ring, health ring).</summary>
    public class Ring : VisualElement
    {
        float pct; Color color;
        public Ring(float size, float pct, Color? color = null)
        {
            this.pct = pct; this.color = color ?? new Color(1f, 0.78f, 0.42f);
            style.width = size; style.height = size;
            generateVisualContent += Draw;
        }
        public void Set(float p, Color? c = null) { pct = p; if (c.HasValue) color = c.Value; MarkDirtyRepaint(); }
        void Draw(MeshGenerationContext mgc)
        {
            var r = contentRect; var p = mgc.painter2D;
            float th = r.width * 0.09f, rad = r.width / 2 - th / 2; var c = r.center;
            p.lineWidth = th; p.lineCap = LineCap.Round;
            p.strokeColor = new Color(1, 1, 1, 0.08f);
            p.BeginPath(); p.Arc(c, rad, Angle.Degrees(0), Angle.Degrees(360)); p.Stroke();
            if (pct <= 0) return;
            p.strokeColor = color;
            p.BeginPath(); p.Arc(c, rad, Angle.Degrees(-90), Angle.Degrees(-90 + 360 * Mathf.Clamp01(pct / 100f))); p.Stroke();
        }
    }
}
