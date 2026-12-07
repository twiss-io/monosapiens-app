// Daily Check-in (docs/design-refs/checkin.png, docs/design-refs/v1/checkin.jpg): Morning/Evening ritual
// checklists (state kept in PlayerPrefs per day — no server field exists for this), mood + energy, "What
// happened today?", an honest Habits empty state, today's per-pillar XP from LifeState.Data["activity"], the
// real check-in streak, Today's Progress computed from the actual checklist state, and Complete Check-in, which
// writes "Check-in: feeling X. Energy N/10." + the free-text line into today's journal (same shape as Life OS's
// own check-in in v0 lifeos.js) via PUT /api/vault/journal/{day}. The mockup's "Daily Completion Reward" invents
// specific XP numbers with no backend behind them; we show what's actually true instead (streak kept, Monosapiens
// logs XP once it hears about the day) rather than fabricate figures.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class CheckinPage : Page
    {
        static readonly string[] PICON = { "compass", "eye", "heart", "clock", "users", "bookopen", "briefcase", "award", "trend", "stack", "leaf", "tree" };
        static readonly string[] MORNING = { "Check in mood & energy", "Review today's top priorities", "Set daily intention" };
        static readonly string[] EVENING = { "What happened today?", "Wins, lessons & takeaways", "Reset & prepare for tomorrow" };

        string mood;
        int energy = 7;
        TextField whatField;
        Button completeBtn;
        VisualElement morningProgressBar, eveningProgressBar, pillarReflectionBody, rewardBody, streakDotsRow;
        Label morningProgressLabel, eveningProgressLabel, checkinStatusLabel, streakDaysLabel;

        public override void Mount()
        {
            Root.Add(Pages.Title("checkc", "Daily Check-in", "Your daily rhythm with Monosapiens."));

            var shell = Ui.Row("ci-shell fill");
            Root.Add(shell);

            var main = Ui.Scroll("ci-main");
            main.Add(Ui.L("Today's Ritual", "h2"));
            main.Add(Ui.L("Two moments. A clearer you.", "sub"));
            main.Add(BuildHero());
            main.Add(BuildMoodEnergyRow());
            main.Add(BuildWhatHappened());
            var bottomRow = Ui.Row("ci-bottom-row");
            bottomRow.Add(BuildHabitsCard());
            bottomRow.Add(BuildPillarReflectionCard());
            main.Add(bottomRow);
            main.Add(BuildCompleteRow());

            var side = Ui.Col("ci-side");
            side.Add(BuildStreakCard());
            side.Add(BuildProgressCard());
            side.Add(BuildRewardCard());

            shell.Add(main);
            shell.Add(side);

            UpdateProgress();
            Refresh();
            _ = LoadTodayJournal();
        }

        public override void Refresh()
        {
            RenderStreak();
            RenderPillarReflection();
        }

        // ---------------------------------------------------------------------------------------------- rituals
        VisualElement BuildHero()
        {
            var row = Ui.Row("ci-hero");
            row.Add(RitualCard("sun", "Morning Ritual", "Set intention. Align focus. Start strong.", "morning", MORNING));
            row.Add(Ui.Col("ci-hero-center", Ui.Avatar(100),
                Ui.Card("ci-today", Ui.Ic("calendar", 16, "gold"), Ui.L("Today", "b"), Ui.L(DateTime.Today.ToString("d MMM yyyy"), "s"))));
            row.Add(RitualCard("clock", "Evening Ritual", "Reflect. Capture wins. Close well.", "evening", EVENING));
            return row;
        }

        VisualElement RitualCard(string icon, string title, string sub, string ritualKey, string[] items)
        {
            var card = Ui.Card("ci-ritual");
            Ui.Put(card, Ui.Row("ci-ritual-head", Ui.Ic(icon, 20, "gold"), Ui.Col("", Ui.L(title, "h3"), Ui.L(sub, "s"))));
            for (int i = 0; i < items.Length; i++)
            {
                int idx = i;
                bool done = GetDone(ritualKey, idx);
                var checkEl = Ui.E("check" + (done ? " on" : ""));
                var row = Ui.Row("mrow ci-ritual-row", checkEl, Ui.L(items[idx], "grow"));
                row.AddToClassList("clickable"); row.RegisterCallback<ClickEvent>(ev =>
                {
                    Sfx.Play("tick");
                    bool now = !GetDone(ritualKey, idx);
                    SetDone(ritualKey, idx, now);
                    checkEl.EnableInClassList("on", now);
                    UpdateProgress();
                });
                Ui.Put(card, row);
            }
            return card;
        }

        static string Key(string ritual, int i) => $"ms.checkin.{DateTime.Today:yyyy-MM-dd}.{ritual}.{i}";
        static bool GetDone(string ritual, int i) => PlayerPrefs.GetInt(Key(ritual, i), 0) == 1;
        static void SetDone(string ritual, int i, bool v) { PlayerPrefs.SetInt(Key(ritual, i), v ? 1 : 0); PlayerPrefs.Save(); }
        static int CountDone(string ritual, int n) { int c = 0; for (int i = 0; i < n; i++) if (GetDone(ritual, i)) c++; return c; }

        // ---------------------------------------------------------------------------------------------- mood / energy / notes
        VisualElement BuildMoodEnergyRow()
        {
            var row = Ui.Row("ci-mood-energy");

            var moodCard = Ui.Card("ci-mood-card", Ui.Head("smile", "How are you feeling today?"));
            var moodRow = Ui.Row("ci-mood-row");
            var moodBtns = new List<Button>();
            foreach (var m in new[] { "Low", "Okay", "Good", "Great", "Peak" })
            {
                var mm = m;
                var b = Ui.Pill(m, false, null);
                b.clicked += () => { Sfx.Play("tick"); mood = mm; foreach (var bb in moodBtns) Ui.SetOn(bb, bb == b); };
                moodBtns.Add(b);
                moodRow.Add(b);
            }
            Ui.Put(moodCard, moodRow);

            var energyCard = Ui.Card("ci-energy-card", Ui.Head("zap", "Energy Level"));
            var slider = new SliderInt(0, 10) { value = energy };
            Ui.Cls(slider, "ci-energy-slider");
            var energyLabel = Ui.L($"{energy * 10}%", "b");
            slider.RegisterValueChangedCallback(e => { energy = e.newValue; energyLabel.text = $"{e.newValue * 10}%"; });
            Ui.Put(energyCard, Ui.Row("ci-energy-row", slider, energyLabel));

            row.Add(moodCard);
            row.Add(energyCard);
            return row;
        }

        VisualElement BuildWhatHappened()
        {
            var card = Ui.Card("ci-happened", Ui.Head("star", "What happened today?"));
            whatField = Ui.Field("", "Share wins, progress, challenges or anything on your mind…", true, "ci-what");
            Ui.Put(card, whatField);
            return card;
        }

        VisualElement BuildHabitsCard()
        {
            var card = Ui.Card("ci-habits fill", Ui.Head("target", "Habits"));
            Ui.Put(card, Ui.Note("No habits yet. Tell Monosapiens one to track (\"I want to work out 4 times a week\") and it shows here."),
                Ui.Btn("Tell Monosapiens a habit →", () => { Sfx.Play("tick"); App.Ask("I want to track a habit: "); }, "link"));
            return card;
        }

        VisualElement BuildPillarReflectionCard()
        {
            var card = Ui.Card("ci-pillars fill", Ui.Head("layers", "Pillar Reflection", null, "Today's XP by pillar"));
            pillarReflectionBody = Ui.Row("ci-pillar-row");
            Ui.Put(card, pillarReflectionBody);
            return card;
        }

        void RenderPillarReflection()
        {
            if (pillarReflectionBody == null) return;
            pillarReflectionBody.Clear();
            var life = LifeState.Data;
            var activity = (life?["activity"] as JArray)?.OfType<JObject>().ToList() ?? new List<JObject>();
            var todayStr = DateTime.Today.ToString("yyyy-MM-dd");
            var byPillar = new Dictionary<string, int>();
            foreach (var e in activity)
            {
                var ts = (string)e["ts"] ?? "";
                if (!ts.StartsWith(todayStr)) continue;
                foreach (var pid in (e["pillars"] as JArray)?.Select(x => (string)x) ?? Enumerable.Empty<string>())
                    byPillar[pid] = byPillar.GetValueOrDefault(pid) + ((int?)e["xp"] ?? 0);
            }
            var pillars = LifeState.Pillars.OfType<JObject>().ToList();
            bool any = false;
            for (int i = 0; i < pillars.Count; i++)
            {
                var p = pillars[i];
                string pid = (string)p["id"];
                if (pid == null || !byPillar.TryGetValue(pid, out var xp)) continue;
                any = true;
                pillarReflectionBody.Add(Ui.Col("ci-pillar-chip", Ui.Ic(PICON[i % PICON.Length], 18, "gold"),
                    Ui.L(((string)p["title"] ?? "").Split(' ')[0], "s"), Ui.L($"+{xp} XP", "b")));
            }
            if (!any) pillarReflectionBody.Add(Ui.Note("Nothing logged against a pillar yet today."));
        }

        // ---------------------------------------------------------------------------------------------- side column
        VisualElement BuildStreakCard()
        {
            var card = Ui.Card("ci-streak", Ui.Head("zap", "Your Streak"));
            streakDaysLabel = Ui.L("0", "ci-streak-num");
            streakDotsRow = Ui.Row("ci-streak-dots");
            Ui.Put(card, streakDaysLabel, Ui.L("Days", "s"), streakDotsRow);
            return card;
        }

        void RenderStreak()
        {
            if (streakDaysLabel == null) return;
            var life = LifeState.Data;
            int days = (int?)life?["streak"]?["days"] ?? 0;
            streakDaysLabel.text = days.ToString();
            streakDotsRow.Clear();
            var last9 = (life?["streak"]?["last9"] as JArray)?.Select(x => (bool?)x == true).ToList();
            if (last9 == null || last9.Count == 0) last9 = Enumerable.Repeat(false, 9).ToList();
            foreach (var on in last9) streakDotsRow.Add(Ui.E("sdot" + (on ? " on" : "")));
        }

        VisualElement BuildProgressCard()
        {
            var card = Ui.Card("ci-progress", Ui.Head("trend", "Today's Progress"));
            morningProgressLabel = Ui.L("0 / 0", "s");
            morningProgressBar = Ui.Bar(0);
            eveningProgressLabel = Ui.L("0 / 0", "s");
            eveningProgressBar = Ui.Bar(0);
            checkinStatusLabel = Ui.L("Not yet", "s");
            Ui.Put(card,
                Ui.Col("ci-progress-row", Ui.Row("", Ui.L("Morning Ritual", "grow"), morningProgressLabel), morningProgressBar),
                Ui.Col("ci-progress-row", Ui.Row("", Ui.L("Evening Ritual", "grow"), eveningProgressLabel), eveningProgressBar),
                Ui.Row("mrow", Ui.L("Check-in", "grow"), checkinStatusLabel));
            return card;
        }

        void UpdateProgress()
        {
            if (morningProgressBar == null) return;
            int mDone = CountDone("morning", MORNING.Length), eDone = CountDone("evening", EVENING.Length);
            int mPct = MORNING.Length > 0 ? mDone * 100 / MORNING.Length : 0;
            int ePct = EVENING.Length > 0 ? eDone * 100 / EVENING.Length : 0;
            Ui.SetBar(morningProgressBar, mPct); morningProgressLabel.text = $"{mDone} / {MORNING.Length}";
            Ui.SetBar(eveningProgressBar, ePct); eveningProgressLabel.text = $"{eDone} / {EVENING.Length}";
        }

        VisualElement BuildRewardCard()
        {
            var card = Ui.Card("ci-reward", Ui.Head("star", "Daily Completion Reward"));
            rewardBody = Ui.Col("");
            Ui.Put(card, rewardBody);
            RenderReward(false);
            return card;
        }

        void RenderReward(bool done)
        {
            rewardBody.Clear();
            if (done)
            {
                rewardBody.Add(Ui.Row("mrow", Ui.Ic("check", 16, "ok"), Ui.L("Daily Check-in Complete!", "grow b")));
                rewardBody.Add(Ui.Note("Well done. Consistency creates compounding growth. Monosapiens logs the XP once it reads your day."));
            }
            else
            {
                rewardBody.Add(Ui.Note("Completing your check-in keeps your streak alive and gives Monosapiens the context to log your XP for today."));
            }
        }

        // ---------------------------------------------------------------------------------------------- complete
        VisualElement BuildCompleteRow()
        {
            completeBtn = Ui.Primary("✓ Complete Check-in", null);
            completeBtn.AddToClassList("ci-complete-btn");
            completeBtn.clicked += CompleteCheckin;
            return Ui.Row("ci-complete-row", Ui.Grow(), completeBtn);
        }

        async void CompleteCheckin()
        {
            Sfx.Play("tick");
            if (mood == null) { Toasts.Show("Pick how you're feeling first.", true); return; }
            completeBtn.SetEnabled(false);
            var day = DateTime.Today.ToString("yyyy-MM-dd");
            var cur = await Api.Get("/api/vault/journal/" + day);
            if (!Alive) return;
            var prev = cur.ok ? (string)cur["body"] ?? "" : "";
            var lines = new List<string> { $"Check-in: feeling {mood.ToLowerInvariant()}. Energy {energy}/10." };
            if (!string.IsNullOrWhiteSpace(whatField.value)) lines.Add(whatField.value.Trim());
            var addition = string.Join("\n", lines) + "\n";
            var newBody = (prev.Length > 0 ? prev.TrimEnd() + "\n\n" : "") + addition;
            var res = await Api.Put("/api/vault/journal/" + day, new JObject { ["body"] = newBody, ["version"] = cur.ok ? cur["version"] : (JToken)"0" });
            if (!Alive) return;
            completeBtn.SetEnabled(true);
            Toasts.Show(res.ok ? "Checked in. Today counts toward your streak." : res.message, !res.ok);
            if (res.ok)
            {
                Sfx.Play("achievement");
                World.Pulse(1.4f);
                RenderReward(true);
                checkinStatusLabel.text = "Done";
                await LifeState.Load();
            }
        }

        async Task LoadTodayJournal()
        {
            var day = DateTime.Today.ToString("yyyy-MM-dd");
            var r = await Api.Get("/api/vault/journal/" + day);
            if (!Alive) return;
            bool already = r.ok && Regex.IsMatch((string)r["body"] ?? "", "^Check-in:", RegexOptions.Multiline | RegexOptions.IgnoreCase);
            if (already) { RenderReward(true); checkinStatusLabel.text = "Done"; }
        }
    }
}
