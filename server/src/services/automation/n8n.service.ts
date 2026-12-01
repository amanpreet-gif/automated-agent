import { env } from "../../config/env";
import { HttpError } from "../../utils/http";

export const isN8nConfigured = () => Boolean(env.N8N_BASE_URL);

/** Webhook paths are letters, digits, "-", "_" and "/". No dots/colons => cannot point at another host. */
export const WEBHOOK_PATH_REGEX = /^[A-Za-z0-9][A-Za-z0-9\-_/]{0,199}$/;

export interface WebhookResult { httpStatus: number; ok: boolean; body: unknown }

/** POST a JSON body to an n8n production webhook. Throws HttpError if n8n is unreachable. */
export async function callWebhook(path: string, body: unknown): Promise<WebhookResult> {
  if (!env.N8N_BASE_URL) throw new HttpError(503, "n8n is not configured: set N8N_BASE_URL in server/.env", "N8N_NOT_CONFIGURED");
  if (!WEBHOOK_PATH_REGEX.test(path)) throw new HttpError(400, "Invalid webhook reference", "BAD_WEBHOOK");

  const url = `${env.N8N_BASE_URL.replace(/\/$/, "")}/webhook/${path}`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (env.N8N_WEBHOOK_SECRET) headers["X-Webhook-Secret"] = env.N8N_WEBHOOK_SECRET;

  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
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
