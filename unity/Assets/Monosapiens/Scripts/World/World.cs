// The 3D world behind the UI: every page is a realm with its own nebula colours, drifting gold dust, bokeh and
// slowly turning crystals, rendered by URP with bloom. Ambient motion only (no parallax). Bursts on chat sends and
// level-ups.
using System.Collections.Generic;
using UnityEngine;

namespace Monosapiens
{
    public class World : MonoBehaviour
    {
        static World I;
        Material add;
        Texture2D glow;
        readonly List<Renderer> nebula = new();
        readonly List<(Transform t, float ph, float sp, Vector3 basePos)> bokeh = new();
        readonly List<(Transform t, float ph, float rs, float by, List<Renderer> rs2)> crystals = new();
        ParticleSystem dust;
        Color[] target, cur;
        readonly List<(Transform t, float t0, float strength)> bursts = new();

        // nebula ×5, crystal colour
        static readonly Dictionary<string, string[]> REALMS = new()
        {
            ["home"] = new[] { "#6b4a8f", "#ff9a4a", "#9c63d6", "#ff8a4a", "#5a3b7a", "#ffc36b" },
            ["lifeos"] = new[] { "#7a4fb0", "#ffb347", "#b07cff", "#ffd27a", "#5a3b7a", "#ffd27a" },
            ["checkin"] = new[] { "#7a4f60", "#ffc36b", "#b07c9f", "#ffe0a8", "#5a3b5a", "#ffd88a" },
            ["chronicle"] = new[] { "#8a4a6a", "#ff8a3d", "#b05a8a", "#ffb066", "#4a2a5a", "#ffa860" },
            ["business"] = new[] { "#5a3b7a", "#ffb347", "#3a6a8a", "#ffc36b", "#4a3070", "#ffc36b" },
            ["projects"] = new[] { "#7a3a3a", "#ff7a33", "#9c4a2a", "#ffa04a", "#4a2a3a", "#ff8a3d" },
            ["calendar"] = new[] { "#2f3f8f", "#6a8cff", "#5a4ab0", "#ffc36b", "#2a2a6a", "#8fb0ff" },
            ["tasks"] = new[] { "#6a2f4a", "#ff6a5a", "#9c3f6a", "#ffb347", "#4a2a4a", "#ff8a6a" },
            ["people"] = new[] { "#7a3a5a", "#ff7eb3", "#b05a8a", "#ffb38a", "#5a2a4a", "#ff9ec7" },
            ["knowledge"] = new[] { "#2a4a6a", "#43c6ac", "#4a3a8a", "#7bdff2", "#2a2a5a", "#7bdff2" },
            ["automations"] = new[] { "#2a5a6a", "#5ad1ff", "#3a4a8a", "#ffc36b", "#22304a", "#7fd8ff" },
            ["command"] = new[] { "#3a3a6a", "#5ad1ff", "#6a3a8a", "#ffc36b", "#2a2050", "#9fc8ff" },
            ["plugins"] = new[] { "#2a5a4a", "#4ade80", "#3a4a7a", "#ffc36b", "#22403a", "#7ff0b0" },
            ["guild"] = new[] { "#5a2a7a", "#d07cff", "#7a3ab0", "#ffb347", "#3a2060", "#e0a0ff" },
            ["chat"] = new[] { "#5a3b7a", "#ffa860", "#7a5ab0", "#ffd090", "#3a2a5a", "#ffc36b" },
            ["settings"] = new[] { "#3a4a5a", "#8fa8c8", "#4a3a6a", "#ffc36b", "#2a3040", "#b8c8e0" },
        };

        public static void SetRealm(string name)
        {
            if (I == null) return;
            if (!REALMS.TryGetValue(name ?? "home", out var pal)) pal = REALMS["home"];
            for (int i = 0; i < 6; i++) I.target[i] = Gfx.Hex(pal[i]);
        }

        public static void Pulse(float strength = 1, string color = "#ffd27a") { if (I != null) I.Burst(Gfx.Hex(color), strength); }

        void Awake() { I = this; }

