import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { env } from "../../config/env";
import type { Automation, AutomationLog } from "../../types/domain";
import { HttpError, unwrap } from "../../utils/http";
import { logActivity } from "../activity.service";
import { WEBHOOK_PATH_REGEX, callWebhook, isN8nConfigured, validateMasterAutomationRequest } from "./n8n.service";

const webhookRef = z.string().trim().regex(WEBHOOK_PATH_REGEX, "Use only letters, numbers, - _ and /").nullable().optional();

export const createAutomationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000).nullable().optional(),
  workflow_id: z.string().max(100).nullable().optional(),
  webhook_reference: webhookRef,
  status: z.enum(["active", "disabled"]).default("active"),
});
export const updateAutomationSchema = createAutomationSchema.partial();
export const executeSchema = z.object({ input: z.record(z.unknown()).optional() }).default({});

const DUPLICATE_WINDOW_MS = 60_000;
const STALE_EXECUTION_WINDOW_MS = 5 * 60_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function buildAutomationWebhookBody(
  input: {
    executionId: string;
    automationId: string;
    automationName: string;
    userId: string;
    callbackUrl: string;
    payload: Record<string, unknown>;
  },
) {
  const action = typeof input.payload.action === "string" ? { action: input.payload.action } : {};
  return {
    executionId: input.executionId,
    automationId: input.automationId,
    automationName: input.automationName,
    userId: input.userId,
    ...action,
    payload: input.payload,
    callbackUrl: input.callbackUrl,
  };
}

export async function createAutomation(db: SupabaseClient, userId: string, input: z.infer<typeof createAutomationSchema>) {
  const row = unwrap<Automation>(await db.from("automations").insert({ ...input, user_id: userId }).select().single());
  await logActivity(db, userId, "automation_created", `Created automation "${row.name}"`);
  return row;
}

export async function listAutomations(db: SupabaseClient) {
  const automations = unwrap<Automation[]>(await db.from("automations").select("*").order("created_at", { ascending: false }));
  if (automations.length === 0) return [];
  // Attach the most recent execution to each automation.
  const logs = unwrap<AutomationLog[]>(
    await db.from("automation_logs").select("*").in("automation_id", automations.map((a) => a.id))
      .order("executed_at", { ascending: false }).limit(300),
  );
  return automations.map((a) => ({ ...a, last_execution: logs.find((l) => l.automation_id === a.id) ?? null }));
}

export async function updateAutomation(db: SupabaseClient, id: string, patch: z.infer<typeof updateAutomationSchema>) {
  const row = unwrap<Automation | null>(await db.from("automations").update(patch).eq("id", id).select().maybeSingle());
  if (!row) throw new HttpError(404, "Automation not found");
  return row;
}

export async function listLogs(db: SupabaseClient, automationId: string) {
  return unwrap<AutomationLog[]>(
    await db.from("automation_logs").select("*").eq("automation_id", automationId)
      .order("executed_at", { ascending: false }).limit(25),
  );
}

async function finishLog(db: SupabaseClient, logId: string, patch: Partial<AutomationLog>) {
  const { error } = await db.from("automation_logs").update(patch)
    .eq("id", logId).eq("execution_status", "running");
  if (error) {
    console.error("[automation_logs]", error.message);
    throw new HttpError(500, "Could not update the automation execution record", "AUTOMATION_LOG_UPDATE_FAILED");
  }
}

/**
 * Validate → guard against duplicates → record "running" → call n8n → record outcome.
 * Throws HttpError for anything the caller should see.
 */
export async function executeAutomation(
  db: SupabaseClient, userId: string, id: string, input: Record<string, unknown> = {},
  dependencies: { webhook?: typeof callWebhook; configured?: boolean } = {},
): Promise<AutomationLog> {
  const automation = unwrap<Automation | null>(await db.from("automations").select("*").eq("id", id).maybeSingle());
  if (!automation) throw new HttpError(404, "Automation not found");
  if (automation.status !== "active") throw new HttpError(409, "Automation is disabled. Enable it first.", "AUTOMATION_DISABLED");
  if (!automation.webhook_reference) throw new HttpError(400, "This automation has no webhook reference", "NO_WEBHOOK");
  if (!(dependencies.configured ?? isN8nConfigured())) throw new HttpError(503, "n8n is not configured: set N8N_BASE_URL in server/.env", "N8N_NOT_CONFIGURED");
  validateMasterAutomationRequest(automation.webhook_reference, { payload: input });

  // Expire abandoned runs so a missing callback cannot block retries indefinitely.
  const staleCutoff = new Date(Date.now() - STALE_EXECUTION_WINDOW_MS).toISOString();
  const { error: staleError } = await db.from("automation_logs")
    .update({ execution_status: "failed", error_message: "No result was received from the workflow in time." })
    .eq("automation_id", id)
    .eq("execution_status", "running")
    .lt("executed_at", staleCutoff);
  if (staleError) {
    console.error("[automation_logs]", staleError.message);
    throw new HttpError(500, "Could not expire stale automation executions", "AUTOMATION_LOG_UPDATE_FAILED");
  }

  // Duplicate-execution guard: refuse if one started in the last minute and has not finished.
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();
  const running = unwrap<AutomationLog[]>(
    await db.from("automation_logs").select("id").eq("automation_id", id)
      .eq("execution_status", "running").gte("executed_at", since).limit(1),
  );
  if (running.length > 0) throw new HttpError(409, "This automation is already running. Wait for it to finish.", "ALREADY_RUNNING");

  const log = unwrap<AutomationLog>(
    await db.from("automation_logs").insert({ automation_id: id, execution_status: "running" }).select().single(),
  );

  try {
    const result = await (dependencies.webhook ?? callWebhook)(automation.webhook_reference, buildAutomationWebhookBody({
      executionId: log.id,
      automationId: automation.id,
      automationName: automation.name,
      userId,
      payload: input,
      callbackUrl: `${env.PUBLIC_API_URL.replace(/\/$/, "")}/api/automations/callback`,
    }));

    if (!result.ok) {
      const msg = `n8n responded with HTTP ${result.httpStatus}`;
      await finishLog(db, log.id, { execution_status: "failed", error_message: msg, execution_result: result.body });
      await logActivity(db, userId, "automation_result", `"${automation.name}" failed: ${msg}`, "error");
      throw new HttpError(502, msg, "N8N_FAILED");
    }

    const accepted = typeof result.body === "object" && result.body !== null && (result.body as { status?: unknown }).status === "accepted";
    if (automation.webhook_reference === "master-ai-automation" || accepted) {
      // n8n will report the final result through the callback endpoint.
      await logActivity(db, userId, "automation_executed", `Started "${automation.name}" (waiting for n8n result)`, "pending");
      return { ...log, execution_result: result.body };
    }

    await finishLog(db, log.id, { execution_status: "success", execution_result: result.body });
    await logActivity(db, userId, "automation_result", `"${automation.name}" completed`);
    return { ...log, execution_status: "success", execution_result: result.body };
  } catch (err) {
    if (err instanceof HttpError && err.code === "N8N_FAILED") throw err;
    const message = err instanceof HttpError ? err.message : "Unexpected error while running automation";
    await finishLog(db, log.id, { execution_status: "failed", error_message: message });
    await logActivity(db, userId, "automation_result", `"${automation.name}" failed: ${message}`, "error");
    throw err;
  }
}

