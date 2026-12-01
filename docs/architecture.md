# Architecture notes

## Request flow for an AI action
1. `POST /api/ai/chat`: backend saves the message, loads *real* context (open tasks, active automations, connected integrations), calls the provider.
2. The model returns JSON. `taskClassifier.ts` validates it with Zod. Invalid output becomes a plain text reply.
3. If an action is proposed it is stored in `messages.metadata` with status `proposed`. Nothing has executed.
4. The user clicks **Approve and run**: `POST /api/ai/actions/:id/approve`. The backend re-validates the stored action, atomically claims it, then executes through the same services the REST API uses.
5. Result is written to the message, the activity log, and a follow-up assistant message.

## Provider routing
- Email intelligence: Claude, with Groq fallback.
- Communication and research: Gemini, with Groq fallback.
- Supervisor, tasks, reminders and voice: Groq.
- Provider selection happens in `services/ai/index.ts`; API keys remain in the server environment.
- A Groq fallback is attempted for configured provider failures. Groq being unavailable is an explicit error.

## Adding another LLM provider
Implement `AIProvider` (`services/ai/AIProvider.ts`) and return it from `getAIProvider()` in `services/ai/index.ts`. Nothing else changes.

## Voice
- Input: browser `SpeechRecognition` when available; otherwise `MediaRecorder` audio is POSTed to `/api/voice/transcribe` (Groq Whisper).
- Output: browser `speechSynthesis`. Transcribed text uses the exact same chat endpoint as typed text.

## Future: outbound phone calls
`services/voice/TelephonyProvider.ts` defines the interface. Planned design:
1. Add a `place_call` action type to `actionSchema` (to number, script). It requires approval like all actions.
2. A provider adapter (Twilio, Vonage, ...) implements `TelephonyProvider`.
3. Provider webhooks (call status) hit a new public route protected by signature verification, mirroring `/automations/callback`.
4. Store calls in a new `calls` table with RLS when this is actually built.

## Execution guarantees
- Duplicate guard: an automation with a `running` log from the last 60 s cannot be started again.
- n8n failures, timeouts (15 s) and unreachable hosts are recorded as `failed` with a message.
- Async workflows reply `{status:"accepted"}` and report via the callback; the log stays `running` until then.
