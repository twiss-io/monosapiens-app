// Painted game art (Resources/Art). Universal pieces only: every user's pillars, agents and campaigns map onto these
// by number or keyword, so nothing depends on one person's data.
//   Art.Island("03")      floating island for pillar 03 (transparent)
//   Art.PillarIcon("03")  painted 3D icon for pillar 03 (transparent)
//   Art.Icon("xp")        painted icon by name: document playbook skill credential company tool agent resource xp streak gift badge
//   Art.Agent("Vault")    agent portrait chosen by keyword in the agent/skill name (stable fallback by hash)
//   Art.Cover("Scale SuperCane", "tech")  campaign cover: city | summit | runner | tower
//   Art.Scene("boss-golem")  any other piece by file name
//   Art.Img(tex, cls)     an Image element showing a texture, scaled to fit
using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public static class Art
    {
        static readonly Dictionary<string, Texture2D> cache = new();

        public static readonly string[] PillarKeys =
            { "faith", "identity", "health", "time", "people", "learning", "career", "brand", "work", "finance", "lifestyle", "legacy" };

        public static Texture2D Scene(string name)
        {
            if (string.IsNullOrEmpty(name)) return null;
            if (cache.TryGetValue(name, out var t)) return t;
            t = Resources.Load<Texture2D>("Art/" + name);
            cache[name] = t;
            return t;
        }

        static int PillarIndex(string id)
        {
            if (int.TryParse(id, out var n) && n >= 1 && n <= 12) return n - 1;
            var s = (id ?? "").ToLowerInvariant();
            for (int i = 0; i < PillarKeys.Length; i++) if (s.Contains(PillarKeys[i])) return i;
            if (s.Contains("spirit") || s.Contains("inner")) return 0;
            if (s.Contains("vision")) return 1;
            if (s.Contains("relationship") || s.Contains("social") || s.Contains("family")) return 4;
            if (s.Contains("money") || s.Contains("wealth")) return 9;
            if (s.Contains("environment") || s.Contains("balance")) return 10;
            return Math.Abs(s.GetHashCode()) % 12;
        }

        public static Texture2D Island(string pillarIdOrName)
        {
            int i = PillarIndex(pillarIdOrName);
            return Scene($"island-{i + 1:00}-{PillarKeys[i]}");
        }

        public static Texture2D PillarIcon(string pillarIdOrName) => Scene("ic-" + PillarKeys[PillarIndex(pillarIdOrName)]);

        public static Texture2D Icon(string name) => Scene("ic-" + name);

        static readonly (string[] keys, string file)[] AgentMap =
        {
            (new[] { "vault", "file", "archive", "memory", "note" }, "agent-archivist"),
            (new[] { "capture", "write", "journal", "inbox" }, "agent-scribe"),
            (new[] { "pillar", "coach", "goal" }, "agent-coach"),
            (new[] { "xp", "game", "level", "quest" }, "agent-gamemaster"),
            (new[] { "calendar", "schedule", "time", "meeting" }, "agent-scheduler"),
            (new[] { "onboard", "guide", "setup", "learn" }, "agent-guide"),
            (new[] { "people", "contact", "relationship", "crm" }, "agent-diplomat"),
            (new[] { "rhythm", "brief", "check", "ritual", "routine", "review" }, "agent-ritualist"),
            (new[] { "research", "search", "web", "analy" }, "agent-researcher"),
            (new[] { "strateg", "plan", "business", "project" }, "agent-strategist"),
            (new[] { "finance", "money", "budget", "invest" }, "agent-finance"),
            (new[] { "health", "fitness", "sleep", "nutrition" }, "agent-health"),
        };

        public static Texture2D Agent(string name)
        {
            var s = (name ?? "").ToLowerInvariant();
            foreach (var (keys, file) in AgentMap) if (keys.Any(k => s.Contains(k))) return Scene(file);
            return Scene(AgentMap[Math.Abs(s.GetHashCode()) % AgentMap.Length].file);
        }

        public static Texture2D Cover(string title, string hint = null)
        {
            var s = ((hint ?? "") + " " + (title ?? "")).ToLowerInvariant();
            if (s.Contains("health") || s.Contains("fit") || s.Contains("run")) return Scene("cover-runner");
            if (s.Contains("brand") || s.Contains("personal") || s.Contains("summit") || s.Contains("goal")) return Scene("cover-summit");
            if (s.Contains("tech") || s.Contains("practice") || s.Contains("build") || s.Contains("capab")) return Scene("cover-tower");
            if (s.Contains("scale") || s.Contains("growth") || s.Contains("business") || s.Contains("sales")) return Scene("cover-city");
            var all = new[] { "cover-city", "cover-summit", "cover-runner", "cover-tower" };
            return Scene(all[Math.Abs(s.GetHashCode()) % all.Length]);
        }

        /// <summary>An element showing the texture, scaled to fit (keeps aspect). Empty if the art is missing.</summary>
        public static Image Img(Texture2D tex, string cls = null, ScaleMode mode = ScaleMode.ScaleToFit)
        {
            var img = new Image { image = tex, scaleMode = mode, pickingMode = PickingMode.Ignore };
            if (!string.IsNullOrEmpty(cls)) foreach (var c in cls.Split(' ', StringSplitOptions.RemoveEmptyEntries)) img.AddToClassList(c);
            return img;
        }
    }
}
