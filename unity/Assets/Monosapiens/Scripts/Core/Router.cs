// Named pages with params ("projects/2"), like the web HUD's hash router. One page is mounted at a time.
using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public abstract class Page
    {
        public VisualElement Root;
        public string[] P = Array.Empty<string>();
        public string Param(int i) => i < P.Length ? P[i] : null;
        public bool Alive => Root != null && Root.panel != null;

        public abstract void Mount();
        public virtual void Unmount() { }
        /// <summary>Called when the server says the vault/XP changed (life_changed).</summary>
        public virtual void Refresh() { }

        /// <summary>Repeats while the page is on screen (UI Toolkit stops it when the page is removed).</summary>
        protected void Poll(Func<Task> f, int ms) => Root.schedule.Execute(() => { if (Alive) _ = f(); }).Every(ms).StartingIn(ms);
    }

    public static class Router
    {
        static readonly Dictionary<string, Func<Page>> routes = new();
        public static Page Current { get; private set; }
        public static string CurrentName { get; private set; } = "";
        public static string CurrentPath { get; private set; } = "";
        public static VisualElement Host;
        public static event Action<string> Navigated;
        static readonly Stack<string> back = new();

        public static void Add(string name, Func<Page> make) => routes[name] = make;
        public static bool Has(string name) => routes.ContainsKey(name);

        public static void Go(string path, bool remember = true)
        {
            path = (path ?? "").Trim('/');
            var parts = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
            var name = parts.Length > 0 ? parts[0] : "home";
            if (SelfTest.Running) Debug.Log($"[Router] → {path}\n{Environment.StackTrace}");
            if (!routes.TryGetValue(name, out var make)) { Toasts.Show("That page is coming soon."); return; }
            if (remember && CurrentPath != "" && CurrentPath != path) back.Push(CurrentPath);
            try { Current?.Unmount(); } catch (Exception e) { Debug.LogException(e); }
            Host.Clear();
            var page = make();
            page.P = parts.Length > 1 ? parts[1..] : Array.Empty<string>();
            page.Root = Ui.E("page page-" + name);
            Host.Add(page.Root);
            Current = page; CurrentName = name; CurrentPath = path;
            try { page.Mount(); }
            catch (Exception e)
            {
                Debug.LogException(e);
                page.Root.Clear();
                page.Root.Add(Ui.Empty("This page hit a problem.", e.Message, "bell"));
            }
            // entrance: fade + rise
            page.Root.style.opacity = 0; page.Root.style.translate = new Translate(0, 14);
            page.Root.schedule.Execute(() => { page.Root.AddToClassList("page-in"); page.Root.style.opacity = 1; page.Root.style.translate = new Translate(0, 0); }).StartingIn(16);
            Navigated?.Invoke(name);
        }

        public static void Back() { if (back.Count > 0) Go(back.Pop(), false); else Go("home", false); }
        public static void Reload() => Go(CurrentPath, false);
    }
}
