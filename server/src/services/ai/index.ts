import { env } from "../../config/env";
import { HttpError } from "../../utils/http";
import type { AIProvider } from "./AIProvider";
import { ClaudeProvider } from "./ClaudeProvider";
import { GeminiProvider } from "./GeminiProvider";
import { GroqProvider } from "./GroqProvider";

export type AgentName = "supervisor" | "email" | "communication" | "task" | "voice" | "research" | "automation";

export function providerForAgent(agent: AgentName): AIProvider {
  if (agent === "email" && env.ANTHROPIC_API_KEY) return new ClaudeProvider(env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL);
  if (agent === "communication" && env.GOOGLE_AI_API_KEY) return new GeminiProvider(env.GOOGLE_AI_API_KEY, env.GEMINI_MODEL);
  if (agent === "research" && env.GOOGLE_AI_API_KEY) return new GeminiProvider(env.GOOGLE_AI_API_KEY, env.GEMINI_MODEL);
  if ((agent === "task" || agent === "voice" || agent === "supervisor" || agent === "automation") && env.GROQ_API_KEY) {
    return new GroqProvider(env.GROQ_API_KEY, env.GROQ_MODEL);
  }
  if (env.GROQ_API_KEY) return new GroqProvider(env.GROQ_API_KEY, env.GROQ_MODEL);
  throw new HttpError(503, "Groq fallback is not configured: set GROQ_API_KEY in server/.env", "AI_NOT_CONFIGURED");
}

export async function completeForAgent(agent: AgentName, messages: Parameters<AIProvider["complete"]>[0], options?: Parameters<AIProvider["complete"]>[1]): Promise<{ provider: AIProvider; text: string }> {
  const primary = providerForAgent(agent);
  try {
    return { provider: primary, text: await primary.complete(messages, options) };
  } catch (err) {
    if (primary.name !== "groq" && env.GROQ_API_KEY) {
      const fallback = new GroqProvider(env.GROQ_API_KEY, env.GROQ_MODEL);
      try { return { provider: fallback, text: await fallback.complete(messages, options) }; }
      catch (fallbackError) { throw fallbackError; }
    }
    throw err;
  }
}

export function getAIProvider(): AIProvider { return providerForAgent("supervisor"); }

export const aiStatus = () => ({
  provider: "routed", model: env.GROQ_MODEL,
  configured: Boolean(env.GROQ_API_KEY),
  providers: {
    claude: { configured: Boolean(env.ANTHROPIC_API_KEY), model: env.ANTHROPIC_MODEL },
    gemini: { configured: Boolean(env.GOOGLE_AI_API_KEY), model: env.GEMINI_MODEL },
    groq: { configured: Boolean(env.GROQ_API_KEY), model: env.GROQ_MODEL },
  },
});
