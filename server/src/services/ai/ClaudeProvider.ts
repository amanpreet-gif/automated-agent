import { env } from "../../config/env";
import { HttpError } from "../../utils/http";
import type { AIProvider, ChatMessage, CompletionOptions } from "./AIProvider";

export class ClaudeProvider implements AIProvider {
  readonly name = "claude";
  constructor(private readonly apiKey: string, private readonly model: string) {}

  async complete(messages: ChatMessage[], options: CompletionOptions = {}): Promise<string> {
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const input = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({ model: this.model, max_tokens: options.maxTokens ?? 1024, temperature: options.temperature ?? 0.3, system, messages: input }),
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (!res) throw new HttpError(502, "Could not reach Claude", "AI_UNREACHABLE");
    if (res.status === 429) throw new HttpError(429, "Claude rate limit reached", "AI_RATE_LIMIT");
    if (!res.ok) throw new HttpError(502, `Claude API error (HTTP ${res.status})`, "AI_ERROR");
    const json = await res.json() as { content?: { text?: string }[] };
    const text = json.content?.map((part) => part.text ?? "").join("").trim();
    if (!text) throw new HttpError(502, "Claude returned an empty response", "AI_EMPTY");
    return text;
  }
}
