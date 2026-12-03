import { Router } from "express";
import { z } from "zod";
import { adminClient } from "../lib/supabase";
import { requireAuth } from "../middleware/auth";
import { asyncHandler, HttpError, idParamSchema, ok } from "../utils/http";
import { approveInboxItem, dismissInboxItem, listInboxItems, pollInbox } from "../services/inbox/inbox.service";

export const inboxRouter = Router();
inboxRouter.use(requireAuth);

inboxRouter.get("/", asyncHandler(async (req, res) => {
  ok(res, await listInboxItems(req.db!, req.user!.id));
}));

inboxRouter.post("/poll", asyncHandler(async (req, res) => {
  if (!adminClient) throw new HttpError(503, "Inbox storage is not configured.", "INBOX_NOT_CONFIGURED");
  ok(res, await pollInbox(req.db!, adminClient, req.user!));
}));

inboxRouter.post("/:id/approve", asyncHandler(async (req, res) => {
  if (!adminClient) throw new HttpError(503, "Inbox storage is not configured.", "INBOX_NOT_CONFIGURED");
  const body = z.object({ reply: z.string().max(5000).optional() }).strict().parse(req.body ?? {});
  ok(res, await approveInboxItem(req.db!, adminClient, req.user!, idParamSchema.parse(req.params.id), body.reply));
}));

inboxRouter.post("/:id/dismiss", asyncHandler(async (req, res) => {
  if (!adminClient) throw new HttpError(503, "Inbox storage is not configured.", "INBOX_NOT_CONFIGURED");
  ok(res, await dismissInboxItem(adminClient, req.user!, idParamSchema.parse(req.params.id)));
}));
