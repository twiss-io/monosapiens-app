// Pages still being rebuilt for v1. Each moves to its own file when it's done.
namespace Monosapiens
{
    public class ChatPage : SoonPage { public ChatPage() : base("chat", "Chat", "Your conversations with Monosapiens.") { } }
    public class CheckinPage : SoonPage { public CheckinPage() : base("checkc", "Daily Check-in", "Morning and evening rituals.") { } }
    public class LifeOsPage : SoonPage { public LifeOsPage() : base("sun", "Life OS", "Your personal operating system for a balanced life.") { } }
    public class ChroniclePage : SoonPage { public ChroniclePage() : base("bookopen", "Timeline / Chronicle", "A living story of your journey.") { } }
    public class BusinessPage : SoonPage { public BusinessPage() : base("briefcase", "Business", "Ecosystem Command Centre") { } }
    public class ProjectsPage : SoonPage { public ProjectsPage() : base("clipboard", "Projects", "Plan · Execute · Deliver · Scale") { } }
    public class CalendarPage : SoonPage { public CalendarPage() : base("calendar", "Calendar", "Your time, priorities and commitments.") { } }
    public class TasksPage : SoonPage { public TasksPage() : base("checksq", "Tasks", "Turn plans into action.") { } }
    public class PeoplePage : SoonPage { public PeoplePage() : base("user", "People", "Your network, teams and relationships.") { } }
    public class KnowledgePage : SoonPage { public KnowledgePage() : base("book", "Knowledge Fog", "A living map of what Monosapiens knows.") { } }
    public class AutomationsPage : SoonPage { public AutomationsPage() : base("clock", "Automations", "Things Monosapiens does on its own.") { } }
    public class CommandPage : SoonPage { public CommandPage() : base("sliders", "Command Centre", "Operations, approvals and live activity.") { } }
    public class PluginsPage : SoonPage { public PluginsPage() : base("cube", "Plugins", "Your skills, tools and connections.") { } }
    public class GuildPage : SoonPage { public GuildPage() : base("users", "AI Agent Guild", "Your specialist AI team.") { } }
    public class SettingsPage : SoonPage { public SettingsPage() : base("gear", "Settings", "Your profile, connections and the engine room.") { } }
}
