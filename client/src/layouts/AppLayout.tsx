import {
  Bell, History, Inbox as InboxIcon, LayoutDashboard, ListChecks, LogOut, Menu, MessageSquare, Plug, Settings, Workflow, X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { cx, resetGlassPointer, ThemeToggle, trackGlassPointer } from "../components/ui";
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
  const { theme, set: setTheme } = useTheme();
  const inbox = useInbox();
  const notifications = useNotifications();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.title = inbox.pendingCount > 0 ? `(${inbox.pendingCount}) Agent` : "Agent";
  }, [inbox.pendingCount]);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-6 pt-6">
        <div className="mb-2 flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-xl border border-accent/40 bg-accent-soft text-accent shadow-[0_0_24px_var(--accent-soft)]">
            <span className="size-2.5 rotate-45 rounded-[3px] bg-accent shadow-[0_0_14px_var(--accent)]" />
          </div>
          <div>
            <p className="font-display text-xl font-bold tracking-[0.02em]">NEXUS</p>
            <p className="text-[10px] uppercase tracking-[0.22em] text-muted">AI command</p>
          </div>
        </div>
      </div>
      <div className="mx-4 mb-4 flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-muted">
        <span className="size-1.5 rounded-full bg-ok shadow-[0_0_10px_var(--ok)]" /> Systems nominal
      </div>
      <nav className="flex flex-1 flex-col space-y-1" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}
            onPointerMove={trackGlassPointer}
            onPointerLeave={resetGlassPointer}
            className={({ isActive }) => cx(
              "relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
              isActive ? "liquid-glass-control border border-accent/20 bg-accent-soft text-accent shadow-[inset_3px_0_0_var(--accent)]" : "text-muted hover:translate-x-0.5 hover:bg-accent-soft/50 hover:text-ink",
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
        <div className="mt-auto border-t border-line/70 pt-1">
          <div className="flex justify-center rounded-lg px-3 py-2">
            <ThemeToggle isDark={theme === "dark"} onChange={(enabled) => setTheme(enabled ? "dark" : "light")} />
          </div>
        </div>
      </nav>
      <div className="space-y-1 border-t border-line px-3 pb-3 pt-3">
        <p className="truncate rounded-lg px-3 py-2.5 text-sm font-medium text-muted" title={user?.email ?? ""}>{user?.email}</p>
        <button onClick={() => void signOut()} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted hover:bg-accent-soft hover:text-ink">
          <LogOut className="size-4" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen md:grid md:grid-cols-[16rem_1fr]">
      <aside className="sticky top-0 hidden h-screen border-r border-line bg-surface/40 backdrop-blur-sm md:block">{sidebar}</aside>

      <div className="flex items-center justify-between border-b border-line bg-surface/90 px-4 py-3 backdrop-blur-xl md:hidden">
        <p className="font-display text-lg font-bold tracking-[0.08em]">NEXUS</p>
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-md p-1.5 hover:bg-accent-soft"><Menu className="size-5" /></button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-ink/50" />
          <aside className="relative h-full w-64 border-r border-line bg-surface/90 backdrop-blur-sm" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="absolute right-3 top-4 rounded-md p-1.5 hover:bg-accent-soft"><X className="size-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}

      <main className="min-w-0 px-4 py-6 md:px-8 md:py-8 lg:px-10">
        <Outlet context={inbox} />
      </main>
    </div>
  );
}
