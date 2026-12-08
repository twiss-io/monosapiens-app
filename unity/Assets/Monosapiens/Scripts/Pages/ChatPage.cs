// Chat: conversation list · thread · "Context for This Chat" (server/hud/pages/chat.js is the spec). Main
// (HUD + voice + Telegram) is pinned; other chats are separate Hermes sessions in this profile. The shared
// chat bar sends into whichever chat is open while this page is mounted. (ms.view.chat) also offers a Hub
// view: an avatar ringed by topic shortcuts, Quick Chat templates and a richer side panel, over the same
// real conversations/messages/people/projects. Mockups: docs/design-refs/v1/chat-hub(-b).jpg, chat-classic(-b).jpg.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class ChatPage : Page
    {
        static readonly string[] ICONS = { "bars", "heart", "cube", "users", "book", "target", "compass", "zap" };
        const int SUGG_ACTIONS_COUNT = 3;

        JObject mainInfo;
        List<JObject> chats = new();
        string openId = "main";
        List<JObject> msgs = new();
        string msgsSig = "";
        string q = "", filter = "all";
        bool sending;
        List<JObject> people = new(), projects = new(), notes = new();
        string uiMode; // "classic" | "hub" — PlayerPrefs "ms.view.chat"

        VisualElement body, listCard, threadCard, sideCol;
        VisualElement itemsScroll, crumbsRow, suggRow; ScrollView msgsScroll;
        VisualElement workflowCard, intelCard, intelStatsRow;
        VisualElement ctxCard, ctxBody, ctxHeadRight;
        VisualElement actsCard, agentsCard;
        TextField searchField;
        Label chTitleLbl, listHeadTitle, ctxHeadTitle;
        Icon chTopIc, listHeadIcon, ctxHeadIcon;
        readonly Dictionary<string, Button> modeBtns = new(), filterBtns = new();

        public override void Mount()
        {
            uiMode = PlayerPrefs.GetString("ms.view.chat", "classic");
            if (!string.IsNullOrEmpty(Param(0))) { openId = Param(0); uiMode = "classic"; }   // chat/<id> opens that chat

            var modeRow = Ui.Row("ch-mode");
            foreach (var (key, label) in new (string, string)[] { ("hub", "Hub"), ("classic", "Classic") })
            {
                var k = key;
                var b = Ui.Pill(label, uiMode == k, () =>
                {
                    uiMode = k; PlayerPrefs.SetString("ms.view.chat", k); PlayerPrefs.Save();
                    Sfx.Play("tick");
                    foreach (var kv in modeBtns) Ui.SetOn(kv.Value, kv.Key == uiMode);
                    Draw();
                });
                modeBtns[key] = b; modeRow.Add(b);
            }
            Root.Add(Pages.Title("chat", "Chat", "Your conversations with Monosapiens.", modeRow));

            body = Ui.E("fill");
            Root.Add(body);

            BuildListCard();
            BuildThreadCard();
            BuildSideCard();
            BuildExtraHubCards();
            Draw();

            App.ChatOverride = text => { _ = Send(text); return true; };

            _ = BootLoad();
            Poll(async () => { if (!sending) await LoadMsgs(true); }, 4000);
            Poll(LoadAll, 20000);
        }

        public override void Unmount() => App.ChatOverride = null;
        public override void Refresh() => _ = LoadMsgs(false);

        async Task BootLoad()
        {
            await LoadAll();
            if (!Alive) return;
            Open(openId);
        }

        // ---------------------------------------------------------------------------------------- persistent cards
        void BuildListCard()
        {
            listCard = Ui.Card("ch-list");
            listHeadIcon = Ui.Ic("star", 18, "gold");
            listHeadTitle = Ui.L("Chat", "h3");
            var newBtn = Ui.Btn("", () => { Sfx.Play("tick"); _ = NewChat(); }, "btn icon", "plus");
            var searchBtn = Ui.Btn("", () => { Sfx.Play("tick"); searchField.Focus(); }, "btn icon", "search");
            var listHead = Ui.Row("head", listHeadIcon, listHeadTitle, Ui.Grow(), newBtn, searchBtn);
            searchField = Ui.Field("", "Search conversations…", false, "ch-search");
            searchField.RegisterValueChangedCallback(e => { q = (e.newValue ?? "").Trim().ToLowerInvariant(); RefreshListUI(); });
            var filterRow = Ui.Row("ch-filters");
            foreach (var (k, l) in new (string, string)[] { ("all", "All"), ("pinned", "Pinned"), ("chats", "Chats") })
            {
                var kk = k;
                var b = Ui.Pill(l, filter == kk, () => { filter = kk; Sfx.Play("tick"); RefreshListUI(); });
                filterBtns[k] = b; filterRow.Add(b);
            }
            itemsScroll = Ui.Scroll("ch-items");
            Ui.Put(listCard, listHead, searchField, filterRow, itemsScroll);
        }

        void BuildThreadCard()
        {
            threadCard = Ui.Card("fill ch-thread");
            chTopIc = Ui.Ic("bars", 20, "gold");
            chTitleLbl = Ui.L("Main", "h2");
            var moreBtn = Ui.Btn("•••", () => { Sfx.Play("tick"); Manage(); }, "btn icon ch-more");
            var top = Ui.Row("ch-top", chTopIc, chTitleLbl, Ui.Grow(), moreBtn);
            crumbsRow = Ui.Row("ch-crumbs");
            msgsScroll = Ui.Scroll("ch-msgs");
            suggRow = Ui.Row("ch-sugg");
            foreach (var s in new[] { "Summarise to 5 bullets", "List next actions", "What did we decide?", "Plan the next step" })
            {
                var ss = s;
                suggRow.Add(Ui.Btn(s, () => { Sfx.Play("tick"); App.Ask(ss); }, "pill", "star"));
            }
            Ui.Put(threadCard, top, crumbsRow, msgsScroll, suggRow);
        }

        void BuildSideCard()
        {
            sideCol = Ui.Scroll("ch-side");

            // "Context & Memory" (Hub: pill chips, View All →) / "Context for This Chat" (Classic: Active
            // Context + Memory & Knowledge subsections) — same underlying mentions, different mockup each mode.
            ctxCard = Ui.Card("ch-ctxcard");
            ctxHeadIcon = Ui.Ic("layers", 18, "gold");
            ctxHeadTitle = Ui.L("Context for This Chat", "h3");
            ctxHeadRight = Ui.E();
            var ctxHead = Ui.Row("head", ctxHeadIcon, ctxHeadTitle, Ui.Grow(), ctxHeadRight);
            ctxBody = Ui.Col();
            Ui.Put(ctxCard, ctxHead, ctxBody);

            actsCard = Ui.Card("", Ui.Head("zap", "Suggested Actions"));
            var actsList = Ui.Col();
            foreach (var (t, p) in new (string, string)[] {
                     ("Create follow-up tasks", "Create tasks from the action items in this conversation."),
                     ("Update related projects", "Update the projects linked to this conversation with what we just covered."),
                     ("Draft a follow-up email", "Draft a short follow-up email based on this conversation."),
                     ("Add to a project", "Link this conversation's outcomes to the right project.") })
            {
                var pp = p;
                var go = Ui.Btn("", () => { Sfx.Play("tick"); App.Ask(pp); }, "btn icon ch-act-go", "plus");
                actsList.Add(Ui.Row("mrow", Ui.Ic("checksq", 16, "gold"), Ui.L(t, "grow"), go));
            }
            Ui.Put(actsCard, actsList);

            agentsCard = Ui.Card("", Ui.Head("users", "Collaborate with Agents"));
            var agentsGrid = Ui.Row("ch-agentgrid");
            foreach (var (icon, t) in new (string, string)[] { ("target", "Strategy"), ("cube", "Product"), ("tool", "Tech"), ("send", "Comms") })
            {
                var prompt = $"Act as my {t.ToLowerInvariant()} advisor for this: ";
                var card = Ui.Col("ch-agent click", Ui.Ic(icon, 22, "gold"), Ui.L(t, "b"), Ui.L("Agent", "s"));
                card.AddToClassList("clickable"); card.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); App.Ask(prompt); });
                agentsGrid.Add(card);
            }
            Ui.Put(agentsCard, agentsGrid);
        }

        void BuildExtraHubCards()
        {
            workflowCard = Ui.Card("ch-workflow", Ui.Head("layers", "Message Workflow"));
            var row = Ui.Row("ch-wfrow");
            foreach (var (icon, label, sub, prompt) in new (string, string, string, string)[] {
                     ("checksq", "Capture", "Meetings · Notes · Ideas", "Capture notes and ideas from this chat into the vault"),
                     ("cube", "Process", "Summarise · Extract · Decide", "Summarise this chat and extract the key decisions"),
                     ("zap", "Execute", "Tasks · Projects · Calendar", "Turn this chat into tasks, calendar events and project updates") })
            {
                var p = prompt;
                var step = Ui.Col("ch-wfstep click", Ui.Ic(icon, 20, "gold"), Ui.L(label, "b"), Ui.L(sub, "s"));
                step.AddToClassList("clickable"); step.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); App.Ask(p); });
                row.Add(step);
            }
            Ui.Put(workflowCard, row);

            intelCard = Ui.Card("", Ui.Head("bars", "Conversation Intelligence"));
            intelStatsRow = Ui.Row("ch-intelrow");
            Ui.Put(intelCard, intelStatsRow);
        }

        // ---------------------------------------------------------------------------------------- layout
        void Draw()
        {
            body.Clear();
            if (uiMode == "hub")
            {
                body.Add(BuildChatRing());
                body.Add(BuildQuickChatRow());
            }
            var grid = Ui.Row("cols ch-grid");
            grid.Add(listCard); grid.Add(threadCard); grid.Add(sideCol);
            body.Add(grid);

            listHeadTitle.text = uiMode == "hub" ? "Conversations" : "Chat";
            listHeadIcon.Set(uiMode == "hub" ? "layers" : "star");

            // side panel order per mockup: Hub = Context & Memory, Message Workflow, Suggested Actions,
            // Conversation Intelligence. Classic = Context for This Chat, Suggested Actions, Collaborate with Agents.
            sideCol.Clear();
            sideCol.Add(ctxCard);
            if (uiMode == "hub") { sideCol.Add(workflowCard); sideCol.Add(actsCard); sideCol.Add(intelCard); }
            else { sideCol.Add(actsCard); sideCol.Add(agentsCard); }

            RefreshListUI();
            DrawMsgs(null);
            DrawSide();
            UpdateIntel();
        }

        VisualElement BuildChatRing()
        {
            var stage = Ui.E("ch-ringstage");
            var glow = Ui.E("ch-ring-glow"); Gfx.Bg(glow, Gfx.Glow(220, 1.7f)); stage.Add(glow);
            stage.Add(Ui.Avatar(104));
            stage.Add(Ui.Col("ch-ringlabel", Ui.L("Chat", "h3 center"), Ui.L("Your AI Thought Partner", "s center")));

            // fixed halo arc (not a full circle) so the lower-centre stays clear for the avatar label, per mockup.
            var modules = new (float x, float y, string icon, string title, string sub, string prompt)[]
            {
                (50, 4, "target", "Strategy", "Big Picture", "Let's talk strategy. Here's what's on my mind: "),
                (20, 15, "user", "People", "Team & Talent", "Help me with people and relationships: "),
                (80, 15, "briefcase", "Business", "Growth & Ops", "Help me with business and operations: "),
                (6, 44, "clipboard", "Projects", "Execution", "Help me with my projects: "),
                (94, 44, "stack", "Finance", "Investment & P&L", "Help me with finance and investments: "),
                (22, 73, "book", "Knowledge", "Notes & Insights", "Help me find something in my knowledge base: "),
                (78, 73, "heart", "Personal", "Health & Life", "Help me with my personal health and life: "),
            };
            foreach (var (x, y, icon, title, sub, prompt) in modules)
            {
                var mod = Ui.Row("ch-ringmod click", Ui.Ic(icon, 18, "gold"), Ui.Col("", Ui.L(title, "ch-ringmod-title"), Ui.L(sub, "s")));
                mod.style.left = Length.Percent(x); mod.style.top = Length.Percent(y);
                var p = prompt;
                mod.AddToClassList("clickable"); mod.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); App.Ask(p); });
                stage.Add(mod);
            }
            return stage;
        }

        VisualElement BuildQuickChatRow()
        {
            var card = Ui.Card("ch-quick", Ui.Head("star", "Quick Chat", null, "Start with a template"));
            var row = Ui.Row("ch-quickrow");
            foreach (var (label, icon, prefix) in new (string, string, string)[] {
                     ("Summarise", "bars", "Summarise: "), ("Draft", "clip", "Draft a reply: "), ("Plan", "target", "Plan: "),
                     ("Analyse", "search", "Analyse: "), ("Brainstorm", "bulb", "Brainstorm ideas for: "), ("Translate", "wave", "Translate this to: ") })
            {
                var p = prefix;
                row.Add(Ui.Btn(label, () => { Sfx.Play("tick"); App.Ask(p); }, "btn", icon));
            }
            Ui.Put(card, row);
            return card;
        }

        void UpdateIntel()
        {
            if (uiMode != "hub") return;
            intelStatsRow.Clear();
            var text = string.Join(" ", msgs.Select(m => (string)m["content"] ?? "")).ToLowerInvariant();
            int peopleHits = people.Count(p => { var nm = (string)p["name"]; return !string.IsNullOrEmpty(nm) && text.Contains(nm.ToLowerInvariant().Split(' ')[0]); });
            int projHits = projects.Count(pj => { var nm = (string)pj["name"]; return !string.IsNullOrEmpty(nm) && text.Contains(nm.ToLowerInvariant()); });
            void Stat(int n, string label, Action go)
            {
                var t = Ui.Col("ch-intel-tile click", Ui.L(n.ToString(), "h3"), Ui.L(label, "s"));
                t.AddToClassList("clickable"); t.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); go(); });
                intelStatsRow.Add(t);
            }
            Stat(SUGG_ACTIONS_COUNT, "Actions Extracted", () => App.Ask("Create tasks from the action items in this conversation."));
            Stat(projHits, "Projects Linked", () => Router.Go("projects"));
            Stat(peopleHits, "People Involved", () => Router.Go("people"));
        }

        // ---------------------------------------------------------------------------------------- data
        async Task LoadAll()
        {
            var lc = await Api.Get("/api/chats");
            if (!Alive) return;
            if (lc.ok) { mainInfo = lc["main"] as JObject; chats = (lc["chats"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>(); }
            var p = await Api.Get("/api/vault/people");
            if (!Alive) return;
            people = p.ok ? (p["people"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            var pr = await Api.Get("/api/vault/projects");
            if (!Alive) return;
            projects = pr.ok ? (pr["projects"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            var n = await Api.Get("/api/vault/notes");
            if (!Alive) return;
            notes = n.ok ? (n["notes"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>() : new List<JObject>();
            RefreshListUI(); DrawSide(); UpdateIntel();
        }

        async Task LoadMsgs(bool quiet)
        {
            var r = await Api.Get($"/api/chats/{Api.Q(openId)}/messages");
            if (!Alive) return;
            if (!r.ok) { if (r.status == 404) Open("main"); return; }
            var arr = (r["messages"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var last = arr.Count > 0 ? (string)arr[^1]["content"] ?? "" : "";
            var sig = arr.Count + ":" + last.Length;
            if (quiet && sig == msgsSig) return;
            msgs = arr; msgsSig = sig;
            DrawMsgs(null); DrawSide(); UpdateIntel();
        }

        void Open(string id)
        {
            openId = id; msgs = new(); msgsSig = "";
            RefreshListUI();
            _ = LoadMsgs(false);
        }

        async Task NewChat()
        {
            var r = await Api.Post("/api/chats", new JObject { ["title"] = "New chat" });
            if (!Alive) return;
            if (!r.ok) { Toasts.Show(r.message, true); return; }
            await LoadAll();
            if (!Alive) return;
            Open((string)r["id"]);
        }

        async Task Send(string text)
        {
            text = (text ?? "").Trim();
            if (text == "" || sending) return;
            sending = true;
            DrawMsgs(text);
            var r = openId == "main" ? await Api.Post("/api/chat", new JObject { ["input"] = text })
                                      : await Api.Post($"/api/chats/{Api.Q(openId)}/send", new JObject { ["input"] = text });
            sending = false;
            if (!Alive) return;
            if (!r.ok) Toasts.Show(string.IsNullOrEmpty(r.message) ? "Monosapiens didn't answer." : r.message, true);
            await LoadMsgs(false);
            if (!Alive) return;
            await LoadAll();
        }

        // ---------------------------------------------------------------------------------------- list / thread / side
        static string IconFor(string s)
        {
            int sum = 0; foreach (var ch in s ?? "") sum += ch;
            return ICONS[((sum % ICONS.Length) + ICONS.Length) % ICONS.Length];
        }

        static double ParseNum(JToken t)
        {
            if (t == null) return 0;
            return double.TryParse(t.ToString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var d) ? d : 0;
        }

        static string WhenTs(JToken tok)
        {
            double ts = ParseNum(tok);
            if (ts <= 0) return "";
            var d = DateTimeOffset.FromUnixTimeMilliseconds((long)(ts * 1000)).LocalDateTime;
            var days = Math.Round((DateTime.Now - d).TotalDays);
            if (days < 1) return d.ToString("HH:mm");
            if (days < 2) return "Yesterday";
            return d.ToString("d MMM");
        }

        static string ViaLabel(string via) => via switch { "telegram" => "📱 Telegram", "hud" => "🖥 HUD", "voice" => "🎙 Voice", _ => via };

        void RefreshListUI()
        {
            itemsScroll.Clear();
            var filteredChats = chats.Where(c => q == "" || ((string)c["title"] ?? "").ToLowerInvariant().Contains(q)).ToList();
            if (filter != "chats")
            {
                itemsScroll.Add(Ui.L("Pinned (1)", "menu-group"));
                if (mainInfo != null) itemsScroll.Add(BuildChatItem(mainInfo, true));
            }
            if (filter != "pinned")
            {
                itemsScroll.Add(Ui.L($"Recent ({filteredChats.Count})", "menu-group"));
                if (filteredChats.Count == 0) itemsScroll.Add(Ui.Note(q != "" ? "No chats match." : "Start a chat for a topic: a trip, a plan, a decision."));
                else foreach (var c in filteredChats) itemsScroll.Add(BuildChatItem(c, false));
            }
            foreach (var kv in filterBtns) Ui.SetOn(kv.Value, kv.Key == filter);

            var cur = openId == "main" ? mainInfo : chats.FirstOrDefault(c => (string)c["id"] == openId);
            chTitleLbl.text = cur != null ? (string)cur["title"] : "Chat";
            chTopIc.Set(openId == "main" ? "star" : IconFor(cur != null ? (string)cur["title"] : ""));
            crumbsRow.Clear();
            if (openId == "main") foreach (var t in new[] { "HUD", "Voice", "Telegram" }) crumbsRow.Add(Ui.Tag(t));
            else { crumbsRow.Add(Ui.Tag("Separate chat")); crumbsRow.Add(Ui.Tag("Shares memory")); }
        }

        VisualElement BuildChatItem(JObject c, bool pinned)
        {
            var id = (string)c["id"];
            var row = Ui.Row("mrow click" + (id == openId ? " on" : ""),
                Ui.Ic(pinned ? "star" : IconFor((string)c["title"]), 16, "gold"),
                Ui.Col("grow", Ui.L((string)c["title"], "b"), Ui.L(pinned ? "HUD · voice · Telegram" : $"{(int?)c["messages"] ?? 0} messages", "s")),
                Ui.L(pinned ? "📌" : WhenTs(c["updated"]), "s"));
            row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Open(id); });
            return row;
        }

        void DrawMsgs(string pending)
        {
            msgsScroll.Clear();
            var rows = msgs.Where(m => !string.IsNullOrEmpty((string)m["content"])).ToList();
            if (rows.Count == 0 && pending == null)
                msgsScroll.Add(Ui.Note(openId == "main" ? "Say hello. This is the same conversation as voice and Telegram." : "Ask anything. Monosapiens knows what you've told it elsewhere."));
            foreach (var m in rows)
            {
                bool user = (string)m["role"] == "user";
                var tStr = WhenTs(m["ts"]);
                if (tStr == "" && ParseNum(m["ts"]) > 0) tStr = DateTimeOffset.FromUnixTimeMilliseconds((long)(ParseNum(m["ts"]) * 1000)).LocalDateTime.ToString("HH:mm");
                if (user)
                {
                    var via = (string)m["via"];
                    var meta = (via != null ? ViaLabel(via) + " · " : "") + tStr + " ✓✓";
                    var bub = Ui.Col("ch-bub", Ui.L((string)m["content"], "ch-bub-text"), Ui.L(meta, "s"));
                    msgsScroll.Add(Ui.Row("ch-me", bub));
                }
                else
                {
                    var who = Ui.Row("", Ui.L("Monosapiens", "b"), Ui.Tag("AI Chief of Staff"));
                    var bub = Ui.Col("ch-bub", who, Ui.L((string)m["content"], "ch-bub-text"));
                    msgsScroll.Add(Ui.Row("ch-ai", Ui.Avatar(34), bub));
                }
            }
            if (pending != null)
            {
                msgsScroll.Add(Ui.Row("ch-me", Ui.Col("ch-bub", Ui.L(pending, "ch-bub-text"), Ui.L("now", "s"))));
                msgsScroll.Add(Ui.Row("ch-ai", Ui.Avatar(34), Ui.Col("ch-bub", Ui.L("thinking…", "ch-bub-text"))));
            }
            msgsScroll.schedule.Execute(() => msgsScroll.scrollOffset = new Vector2(0, float.MaxValue)).StartingIn(10);
        }

        VisualElement Ctx(string icon, string title, string tag, string go)
        {
            var row = Ui.Row("mrow click", Ui.Ic(icon, 16, "gold"), Ui.L(title, "grow"));
            if (tag != null) row.Add(Ui.Tag(tag));
            row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); Router.Go(go); });
            return row;
        }

        VisualElement ChipItem(string icon, string label, Action go)
        {
            var c = Ui.Row("ch-chip click", Ui.Ic(icon, 14, "gold"), Ui.L(label, "s"));
            c.AddToClassList("clickable"); c.RegisterCallback<ClickEvent>(ev => { Sfx.Play("tick"); go(); });
            return c;
        }

        void DrawSide()
        {
            var text = string.Join(" ", msgs.Select(m => (string)m["content"] ?? "")).ToLowerInvariant();
            var hitsP = people.Where(p => { var nm = (string)p["name"]; return !string.IsNullOrEmpty(nm) && text.Contains(nm.ToLowerInvariant().Split(' ')[0]); }).Take(4).ToList();
            var hitsJ = projects.Where(pj => { var nm = (string)pj["name"]; return !string.IsNullOrEmpty(nm) && text.Contains(nm.ToLowerInvariant()); }).Take(4).ToList();
            var hitsN = notes.Where(n => { var ti = (string)n["title"]; return !string.IsNullOrEmpty(ti) && text.Contains(ti.ToLowerInvariant().Substring(0, Math.Min(12, ti.Length))); }).Take(3).ToList();

            ctxBody.Clear();
            ctxHeadRight.Clear();
            if (uiMode == "hub")
            {
                ctxHeadTitle.text = "Context & Memory";
                ctxHeadIcon.Set("layers");
                ctxHeadRight.Add(Ui.Btn("View All →", () => { Sfx.Play("tick"); Router.Go("knowledge"); }, "link"));
                var chips = Ui.Row("ch-ctx-chips");
                foreach (var pj in hitsJ) chips.Add(ChipItem("cube", (string)pj["name"], () => Router.Go("projects")));
                foreach (var p in hitsP) chips.Add(ChipItem("user", (string)p["name"], () => Router.Go("people")));
                foreach (var n in hitsN) chips.Add(ChipItem("book", (string)n["title"], () => Router.Go("knowledge")));
                if (chips.childCount > 0) ctxBody.Add(chips);
                else ctxBody.Add(Ui.Note("People, projects and notes you mention here show up as context chips."));
            }
            else
            {
                ctxHeadTitle.text = "Context for This Chat";
                ctxHeadIcon.Set("layers");
                ctxHeadRight.Add(Ui.Btn("", () => { Sfx.Play("tick"); _ = LoadAll(); }, "btn icon", "refresh"));
                ctxBody.Add(Ui.L($"Active Context ({hitsP.Count + hitsJ.Count})", "ch-subhead"));
                if (hitsP.Count + hitsJ.Count > 0)
                {
                    foreach (var pj in hitsJ) ctxBody.Add(Ctx("clipboard", (string)pj["name"], "Project", "projects"));
                    foreach (var p in hitsP) ctxBody.Add(Ctx("user", (string)p["name"], "Person", "people"));
                }
                else ctxBody.Add(Ui.Note("People and projects you mention here show up as context."));
                ctxBody.Add(Ui.L("Memory & Knowledge", "ch-subhead"));
                if (hitsN.Count > 0) foreach (var n in hitsN) ctxBody.Add(Ctx("book", (string)n["title"], null, "knowledge"));
                else ctxBody.Add(Ui.Note("Related notes from your vault appear here."));
            }
        }

        void Manage()
        {
            var id = openId;
            var c = id == "main" ? mainInfo : chats.FirstOrDefault(x => (string)x["id"] == id);
            if (c == null) return;
            var fields = new List<DrawerField> { new DrawerField { id = "title", label = "Name", value = (string)c["title"] } };
            Func<Task> onDelete = id != "main" ? async () =>
            {
                var r = await Api.Delete($"/api/chats/{Api.Q(id)}");
                if (!Alive) return;
                if (!r.ok) { Toasts.Show(r.message, true); return; }
                Toasts.Show("Chat deleted");
                await LoadAll();
                if (!Alive) return;
                Open("main");
            } : null;
            Action<VisualElement> extra = id == "main" ? (b => b.Add(Ui.Note("Main can be renamed but not deleted: your voice and Telegram share it."))) : (Action<VisualElement>)null;

            Drawer.Open("Chat settings", fields, async vals =>
            {
                var title = (vals["title"] ?? "").Trim();
                if (title == "") { Toasts.Show("Give the chat a name.", true); return false; }
                var r = await Api.Patch($"/api/chats/{Api.Q(id)}", new JObject { ["title"] = title });
                if (!Alive) return true;
                if (!r.ok) { Toasts.Show(r.message, true); return false; }
                Toasts.Show("Renamed");
                await LoadAll();
                return true;
            },
            onDelete: onDelete, deleteLabel: "Delete",
            deleteConfirm: onDelete != null ? $"Delete \"{(string)c["title"]}\"? What Monosapiens learned stays in its memory." : null,
            extra: extra);
        }
    }
}
