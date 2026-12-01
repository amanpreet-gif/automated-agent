import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { Button, ErrorNote, Field, inputClass } from "../components/ui";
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
    <div className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="font-display text-4xl font-bold tracking-tight">Agent</h1>
        <p className="mb-8 mt-1 text-sm text-muted">Tell it what to do. Approve what it plans. It handles the rest.</p>

        {!supabaseConfigured && (
          <div className="mb-4"><ErrorNote message="Supabase is not configured. Copy client/.env.example to client/.env, fill in both values, then restart npm run dev." /></div>
        )}

        <form onSubmit={submit} className="space-y-4 rounded-lg border border-line bg-surface p-6">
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
