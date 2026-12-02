import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { HttpError } from "../src/utils/http";
import { recordCallback } from "../src/services/automation/automation.service";

const executionId = "9ac6b342-0b0c-4e31-bdfc-9727ded853dd";

type TestLog = {
  id: string;
  automation_id: string;
  execution_status: "running" | "success" | "failed";
  execution_result: unknown;
  error_message: string | null;
  executed_at: string;
  automations: { user_id: string; name: string } | null;
};

class FakeSupabase {
  readonly log: TestLog = {
    id: executionId,
    automation_id: "automation-1",
    execution_status: "running",
    execution_result: null,
    error_message: null,
    executed_at: new Date().toISOString(),
    automations: { user_id: "user-1", name: "Test automation" },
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
