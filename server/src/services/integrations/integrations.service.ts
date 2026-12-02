import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { env } from "../../config/env";
import type { Automation, IntegrationRow } from "../../types/domain";
import { unwrap } from "../../utils/http";
import { logActivity } from "../activity.service";
import { executeAutomation, waitForAutomationResult } from "../automation/automation.service";
import { isN8nConfigured, pingN8n } from "../automation/n8n.service";

export const PROVIDERS = ["gmail", "google_calendar", "n8n", "groq", "claude", "gemini", "whatsapp", "sms", "twilio", "voice"] as const;
export type Provider = (typeof PROVIDERS)[number];
export const providerSchema = z.enum(PROVIDERS);
export const isGmailOwner = (userId: string) => Boolean(env.N8N_GMAIL_OWNER_USER_ID && userId === env.N8N_GMAIL_OWNER_USER_ID);
export const GMAIL_CONNECTION_TEST_INPUT = {
  action: "gmail_search",
  query: "newer_than:1d",
  max_results: 1,
};

const CATALOG: Record<Provider, { name: string; description: string }> = {
  gmail: { name: "Gmail", description: "n8n Gmail OAuth2 workflow for email intelligence and approved sending." },
  google_calendar: { name: "Google Calendar", description: "n8n Google OAuth2 workflow for events and reminder scheduling." },
  n8n: { name: "n8n", description: "Runs your automation and integration workflows." },
  groq: { name: "Groq", description: "Tasks, voice, supervisor fallback and speech-to-text." },
  claude: { name: "Claude", description: "Email intelligence. Paid usage is never enabled silently." },
  gemini: { name: "Gemini", description: "Communication preparation and research intelligence." },
  whatsapp: { name: "WhatsApp", description: "n8n delivery workflow; requires a configured provider credential." },
  sms: { name: "SMS", description: "n8n SMS delivery workflow; requires a configured provider credential." },
  twilio: { name: "Twilio calling", description: "n8n outbound calls require provider credentials and explicit consent." },
  voice: { name: "Voice (browser)", description: "Speech recognition and spoken replies using this browser." },
};

type Status = IntegrationRow["connection_status"];
interface Outcome { status: Status; metadata: Record<string, unknown> }

export async function listIntegrations(db: SupabaseClient) {
  const rows = unwrap<IntegrationRow[]>(await db.from("integrations").select("*"));
  return PROVIDERS.map((provider) => {
    const row = rows.find((r) => r.provider === provider);
    return {
      provider, ...CATALOG[provider],
      connection_status: row?.connection_status ?? ("disconnected" as Status),
      metadata: row?.metadata ?? {},
    };
  });
}

