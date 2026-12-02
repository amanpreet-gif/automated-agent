import { env } from "../../config/env";
import { HttpError } from "../../utils/http";

export const isN8nConfigured = () => Boolean(env.N8N_BASE_URL);

/** Webhook paths are letters, digits, "-", "_" and "/". No dots/colons => cannot point at another host. */
export const WEBHOOK_PATH_REGEX = /^[A-Za-z0-9][A-Za-z0-9\-_/]{0,199}$/;
const MASTER_ACTIONS = new Set([
  "create_reminder", "update_reminder", "delete_reminder", "process_scheduled_reminders",
  "execute_approved_task", "gmail_search", "gmail_read", "gmail_draft", "gmail_reply",
  "gmail_send", "gmail_archive", "gmail_mark_read", "whatsapp_send", "sms_send", "call_request",
]);

export interface WebhookResult { httpStatus: number; ok: boolean; body: unknown }

export function validateMasterAutomationRequest(path: string, body: unknown): void {
  if (path !== "master-ai-automation") return;
  const request = body as { action?: unknown; payload?: unknown } | null;
  const payload = request?.payload;
  const payloadAction = payload && typeof payload === "object" && !Array.isArray(payload)
    ? (payload as Record<string, unknown>).action
    : undefined;
  const action = request?.action ?? payloadAction;
  if (typeof action !== "string" || !MASTER_ACTIONS.has(action)) {
    throw new HttpError(
      400,
      "Master automation requires an action and its task/input parameters. Use the Assistant or an integration test to provide them.",
      "MASTER_ACTION_REQUIRED",
    );
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new HttpError(400, "Master automation request payload must be an object.", "MASTER_PAYLOAD_REQUIRED");
  }
  if (action === "gmail_search") {
    const query = (payload as Record<string, unknown>).query;
    if (typeof query !== "string" || !query.trim() || query.length > 500) {
      throw new HttpError(400, "gmail_search requires a non-empty query of 500 characters or fewer.", "GMAIL_SEARCH_QUERY_REQUIRED");
    }
  }
}

/** POST a JSON body to an n8n production webhook. Throws HttpError if n8n is unreachable. */
export async function callWebhook(
  path: string,
  body: unknown,
  options: { fetchImpl?: typeof fetch; baseUrl?: string; webhookSecret?: string | null } = {},
): Promise<WebhookResult> {
  const baseUrl = options.baseUrl ?? env.N8N_BASE_URL;
  if (!baseUrl) throw new HttpError(503, "n8n is not configured: set N8N_BASE_URL in server/.env", "N8N_NOT_CONFIGURED");
  if (!WEBHOOK_PATH_REGEX.test(path)) throw new HttpError(400, "Invalid webhook reference", "BAD_WEBHOOK");
  validateMasterAutomationRequest(path, body);

  const url = `${baseUrl.replace(/\/$/, "")}/webhook/${path}`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const webhookSecret = options.webhookSecret === undefined ? env.N8N_WEBHOOK_SECRET : options.webhookSecret;
  if (webhookSecret) headers["X-Webhook-Secret"] = webhookSecret;

  let res: Response;
  try {
    const fetchImpl = options.fetchImpl ?? fetch;
    res = await fetchImpl(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new HttpError(502, "Could not reach n8n (is it running and is N8N_BASE_URL correct?)", "N8N_UNREACHABLE");
  }

  const text = await res.text();
  let parsed: unknown = text;
  try { parsed = JSON.parse(text); } catch { /* keep raw text */ }
  return { httpStatus: res.status, ok: res.ok, body: parsed };
}

export async function pingN8n(): Promise<boolean> {
  if (!env.N8N_BASE_URL) return false;
  try {
    const res = await fetch(`${env.N8N_BASE_URL.replace(/\/$/, "")}/healthz`, { signal: AbortSignal.timeout(5_000) });
    return res.ok;
  } catch {
    return false;
  }
}
