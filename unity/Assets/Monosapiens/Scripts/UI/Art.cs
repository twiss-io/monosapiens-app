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
            return Stable(s) % 12;
        }

        public static Texture2D Island(string pillarIdOrName)
        {
            int i = PillarIndex(pillarIdOrName);
            return Scene($"island-{i + 1:00}-{PillarKeys[i]}");
        }

        public static Texture2D PillarIcon(string pillarIdOrName) => Scene("ic-" + PillarKeys[PillarIndex(pillarIdOrName)]);

        public static Texture2D Icon(string name) => Scene("ic-" + name);

        // ---- game UI kit (sprite sheet) ----
        /// <summary>The pillar's coloured hexagon emblem (falls back to its painted icon).</summary>
        public static Texture2D Emblem(string pillarIdOrName) => Scene("em-" + PillarKeys[PillarIndex(pillarIdOrName)]) ?? PillarIcon(pillarIdOrName);
        /// <summary>Hexagon level badge frame by tier: bronze 1–9, silver 10–24, gold 25–49, purple 50–99, legendary 100+.</summary>
        public static Texture2D LevelBadge(int lv) => Scene(lv >= 100 ? "lvl-legendary" : lv >= 50 ? "lvl-purple" : lv >= 25 ? "lvl-gold" : lv >= 10 ? "lvl-silver" : "lvl-bronze");
        /// <summary>Avatar rank frame by level: 1 observer … 5 chief of staff.</summary>
        public static Texture2D RankFrame(int lv) => Scene(lv >= 100 ? "rank-5" : lv >= 50 ? "rank-4" : lv >= 25 ? "rank-3" : lv >= 10 ? "rank-2" : "rank-1");
        public static Texture2D Ribbon(string colour) => Scene("ribbon-" + colour);

        /// <summary>Line-icon name → painted icon file (ic-*). Big icons (≥22px) render painted wherever they appear.</summary>
        static readonly Dictionary<string, string> PAINT = new()
        {
            ["award"] = "badge", ["bag"] = "chest", ["bars"] = "chart", ["bed"] = "moon", ["bell"] = "bell", ["book"] = "playbook",
            ["bookopen"] = "learning", ["brain"] = "brain", ["briefcase"] = "career", ["bulb"] = "bulb", ["calendar"] = "calendar",
            ["cap"] = "learning", ["card"] = "finance", ["chat"] = "chat", ["clipboard"] = "checklist", ["checksq"] = "checklist",
            ["clock"] = "time", ["compass"] = "compass", ["cube"] = "cube", ["diamond"] = "identity", ["eye"] = "identity",
            ["folder"] = "folder", ["gear"] = "gear", ["gift"] = "gift", ["heart"] = "health", ["heartpulse"] = "heartpulse",
            ["home"] = "lifestyle", ["layers"] = "layers", ["leaf"] = "lifestyle", ["lotus"] = "faith", ["mail"] = "mail", ["mic"] = "mic",
            ["sliders"] = "sliders", ["stack"] = "finance", ["star"] = "xp", ["sun"] = "sun", ["target"] = "target", ["tool"] = "tool",
            ["tree"] = "legacy", ["trend"] = "work", ["user"] = "user", ["users"] = "users", ["zap"] = "skill", ["pin"] = "map",
            ["palette"] = "brand", ["headphones"] = "mic", ["send"] = "rocket",
        };

        public static Texture2D Painted(string lineIcon) => lineIcon != null && PAINT.TryGetValue(lineIcon, out var f) ? Icon(f) : null;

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
            return Scene(AgentMap[Stable(s) % AgentMap.Length].file);
        }

        static readonly string[] Covers = { "cover-city", "cover-summit", "cover-tower", "cover-runner", "banner-castle", "hero-hiker", "holo-globe", "ritual-sunrise" };

        /// <summary>A scene for a campaign / chronicle entry: health → runner, otherwise a stable pick per title so
        /// neighbouring cards differ (the same title always gets the same scene).</summary>
        public static Texture2D Cover(string title, string hint = null)
        {
            var s = ((hint ?? "") + " " + (title ?? "")).ToLowerInvariant();
            if (s.Contains("health") || s.Contains("fitness") || s.Contains("wellness") || s.Contains("run")) return Scene("cover-runner");
            return Scene(Covers[Stable(title ?? s) % Covers.Length]);
        }

        /// <summary>Deterministic string hash (string.GetHashCode is randomised per process in .NET).</summary>
        public static int Stable(string s)
        {
            unchecked { int h = 23; foreach (var ch in s ?? "") h = h * 31 + ch; return h & 0x7fffffff; }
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
