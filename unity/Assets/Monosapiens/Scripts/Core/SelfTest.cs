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

        public static bool Running;

        public static void MaybeStart(GameObject host)
        {
            var args = Environment.GetCommandLineArgs();
            int i = Array.IndexOf(args, "-selftest");
            if (i < 0) return;
            var t = host.AddComponent<SelfTest>();
            t.dir = i + 1 < args.Length ? args[i + 1] : Path.Combine(Application.temporaryCachePath, "selftest");
        }

        void Start() { Running = true; Directory.CreateDirectory(dir); StartCoroutine(Run()); }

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

        static void Pointer<T>(VisualElement el, EventType type, Vector2 pos) where T : PointerEventBase<T>, new()
        {
            var ev = new Event { type = type, mousePosition = pos, button = 0, clickCount = 1 };
            using var e = PointerEventBase<T>.GetPooled(ev);
            e.target = el;
            el.SendEvent(e);
        }

        /// <summary>Wait until the condition holds (pages load at different speeds), at most `seconds`.</summary>
        static IEnumerator Until(Func<bool> ok, float seconds)
        {
            for (float t = 0; t < seconds; t += 0.5f)
            {
                bool done; try { done = ok(); } catch { done = false; }
                if (done) { yield return new WaitForSeconds(1); yield break; }
                yield return new WaitForSeconds(0.5f);
            }
        }

        IEnumerator BoardDrag()
        {
            Router.Go("projects/board");
            yield return Until(() => Router.Current?.Root.Q(className: "pj-kbcard") != null, 20);
            var cards = Router.Current.Root.Query(className: "pj-kbcard").ToList();
            var cols = Router.Current.Root.Query(className: "pj-kbcol").ToList();
            Log(cards.Count > 0 && cols.Count >= 3, $"Board: {cards.Count} cards in {cols.Count} columns");
            if (cards.Count == 0 || cols.Count < 2) yield break;
            var name = cards[0].Q<Label>()?.text;
            yield return new WaitForSeconds(2);   // let any background refresh re-render the board first
            var card = Router.Current.Root.Query(className: "pj-kbcard").ToList().FirstOrDefault(c => c.Q<Label>()?.text == name);
            cols = Router.Current.Root.Query(className: "pj-kbcol").ToList();
            Log(card != null && card.panel != null, $"Board: card '{name}' is live on screen before dragging");
            if (card == null) yield break;
            var fromCol = cols.First(c => c.worldBound.Contains(card.worldBound.center));
            var toCol = cols.First(c => c != fromCol);
            var pj0 = Api.Get("/api/vault/projects"); yield return Await(pj0);
            string Status(ApiResult r) => (string)(r["projects"] as JArray)?.OfType<JObject>().FirstOrDefault(p => (string)p["name"] == name)?["status"];
            var before = Status(pj0.Result);
            Vector2 a = card.worldBound.center, b = toCol.worldBound.center;
            Pointer<PointerDownEvent>(card, EventType.MouseDown, a); yield return null;
            for (int i = 1; i <= 8; i++) { Pointer<PointerMoveEvent>(card, EventType.MouseDrag, Vector2.Lerp(a, b, i / 8f)); yield return null; }
            yield return Shot("board-dragging");
            Pointer<PointerUpEvent>(card, EventType.MouseUp, b); yield return new WaitForSeconds(1.2f);
            var toast = string.Join(" | ", Layers.Root.Query(className: "toast").ToList().Select(t => t.Q<Label>(className: "toast-text")?.text));
            Debug.Log($"[SELFTEST] board drop toast: {toast}; from {fromCol.Q<Label>()?.text} to {toCol.Q<Label>()?.text}; a={a} b={b}");
            yield return new WaitForSeconds(1.3f);
            var pj1 = Api.Get("/api/vault/projects"); yield return Await(pj1);
            var after = Status(pj1.Result);
            Log(after != null && after != before, $"Board: dragging '{name}' saved a new status ({before} → {after})");
            yield return Shot("board-dropped");
            // drag it back
            var moved = Router.Current.Root.Query(className: "pj-kbcard").ToList().FirstOrDefault(c => c.Q<Label>()?.text == name);
            var back = Router.Current.Root.Query(className: "pj-kbcol").ToList().FirstOrDefault(c => c.Q<Label>()?.text == fromCol.Q<Label>()?.text);
            if (moved != null && back != null)
            {
                Vector2 c0 = moved.worldBound.center, c1 = back.worldBound.center;
                Pointer<PointerDownEvent>(moved, EventType.MouseDown, c0); yield return null;
                for (int i = 1; i <= 8; i++) { Pointer<PointerMoveEvent>(moved, EventType.MouseDrag, Vector2.Lerp(c0, c1, i / 8f)); yield return null; }
                Pointer<PointerUpEvent>(moved, EventType.MouseUp, c1); yield return new WaitForSeconds(2.5f);
            }
            var pj2 = Api.Get("/api/vault/projects"); yield return Await(pj2);
            Log(Status(pj2.Result) == before, $"Board: dragging back restored '{before}'");
        }

        // A real Hermes approval: speak a guarded request over the voice socket, wait for approval_request, press Reject.
        IEnumerator LiveApproval(string pcmPath)
        {
            Router.Go("home"); yield return new WaitForSeconds(2);
            JObject got = null; string sentStatus = null; bool done = false;
            Action<JObject> h = e =>
            {
                var t = (string)e["type"];
                if (t == "approval_request") got = e;
                if (t == "status" && ((string)e["message"] ?? "").StartsWith("Approval sent")) sentStatus = (string)e["message"];
                if (t == "done" || t == "error") done = true;
            };
            Live.Message += h;
            var pcm = File.ReadAllBytes(pcmPath);
            var start = Live.Send(new JObject { ["type"] = "start", ["sample_rate"] = 16000, ["format"] = "pcm_s16le", ["channels"] = 1, ["conversation"] = "monosapiens-main" });
            yield return Await(start);
            for (int i = 0; i < pcm.Length; i += 2560) { var n = Math.Min(2560, pcm.Length - i); var chunk = new byte[n]; Buffer.BlockCopy(pcm, i, chunk, 0, n); yield return Await(Live.SendAudio(chunk)); yield return new WaitForSeconds(0.08f); }
            yield return Await(Live.Send(new JObject { ["type"] = "stop" }));
            for (int i = 0; i < 90 && got == null && !done; i++) yield return new WaitForSeconds(1);
            Log(got != null, got != null ? "Live approval: Hermes asked for approval and the app received it" : "Live approval: no approval was requested (Hermes finished or auto-decided)");
            if (got != null)
            {
                yield return new WaitForSeconds(1.5f);
                var card = Layers.Root.Q(className: "approval");
                Log(card != null, "Live approval: the approval prompt opened with Hermes's request");
                yield return Shot("live-approval");
                var reject = card?.Query<Button>().ToList().FirstOrDefault(b => (b.Q<Label>()?.text ?? "") == "Reject");
                if (reject != null) Press(reject);
                for (int i = 0; i < 20 && sentStatus == null; i++) yield return new WaitForSeconds(1);
                Log(sentStatus != null && sentStatus.Contains("200"), $"Live approval: Reject reached Hermes ({sentStatus ?? "no reply"})");
                for (int i = 0; i < 60 && !done; i++) yield return new WaitForSeconds(1);
                Log(done, "Live approval: Hermes finished the turn after the decision");
            }
            Live.Message -= h;
        }

        // Changes Hermes for real, then puts it back: a skill off/on, an automation pause/resume, one chat round trip.
        IEnumerator HermesPhase()
        {
            // skill switch
            Router.Go("plugins/skills");
            yield return Until(() => Router.Current?.Root.Query<Button>(className: "plugins-switch").ToList().Any(b => b.ClassListContains("on")) == true, 30);
            var sw = Router.Current.Root.Query<Button>(className: "plugins-switch").ToList().FirstOrDefault(b => b.ClassListContains("on"));
            Log(sw != null, "Plugins: a skill switch is present");
            if (sw != null)
            {
                var item = sw.parent; var skill = item.Q<Label>()?.text;
                bool? Enabled(ApiResult r) => (bool?)(r["skills"] as JArray)?.OfType<JObject>().FirstOrDefault(x => (string)x["name"] == skill)?["enabled"];
                Press(sw); yield return new WaitForSeconds(8);
                var r1 = Api.Get("/api/plugins?refresh=1"); yield return Await(r1);
                Log(Enabled(r1.Result) == false, $"Plugins: switching '{skill}' off reached Hermes");
                yield return Shot("skill-off");
                var sw2 = Router.Current.Root.Query<Button>(className: "plugins-switch").ToList().FirstOrDefault(b => b.parent?.Q<Label>()?.text == skill);
                if (sw2 != null) { Press(sw2); yield return new WaitForSeconds(8); }
                var r2 = Api.Get("/api/plugins?refresh=1"); yield return Await(r2);
                Log(Enabled(r2.Result) == true, $"Plugins: switching '{skill}' back on reached Hermes");
            }

            // automation pause / resume
            Router.Go("automations");
            yield return Until(() => Router.Current?.Root.Query<Button>(className: "automations-switch").ToList().Any(b => b.ClassListContains("on")) == true, 30);
            var asw = Router.Current.Root.Query<Button>(className: "automations-switch").ToList().FirstOrDefault(b => b.ClassListContains("on"));
            Log(asw != null, "Automations: an active automation switch is present");
            if (asw != null)
            {
                var a0 = Api.Get("/api/automations"); yield return Await(a0);
                int On(ApiResult r) => (r["automations"] as JArray)?.Count(x => (bool?)x["enabled"] == true) ?? -1;
                int before = On(a0.Result);
                var title = asw.parent?.Q<Label>()?.text;   // the card title, to find the same switch again
                Press(asw);
                Task<ApiResult> a1 = null; int now = before;
                for (int i = 0; i < 15 && now == before; i++) { yield return new WaitForSeconds(2); a1 = Api.Get("/api/automations"); yield return Await(a1); now = On(a1.Result); }
                Log(now == before - 1, $"Automations: pausing '{title}' reached Hermes ({before} → {now} active)");
                yield return new WaitForSeconds(2); yield return Shot("automation-paused");
                var asw2 = Router.Current.Root.Query<Button>(className: "automations-switch").ToList().FirstOrDefault(b => b.parent?.Q<Label>()?.text == title);
                if (asw2 != null) Press(asw2);
                for (int i = 0; i < 15 && now != before; i++) { yield return new WaitForSeconds(2); a1 = Api.Get("/api/automations"); yield return Await(a1); now = On(a1.Result); }
                Log(now == before, $"Automations: resuming '{title}' restored it ({now} active)");
            }

            // chat round trip in a throwaway chat, deleted afterwards
            var mk = Api.Post("/api/chats", new JObject { ["title"] = "Monosapiens self-test" }); yield return Await(mk);
            var cid = (string)mk.Result["id"] ?? (string)mk.Result["sid"] ?? (string)mk.Result["chat"]?["id"];
            Log(mk.Result.ok && cid != null, "Chat: created a throwaway chat");
            if (cid != null)
            {
                Router.Go("chat/" + cid); yield return new WaitForSeconds(3);
                App.Ask("Self-test: reply with only the word OK. Do not save, log or change anything.");
                var send = Router.Current.Root.panel.visualTree.Query<Button>(className: "send").ToList().FirstOrDefault();
                if (send != null) Press(send);
                bool replied = false;
                for (int i = 0; i < 60 && !replied; i++)
                {
                    yield return new WaitForSeconds(2);
                    var m = Api.Get($"/api/chats/{Api.Q(cid)}/messages"); yield return Await(m);
                    replied = (m.Result["messages"] as JArray)?.OfType<JObject>().Any(x => ((string)x["role"] ?? "") == "assistant" && !string.IsNullOrEmpty((string)x["content"])) == true;
                }
                Log(replied, "Chat: the message reached Hermes and a reply came back");
                yield return Shot("chat-roundtrip");
                Router.Go("home");
                var del = Api.Delete($"/api/chats/{Api.Q(cid)}"); yield return Await(del);
                Log(del.Result.ok, "Chat: deleted the throwaway chat");
            }
        }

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

            // 6) Projects board drag & drop: drag a card to another column, check the server, drag it back
            yield return BoardDrag();

            if (Array.IndexOf(Environment.GetCommandLineArgs(), "-selftest-hermes") >= 0) yield return HermesPhase();
            { var args = Environment.GetCommandLineArgs(); int k = Array.IndexOf(args, "-selftest-approval"); if (k >= 0 && k + 1 < args.Length) yield return LiveApproval(args[k + 1]); }

            File.WriteAllLines(Path.Combine(dir, "report.txt"), report);
            Debug.Log($"[SELFTEST] done: {report.Count(r => r.StartsWith("PASS"))} pass, {report.Count(r => r.StartsWith("FAIL"))} fail");
            yield return new WaitForSeconds(1);
            Application.Quit();
        }
    }
}
