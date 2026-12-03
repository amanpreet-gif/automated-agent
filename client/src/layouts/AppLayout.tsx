import {
  Bell, History, Inbox as InboxIcon, LayoutDashboard, ListChecks, LogOut, Menu, MessageSquare, Moon, Plug, Settings, Sun, Workflow, X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { cx } from "../components/ui";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";
import { useInbox } from "../hooks/useInbox";
import { useNotifications } from "../hooks/useNotifications";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/chat", label: "Assistant", icon: MessageSquare },
  { to: "/tasks", label: "Tasks", icon: ListChecks },
  { to: "/automations", label: "Automations", icon: Workflow },
  { to: "/integrations", label: "Integrations", icon: Plug },
  { to: "/inbox", label: "Smart Inbox", icon: InboxIcon },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/activity", label: "Activity", icon: History },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function AppLayout() {
  const { user, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const inbox = useInbox();
  const notifications = useNotifications();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.title = inbox.pendingCount > 0 ? `(${inbox.pendingCount}) Agent` : "Agent";
  }, [inbox.pendingCount]);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-4 pt-6">
        <p className="font-display text-2xl font-bold tracking-tight">Agent</p>
        <p className="text-xs text-muted">Your automation assistant</p>
      </div>
      <nav className="flex-1 space-y-0.5 px-3" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}
            className={({ isActive }) => cx(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              isActive ? "bg-accent-soft text-accent" : "text-muted hover:bg-accent-soft/60 hover:text-ink",
            )}>
            <Icon className="size-4" aria-hidden /> {label}
            {to === "/inbox" && inbox.pendingCount > 0 && (
              <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-xs text-accent-ink">{inbox.pendingCount}</span>
            )}
            {to === "/notifications" && notifications.unreadCount > 0 && (
              <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-xs text-accent-ink">{notifications.unreadCount}</span>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-2 border-t border-line p-3">
        <p className="truncate px-3 text-xs text-muted" title={user?.email ?? ""}>{user?.email}</p>
        <button onClick={toggle} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted hover:bg-accent-soft hover:text-ink">
          {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          {theme === "dark" ? "Light theme" : "Dark theme"}
        </button>
        <button onClick={() => void signOut()} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted hover:bg-accent-soft hover:text-ink">
          <LogOut className="size-4" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen md:grid md:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-screen border-r border-line bg-surface md:block">{sidebar}</aside>

      <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
        <p className="font-display text-xl font-bold">Agent</p>
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-md p-1.5 hover:bg-accent-soft"><Menu className="size-5" /></button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-ink/50" />
          <aside className="relative h-full w-64 bg-surface" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="absolute right-3 top-4 rounded-md p-1.5 hover:bg-accent-soft"><X className="size-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}

      <main className="min-w-0 px-4 py-6 md:px-8 md:py-8">
        <Outlet context={inbox} />
      </main>
    </div>
  );
}
