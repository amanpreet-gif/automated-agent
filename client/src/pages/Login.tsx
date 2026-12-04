import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { Button, ErrorNote, Field, inputClass, resetGlassPointer, trackGlassPointer } from "../components/ui";
import { useAuth } from "../contexts/AuthContext";
import { supabaseConfigured } from "../services/supabase";

export default function Login() {
  const { user, loading, signIn, signUp } = useAuth();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!loading && user) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setInfo(null);
    try {
      if (mode === "in") await signIn(email, password);
      else {
        const { needsConfirmation } = await signUp(email, password, name || email.split("@")[0]);
        if (needsConfirmation) setInfo("Account created. Check your email to confirm it, then sign in.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally { setBusy(false); }
  }

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute -left-24 top-1/4 size-72 rounded-full bg-accent/5 blur-[100px]" />
      <div className="pointer-events-none absolute -right-20 bottom-1/4 size-80 rounded-full bg-[#536dfe]/5 blur-[110px]" />
      <div className="relative w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl border border-accent/40 bg-accent-soft shadow-[0_0_40px_var(--accent-soft)]">
            <span className="size-3 rotate-45 rounded-[4px] bg-accent shadow-[0_0_18px_var(--accent)]" />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-[0.12em]">NEXUS</h1>
          <p className="mt-2 text-sm text-muted">Your personal AI command center</p>
        </div>

        {!supabaseConfigured && (
          <div className="mb-4"><ErrorNote message="Supabase is not configured. Copy client/.env.example to client/.env, fill in both values, then restart npm run dev." /></div>
        )}

        <form onSubmit={submit} onPointerMove={trackGlassPointer} onPointerLeave={resetGlassPointer}
          className="liquid-glass liquid-glass-interactive space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-[0_24px_80px_rgba(0,0,0,.24)]">
          <h2 className="font-display text-xl font-semibold">{mode === "in" ? "Sign in" : "Create your account"}</h2>
          {mode === "up" && <Field label="Full name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>}
          <Field label="Email"><input className={inputClass} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          <Field label="Password" hint={mode === "up" ? "At least 6 characters." : undefined}>
            <input className={inputClass} type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "in" ? "current-password" : "new-password"} />
          </Field>
          {error && <ErrorNote message={error} />}
          {info && <p role="status" className="text-sm text-ok">{info}</p>}
          <Button type="submit" loading={busy} className="w-full">{mode === "in" ? "Sign in" : "Create account"}</Button>
          <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(null); setInfo(null); }} className="w-full text-center text-sm text-muted underline">
            {mode === "in" ? "No account yet? Create one" : "Already have an account? Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
