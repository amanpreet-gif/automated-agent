import { Check, Mic, Send, Square, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge, Button, ErrorNote, Spinner, cx, resetGlassPointer, trackGlassPointer } from "../components/ui";
import { useResource } from "../hooks/useResource";
import { canSpeak, useVoice, voiceMode } from "../hooks/useVoice";
import { approveAction, getConversation, getProfile, listConversations, rejectAction, sendChat } from "../services/endpoints";
import type { Message } from "../types";

const STATUS_TONE = { executed: "ok", failed: "danger", rejected: "neutral", executing: "warn" } as const;

/** The memorable bit: a proposed action looks like a slip you sign off before anything happens. */
function ActionSlip({ message, onApprove, onReject, busy }: { message: Message; onApprove: () => void; onReject: () => void; busy: boolean }) {
  const m = message.metadata;
  if (!m.action) return null;
  const status = m.action_status;
  const gmailParams = m.action.type === "gmail_operation" ? m.action.params : null;
  return (
    <div className="mt-3 rounded-lg border-2 border-dashed border-accent/60 bg-accent-soft/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-sm font-semibold">Proposed action</p>
        {status && status !== "proposed" && <Badge tone={STATUS_TONE[status]}>{status}</Badge>}
      </div>
      <p className="mt-1 text-sm">{m.action_label ?? m.action.type}</p>
      {gmailParams?.operation === "send" && (
        <div className="mt-2 rounded-md bg-bg p-3 text-xs">
          {typeof gmailParams.draft_id === "string" ? (
            <p>Saved draft ID: {gmailParams.draft_id}</p>
          ) : (
            <>
              <p><span className="font-semibold">To:</span> {String(gmailParams.to ?? "")}</p>
              <p className="mt-1"><span className="font-semibold">Subject:</span> {String(gmailParams.subject ?? "")}</p>
              <p className="mt-2 whitespace-pre-wrap">{String(gmailParams.body ?? "")}</p>
            </>
          )}
        </div>
      )}
      {m.plan && m.plan.length > 0 && (
        <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-sm text-muted">{m.plan.map((s, i) => <li key={i}>{s}</li>)}</ol>
      )}
      {m.action_error && <p className="mt-2 text-sm text-danger">{m.action_error}</p>}
      {status === "proposed" && (
        <div className="mt-3 flex gap-2">
          <Button onClick={onApprove} loading={busy}><Check className="size-4" /> Approve and run</Button>
          <Button variant="secondary" onClick={onReject} disabled={busy}><X className="size-4" /> Dismiss</Button>
        </div>
      )}
    </div>
  );
}

function GmailResult({ value }: { value: unknown }) {
  if (!value || typeof value !== "object") return null;
  const result = value as { messages?: unknown[]; id?: string; matchedCount?: number; operation?: string };
  const messages = Array.isArray(result.messages) ? result.messages : [];
  if (messages.length > 0) {
    return (
      <div className="mt-3 space-y-2">
        {messages.map((item, index) => {
          if (!item || typeof item !== "object") return null;
          const email = item as Record<string, unknown>;
          return (
            <details key={String(email.id ?? index)} className="rounded-md border border-line bg-surface p-3">
              <summary className="cursor-pointer">
                <span className="font-semibold">{String(email.subject ?? "(no subject)")}</span>
                <span className="block text-xs text-muted">{String(email.from ?? "Unknown sender")} · {String(email.date ?? "")}</span>
              </summary>
              <p className="mt-2 text-xs text-muted">{String(email.snippet ?? "")}</p>
              {typeof email.body === "string" && email.body && <p className="mt-2 whitespace-pre-wrap text-xs">{email.body}</p>}
              <p className="mt-2 break-all text-[10px] text-muted">Message ID: {String(email.id ?? "")}</p>
            </details>
          );
        })}
      </div>
    );
  }
  if (typeof result.id === "string") return <p className="mt-2 text-xs text-muted">Gmail draft saved · Draft ID: {result.id}</p>;
  if (result.operation && typeof result.matchedCount === "number") {
    return <p className="mt-2 text-xs text-muted">{result.operation === "gmail_archive" ? "Archived" : "Marked as read"} {result.matchedCount} email(s).</p>;
  }
  return null;
}

