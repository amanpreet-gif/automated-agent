import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { HttpError } from "../src/utils/http";
import {
  buildInboxApprovalInput,
  buildInboxApprovalRecord,
  buildInboxExecutionInput,
  getInboxPollRunState,
  htmlToPlainText,
  loadStaleDraftingItems,
  parseSender,
  restorePendingAfterBusy,
  shouldSkipSender,
} from "../src/services/inbox/inbox.service";

test("parses a sender display name and address", () => {
  assert.deepEqual(parseSender("Example Person <person@example.com>"), {
    name: "Example Person",
    email: "person@example.com",
  });
  assert.deepEqual(parseSender("Example Person [person@example.com](mailto:person@example.com)"), {
    name: "Example Person",
    email: "person@example.com",
  });
  assert.deepEqual(parseSender("person@example.com"), {
    name: "person@example.com",
    email: "person@example.com",
  });
  assert.equal(parseSender("invalid address").email, null);
});

test("skips no-reply senders, the user's own address, and invalid addresses", () => {
  assert.equal(shouldSkipSender("no-reply@example.com"), true);
  assert.equal(shouldSkipSender("notifications@example.com"), true);
  assert.equal(shouldSkipSender("alerts@example.com"), true);
  assert.equal(shouldSkipSender("person@example.com", "PERSON@example.com"), true);
  assert.equal(shouldSkipSender("invalid address"), true);
  assert.equal(shouldSkipSender("person@example.com", "owner@example.com"), false);
});

test("converts HTML to bounded plain text and decodes common entities", () => {
  assert.equal(
    htmlToPlainText("<style>bad</style><script>bad()</script><p>A &amp; B&#39;s &quot;note&quot;</p>"),
    "A & B's \"note\"",
  );
  assert.equal(htmlToPlainText(`<p>${"x".repeat(4100)}</p>`).length, 4000);
});

test("uses the same approved Gmail payload for the approval record and automation input", () => {
  const approvedInput = buildInboxApprovalInput("sender@example.com", "Re: Hello", "Thanks for writing.");
  const approvalRecord = buildInboxApprovalRecord("user-1", approvedInput);
  const executionInput = buildInboxExecutionInput(approvedInput, "approval-1");

  assert.deepEqual(approvedInput, {
    action: "gmail_send",
    to: "sender@example.com",
    subject: "Re: Hello",
    body: "Thanks for writing.",
    approved: true,
  });
  assert.deepEqual(approvalRecord.action_payload.payload, approvedInput);
  assert.deepEqual({ action: executionInput.action, to: executionInput.to, subject: executionInput.subject, body: executionInput.body, approved: executionInput.approved }, approvedInput);
  assert.equal(executionInput.approval_record_id, "approval-1");
});

test("stale drafting lookup filters by user, status, and updated_at cutoff", async () => {
  const query = new InboxQuery([{ id: "inbox-1", status: "drafting" }]);
  const admin = inboxDb(query);
  const result = await loadStaleDraftingItems(admin, "user-1", "2026-12-03T12:00:00.000Z");

  assert.deepEqual(result.data, [{ id: "inbox-1", status: "drafting" }]);
  assert.deepEqual(query.filters, [
    ["user_id", "user-1"],
    ["status", "drafting"],
    ["updated_at", "2026-12-03T12:00:00.000Z"],
  ]);
  assert.equal(query.operators[0], "lt");
});

test("busy approval restores pending state only for the claimed user's sending row", async () => {
  const query = new InboxQuery([]);
  const admin = inboxDb(query);

  await assert.rejects(
    restorePendingAfterBusy(admin, "user-1", "inbox-1"),
    (error: unknown) => error instanceof HttpError
      && error.status === 409
      && error.message === "A background check is running. Try again in a few seconds."
      && error.code === "BUSY_TRY_AGAIN",
  );
  assert.deepEqual(query.patch, { status: "pending_approval" });
  assert.deepEqual(query.filters, [
    ["id", "inbox-1"],
    ["user_id", "user-1"],
    ["status", "sending"],
  ]);
});

test("inbox poll reports a still-running execution as processing", () => {
  assert.deepEqual(getInboxPollRunState({
    id: "execution-1",
    execution_status: "running",
    error_message: null,
  }), {
    kind: "processing",
    executionId: "execution-1",
  });
});

test("inbox poll exposes the actual automation failure", () => {
  assert.deepEqual(getInboxPollRunState({
    id: "execution-1",
    execution_status: "failed",
    error_message: "Gmail API returned HTTP 403",
  }), {
    kind: "failed",
    error: "Gmail API returned HTTP 403",
  });
});

test("inbox poll proceeds to result processing only after success", () => {
  assert.deepEqual(getInboxPollRunState({
    id: "execution-1",
    execution_status: "success",
    error_message: null,
  }), { kind: "success" });
});

class InboxQuery implements PromiseLike<{ data: unknown; error: null }> {
  readonly filters: Array<[string, unknown]> = [];
  readonly operators: string[] = [];
  patch: unknown;

  constructor(private readonly data: unknown) {}

  select() { return this; }
  update(patch: unknown) { this.patch = patch; return this; }
  eq(field: string, value: unknown) { this.filters.push([field, value]); return this; }
  lt(field: string, value: unknown) { this.operators.push("lt"); this.filters.push([field, value]); return this; }

  then<TResult1 = { data: unknown; error: null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve({ data: this.data, error: null }).then(onfulfilled, onrejected);
  }
}

function inboxDb(query: InboxQuery): SupabaseClient {
  return { from: () => query } as unknown as SupabaseClient;
}
