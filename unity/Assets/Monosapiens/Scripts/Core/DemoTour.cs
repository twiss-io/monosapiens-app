// Demo tour for recording the product video:  Monosapiens -demotour
// First launch → onboarding (stops before "Enter", which would write the profile) → Home with a pillar card →
// every screen in turn → level-up and achievement moments → quits. Read-only: it navigates and opens moments,
// it never ticks tasks, sends chats or changes settings.
using System;
using System.Collections;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class DemoTour : MonoBehaviour
    {
        public static bool Active;

        public static void MaybeStart(GameObject host)
        {
            if (Array.IndexOf(Environment.GetCommandLineArgs(), "-demotour") >= 0) { Active = true; host.AddComponent<DemoTour>(); }
        }

        static readonly (string route, float secs)[] SCREENS =
        {
            ("home/world", 5), ("home/missions", 4.5f), ("home/profile", 4.5f), ("lifeos", 4.5f), ("chat", 4), ("checkin", 4.5f),
            ("business", 5), ("projects", 4), ("calendar", 4), ("tasks", 3.5f), ("people", 4.5f), ("quests", 4.5f), ("boss", 4),
            ("campaigns", 4), ("skills/07-career", 4.5f), ("knowledge", 5), ("discovery", 4), ("inventory", 4), ("achievements", 3.5f),
            ("chronicle", 4), ("command", 4.5f), ("guild", 4.5f), ("automations", 3.5f), ("plugins", 3.5f), ("settings", 3.5f),
        };

        static void Press(VisualElement el)
        {
            if (el is Button b) { using var e = NavigationSubmitEvent.GetPooled(); e.target = b; b.SendEvent(e); }
            else { using var e = ClickEvent.GetPooled(); e.target = el; el.SendEvent(e); }
        }

        IEnumerator Start()
        {
            Router.Go("home");
            yield return new WaitForSeconds(5);              // first launch: the world fades in, data loads

            // onboarding, as a new player sees it
            Moments.CloseAll(); yield return new WaitForSeconds(.4f);
            Moments.Onboarding(); yield return new WaitForSeconds(3);
            for (int s = 1; s <= 4; s++)
            {
                var next = Layers.Root.Q(className: "onb-card")?.Query<Button>(className: "primary").ToList().LastOrDefault();
                if (next == null) break;
                Press(next); yield return new WaitForSeconds(2.6f);
            }
            yield return new WaitForSeconds(1.5f);
            Moments.CloseAll(); yield return new WaitForSeconds(1);

            // home: the breathing pillar ring, then a pillar card
            Router.Go("home"); yield return new WaitForSeconds(5);
            Moments.PillarPopup(LifeState.Pillar("03")); yield return new WaitForSeconds(3.5f);
            Moments.CloseAll(); yield return new WaitForSeconds(1);

            foreach (var (route, secs) in SCREENS) { Moments.CloseAll(); Router.Go(route); yield return new WaitForSeconds(secs); }

            // the game moments
            Router.Go("home"); yield return new WaitForSeconds(2);
            Moments.LevelUp(new JObject { ["overall"] = true, ["level"] = LifeState.Level, ["title"] = "All 12 pillars" });
            yield return new WaitForSeconds(4.5f);
            Moments.CloseAll(); yield return new WaitForSeconds(.8f);
            var ctxT = Moments.Context(); while (!ctxT.IsCompleted) yield return null;
            var all = Moments.Achievements(ctxT.Result);
            Moments.ShowAchievement(all.FirstOrDefault(a => a.got) ?? all[0], all); yield return new WaitForSeconds(4.5f);
            Moments.CloseAll(); yield return new WaitForSeconds(1);
            Router.Go("home"); yield return new WaitForSeconds(3);
            Debug.Log("[DEMOTOUR] done");
            yield return new WaitForSeconds(30);   // the recorder stops first; the window stays put so nothing else gets filmed
            Application.Quit();
        }
    }
}
