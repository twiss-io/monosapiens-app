// Page registry + shared page scaffolding (banner title row, tabs, async load helper).
using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public static class Pages
    {
        public static void Register()
        {
            Router.Add("home", () => new HomePage());
            Router.Add("chat", () => new ChatPage());
            Router.Add("checkin", () => new CheckinPage());
            Router.Add("lifeos", () => new LifeOsPage());
            Router.Add("chronicle", () => new ChroniclePage());
            Router.Add("business", () => new BusinessPage());
            Router.Add("projects", () => new ProjectsPage());
            Router.Add("calendar", () => new CalendarPage());
            Router.Add("tasks", () => new TasksPage());
            Router.Add("people", () => new PeoplePage());
            Router.Add("knowledge", () => new KnowledgePage());
            Router.Add("automations", () => new AutomationsPage());
            Router.Add("command", () => new CommandPage());
            Router.Add("plugins", () => new PluginsPage());
            Router.Add("guild", () => new GuildPage());
            Router.Add("settings", () => new SettingsPage());
        }

        /// <summary>Banner title row: gem emblem, gold title, subtitle, then right-hand controls.</summary>
        public static VisualElement Title(string icon, string title, string sub, params VisualElement[] right)
        {
            var r = Ui.Row("title-row", Ui.E("emblem", Ui.Ic(icon, 24)), Ui.Col("", Ui.L(title, "page-title"), Ui.L(sub, "page-sub")), Ui.Grow());
            foreach (var x in right) if (x != null) r.Add(x);
            return r;
        }

        /// <summary>A row of gem tabs; returns the container. onPick gets the key.</summary>
        public static VisualElement Tabs(IList<(string key, string label)> tabs, string current, Action<string> onPick, out Action<string> select)
        {
            var row = Ui.Row("tabs");
            var btns = new Dictionary<string, Button>();
            void Sel(string k) { foreach (var kv in btns) Ui.SetOn(kv.Value, kv.Key == k); }
            foreach (var (key, label) in tabs)
            {
                var k = key;
                var b = Ui.Pill(label, key == current, () => { Sel(k); Sfx.Play("tick"); onPick(k); });
                btns[key] = b; row.Add(b);
            }
            select = Sel;
            return row;
        }

        public static VisualElement Loading(string text = "Loading…") => Ui.Col("empty", Ui.L(text, "empty-title"));
    }

    /// <summary>Placeholder for pages not built yet in v1.</summary>
    public class SoonPage : Page
    {
        readonly string icon, title, sub;
        public SoonPage(string icon, string title, string sub) { this.icon = icon; this.title = title; this.sub = sub; }
        public override void Mount()
        {
            Root.Add(Pages.Title(icon, title, sub));
            Root.Add(Ui.Empty("Being forged for v1", "This page is being rebuilt in Unity. The web HUD still has it.", icon));
        }
    }
}
