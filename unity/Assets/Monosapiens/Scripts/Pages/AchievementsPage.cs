// Achievement Vault: the same Achievements/Context the game moments use, so what's earned here matches what pops
// up as a celebration elsewhere. Earned badges replay their celebration; locked badges ask Monosapiens how to earn
// them. Mockup: docs/design-refs/v1/game-moments-2.jpg (Achievement Vault panel).
using System.Collections.Generic;
using System.Linq;
using UnityEngine.UIElements;

namespace Monosapiens
{
    public class AchievementsPage : Page
    {
        List<Achievement> all = new();
        string tab = "all";
        VisualElement tabsHost, grid;

        public override void Mount()
        {
            Root.Add(Pages.Title("award", "Achievement Vault", "Your journey of growth and milestones."));
            tabsHost = Ui.Row("av-tabs-host");
            Root.Add(tabsHost);
            grid = Ui.Scroll("av-grid-host");
            Root.Add(grid);
            Root.Add(Pages.Loading());
            _ = Load();
        }

        public override void Refresh() => _ = Load();

        async System.Threading.Tasks.Task Load()
        {
            var ctx = await Moments.Context();
            if (!Alive) return;
            all = Moments.Achievements(ctx);
            Render();
        }

        void Render()
        {
            if (Root.childCount > 0 && Root[Root.childCount - 1] is VisualElement last && last.ClassListContains("empty")) Root.Remove(last);

            tabsHost.Clear();
            int C(System.Func<Achievement, bool> f) => all.Count(f);
            tabsHost.Add(Pages.Tabs(new List<(string, string)> {
                ("all", $"All ({C(_ => true)})"), ("earned", $"Earned ({C(a => a.got)})"), ("locked", $"Locked ({C(a => !a.got)})"),
                ("common", "Common"), ("rare", "Rare"), ("epic", "Epic"), ("legendary", "Legendary"),
            }, tab, k => { tab = k; RenderGrid(); }, out _));

            RenderGrid();
        }

        void RenderGrid()
        {
            grid.Clear();
            var inner = Ui.E("av-grid");
            IEnumerable<Achievement> list = tab switch
            {
                "earned" => all.Where(a => a.got),
                "locked" => all.Where(a => !a.got),
                "common" or "rare" or "epic" or "legendary" => all.Where(a => a.rarity == tab),
                _ => all,
            };
            var arr = list.ToList();
            if (arr.Count == 0) { inner.Add(Ui.Empty("Nothing here", "Nothing matches this filter yet.", "award")); grid.Add(inner); return; }
            foreach (var a in arr)
            {
                var icon = Ui.E("av-icon r-" + a.rarity, Moments.Medal(a, 76, a.got));
                var card = Ui.Card("av-card" + (a.got ? "" : " locked"),
                    Ui.Row("av-card-top", icon, Ui.Grow(), Ui.Tag(a.rarity.ToUpperInvariant(), "r-" + a.rarity + " av-rarity")),
                    Ui.L(a.name, "h3 av-name"), Ui.L(a.sub, "s av-sub"),
                    Ui.Tag(a.got ? "Earned" : "Locked", a.got ? "ok" : "bad"));
                card.AddToClassList("clickable"); card.RegisterCallback<ClickEvent>(ev =>
                {
                    Sfx.Play("tick");
                    if (a.got) Moments.ShowAchievement(a, all);
                    else App.Ask($"How do I earn the achievement \"{a.name}\" ({a.sub})?");
                });
                inner.Add(card);
            }
            grid.Add(inner);
        }
    }
}