        void Start()
        {
            add = Resources.Load<Material>("Materials/Additive");
            glow = Gfx.Glow(128, 2.2f);
            var cam = Camera.main;
            if (cam != null)
            {
                cam.transform.position = new Vector3(0, 0, 32); cam.transform.LookAt(new Vector3(0, 0, -20));
                cam.backgroundColor = Gfx.Hex("#150e1c"); cam.clearFlags = CameraClearFlags.SolidColor; cam.fieldOfView = 58;
            }
            RenderSettings.fog = true; RenderSettings.fogMode = FogMode.ExponentialSquared; RenderSettings.fogDensity = 0.009f; RenderSettings.fogColor = Gfx.Hex("#1c1322");

            target = new Color[6]; cur = new Color[6];
            SetRealm("home"); for (int i = 0; i < 6; i++) cur[i] = target[i];

            // nebula clouds far back
            var np = new[] { new Vector3(-40, 12, -140), new Vector3(6, 0, -140), new Vector3(34, 18, -140), new Vector3(-24, -24, -140), new Vector3(40, -20, -140) };
            float[] no = { .22f, .14f, .14f, .10f, .16f };   // a soft haze, like the mockups' dark plum sky
            for (int i = 0; i < 5; i++) nebula.Add(Quad("nebula" + i, np[i], 150, cur[i], no[i]).GetComponent<Renderer>());

            // bokeh lights
            string[] bc = { "#ffb347", "#ff8f5a", "#ffe0a8", "#b38cff", "#ff7aa0" };
            for (int i = 0; i < 28; i++)
            {
                var pos = new Vector3(Random.Range(-80f, 80f), Random.Range(-40f, 40f), -25 - Random.Range(0f, 100f));
                var q = Quad("bokeh", pos, Random.Range(2f, 9f), Gfx.Hex(bc[i % 5]), Random.Range(.05f, .16f));
                bokeh.Add((q.transform, Random.Range(0f, 6.28f), Random.Range(.06f, .26f), pos));
            }

            // floating crystals
            var cp = new[] { new Vector4(-58, 16, -70, 5), new Vector4(60, -12, -80, 6), new Vector4(-46, -24, -95, 4), new Vector4(52, 24, -110, 7), new Vector4(-8, 30, -120, 5), new Vector4(20, -30, -100, 4) };
            // (mockups have no floating crystals: the scene is a quiet night sky)

            Dust();
        }

        GameObject Quad(string name, Vector3 pos, float size, Color c, float alpha)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
            go.name = name; Destroy(go.GetComponent<Collider>());
            go.transform.SetParent(transform); go.transform.position = pos; go.transform.localScale = Vector3.one * size;
            go.transform.rotation = Quaternion.LookRotation(go.transform.position - new Vector3(0, 0, 32));
            var r = go.GetComponent<Renderer>();
            r.material = new Material(add); r.material.mainTexture = glow;
            c.a = alpha; r.material.SetColor("_BaseColor", c);
            return go;
        }

        (Transform, float, float, float, List<Renderer>) Crystal(int i, Vector4 p)
        {
            var root = new GameObject("crystal" + i).transform;
            root.SetParent(transform); root.position = new Vector3(p.x, p.y, p.z); root.localScale = Vector3.one * p.w;
            var mesh = i % 3 == 0 ? Octa() : i % 3 == 1 ? Ico() : Tetra();
            var rs = new List<Renderer>();
            var face = new GameObject("faces", typeof(MeshFilter), typeof(MeshRenderer));
            face.transform.SetParent(root, false); face.GetComponent<MeshFilter>().sharedMesh = mesh;
            var fm = new Material(add); fm.SetColor("_BaseColor", new Color(1, .76f, .42f, .10f)); face.GetComponent<MeshRenderer>().material = fm; rs.Add(face.GetComponent<MeshRenderer>());
            var edge = new GameObject("edges", typeof(MeshFilter), typeof(MeshRenderer));
            edge.transform.SetParent(root, false); edge.GetComponent<MeshFilter>().sharedMesh = Edges(mesh);
            var em = new Material(add); em.SetColor("_BaseColor", new Color(1, .76f, .42f, .6f)); edge.GetComponent<MeshRenderer>().material = em; rs.Add(edge.GetComponent<MeshRenderer>());
            var halo = Quad("halo", root.position, p.w * 3.2f, new Color(1, .76f, .42f), .22f);
            halo.transform.SetParent(root, true); rs.Add(halo.GetComponent<Renderer>());
            return (root, i * 1.3f, .1f + i * .03f, p.y, rs);
        }

        void Dust()
        {
            var go = new GameObject("dust");
            go.transform.SetParent(transform); go.transform.position = new Vector3(0, -38, -45);
            dust = go.AddComponent<ParticleSystem>();
            var main = dust.main;
            main.loop = true; main.startLifetime = 30; main.startSpeed = new ParticleSystem.MinMaxCurve(.4f, 1.6f);
            main.startSize = new ParticleSystem.MinMaxCurve(.25f, .7f); main.maxParticles = 1600; main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.startColor = new Color(1, .81f, .54f, .75f); main.prewarm = true;
            var em = dust.emission; em.rateOverTime = 55;
            var sh = dust.shape; sh.shapeType = ParticleSystemShapeType.Box; sh.scale = new Vector3(130, 1, 130);
            sh.rotation = new Vector3(-90, 0, 0);
            var noise = dust.noise; noise.enabled = true; noise.strength = .25f; noise.frequency = .08f;
            var r = go.GetComponent<ParticleSystemRenderer>();
            var m = new Material(add); m.mainTexture = glow; m.SetColor("_BaseColor", Color.white); r.material = m;
            dust.Play();
        }