/** Performs a REAL check where one is possible. Never reports "connected" without evidence. */
async function check(provider: Provider, body: { browserSupport?: boolean }): Promise<Outcome> {
  const now = new Date().toISOString();
  switch (provider) {
    case "n8n": {
      if (!isN8nConfigured()) return { status: "disconnected", metadata: { message: "Set N8N_BASE_URL in server/.env, then retry.", checkedAt: now } };
      const up = await pingN8n();
      return up
        ? { status: "connected", metadata: { message: "n8n responded to /healthz.", checkedAt: now } }
        : { status: "error", metadata: { message: "n8n did not respond at N8N_BASE_URL. Is it running?", checkedAt: now } };
    }
    case "groq": {
      if (!env.GROQ_API_KEY) return { status: "disconnected", metadata: { message: "Set GROQ_API_KEY in server/.env, then retry.", checkedAt: now } };
      try {
        const res = await fetch("https://api.groq.com/openai/v1/models", {
          headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` }, signal: AbortSignal.timeout(8_000),
        });
        return res.ok
          ? { status: "connected", metadata: { message: `Key accepted. Model: ${env.GROQ_MODEL}`, model: env.GROQ_MODEL, checkedAt: now } }
          : { status: "error", metadata: { message: `Groq rejected the key (HTTP ${res.status}).`, checkedAt: now } };
      } catch {
        return { status: "error", metadata: { message: "Could not reach api.groq.com.", checkedAt: now } };
      }
    }
    case "claude":
      return env.ANTHROPIC_API_KEY
        ? { status: "pending", metadata: { message: "Claude key is configured. A live API test is not performed until an email-intelligence request is made.", checkedAt: now } }
        : { status: "disconnected", metadata: { message: "Set ANTHROPIC_API_KEY only after authorising your intended API tier. Requests fall back to Groq.", checkedAt: now } };
    case "gemini":
      return env.GOOGLE_AI_API_KEY
        ? { status: "pending", metadata: { message: "Gemini key is configured. Test it through the next communication or research request.", checkedAt: now } }
        : { status: "disconnected", metadata: { message: "Set GOOGLE_AI_API_KEY for Gemini. Requests fall back to Groq.", checkedAt: now } };
    case "whatsapp":
    case "sms":
    case "twilio":
      return { status: "pending", metadata: { message: "Configure the provider credential inside n8n. The backend does not activate or execute paid delivery directly.", checkedAt: now } }; 
    case "voice":
      return body.browserSupport
        ? { status: "connected", metadata: { message: "This browser supports speech recognition or recording.", engine: "browser", checkedAt: now } }
        : { status: "disconnected", metadata: { message: "This browser reports no speech support. Try Chrome or Edge.", checkedAt: now } };
    case "gmail":
      return { status: "pending", metadata: { message: "Set N8N_GMAIL_OWNER_USER_ID, assign an active master-ai-automation workflow to that account, and configure its Gmail OAuth2 credential in n8n before testing.", checkedAt: now } };
    case "google_calendar":
      return { status: "pending", metadata: { message: "Google Calendar operations are not currently wired to the master workflow.", checkedAt: now } };
  }
}

export const connectBodySchema = z.object({ browserSupport: z.boolean().optional() }).default({});

export async function connectIntegration(db: SupabaseClient, userId: string, provider: Provider, body: z.infer<typeof connectBodySchema>) {
  if (provider === "gmail") {
    const now = new Date().toISOString();
    let outcome: Outcome;
    try {
      const automation = isGmailOwner(userId)
        ? unwrap<Automation | null>(
        await db.from("automations").select("*")
          .eq("user_id", userId).eq("status", "active")
          .eq("webhook_reference", "master-ai-automation").maybeSingle(),
        )
        : null;
      if (!env.N8N_GMAIL_OWNER_USER_ID) {
        outcome = { status: "pending", metadata: { message: "Set N8N_GMAIL_OWNER_USER_ID to the Supabase Auth UUID of the account allowed to use the shared n8n Gmail credential.", checkedAt: now } };
      } else if (!isGmailOwner(userId)) {
        outcome = { status: "disconnected", metadata: { message: "The n8n Gmail credential is assigned to a different app account.", checkedAt: now } };
      } else if (!automation) {
        outcome = { status: "pending", metadata: { message: "Create or enable an automation using the master-ai-automation webhook path, then test again.", checkedAt: now } };
      } else {
        const run = await executeAutomation(db, userId, automation.id, GMAIL_CONNECTION_TEST_INPUT);
        const completed = run.execution_status === "running"
          ? await waitForAutomationResult(db, run.id)
          : run;
        outcome = completed.execution_status === "success"
          ? { status: "connected", metadata: { message: "Gmail OAuth credential in n8n successfully accessed the connected inbox.", checkedAt: new Date().toISOString() } }
          : {
            status: completed.execution_status === "running" ? "pending" : "error",
            metadata: {
              message: completed.execution_status === "running"
                ? "Gmail connection check is still processing. Try again shortly."
                : completed.error_message ?? "The n8n Gmail request failed. Check the Gmail OAuth2 credential and workflow execution.",
              checkedAt: new Date().toISOString(),
            },
          };
      }
    } catch (error) {
      outcome = {
        status: "error",
        metadata: {
          message: error instanceof Error ? error.message : "The Gmail connection check failed.",
          checkedAt: now,
        },
      };
    }

    const row = unwrap<IntegrationRow>(
      await db.from("integrations")
        .upsert({ user_id: userId, provider, connection_status: outcome.status, metadata: outcome.metadata }, { onConflict: "user_id,provider" })
        .select().single(),
    );
    await logActivity(db, userId, "integration_checked", `Gmail: ${outcome.status}`, outcome.status === "error" ? "error" : "success");
    return row;
  }

  const outcome = await check(provider, body);
  const row = unwrap<IntegrationRow>(
    await db.from("integrations")
      .upsert({ user_id: userId, provider, connection_status: outcome.status, metadata: outcome.metadata }, { onConflict: "user_id,provider" })
      .select().single(),
  );
  await logActivity(db, userId, "integration_checked", `${CATALOG[provider].name}: ${outcome.status}`, outcome.status === "error" ? "error" : "success");
  return row;
}

export async function disconnectIntegration(db: SupabaseClient, userId: string, provider: Provider) {
  const row = unwrap<IntegrationRow>(
    await db.from("integrations")
      .upsert({ user_id: userId, provider, connection_status: "disconnected", metadata: { message: "Disconnected by you." } }, { onConflict: "user_id,provider" })
      .select().single(),
  );
  await logActivity(db, userId, "integration_disconnected", CATALOG[provider].name);
  return row;
}

export async function connectedProviders(db: SupabaseClient): Promise<string[]> {
  const rows = unwrap<IntegrationRow[]>(await db.from("integrations").select("provider,connection_status"));
  return rows.filter((r) => r.connection_status === "connected").map((r) => r.provider);
}
