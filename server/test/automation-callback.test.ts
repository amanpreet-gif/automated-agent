import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { HttpError } from "../src/utils/http";
import { buildAutomationWebhookBody, executeAutomation, recordCallback } from "../src/services/automation/automation.service";
import { GMAIL_CONNECTION_TEST_INPUT } from "../src/services/integrations/integrations.service";
import { callWebhook, validateMasterAutomationRequest } from "../src/services/automation/n8n.service";

const executionId = "9ac6b342-0b0c-4e31-bdfc-9727ded853dd";

test("Gmail connection test sends the exact action and payload in the outgoing webhook request", async () => {
  const body = buildAutomationWebhookBody({
    executionId,
    automationId: "automation-1",
    automationName: "Master AI Automation",
    userId: "user-1",
    callbackUrl: "https://api.example.com/api/automations/callback",
    payload: GMAIL_CONNECTION_TEST_INPUT,
  });

  let capturedUrl = "";
  let capturedInit: RequestInit | undefined;
  const fetchImpl: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    capturedInit = init;
    return new Response(JSON.stringify({ status: "accepted" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const response = await callWebhook("master-ai-automation", body, {
    baseUrl: "https://n8n.example.com",
    webhookSecret: null,
    fetchImpl,
  });

  assert.equal(response.ok, true);
  assert.equal(capturedUrl, "https://n8n.example.com/webhook/master-ai-automation");
  assert.equal(capturedInit?.method, "POST");
  assert.deepEqual(JSON.parse(String(capturedInit?.body)), {
    executionId,
    automationId: "automation-1",
    automationName: "Master AI Automation",
    userId: "user-1",
    action: "gmail_search",
    payload: {
      action: "gmail_search",
      query: "newer_than:1d",
      max_results: 1,
    },
    callbackUrl: "https://api.example.com/api/automations/callback",
  });
});

test("master webhook rejects a missing action before making an HTTP request", async () => {
  let requestSent = false;
  const fetchImpl: typeof fetch = async () => {
    requestSent = true;
    return new Response("{}", { status: 200 });
  };

  await assert.rejects(
    callWebhook("master-ai-automation", {
      executionId,
      payload: {},
    }, { baseUrl: "https://n8n.example.com", fetchImpl }),
    (error: unknown) => error instanceof HttpError && error.status === 400 && error.code === "MASTER_ACTION_REQUIRED",
  );
  assert.equal(requestSent, false);
});

test("master automation execution input without an action is rejected", () => {
  assert.throws(
    () => validateMasterAutomationRequest("master-ai-automation", { payload: {} }),
    (error: unknown) => error instanceof HttpError && error.status === 400 && error.code === "MASTER_ACTION_REQUIRED",
  );
});

test("Gmail search accepts query strings and preserves numeric max_results", () => {
  for (const [query, maxResults] of [["newer_than:1d", 1], ["is:unread", 5]] as const) {
    const input = { action: "gmail_search", query, max_results: maxResults };
    assert.doesNotThrow(() => validateMasterAutomationRequest("master-ai-automation", { payload: input }));
    assert.deepEqual(buildAutomationWebhookBody({
      executionId,
      automationId: "automation-1",
      automationName: "Master AI Automation",
      userId: "user-1",
      callbackUrl: "https://api.example.com/api/automations/callback",
      payload: input,
    }).payload, input);
  }
});

test("Gmail search rejects empty, whitespace-only, and over-limit queries", () => {
  for (const query of ["", "   ", "x".repeat(501)]) {
    assert.throws(
      () => validateMasterAutomationRequest("master-ai-automation", {
        payload: { action: "gmail_search", query },
      }),
      (error: unknown) => error instanceof HttpError && error.status === 400 && error.code === "GMAIL_SEARCH_QUERY_REQUIRED",
    );
  }
});

type TestLog = {
  id: string;
  automation_id: string;
  execution_status: "running" | "success" | "failed";
  execution_result: unknown;
  error_message: string | null;
  executed_at: string;
  automations: { user_id: string; name: string; webhook_reference?: string | null } | null;
};

class FakeSupabase {
  readonly log: TestLog = {
    id: executionId,
    automation_id: "automation-1",
    execution_status: "running",
    execution_result: null,
    error_message: null,
    executed_at: new Date().toISOString(),
    automations: { user_id: "user-1", name: "Test automation", webhook_reference: "simple-webhook" },
  };
  activityCount = 0;

  from(table: string) {
    if (table === "activity_logs") {
      return {
        insert: async () => {
          this.activityCount += 1;
          return { error: null };
        },
      };
    }
    return new FakeQuery(this);
  }
}

class FakeQuery {
  private readonly filters: Array<[string, unknown]> = [];
  private patch: Partial<TestLog> | null = null;

  constructor(private readonly db: FakeSupabase) {}

  select() { return this; }
  update(patch: Partial<TestLog>) { this.patch = patch; return this; }
  eq(field: string, value: unknown) { this.filters.push([field, value]); return this; }

  async maybeSingle(): Promise<{ data: unknown; error: null }> {
    const matches = this.filters.every(([field, value]) => {
      if (field === "id") return this.db.log.id === value;
      if (field === "execution_status") return this.db.log.execution_status === value;
      if (field === "execution_result->>message") {
        return (this.db.log.execution_result as { message?: unknown } | null)?.message === value;
      }
      return false;
    });
    if (!matches) return { data: null, error: null };
    if (this.patch) Object.assign(this.db.log, this.patch);
    return { data: this.db.log, error: null };
  }
}

function dbClient(db: FakeSupabase): SupabaseClient {
  return db as unknown as SupabaseClient;
}

test("first callback completes the execution and records activity", async () => {
  const db = new FakeSupabase();

  const result = await recordCallback(dbClient(db), {
    executionId,
    status: "success",
    result: { message: "done" },
  });

  assert.deepEqual(result, { alreadyFinished: false });
  assert.equal(db.log.execution_status, "success");
  assert.deepEqual(db.log.execution_result, { message: "done" });
  assert.equal(db.activityCount, 1);
});

test("duplicate callback with the same terminal status is idempotent", async () => {
  const db = new FakeSupabase();
  db.log.execution_status = "success";
  db.log.execution_result = { original: true };

  const result = await recordCallback(dbClient(db), {
    executionId,
    status: "success",
    result: { retry: true },
  });

  assert.deepEqual(result, { alreadyFinished: true });
  assert.deepEqual(db.log.execution_result, { original: true });
  assert.equal(db.activityCount, 0);
});

test("callback with a conflicting terminal status returns 409 and preserves the result", async () => {
  const db = new FakeSupabase();
  db.log.execution_status = "success";
  db.log.execution_result = { original: true };

  await assert.rejects(
    recordCallback(dbClient(db), { executionId, status: "failed", error: "late failure" }),
    (error: unknown) => error instanceof HttpError && error.status === 409,
  );
  assert.equal(db.log.execution_status, "success");
  assert.deepEqual(db.log.execution_result, { original: true });
  assert.equal(db.activityCount, 0);
});

test("late master callback replaces only the saved webhook acknowledgement", async () => {
  const db = new FakeSupabase();
  db.log.execution_status = "success";
  db.log.execution_result = {
    success: true,
    message: "Master automation webhook received",
  };
  db.log.automations = {
    user_id: "user-1",
    name: "Master AI Automation",
    webhook_reference: "master-ai-automation",
  };

  const result = await recordCallback(dbClient(db), {
    executionId,
    status: "success",
    result: { messages: [{ id: "gmail-message-1" }] },
  });

  assert.deepEqual(result, { alreadyFinished: false });
  assert.deepEqual(db.log.execution_result, { messages: [{ id: "gmail-message-1" }] });
  assert.equal(db.log.execution_status, "success");
  assert.equal(db.activityCount, 1);
});

test("duplicate callback does not replace an already stored master result", async () => {
  const db = new FakeSupabase();
  db.log.execution_status = "success";
  db.log.execution_result = { messages: [{ id: "original-message" }] };
  db.log.automations = {
    user_id: "user-1",
    name: "Master AI Automation",
    webhook_reference: "master-ai-automation",
  };

  const result = await recordCallback(dbClient(db), {
    executionId,
    status: "success",
    result: { messages: [{ id: "retry-message" }] },
  });

  assert.deepEqual(result, { alreadyFinished: true });
  assert.deepEqual(db.log.execution_result, { messages: [{ id: "original-message" }] });
  assert.equal(db.activityCount, 0);
});

test("master automation treats any successful webhook response as asynchronous", async () => {
  const db = new ExecuteFake("master-ai-automation");
  const result = await executeAutomation(dbClient(db), "user-1", "automation-1", {
    action: "gmail_search",
    query: "is:unread",
  }, {
    configured: true,
    webhook: async () => ({ httpStatus: 200, ok: true, body: { success: true, message: "Master automation webhook received" } }),
  });

  assert.equal(result.execution_status, "running");
  assert.deepEqual(result.execution_result, { success: true, message: "Master automation webhook received" });
  assert.equal(db.finishUpdates.length, 0);
  assert.equal(db.pendingActivities, 1);
});

test("non-master automation still finishes successfully for a normal 2xx response", async () => {
  const db = new ExecuteFake("simple-webhook");
  const result = await executeAutomation(dbClient(db), "user-1", "automation-1", {}, {
    configured: true,
    webhook: async () => ({ httpStatus: 200, ok: true, body: { success: true, message: "done" } }),
  });

  assert.equal(result.execution_status, "success");
  assert.deepEqual(result.execution_result, { success: true, message: "done" });
  assert.equal(db.finishUpdates.length, 1);
  assert.deepEqual(db.finishUpdates[0].filters, [
    ["id", executionId],
    ["execution_status", "running"],
  ]);
});

test("webhook finish cannot overwrite a result already recorded by the callback", async () => {
  const db = new ExecuteFake("simple-webhook");
  const callbackResult = { callback: true };
  const result = await executeAutomation(dbClient(db), "user-1", "automation-1", {}, {
    configured: true,
    webhook: async () => {
      db.log.execution_status = "success";
      db.log.execution_result = callbackResult;
      return { httpStatus: 200, ok: true, body: { acknowledgement: true } };
    },
  });

  assert.equal(result.execution_status, "success");
  assert.deepEqual(db.finishUpdates[0].filters, [
    ["id", executionId],
    ["execution_status", "running"],
  ]);
  assert.deepEqual(db.log.execution_result, callbackResult);
});

test("executeAutomation fails running logs older than five minutes before checking duplicates", async () => {
  const db = new ExecuteFake("simple-webhook");
  await executeAutomation(dbClient(db), "user-1", "automation-1", {}, {
    configured: true,
    webhook: async () => ({ httpStatus: 200, ok: true, body: { success: true } }),
  });

  assert.deepEqual(db.staleUpdate?.patch, {
    execution_status: "failed",
    error_message: "No result was received from the workflow in time.",
  });
  assert.deepEqual(db.staleUpdate?.filters.slice(0, 2), [
    ["automation_id", "automation-1"],
    ["execution_status", "running"],
  ]);
  assert.equal(db.staleUpdate?.filters[2][0], "executed_at");
  assert.equal(db.staleUpdate?.operators[0], "lt");
  assert.ok(Date.parse(db.staleUpdate?.filters[2][1] as string) <= Date.now() - 5 * 60_000 + 100);
});

class ExecuteFake {
  readonly log: TestLog = {
    id: executionId,
    automation_id: "automation-1",
    execution_status: "running",
    execution_result: null,
    error_message: null,
    executed_at: new Date().toISOString(),
    automations: { user_id: "user-1", name: "Test automation" },
  };
  readonly finishUpdates: Array<{ filters: Array<[string, unknown]>; patch: Partial<TestLog> }> = [];
  pendingActivities = 0;
  staleUpdate: { filters: Array<[string, unknown]>; patch: unknown; operators: string[] } | null = null;
  private readonly webhookReference: string;

  constructor(webhookReference: string) {
    this.webhookReference = webhookReference;
  }

  from(table: string) {
    if (table === "activity_logs") {
      return {
        insert: async (value: { status?: string }) => {
          if (value.status === "pending") this.pendingActivities += 1;
          return { error: null };
        },
      };
    }
    return new ExecuteQuery(this, table);
  }
}

class ExecuteQuery implements PromiseLike<{ data: unknown; error: null }> {
  private operation: "select" | "update" | "insert" = "select";
  private patch: unknown;
  private filters: Array<[string, unknown]> = [];
  private operators: string[] = [];

  constructor(private readonly db: ExecuteFake, private readonly table: string) {}

  select() { return this; }
  update(patch: unknown) { this.operation = "update"; this.patch = patch; return this; }
  insert() { this.operation = "insert"; return this; }
  eq(field: string, value: unknown) { this.filters.push([field, value]); return this; }
  gte(field: string, value: unknown) { this.operators.push("gte"); this.filters.push([field, value]); return this; }
  lt(field: string, value: unknown) { this.operators.push("lt"); this.filters.push([field, value]); return this; }
  limit() { return this; }

  async maybeSingle(): Promise<{ data: unknown; error: null }> {
    if (this.table === "automations") {
      return {
        data: {
          id: "automation-1",
          user_id: "user-1",
          name: "Test automation",
          status: "active",
          webhook_reference: this.db["webhookReference"],
        },
        error: null,
      };
    }
    return { data: null, error: null };
  }

  async single(): Promise<{ data: unknown; error: null }> {
    if (this.operation === "insert") {
      return { data: { ...this.db.log }, error: null };
    }
    return { data: null, error: null };
  }

  then<TResult1 = { data: unknown; error: null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private execute(): { data: unknown; error: null } {
    if (this.table !== "automation_logs") return { data: [], error: null };
    if (this.operation === "update") {
      if (this.filters.some(([field]) => field === "executed_at")) {
        this.db.staleUpdate = { filters: [...this.filters], patch: this.patch, operators: [...this.operators] };
      } else if (this.filters.some(([field]) => field === "id")) {
        this.db.finishUpdates.push({
          filters: [...this.filters],
          patch: this.patch as Partial<TestLog>,
        });
        const requiresRunning = this.filters.some(([field, value]) => field === "execution_status" && value === "running");
        if (requiresRunning && this.db.log.execution_status === "running") {
          Object.assign(this.db.log, this.patch);
        }
      }
      return { data: null, error: null };
    }
    return { data: [], error: null };
  }
}