export default function Chat() {
  const convs = useResource(listConversations);
  const profile = useResource(getProfile);
  const [activeId, setActiveId] = useState<string | undefined>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [speakReplies, setSpeakReplies] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  const voiceSettings = profile.data?.settings.voice;
  useEffect(() => { if (voiceSettings) setSpeakReplies(voiceSettings.autoSpeak); }, [voiceSettings]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, sending]);

  const voice = useVoice({
    lang: voiceSettings?.language ?? "en-US", rate: voiceSettings?.rate ?? 1,
    onText: (text) => void send(text),   // transcribed speech goes straight to the same chat endpoint
  });

  async function open(id: string) {
    setError(null); setActiveId(id);
    try { setMessages((await getConversation(id)).messages); } catch (e) { setError(e instanceof Error ? e.message : "Could not load conversation"); }
  }
  function newChat() { setActiveId(undefined); setMessages([]); setError(null); }

  async function send(text: string) {
    const content = text.trim();
    if (!content || sending) return;
    setInput(""); setError(null); setSending(true);
    const temp: Message = { id: `tmp-${Date.now()}`, conversation_id: activeId ?? "", role: "user", content, metadata: {}, created_at: new Date().toISOString() };
    setMessages((m) => [...m, temp]);
    try {
      const res = await sendChat(content, activeId);
      setMessages((m) => [...m.filter((x) => x.id !== temp.id), res.userMessage, res.assistantMessage]);
      if (!activeId) { setActiveId(res.conversationId); }
      void convs.reload();
      if (speakReplies) voice.speak(res.assistantMessage.content);
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== temp.id));
      setInput(content);
      setError(e instanceof Error ? e.message : "Message failed");
    } finally { setSending(false); }
  }

  async function decide(m: Message, approve: boolean) {
    setBusyAction(m.id); setError(null);
    try {
      if (approve) {
        const { message, resultMessage } = await approveAction(m.id);
        setMessages((all) => [...all.map((x) => (x.id === m.id ? message : x)), resultMessage]);
      } else {
        const message = await rejectAction(m.id);
        setMessages((all) => all.map((x) => (x.id === m.id ? message : x)));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
      if (activeId) void open(activeId); // refresh so the slip shows the real status
    } finally { setBusyAction(null); }
  }

  return (
    <div className="mx-auto grid h-[calc(100vh-7rem)] max-w-6xl gap-4 md:grid-cols-[15rem_1fr]">
      <aside className="hidden overflow-y-auto rounded-xl border border-line bg-surface/35 p-3 md:block">
        <Button variant="secondary" className="mb-3 w-full" onClick={newChat}>New conversation</Button>
        {convs.loading ? <Spinner /> : (convs.data ?? []).length === 0 ? <p className="px-1 text-sm text-muted">No conversations yet.</p> : (
          <ul className="space-y-1">
            {(convs.data ?? []).map((c) => (
              <li key={c.id}>
                <button onClick={() => void open(c.id)} className={cx("w-full truncate rounded-md px-2.5 py-2 text-left text-sm", c.id === activeId ? "bg-accent-soft text-accent" : "text-muted hover:bg-accent-soft/60")}>{c.title}</button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-surface/25">
        <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
          {messages.length === 0 && !sending && (
            <div className="grid h-full place-items-center text-center">
              <div className="max-w-md">
                <p className="font-display text-2xl font-semibold">What should we get done?</p>
                <p className="mt-2 text-sm text-muted">Try “Check my pending tasks”, “Create a follow-up task for tomorrow”, or “Plan my next project”. Anything that changes data is shown to you first.</p>
              </div>
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={cx("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div
                onPointerMove={m.role === "assistant" ? trackGlassPointer : undefined}
                onPointerLeave={m.role === "assistant" ? resetGlassPointer : undefined}
                className={cx(
                  "max-w-[85%] rounded-2xl px-4 py-3 text-sm",
                  m.role === "user"
                    ? "rounded-br-md bg-accent-soft text-ink"
                    : "liquid-glass liquid-glass-interactive rounded-bl-md border border-line bg-surface/55 shadow-[0_8px_24px_rgba(0,0,0,.10)]",
                )}>
                <p className="whitespace-pre-wrap">{m.content}</p>
                {m.role === "assistant" && (
                  <>
                    <GmailResult value={m.metadata.gmail_result} />
                    <ActionSlip message={m} busy={busyAction === m.id} onApprove={() => void decide(m, true)} onReject={() => void decide(m, false)} />
                  </>
                )}
              </div>
            </div>
          ))}
          {sending && <div className="text-sm text-muted" role="status">Thinking…</div>}
          <div ref={bottom} />
        </div>

        <div onPointerMove={trackGlassPointer} onPointerLeave={resetGlassPointer}
          className="liquid-glass liquid-glass-interactive mx-3 mb-3 space-y-2 rounded-xl border border-line bg-surface/50 p-3 sm:mx-4 sm:mb-4 sm:p-4">
          {error && <ErrorNote message={error} />}
          {voice.error && <ErrorNote message={voice.error} />}
          {voice.listening && <p className="text-sm text-danger" role="status">Listening… {voice.interim}</p>}
          <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="flex items-center gap-2">
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type an instruction…" aria-label="Message"
              className="flex-1 rounded-md border border-line bg-bg px-3 py-2.5 text-sm focus:border-accent" disabled={sending} />
            <button type="button" disabled={voiceMode === "none"}
              title={voiceMode === "none" ? "Voice input is not supported in this browser" : voice.listening ? "Stop listening" : "Speak"}
              aria-label={voice.listening ? "Stop listening" : "Start voice input"}
              onClick={() => (voice.listening ? voice.stop() : void voice.start())}
              className={cx("rounded-md border border-line p-2.5 disabled:opacity-40", voice.listening ? "listening border-danger text-danger" : "text-muted hover:bg-accent-soft")}>
              {voice.listening ? <Square className="size-4" /> : <Mic className="size-4" />}
            </button>
            {canSpeak && (
              <button type="button" aria-pressed={speakReplies} aria-label="Read replies aloud"
                onClick={() => { if (speakReplies) voice.cancelSpeech(); setSpeakReplies(!speakReplies); }}
                className={cx("rounded-md border border-line p-2.5", speakReplies ? "bg-accent-soft text-accent" : "text-muted hover:bg-accent-soft")}>
                {speakReplies ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              </button>
            )}
            <Button type="submit" loading={sending} disabled={!input.trim()}><Send className="size-4" /> Send</Button>
          </form>
        </div>
      </div>
    </div>
  );
}
