import { Router } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth } from "../middleware/auth";
import {
  approveAction, chatSchema, getConversation, handleChat, listConversations, rejectAction,
} from "../services/ai/AIOrchestrator";
import { asyncHandler, idParamSchema, ok } from "../utils/http";

export const aiRouter = Router();
aiRouter.use(requireAuth);
// LLM calls cost money/quota: 20 per minute per IP is plenty for a demo.
aiRouter.use(rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { success: false, error: { message: "Too many AI requests. Slow down for a minute.", code: "RATE_LIMITED" } } }));

aiRouter.post("/chat", asyncHandler(async (req, res) => {
  ok(res, await handleChat(req.db!, req.user!, chatSchema.parse(req.body)));
}));
aiRouter.get("/conversations", asyncHandler(async (req, res) => ok(res, await listConversations(req.db!))));
aiRouter.get("/conversations/:id", asyncHandler(async (req, res) => {
  ok(res, await getConversation(req.db!, idParamSchema.parse(req.params.id)));
}));
aiRouter.post("/actions/:messageId/approve", asyncHandler(async (req, res) => {
  ok(res, await approveAction(req.db!, req.user!, idParamSchema.parse(req.params.messageId)));
}));
aiRouter.post("/actions/:messageId/reject", asyncHandler(async (req, res) => {
  ok(res, await rejectAction(req.db!, req.user!, idParamSchema.parse(req.params.messageId)));
}));
