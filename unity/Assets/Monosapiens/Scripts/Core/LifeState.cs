// The /api/life snapshot (level, XP, streak, 12 pillars, activity, today's calendar, tasks, ecosystem), shared by the
// header, Home and Life OS. Refreshed on a timer and whenever the server pushes life_changed.
using System;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace Monosapiens
{
    public static class LifeState
    {
        public static JObject Data { get; private set; }
        public static event Action Changed;
        public static event Action<JObject> LeveledUp;   // {overall:true, level} or a pillar object

        public static int Level => (int?)Data?["overall"]?["level"] ?? 1;
        public static string Name
        {
            get
            {
                var n = (string)Data?["person"]?["name"] ?? (string)Data?["person"]?["alias"];
                return string.IsNullOrWhiteSpace(n) ? null : n.Split(' ')[0];
            }
        }
        public static JArray Pillars => Data?["pillars"] as JArray ?? new JArray();
        public static JObject Pillar(string id2) => Pillars.OfType<JObject>().FirstOrDefault(p => (string)p["id"] == id2 || ((string)p["folder"] ?? "").StartsWith(id2));

        // Short pillar names (the full framework titles are long and several start with the same word)
        static readonly string[] SHORT = { "Faith", "Identity", "Health", "Time", "People", "Learning", "Career", "Brand", "Work", "Finance", "Lifestyle", "Legacy" };
        public static string Short(string idOrFolder, string fallback = null)
        {
            var s = idOrFolder ?? "";
            return s.Length >= 2 && int.TryParse(s.Substring(0, 2), out var n) && n >= 1 && n <= 12 ? SHORT[n - 1]
                 : (fallback ?? s).Split(' ')[0].TrimEnd(',');
        }
        public static string Short(JObject p) => p == null ? "" : Short((string)p["id"] ?? (string)p["folder"], (string)p["title"]);

        static bool loading;

        public static async Task Load()
        {
            if (loading) return;
            loading = true;
            try
            {
                var r = await Api.Get("/api/life");
                if (!r.ok || !(r.data is JObject o)) return;
                var before = Data;
                Data = o;
                if (before != null)
                {
                    int was = (int?)before["overall"]?["level"] ?? 0, now = Level;
                    if (now > was && was > 0) LeveledUp?.Invoke(new JObject { ["overall"] = true, ["level"] = now, ["title"] = "All 12 pillars" });
                    foreach (JObject p in Pillars)
                    {
                        var old = (before["pillars"] as JArray)?.OfType<JObject>().FirstOrDefault(x => (string)x["id"] == (string)p["id"]);
                        if (old != null && (int)p["level"] > (int)old["level"]) LeveledUp?.Invoke(p);
                    }
                }
                Changed?.Invoke();
            }
            finally { loading = false; }
        }
    }
}
