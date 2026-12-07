// Shared overlays: toasts, the edit drawer (MS.drawer), confirm dialogs (MS.confirm) and the HUD-code sign-in.
using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public static class Layers
    {
        public static VisualElement Root;     // full-screen layer above the shell (inside the scaled frame)
        public static VisualElement Add(VisualElement e) { Root.Add(e); return e; }
    }

    public static class Toasts
    {
        public static void Show(string text, bool bad = false)
        {
            if (Layers.Root == null) { Debug.Log("[toast] " + text); return; }
            var t = Ui.Row("toast" + (bad ? " bad" : ""), Ui.Ic(bad ? "bell" : "star", 16, "gold"), Ui.L(text, "toast-text"));
            Gfx.Bg(t, Gfx.Panel);
            Layers.Add(t);
            t.style.opacity = 0; t.style.translate = new Translate(0, 20);
            t.schedule.Execute(() => { t.style.opacity = 1; t.style.translate = new Translate(0, 0); }).StartingIn(10);
            t.schedule.Execute(() => { t.style.opacity = 0; t.style.translate = new Translate(0, -10); }).StartingIn(3200);
            t.schedule.Execute(() => t.RemoveFromHierarchy()).StartingIn(3700);
        }
    }

    /// <summary>A field in a drawer form.</summary>
    public class DrawerField
    {
        public string id, label, value, type = "text", placeholder, help;
        public int rows = 4;
        public List<(string value, string label)> options;
    }

    public static class Drawer
    {
        /// <summary>
        /// Slide-in edit panel. onSave gets the field values; return false (or a conflict) to keep the drawer open.
        /// </summary>
        public static void Open(string title, List<DrawerField> fields, Func<Dictionary<string, string>, Task<bool>> onSave,
                                Func<Task> onDelete = null, string deleteLabel = "Delete", string deleteConfirm = null,
                                Action<VisualElement> extra = null)
        {
            var veil = Ui.E("veil");
            var panel = Ui.Card("drawer");
            var inputs = new Dictionary<string, Func<string>>();
            var body = Ui.Scroll("drawer-body");
            foreach (var f in fields)
            {
                VisualElement input;
                if (f.type == "select" && f.options != null)
                {
                    var labels = f.options.ConvertAll(o => o.label);
                    var idx = Math.Max(0, f.options.FindIndex(o => o.value == f.value));
                    var dd = new DropdownField(labels, idx);
                    Ui.Cls(dd, "field select");
                    inputs[f.id] = () => f.options[Math.Max(0, labels.IndexOf(dd.value))].value;
                    input = dd;
                }
                else if (f.type == "toggle")
                {
                    var tg = new Toggle { value = f.value == "true" };
                    Ui.Cls(tg, "toggle");
                    inputs[f.id] = () => tg.value ? "true" : "false";
                    input = tg;
                }
                else
                {
                    var tf = Ui.Field(f.value, f.placeholder, f.type == "textarea");
                    if (f.type == "textarea") tf.style.height = Mathf.Max(70, f.rows * 22);
                    inputs[f.id] = () => tf.value;
                    input = tf;
                }
                body.Add(Ui.Labeled(f.label, input, f.help));
            }
            extra?.Invoke(body);

            void Close() { veil.style.opacity = 0; panel.style.translate = new Translate(Length.Percent(110), 0); veil.schedule.Execute(() => veil.RemoveFromHierarchy()).StartingIn(260); }

            var save = Ui.Primary("Save", null);
            save.clicked += async () =>
            {
                save.SetEnabled(false);
                var vals = new Dictionary<string, string>();
                foreach (var kv in inputs) vals[kv.Key] = kv.Value();
                bool done = false;
                try { done = await onSave(vals); } catch (Exception e) { Toasts.Show(e.Message, true); }
                save.SetEnabled(true);
                if (done) Close();
            };
            var foot = Ui.Row("drawer-foot");
            if (onDelete != null)
            {
                foot.Add(Ui.Btn(deleteLabel, async () =>
                {
                    if (deleteConfirm != null && !await Confirm.Ask(deleteConfirm)) return;
                    await onDelete(); Close();
                }, "btn danger"));
            }
            foot.Add(Ui.Grow());
            foot.Add(Ui.Btn("Cancel", Close));
            foot.Add(save);

            Ui.Put(panel, Ui.Row("drawer-head", Ui.L(title, "h2"), Ui.Grow(), Ui.Btn("", Close, "btn icon", "plus")), body, foot);
            panel.Q<Button>(className: "icon")?.Q<Icon>()?.AddToClassList("rot45");
            veil.Add(panel);
            veil.RegisterCallback<PointerDownEvent>(e => { if (e.target == veil) Close(); });
            Layers.Add(veil);
            veil.style.opacity = 0; panel.style.translate = new Translate(Length.Percent(110), 0);
            veil.schedule.Execute(() => { veil.style.opacity = 1; panel.style.translate = new Translate(0, 0); }).StartingIn(10);
        }
    }

    public static class Confirm
    {
        public static Task<bool> Ask(string text, string yes = "Yes", string no = "Cancel")
        {
            var tcs = new TaskCompletionSource<bool>();
            var veil = Ui.E("veil veil-c");
            var box = Ui.Card("confirm");
            void Done(bool v) { veil.RemoveFromHierarchy(); tcs.TrySetResult(v); }
            Ui.Put(box, Ui.L(text, "confirm-text"), Ui.Row("confirm-btns", Ui.Grow(), Ui.Btn(no, () => Done(false)), Ui.Primary(yes, () => Done(true))));
            veil.Add(box);
            Layers.Add(veil);
            return tcs.Task;
        }
    }

    /// <summary>First run (or a 401): ask for the HUD code, the same one the web HUD uses.</summary>
    public static class SignIn
    {
        static VisualElement open;
        public static void Show(Action onDone)
        {
            if (open != null) return;
            var veil = Ui.E("veil veil-c signin-veil");
            var box = Ui.Card("signin");
            var code = Ui.Field(Api.Token, "Paste your HUD code");
            code.isPasswordField = true;
            var server = Ui.Field(Api.Server, "http://localhost:8765");
            var msg = Ui.L("", "signin-msg");
            async void Go()
            {
                Api.Token = code.value; Api.Server = server.value;
                msg.text = "Checking…";
                var r = await Api.Get("/api/life");
                if (r.ok) { veil.RemoveFromHierarchy(); open = null; Live.Start(); onDone?.Invoke(); }
                else msg.text = r.status == 401 ? "That code didn't work. It's in Monosapiens Setup, or in Settings on the web HUD." : r.message;
            }
            Ui.Put(box,
                Ui.Avatar(110),
                Ui.L("Monosapiens", "signin-title"),
                Ui.L("Your life, gamified.", "signin-tag"),
                Ui.Labeled("HUD code", code, "Monosapiens Setup copied it for you when it finished."),
                Ui.Labeled("Server", server),
                msg,
                Ui.Primary("Enter Monosapiens →", Go));
            veil.Add(box);
            open = Layers.Add(veil);
        }
    }
}
