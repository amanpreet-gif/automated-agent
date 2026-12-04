import { useEffect, useState, type ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { Badge, Button, Card, ErrorNote, Field, PageHeader, Spinner, Toggle, inputClass } from "../components/ui";
import { useTheme } from "../contexts/ThemeContext";
import { useResource } from "../hooks/useResource";
import { getHealth, getProfile, saveProfile } from "../services/endpoints";
import type { Settings as SettingsT } from "../types";

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div><p className="text-sm font-medium">{label}</p>{hint && <p className="text-xs text-muted">{hint}</p>}</div>
      {children}
    </div>
  );
}

export default function Settings() {
  const profile = useResource(getProfile);
  const health = useResource(getHealth);
  const { theme, set: setTheme } = useTheme();
  const [name, setName] = useState("");
  const [s, setS] = useState<SettingsT | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (profile.data) { setName(profile.data.full_name ?? ""); setS(profile.data.settings); } }, [profile.data]);

  if (profile.loading) return <Spinner label="Loading settings" />;
  if (profile.error || !s) return <ErrorNote message={profile.error ?? "No profile"} onRetry={profile.reload} />;

  async function save() {
    if (!s) return;
    setSaving(true); setError(null); setSaved(false);
    try { await saveProfile({ full_name: name.trim() || undefined, settings: s }); setSaved(true); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save"); }
    finally { setSaving(false); }
  }
  const patch = <K extends keyof SettingsT>(k: K, v: Partial<SettingsT[K]>) => setS({ ...s, [k]: { ...s[k], ...v } });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings" actions={<Button onClick={() => void save()} loading={saving}>Save changes</Button>} />
      {error && <ErrorNote message={error} />}
      {saved && <p role="status" className="text-sm text-ok">Settings saved.</p>}

      <Card>
        <h2 className="font-display text-lg font-semibold">Profile</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Email"><input className={inputClass} value={profile.data?.email ?? ""} disabled /></Field>
        </div>
      </Card>

      <Card interactive>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Appearance</h2>
            <p className="mt-1 text-sm text-muted">Choose the lighting for your command center.</p>
          </div>
          <div className="flex gap-2" role="group" aria-label="Color theme">
            <Button
              type="button"
              variant={theme === "light" ? "primary" : "secondary"}
              aria-pressed={theme === "light"}
              onClick={() => setTheme("light")}
              className="min-w-28"
            >
              <Sun className="size-4" aria-hidden /> Light
            </Button>
            <Button
              type="button"
              variant={theme === "dark" ? "primary" : "secondary"}
              aria-pressed={theme === "dark"}
              onClick={() => setTheme("dark")}
              className="min-w-28"
            >
              <Moon className="size-4" aria-hidden /> Dark
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="font-display text-lg font-semibold">AI provider</h2>
        <Row label="Provider" hint="More providers can be added later through the AIProvider interface.">
          <div className="flex items-center gap-2">
            <span className="text-sm">Groq</span>
            {health.data && <Badge tone={health.data.configured.groq ? "ok" : "warn"}>{health.data.configured.groq ? "Key set on server" : "No key on server"}</Badge>}
          </div>
        </Row>
        <p className="text-xs text-muted">The API key lives in server/.env and is never sent to the browser.</p>
      </Card>

      <Card>
        <h2 className="font-display text-lg font-semibold">Notifications</h2>
        <Row label="Deadline reminders" hint="Show upcoming and overdue tasks on the dashboard."><Toggle label="Deadline reminders" checked={s.notifications.reminders} onChange={(v) => patch("notifications", { reminders: v })} /></Row>
        <Row label="Remind me this many hours ahead">
          <input type="number" min={1} max={168} className={`${inputClass} !w-24`} value={s.notifications.reminderLeadHours} onChange={(e) => patch("notifications", { reminderLeadHours: Number(e.target.value) || 24 })} />
        </Row>
        <Row label="Email digest" hint="Saved as a preference. Delivery needs an n8n workflow."><Toggle label="Email digest" checked={s.notifications.emailDigest} onChange={(v) => patch("notifications", { emailDigest: v })} /></Row>
      </Card>

      <Card>
        <h2 className="font-display text-lg font-semibold">Voice</h2>
        <Row label="Read replies aloud by default"><Toggle label="Read replies aloud" checked={s.voice.autoSpeak} onChange={(v) => patch("voice", { autoSpeak: v })} /></Row>
        <Row label="Language">
          <select className={`${inputClass} !w-40`} value={s.voice.language} onChange={(e) => patch("voice", { language: e.target.value })}>
            <option value="en-US">English (US)</option><option value="en-GB">English (UK)</option><option value="en-IN">English (India)</option><option value="hi-IN">Hindi</option><option value="pa-IN">Punjabi</option>
          </select>
        </Row>
        <Row label="Speaking speed"><input type="range" min={0.5} max={2} step={0.1} value={s.voice.rate} onChange={(e) => patch("voice", { rate: Number(e.target.value) })} aria-label="Speaking speed" /></Row>
      </Card>

      <Card>
        <h2 className="font-display text-lg font-semibold">Automations and follow-ups</h2>
        <Row label="Always ask before running" hint="Required. The assistant can never run an action without your approval."><Badge tone="ok">Always on</Badge></Row>
        <Row label="Flag failed automations"><Toggle label="Flag failed automations" checked={s.automation.notifyOnFailure} onChange={(v) => patch("automation", { notifyOnFailure: v })} /></Row>
        <Row label="Remind me about unreviewed inbox replies"><Toggle label="Inbox follow-up reminders" checked={s.followUp.enabled} onChange={(v) => patch("followUp", { enabled: v })} /></Row>
        <Row label="Default follow-up delay (days)">
          <input type="number" min={1} max={30} className={`${inputClass} !w-24`} value={s.followUp.defaultDelayDays} onChange={(e) => patch("followUp", { defaultDelayDays: Number(e.target.value) || 2 })} />
        </Row>
      </Card>
    </div>
  );
}
