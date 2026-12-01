import { useState } from "react";
import { Badge, Button, Card, ErrorNote, PageHeader, Spinner } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { voiceMode } from "../hooks/useVoice";
import { connectIntegration, disconnectIntegration, listIntegrations } from "../services/endpoints";
import type { ConnectionStatus } from "../types";
import { formatDateTime } from "../utils/format";

const TONE: Record<ConnectionStatus, "ok" | "danger" | "warn" | "neutral"> = { connected: "ok", error: "danger", pending: "warn", disconnected: "neutral" };

export default function Integrations() {
  const { data, loading, error, reload } = useResource(listIntegrations);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function act(provider: string, kind: "connect" | "disconnect") {
    setBusy(provider); setActionError(null);
    try {
      if (kind === "connect") await connectIntegration(provider, provider === "voice" ? voiceMode !== "none" : undefined);
      else await disconnectIntegration(provider);
      reload();
    } catch (e) { setActionError(e instanceof Error ? e.message : "Request failed"); }
    finally { setBusy(null); }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Integrations" subtitle="Connections are only shown as connected after a real check succeeds." />
      {actionError && <div className="mb-4"><ErrorNote message={actionError} /></div>}
      {loading ? <Spinner label="Loading integrations" /> : error ? <ErrorNote message={error} onRetry={reload} /> : (
        <div className="grid gap-4 sm:grid-cols-2">
          {(data ?? []).map((i) => (
            <Card key={i.provider} className="flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <p className="font-display text-lg font-semibold">{i.name}</p>
                <Badge tone={TONE[i.connection_status]}>{i.connection_status}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">{i.description}</p>
              {i.metadata.message && <p className="mt-3 rounded-md bg-bg p-2.5 text-xs text-muted">{i.metadata.message}</p>}
              {i.metadata.checkedAt && <p className="mt-2 text-xs text-muted">Checked {formatDateTime(i.metadata.checkedAt)}</p>}
              <div className="mt-4 flex gap-2 pt-1">
                <Button variant="secondary" loading={busy === i.provider} onClick={() => void act(i.provider, "connect")}>
                  {i.connection_status === "connected" ? "Test again" : "Connect and test"}
                </Button>
                {i.connection_status === "connected" && <Button variant="ghost" onClick={() => void act(i.provider, "disconnect")}>Disconnect</Button>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
