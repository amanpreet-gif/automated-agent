/**
 * The ONLY thing the rest of the app knows about an LLM.
 * To add Claude API / OpenAI / etc. later: implement this interface and return it from getAIProvider().
 */
export interface ChatMessage { role: "system" | "user" | "assistant"; content: string }
export interface CompletionOptions { json?: boolean; temperature?: number; maxTokens?: number }

export interface AIProvider {
  readonly name: string;
  complete(messages: ChatMessage[], options?: CompletionOptions): Promise<string>;
}
