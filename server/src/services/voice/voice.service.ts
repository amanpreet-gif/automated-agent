import { env } from "../../config/env";
import { HttpError } from "../../utils/http";

const EXT: Record<string, string> = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-wav": "wav" };

/** Server-side speech-to-text via Groq Whisper (fallback for browsers without SpeechRecognition). */
export async function transcribe(audio: Buffer, contentType: string): Promise<string> {
  if (!env.GROQ_API_KEY) throw new HttpError(503, "Speech-to-text needs GROQ_API_KEY in server/.env", "STT_NOT_CONFIGURED");
  const mime = contentType.split(";")[0].trim().toLowerCase();
  const ext = EXT[mime];
  if (!ext) throw new HttpError(415, `Unsupported audio type: ${mime}`, "UNSUPPORTED_AUDIO");

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: mime }), `audio.${ext}`);
  form.append("model", env.GROQ_STT_MODEL);
  form.append("response_format", "json");

  let res: Response;
  try {
    res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST", headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` }, body: form, signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new HttpError(502, "Could not reach Groq speech-to-text", "STT_UNREACHABLE");
  }
  if (res.status === 429) throw new HttpError(429, "Speech-to-text rate limit reached. Try again shortly.", "STT_RATE_LIMIT");
  if (!res.ok) throw new HttpError(502, `Speech-to-text failed (HTTP ${res.status})`, "STT_FAILED");
  const json = (await res.json()) as { text?: string };
  return (json.text ?? "").trim();
}