export async function waitForAutomationResult(
  db: SupabaseClient,
  logId: string,
  timeoutMs = 25_000,
): Promise<AutomationLog> {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    const log = unwrap<AutomationLog | null>(
      await db.from("automation_logs").select("*").eq("id", logId).maybeSingle(),
    );
    if (!log) throw new HttpError(404, "Automation execution not found");
    if (log.execution_status !== "running" || Date.now() >= deadline) return log;
    await sleep(Math.min(500, Math.max(0, deadline - Date.now())));
  }
}

export const callbackSchema = z.object({
  executionId: z.string().uuid(),
  status: z.enum(["success", "failed"]),
  result: z.unknown().optional(),
  error: z.string().max(2000).optional(),
});

/** Called by n8n (trusted via shared secret) to report the outcome of an async run. */
export async function recordCallback(admin: SupabaseClient, input: z.infer<typeof callbackSchema>) {
  const log = unwrap<(AutomationLog & {
    automations: { user_id: string; name: string; webhook_reference: string | null } | null;
  }) | null>(
    await admin.from("automation_logs").select("*, automations(user_id,name,webhook_reference)").eq("id", input.executionId).maybeSingle(),
  );
  if (!log || !log.automations) throw new HttpError(404, "Unknown execution");
  if (log.execution_status !== "running") {
    const savedResult = log.execution_result as { message?: unknown } | null;
    if (
      log.execution_status === "success"
      && input.status === "success"
      && log.automations.webhook_reference === "master-ai-automation"
      && savedResult?.message === "Master automation webhook received"
    ) {
      // Older servers saved the master's immediate HTTP acknowledgement before this real callback arrived.
      const { data: repaired, error: repairError } = await admin.from("automation_logs")
        .update({
          execution_status: input.status,
          execution_result: input.result ?? null,
          error_message: null,
        })
        .eq("id", log.id)
        .eq("execution_status", "success")
        .eq("execution_result->>message", "Master automation webhook received")
        .select("id")
        .maybeSingle();
      if (repairError) {
        console.error("[automation_logs]", repairError.message);
        throw new HttpError(500, "Could not update the automation execution record", "AUTOMATION_LOG_UPDATE_FAILED");
      }
      if (repaired) {
        await logActivity(
          admin, log.automations.user_id, "automation_result",
          `"${log.automations.name}" completed (reported by n8n)`,
          "success",
        );
        return { alreadyFinished: false };
      }
      const current = unwrap<AutomationLog | null>(
        await admin.from("automation_logs").select("*").eq("id", log.id).maybeSingle(),
      );
      if (!current) throw new HttpError(404, "Unknown execution");
      if (current.execution_status === input.status) return { alreadyFinished: true };
      throw new HttpError(409, "Execution already finished with a different status");
    }
    if (log.execution_status === input.status) return { alreadyFinished: true };
    throw new HttpError(409, "Execution already finished with a different status");
  }

  const { data: updated, error } = await admin.from("automation_logs")
    .update({
      execution_status: input.status,
      execution_result: input.result ?? null,
      error_message: input.status === "failed" ? input.error ?? "Workflow reported failure" : null,
    })
    .eq("id", log.id)
    .eq("execution_status", "running")
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("[automation_logs]", error.message);
    throw new HttpError(500, "Could not update the automation execution record", "AUTOMATION_LOG_UPDATE_FAILED");
  }
  if (!updated) {
    const current = unwrap<AutomationLog | null>(
      await admin.from("automation_logs").select("*").eq("id", log.id).maybeSingle(),
    );
    if (!current) throw new HttpError(404, "Unknown execution");
    if (current.execution_status === input.status) return { alreadyFinished: true };
    if (current.execution_status !== "running") {
      throw new HttpError(409, "Execution already finished with a different status");
    }
    throw new HttpError(409, "Execution state changed; retry the callback");
  }

  await logActivity(
    admin, log.automations.user_id, "automation_result",
    `"${log.automations.name}" ${input.status === "success" ? "completed" : "failed"} (reported by n8n)`,
    input.status === "success" ? "success" : "error",
  );
  return { alreadyFinished: false };
}
