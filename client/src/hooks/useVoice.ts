import { useCallback, useEffect, useRef, useState } from "react";
import { transcribeAudio } from "../services/endpoints";

interface RecognitionResult { isFinal: boolean; 0: { transcript: string } }
interface Recognition {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
}
type RecognitionCtor = new () => Recognition;

const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
const RecognitionImpl = w.SpeechRecognition ?? w.webkitSpeechRecognition;
const canRecord = typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/** "browser" = built-in speech recognition, "server" = record audio + Groq Whisper, "none" = unsupported. */
export const voiceMode: "browser" | "server" | "none" = RecognitionImpl ? "browser" : canRecord ? "server" : "none";
export const canSpeak = typeof window.speechSynthesis !== "undefined";

export function useVoice(opts: { lang: string; rate: number; onText: (text: string) => void }) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const recRef = useRef<Recognition | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const onText = useRef(opts.onText);
  onText.current = opts.onText;

  const start = useCallback(async () => {
    setError(null);
    if (voiceMode === "browser" && RecognitionImpl) {
      const rec = new RecognitionImpl();
      rec.lang = opts.lang; rec.interimResults = true; rec.continuous = false;
      let finalText = "";
      rec.onresult = (e) => {
        let live = "";
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0].transcript; else live += r[0].transcript;
        }
        setInterim(live);
      };
      rec.onerror = (e) => setError(e.error === "not-allowed" ? "Microphone permission was denied." : `Voice error: ${e.error}`);
      rec.onend = () => { setListening(false); setInterim(""); if (finalText.trim()) onText.current(finalText.trim()); };
      recRef.current = rec;
      rec.start();
      setListening(true);
    } else if (voiceMode === "server") {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          setListening(false);
          try {
            const { text } = await transcribeAudio(new Blob(chunks, { type: recorder.mimeType }));
            if (text) onText.current(text); else setError("No speech detected.");
          } catch (e) { setError(e instanceof Error ? e.message : "Transcription failed"); }
        };
        mediaRef.current = recorder;
        recorder.start();
        setListening(true);
      } catch { setError("Microphone permission was denied."); }
    } else {
      setError("This browser does not support voice input. Try Chrome or Edge.");
    }
  }, [opts.lang]);

  const stop = useCallback(() => {
    recRef.current?.stop();
    if (mediaRef.current?.state === "recording") mediaRef.current.stop();
  }, []);

  const speak = useCallback((text: string) => {
    if (!canSpeak) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = opts.lang; u.rate = opts.rate;
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  }, [opts.lang, opts.rate]);

  const cancelSpeech = useCallback(() => { if (canSpeak) window.speechSynthesis.cancel(); setSpeaking(false); }, []);

  useEffect(() => () => { recRef.current?.stop(); if (canSpeak) window.speechSynthesis.cancel(); }, []);

  return { listening, interim, error, speaking, start, stop, speak, cancelSpeech };
}
