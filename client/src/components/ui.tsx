import { Loader2, Moon, Sun, TriangleAlert, X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "liquid-glass-control border border-line bg-accent-soft text-accent hover:border-accent/25 hover:bg-accent-soft",
  secondary: "liquid-glass-control border border-line bg-surface/60 text-ink hover:border-line hover:bg-surface/80",
  ghost: "text-muted hover:bg-accent-soft hover:text-ink",
  danger: "border border-danger/40 bg-danger/5 text-danger hover:bg-danger/10",
};

export function trackGlassPointer(event: ReactPointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bounds = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / Math.max(bounds.width, 1);
  const y = (event.clientY - bounds.top) / Math.max(bounds.height, 1);
  event.currentTarget.style.setProperty("--glass-x", `${x * 100}%`);
  event.currentTarget.style.setProperty("--glass-y", `${y * 100}%`);
  event.currentTarget.style.setProperty("--glass-rotate-x", `${(0.5 - y) * 2.4}deg`);
  event.currentTarget.style.setProperty("--glass-rotate-y", `${(x - 0.5) * 2.4}deg`);
}

export function resetGlassPointer(event: ReactPointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty("--glass-x");
  event.currentTarget.style.removeProperty("--glass-y");
  event.currentTarget.style.removeProperty("--glass-rotate-x");
  event.currentTarget.style.removeProperty("--glass-rotate-y");
}

export function Button({ variant = "primary", loading, className, children, disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  const { onPointerMove, onPointerLeave, ...buttonProps } = rest;
  return (
    <button
      {...buttonProps}
      disabled={disabled || loading}
      onPointerMove={(event) => {
        trackGlassPointer(event);
        onPointerMove?.(event);
      }}
      onPointerLeave={(event) => {
        resetGlassPointer(event);
        onPointerLeave?.(event);
      }}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition-all",
        "disabled:cursor-not-allowed disabled:opacity-50", variants[variant], className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Card({
  className,
  children,
  interactive = false,
  glass = true,
}: {
  className?: string;
  children: ReactNode;
  interactive?: boolean;
  glass?: boolean;
}) {
  return (
    <section
      onPointerMove={glass && interactive ? trackGlassPointer : undefined}
      onPointerLeave={glass && interactive ? resetGlassPointer : undefined}
      className={cx(
        "rounded-xl border border-line p-5",
        glass
          ? "liquid-glass bg-surface/45 shadow-[0_10px_28px_rgba(0,0,0,.10)]"
          : "bg-surface/15",
        glass && interactive && "liquid-glass-interactive",
        className,
      )}
    >
      {children}
    </section>
  );
}

type Tone = "neutral" | "ok" | "warn" | "danger" | "accent";
const tones: Record<Tone, string> = {
  neutral: "bg-ink/8 text-muted",
  ok: "bg-ok/15 text-ok",
  warn: "bg-warn/15 text-warn",
  danger: "bg-danger/15 text-danger",
  accent: "bg-accent-soft text-accent",
};
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("inline-flex items-center rounded-full border border-current/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em]", tones[tone])}>{children}</span>;
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-8 text-sm text-muted" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden /> {label}…
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="flex-1">{message}</div>
      {onRetry && <button onClick={onRetry} className="font-medium underline">Try again</button>}
    </div>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-6 py-10 text-center">
      <p className="font-display text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{hint}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 max-w-xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}

export const inputClass =
  "w-full rounded-lg border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cx("apple-switch relative h-7 w-12 shrink-0 rounded-full border p-0.5 transition-colors", checked ? "is-on" : "is-off")}
    >
      <span className={cx("apple-switch-thumb absolute left-0.5 top-0.5 size-5 rounded-full transition-transform", checked && "translate-x-5")} />
    </button>
  );
}

export function ThemeToggle({ isDark, onChange }: { isDark: boolean; onChange: (isDark: boolean) => void }) {
  return (
    <div className="theme-toggle-control flex items-center gap-2" role="group" aria-label="Color theme">
      <Sun className={cx("size-4 transition-colors", !isDark ? "text-accent" : "text-muted")} aria-hidden />
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
        onClick={() => onChange(!isDark)}
        className={cx("theme-toggle relative h-7 w-12 shrink-0 rounded-full border p-0.5", isDark ? "is-dark" : "is-light")}
      >
        <span className={cx("theme-toggle-thumb absolute left-0.5 top-0.5 size-5 rounded-full transition-transform", isDark && "translate-x-5")} />
      </button>
      <Moon className={cx("size-4 transition-colors", isDark ? "text-accent" : "text-muted")} aria-hidden />
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        onPointerMove={trackGlassPointer}
        onPointerLeave={resetGlassPointer}
        className="liquid-glass max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-[0_30px_100px_rgba(0,0,0,.45)] backdrop-blur-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted hover:bg-accent-soft"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
