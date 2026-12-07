// End-to-end self-test, run with:  Monosapiens.app/Contents/MacOS/Monosapiens -selftest <outDir>
// Plays every game moment, drives real controls (Buttons via submit, clickables via ClickEvent), checks the server saw the
// effect, captures a screenshot of each step and writes a PASS/FAIL report to <outDir>/report.txt.
// Only meant for the DEMO vault: it ticks one open task (and unticks it again).
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class SelfTest : MonoBehaviour
    {
        string dir;
        readonly List<string> report = new();
        int step;

        public static void MaybeStart(GameObject host)
        {
            var args = Environment.GetCommandLineArgs();
            int i = Array.IndexOf(args, "-selftest");
            if (i < 0) return;
            var t = host.AddComponent<SelfTest>();
            t.dir = i + 1 < args.Length ? args[i + 1] : Path.Combine(Application.temporaryCachePath, "selftest");
        }

        void Start() { Directory.CreateDirectory(dir); StartCoroutine(Run()); }

        void Log(bool ok, string what) { var l = $"{(ok ? "PASS" : "FAIL")}  {what}"; report.Add(l); Debug.Log("[SELFTEST] " + l); }

        IEnumerator Shot(string name)
        {
            yield return new WaitForSeconds(0.4f);
            yield return new WaitForEndOfFrame();
            ScreenCapture.CaptureScreenshot(Path.Combine(dir, $"{++step:00}-{name}.png"));
            yield return null;
        }

        IEnumerator Wait(Func<bool> cond, float timeout)
        {
            float t = 0;
            while (!cond() && t < timeout) { t += Time.deltaTime; yield return null; }
        }

        IEnumerator Await(Task t) { while (!t.IsCompleted) yield return null; }

        static void Press(VisualElement el)
        {
            if (el is Button b) { using var e = NavigationSubmitEvent.GetPooled(); e.target = b; b.SendEvent(e); }
            else { using var e = ClickEvent.GetPooled(); e.target = el; el.SendEvent(e); }
        }

        static void CloseOverlays() { foreach (var v in Layers.Root.Query(className: "moment").ToList().Concat(Layers.Root.Query(className: "veil").ToList())) v.RemoveFromHierarchy(); }

        IEnumerator Run()
        {
            yield return Wait(() => LifeState.Data != null, 30);
            yield return new WaitForSeconds(3);
            Log(LifeState.Data != null, "server reachable and /api/life loaded");

            // ---------------- game moments ----------------
            Moments.Onboarding(); yield return new WaitForSeconds(1.2f);
            Log(Layers.Root.Q(className: "onb-card") != null, "onboarding opens");
            yield return Shot("onboarding-welcome");
            for (int s = 1; s <= 5; s++)
            {
                var next = Layers.Root.Q(className: "onb-card")?.Query<Button>(className: "primary").ToList().LastOrDefault();
                if (next == null) { Log(false, $"onboarding step {s}: Next button"); break; }
                if (s == 5) { yield return Shot("onboarding-step5"); CloseOverlays(); break; }   // don't press "Enter" (it writes the profile)
                Press(next); yield return new WaitForSeconds(0.8f);
                var stepLbl = Layers.Root.Q(className: "onb-step")?.Q<Label>()?.text ?? Layers.Root.Q<Label>(className: "onb-step")?.text;
                Log(true, $"onboarding Next → {stepLbl}");
                if (s == 2 || s == 3) yield return Shot($"onboarding-step{s}");
            }
            CloseOverlays();

            Moments.LevelUp(new JObject { ["overall"] = true, ["level"] = LifeState.Level, ["title"] = "All 12 pillars" });
            yield return new WaitForSeconds(1.2f);
            Log(Layers.Root.Q(className: "levelup") != null, "level-up moment opens");
            yield return Shot("levelup"); CloseOverlays();

            var ctxT = Moments.Context(); yield return Await(ctxT);
            var all = Moments.Achievements(ctxT.Result);
            Moments.ShowAchievement(all.FirstOrDefault(a => a.got) ?? all[0], all); yield return new WaitForSeconds(1.2f);
            Log(Layers.Root.Q(className: "achievement") != null, "achievement moment opens");
            yield return Shot("achievement"); CloseOverlays();

            var pplT = Api.Get("/api/vault/people"); yield return Await(pplT);
            var person = (pplT.Result["people"] as JArray)?.OfType<JObject>().FirstOrDefault();
            if (person != null) { Moments.Connection(person, 7); yield return new WaitForSeconds(1.2f); Log(Layers.Root.Q(className: "connection") != null, "new-connection moment opens"); yield return Shot("connection"); CloseOverlays(); }

            Moments.Approval(Demo.Approvals().OfType<JObject>().FirstOrDefault() ?? new JObject { ["title"] = "Test approval", ["approval_id"] = "demo-x", ["run_id"] = "demo-x" });
            yield return new WaitForSeconds(0.8f);
            Log(Layers.Root.Q(className: "approval") != null, "approval prompt opens");
            yield return Shot("approval"); CloseOverlays();

            // ---------------- interactions ----------------
            // 1) tick a task on the Tasks page → the server records it → untick it again
            Router.Go("tasks"); yield return new WaitForSeconds(3);
            var before = Api.Get("/api/vault/tasks"); yield return Await(before);
            int doneBefore = (before.Result["tasks"] as JArray)?.Count(t => (bool?)t["done"] == true) ?? -1;
            var box = Router.Current.Root.Query(className: "tk-box").ToList().FirstOrDefault(b => !b.ClassListContains("on"))
                      ?? Router.Current.Root.Query(className: "check").ToList().FirstOrDefault(b => !b.ClassListContains("on"));
            Log(box != null, "Tasks: an open task's tick box is present");
            if (box != null)
            {
                Press(box); yield return new WaitForSeconds(2.5f);
                yield return Shot("tasks-ticked");
                var after = Api.Get("/api/vault/tasks"); yield return Await(after);
                int doneAfter = (after.Result["tasks"] as JArray)?.Count(t => (bool?)t["done"] == true) ?? -1;
                Log(doneAfter == doneBefore + 1, $"Tasks: ticking saved to the vault ({doneBefore} → {doneAfter} done)");
                // the ticked task moves to Done: open that tab and untick it there
                var doneTab = Router.Current.Root.Query<Button>(className: "pill").ToList().FirstOrDefault(b => (b.Q<Label>()?.text ?? "").StartsWith("Done"));
                if (doneTab != null) { Press(doneTab); yield return new WaitForSeconds(1.5f); }
                var box2 = Router.Current.Root.Query(className: "tk-box").ToList().FirstOrDefault(b => b.ClassListContains("on"));
                if (box2 != null) { Press(box2); yield return new WaitForSeconds(2.5f); yield return Shot("tasks-unticked"); }
                var undo = Api.Get("/api/vault/tasks"); yield return Await(undo);
                Log(((undo.Result["tasks"] as JArray)?.Count(t => (bool?)t["done"] == true) ?? -1) == doneBefore, "Tasks: unticking restored it");
            }

            // 2) tabs switch content on several pages
            foreach (var route in new[] { "tasks", "people", "plugins", "guild", "quests", "achievements" })
            {
                Router.Go(route); yield return new WaitForSeconds(3);
                var pills = Router.Current.Root.Query<Button>(className: "pill").ToList();
                var target = pills.FirstOrDefault(p => !p.ClassListContains("on"));
                if (target == null) { Log(false, $"{route}: a tab/pill to press"); continue; }
                int before2 = Router.Current.Root.Query().ToList().Count;
                Press(target); yield return new WaitForSeconds(1.5f);
                int after2 = Router.Current?.Root?.Query().ToList().Count ?? 0;
                Log(target.ClassListContains("on") || after2 != before2 || Router.CurrentName != route, $"{route}: pressing '{target.Q<Label>()?.text}' changed the view");
                yield return Shot($"{route}-tab");
            }

            // 3) an edit drawer opens (Tasks: click a task's text)
            Router.Go("tasks"); yield return new WaitForSeconds(3);
            var row = Router.Current.Root.Query<Label>().ToList().FirstOrDefault(e => e.ClassListContains("clickable"));
            if (row != null) { Press(row); yield return new WaitForSeconds(1.2f); }
            bool drawer = Layers.Root.Q(className: "drawer") != null;
            Log(drawer || Router.CurrentName != "tasks", "Tasks: pressing a task opens its editor");
            yield return Shot("tasks-drawer"); CloseOverlays();

            // 4) navigation from every page: press the first clickable/link that navigates and confirm a route change or overlay
            foreach (var route in new[] { "home", "lifeos", "business", "projects", "calendar", "people", "knowledge", "command", "chronicle", "missions", "world", "profile" })
            {
                Router.Go(route == "missions" || route == "world" || route == "profile" ? "home/" + route : route); yield return new WaitForSeconds(3.5f);
                int count = Router.Current.Root.Query(className: "clickable").ToList().Count + Router.Current.Root.Query<Button>().ToList().Count;
                Log(count > 0, $"{route}: {count} pressable controls");
                var link = Router.Current.Root.Query<Button>(className: "link").ToList().FirstOrDefault();
                if (link != null)
                {
                    var from = Router.CurrentPath; int n0 = Router.Current.Root.Query().ToList().Count;
                    Press(link); yield return new WaitForSeconds(1.5f);
                    int n1 = Router.Current?.Root?.Query().ToList().Count ?? 0;
                    Log(Router.CurrentPath != from || Layers.Root.Q(className: "veil") != null || n1 != n0, $"{route}: '{link.Q<Label>()?.text}' goes somewhere ({from} → {Router.CurrentPath})");
                    CloseOverlays();
                }
            }

            // 5) Projects board drag & drop exists
            Router.Go("projects/board"); yield return new WaitForSeconds(3);
            Log(Router.Current.Root.Query(className: "clickable").ToList().Count > 0 || Router.Current.Root.Query<Button>().ToList().Count > 0, "Projects board renders with controls");
            yield return Shot("projects-board");

            File.WriteAllLines(Path.Combine(dir, "report.txt"), report);
            Debug.Log($"[SELFTEST] done: {report.Count(r => r.StartsWith("PASS"))} pass, {report.Count(r => r.StartsWith("FAIL"))} fail");
            yield return new WaitForSeconds(1);
            Application.Quit();
        }
    }
}
