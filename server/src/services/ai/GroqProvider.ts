import { HttpError } from "../../utils/http";
import type { AIProvider, ChatMessage, CompletionOptions } from "./AIProvider";

const URL = "https://api.groq.com/openai/v1/chat/completions";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class GroqProvider implements AIProvider {
  readonly name = "groq";
  constructor(private readonly apiKey: string, private readonly model: string) {}

  async complete(messages: ChatMessage[], options: CompletionOptions = {}): Promise<string> {
    const body = JSON.stringify({
      model: this.model,
      messages,
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 1024,
      ...(options.json ? { response_format: { type: "json_object" } } : {}),
    });

    for (let attempt = 0; attempt <= 2; attempt++) {
      let res: Response;
      try {
        res = await fetch(URL, {
          method: "POST",
          headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
          body,
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        throw new HttpError(502, "Could not reach the Groq API", "AI_UNREACHABLE");
      }

      if (res.status === 429) {
        if (attempt < 2) {
          const wait = Math.min(Number(res.headers.get("retry-after")) || 1, 5);
          await sleep(wait * 1000);
          continue; // retry after the suggested delay
        }
        throw new HttpError(429, "Groq rate limit reached. Try again in a moment.", "AI_RATE_LIMIT");
      }
      if (!res.ok) {
        console.error("[groq]", res.status, (await res.text().catch(() => "")).slice(0, 300));
        throw new HttpError(502, `Groq API error (HTTP ${res.status})`, "AI_ERROR");
      }

      const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const content = json.choices?.[0]?.message?.content;
      if (!content) throw new HttpError(502, "Groq returned an empty response", "AI_EMPTY");
      return content;
    }
    throw new HttpError(502, "Groq request failed", "AI_ERROR");
  }
}
