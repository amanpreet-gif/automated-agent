import { HttpError } from "../../utils/http";
import type { AIProvider, ChatMessage, CompletionOptions } from "./AIProvider";

export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  constructor(private readonly apiKey: string, private readonly model: string) {}

  async complete(messages: ChatMessage[], options: CompletionOptions = {}): Promise<string> {
    const contents = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
    const systemInstruction = messages.find((m) => m.role === "system")?.content;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
        contents,
        generationConfig: { temperature: options.temperature ?? 0.3, maxOutputTokens: options.maxTokens ?? 1024,
          ...(options.json ? { responseMimeType: "application/json" } : {}) },
      }),
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (!res) throw new HttpError(502, "Could not reach Gemini", "AI_UNREACHABLE");
    if (res.status === 429) throw new HttpError(429, "Gemini rate limit reached", "AI_RATE_LIMIT");
    if (!res.ok) throw new HttpError(502, `Gemini API error (HTTP ${res.status})`, "AI_ERROR");
    const json = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = json.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim();
    if (!text) throw new HttpError(502, "Gemini returned an empty response", "AI_EMPTY");
    return text;
  }
}
