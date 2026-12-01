import { Router } from "express";
import { env } from "../config/env";

export const healthRouter = Router();

/** Public. Reports which optional services are configured (never the secrets themselves). */
healthRouter.get("/", (_req, res) => {
  res.json({
    success: true,
    data: {
      status: "ok",
      service: "ai-automation-agent-server",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      configured: {
        supabase: true,
        groq: Boolean(env.GROQ_API_KEY),
        n8n: Boolean(env.N8N_BASE_URL),
        n8nCallback: Boolean(env.N8N_CALLBACK_SECRET && env.SUPABASE_SERVICE_ROLE_KEY),
      },
    },
  });
});