        void Burst(Color c, float strength)
        {
            var go = new GameObject("burst", typeof(MeshFilter), typeof(MeshRenderer));
            go.transform.SetParent(transform); go.transform.position = new Vector3(0, 0, 0);
            go.GetComponent<MeshFilter>().sharedMesh = RingMesh(3.8f, .08f, 160);
            var m = new Material(add); m.SetColor("_BaseColor", c); go.GetComponent<MeshRenderer>().material = m;
            go.transform.rotation = Quaternion.Euler(14, 0, 0);
            bursts.Add((go.transform, Time.time, strength));
        }

        void Update()
        {
            float t = Time.time;
            for (int i = 0; i < 6; i++) cur[i] = Color.Lerp(cur[i], target[i], Time.deltaTime * 1.6f);
            for (int i = 0; i < nebula.Count; i++)
            {
                var c = cur[i]; c.a = nebula[i].material.GetColor("_BaseColor").a; nebula[i].material.SetColor("_BaseColor", c);
            }
            foreach (var b in bokeh)
                b.t.position = b.basePos + new Vector3(Mathf.Sin(t * b.sp + b.ph) * 3, Mathf.Cos(t * b.sp * .8f + b.ph) * 2, 0);
            foreach (var c in crystals)
            {
                c.t.rotation = Quaternion.Euler(t * c.rs * 34, t * c.rs * 57, 0);
                c.t.position = new Vector3(c.t.position.x, c.by + Mathf.Sin(t * .3f + c.ph) * 1.5f, c.t.position.z);
                foreach (var r in c.rs2) { var col = cur[5]; col.a = r.material.GetColor("_BaseColor").a; r.material.SetColor("_BaseColor", col); }
            }
            for (int i = bursts.Count - 1; i >= 0; i--)
            {
                var (tr, t0, s) = bursts[i];
                float k = (t - t0) / 1.4f;
                if (k >= 1) { Destroy(tr.gameObject); bursts.RemoveAt(i); continue; }
                tr.localScale = Vector3.one * (1 + k * 5 * s);
                var m = tr.GetComponent<MeshRenderer>().material; var col = m.GetColor("_BaseColor"); col.a = 1 - k; m.SetColor("_BaseColor", col);
            }
        }

        // ---- meshes ---------------------------------------------------------------------------------------
        static Mesh Octa() => Make(new[] { V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1) },
            new[] { 0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5 });
        static Mesh Tetra() => Make(new[] { V(1, 1, 1), V(-1, -1, 1), V(-1, 1, -1), V(1, -1, -1) }, new[] { 0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 3, 2 });
        static Mesh Ico()
        {
            float t = (1 + Mathf.Sqrt(5)) / 2;
            var v = new[] { V(-1, t, 0), V(1, t, 0), V(-1, -t, 0), V(1, -t, 0), V(0, -1, t), V(0, 1, t), V(0, -1, -t), V(0, 1, -t), V(t, 0, -1), V(t, 0, 1), V(-t, 0, -1), V(-t, 0, 1) };
            for (int i = 0; i < v.Length; i++) v[i] = v[i].normalized;
            return Make(v, new[] { 0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1 });
        }
        static Vector3 V(float x, float y, float z) => new(x, y, z);
        static Mesh Make(Vector3[] v, int[] tri) { var m = new Mesh { vertices = v, triangles = tri }; m.RecalculateNormals(); return m; }

        static Mesh Edges(Mesh src)
        {
            var tri = src.triangles; var set = new HashSet<(int, int)>(); var idx = new List<int>();
            for (int i = 0; i < tri.Length; i += 3)
                for (int k = 0; k < 3; k++)
                {
                    int a = tri[i + k], b = tri[i + (k + 1) % 3]; var key = a < b ? (a, b) : (b, a);
                    if (set.Add(key)) { idx.Add(a); idx.Add(b); }
                }
            var m = new Mesh { vertices = src.vertices };
            m.SetIndices(idx, MeshTopology.Lines, 0);
            return m;
        }

        static Mesh RingMesh(float r, float w, int n)
        {
            var v = new List<Vector3>(); var t = new List<int>();
            for (int i = 0; i <= n; i++)
            {
                float a = i * Mathf.PI * 2 / n;
                v.Add(new Vector3(Mathf.Cos(a) * (r - w), Mathf.Sin(a) * (r - w), 0)); v.Add(new Vector3(Mathf.Cos(a) * (r + w), Mathf.Sin(a) * (r + w), 0));
                if (i < n) { int b = i * 2; t.AddRange(new[] { b, b + 1, b + 2, b + 1, b + 3, b + 2 }); }
            }
            var m = new Mesh(); m.SetVertices(v); m.SetTriangles(t, 0); return m;
        }
    }
}
