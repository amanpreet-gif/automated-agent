import "dotenv/config";
import { z } from "zod";

// Empty strings in .env become undefined so "not set" is easy to detect.
const optional = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(4000),
  CLIENT_ORIGIN: z.string().default("http://localhost:5173"),
  PUBLIC_API_URL: z.string().default("http://localhost:4000"),

  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: optional,

  GROQ_API_KEY: optional,
  GROQ_MODEL: z.string().default("llama-3.3-70b-versatile"),
  GROQ_STT_MODEL: z.string().default("whisper-large-v3-turbo"),

  ANTHROPIC_API_KEY: optional,
  ANTHROPIC_MODEL: z.string().default("claude-3-5-haiku-latest"),
  GOOGLE_AI_API_KEY: optional,
  GEMINI_MODEL: z.string().default("gemini-2.0-flash"),

  N8N_BASE_URL: optional,
  N8N_WEBHOOK_SECRET: optional,
  N8N_CALLBACK_SECRET: optional,

  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables in server/.env:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
