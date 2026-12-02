import { timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { env } from "../config/env";
import { adminClient } from "../lib/supabase";
import { requireAuth } from "../middleware/auth";
import {
  callbackSchema, createAutomation, createAutomationSchema, executeAutomation, executeSchema,
  listAutomations, listLogs, recordCallback, updateAutomation, updateAutomationSchema,
} from "../services/automation/automation.service";
import { HttpError, asyncHandler, idParamSchema, ok, unwrap } from "../utils/http";

export const automationsRouter = Router();
const DEVELOPMENT_TEST_USER_ID = "cf898a68-b5d2-4bb2-acfa-d24f02e6895a";

function secretMatches(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// PUBLIC (no user session): n8n reports results here. Protected by a shared secret instead.
automationsRouter.post("/callback", asyncHandler(async (req, res) => {
  if (!env.N8N_CALLBACK_SECRET || !adminClient) {
    throw new HttpError(503, "Callback not configured: set N8N_CALLBACK_SECRET and SUPABASE_SERVICE_ROLE_KEY", "CALLBACK_NOT_CONFIGURED");
  }
  if (!secretMatches(req.header("x-callback-secret"), env.N8N_CALLBACK_SECRET)) {
    throw new HttpError(401, "Invalid callback secret", "BAD_SECRET");
  }
  const result = await recordCallback(adminClient, callbackSchema.parse(req.body));
  ok(res, { recorded: true, ...result });
}));

if (env.NODE_ENV === "development") {
  automationsRouter.post("/:id/test-execute", asyncHandler(async (req, res) => {
    if (!adminClient) {
      throw new HttpError(503, "Development test execution requires SUPABASE_SERVICE_ROLE_KEY", "TEST_EXECUTION_NOT_CONFIGURED");
    }

    const automationId = idParamSchema.parse(req.params.id);
    const { input } = executeSchema.parse(req.body ?? {});
    const automation = unwrap<{ id: string } | null>(
      await adminClient.from("automations").select("id")
        .eq("id", automationId).eq("user_id", DEVELOPMENT_TEST_USER_ID).maybeSingle(),
    );
    if (!automation) throw new HttpError(404, "Test automation not found");

    const log = await executeAutomation(adminClient, DEVELOPMENT_TEST_USER_ID, automation.id, input ?? {});
    ok(res, { executionId: log.id, triggerStatus: log.execution_status });
  }));
}

automationsRouter.use(requireAuth);

automationsRouter.get("/", asyncHandler(async (req, res) => ok(res, await listAutomations(req.db!))));

automationsRouter.post("/", asyncHandler(async (req, res) => {
  ok(res, await createAutomation(req.db!, req.user!.id, createAutomationSchema.parse(req.body)), 201);
}));

automationsRouter.patch("/:id", asyncHandler(async (req, res) => {
  ok(res, await updateAutomation(req.db!, idParamSchema.parse(req.params.id), updateAutomationSchema.parse(req.body)));
}));

automationsRouter.get("/:id/logs", asyncHandler(async (req, res) => {
  ok(res, await listLogs(req.db!, idParamSchema.parse(req.params.id)));
}));

automationsRouter.post("/:id/execute", asyncHandler(async (req, res) => {
  const { input } = executeSchema.parse(req.body ?? {});
  ok(res, await executeAutomation(req.db!, req.user!.id, idParamSchema.parse(req.params.id), input ?? {}));
}));
