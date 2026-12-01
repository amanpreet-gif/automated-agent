import express, { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { transcribe } from "../services/voice/voice.service";
import { HttpError, asyncHandler, ok } from "../utils/http";

export const voiceRouter = Router();
voiceRouter.use(requireAuth);

// Body is the raw audio bytes (not JSON). Content-Type must be audio/*.
voiceRouter.post(
  "/transcribe",
  express.raw({ type: ["audio/*"], limit: "10mb" }),
  asyncHandler(async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      throw new HttpError(400, "Send audio bytes with an audio/* Content-Type", "NO_AUDIO");
    }
    ok(res, { text: await transcribe(req.body, req.headers["content-type"] ?? "")});
  }),
);
