"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { MessageCircle, Mic, Square, X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useAuth, useRegionArg } from "@/src/components/auth/AuthProvider";
import { newRequestKey } from "@/src/lib/requestKey";
import AssistantOfficeReports from "./AssistantOfficeReports";
import { ModalShell } from "@/src/components/common/ModalShell";
import { getUserRegionOptions, isRegion, REGION_LABELS, type Region } from "@/src/lib/regions";
import { VoiceConversation } from "./VoiceConversation";

type Recognition = {
  lang: string;
  start(): void;
  abort(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
};
type RecognitionWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const control = "inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--card-border)] px-3 text-sm hover:bg-[var(--card-bg)] disabled:opacity-50";
export default function CaptureAssistant() {
  const { token } = useAuth();
  const access = useQuery(api.assistantOperators.access, token ? { token } : "skip");
  if (!token || !access?.enabled || access.monthTurns === undefined) return null;
  return <AssistantLauncher token={token}
    monthlyLimitReached={access.monthlyTurnLimit !== undefined && access.monthTurns >= access.monthlyTurnLimit} />;
}

function AssistantLauncher({ token, monthlyLimitReached }: { token: string; monthlyLimitReached: boolean }) {
  const initialRegion = useRegionArg();
  const [open, setOpen] = useState(false);
  const [region, setRegion] = useState<Region | undefined>();
  const close = () => setOpen(false);
  return <>
    <button type="button" className="fixed right-3 top-16 z-30 min-h-11 min-w-11 rounded-full border border-[var(--card-border)] bg-[var(--background)] p-2.5 shadow-lg md:bottom-5 md:right-5 md:top-auto"
      onClick={() => { setRegion(initialRegion); setOpen(true); }} aria-label="Open Capture Assistant" title="Capture Assistant" aria-haspopup="dialog">
      <MessageCircle size={20} />
    </button>
    <ModalShell open={open} onClose={close} portal zIndexClass="z-[70]"
      className="mx-0! self-start rounded-none! border-0! max-w-none! md:mx-4! md:max-w-xl! md:self-center md:rounded-xl! md:border!">
      {open && <CapturePanel key={region ?? "default"} token={token} region={region} onClose={close}
        selectRegion={setRegion} atLimit={monthlyLimitReached} />}
    </ModalShell>
  </>;
}

function CapturePanel({ token, region, selectRegion, atLimit, onClose }: {
  token: string; region?: Region; selectRegion?: (region: Region) => void; atLimit: boolean; onClose: () => void;
}) {
  const { user } = useAuth();
  const regionOptions = getUserRegionOptions(user);
  const session = useQuery(api.assistantCapture.get, { token, region });
  const sendTurn = useMutation(api.assistantCapture.turn);
  const [message, setMessage] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [readReplies, setReadReplies] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [officeRange, setOfficeRange] = useState<{ startDate: string; endDate: string } | null>(null);
  const [mode, setMode] = useState<"voice" | "commands">("voice");
  const [voiceActive, setVoiceActive] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const viewportPanel = useRef<HTMLElement>(null);
  const recordingTimer = useRef<number | undefined>(undefined);
  const transcript = useRef<HTMLDivElement>(null);
  const pending = useRef<{ requestId: string; message: string; region: string } | null>(null);
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const activeDraft = session?.drafts.find(draft => draft.key === session.activeDraft);

  useEffect(() => {
    mounted.current = true;
    const viewport = window.visualViewport;
    function updateViewport() {
      if (viewport) viewportPanel.current?.style.setProperty("--assistant-viewport", `${viewport.height}px`);
    }
    function stopWhenHidden() {
      if (!document.hidden) return;
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
      setSpeaking(false);
    }
    updateViewport();
    viewport?.addEventListener("resize", updateViewport);
    document.addEventListener("visibilitychange", stopWhenHidden);
    return () => {
      mounted.current = false;
      viewport?.removeEventListener("resize", updateViewport);
      document.removeEventListener("visibilitychange", stopWhenHidden);
      window.clearTimeout(recordingTimer.current);
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [session]);

  function listen() {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    if (recognition.current) {
      recognition.current.abort();
      return;
    }
    const browser = window as RecognitionWindow;
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Speech) {
      setError("Voice recognition is unavailable in this browser. You can type your instruction.");
      return;
    }
    setError("");
    const voice = new Speech();
    recognition.current = voice;
    voice.lang = "en-ZA";
    voice.onresult = event => {
      if (mounted.current) setMessage(event.results[0]?.[0]?.transcript ?? "");
    };
    voice.onerror = event => {
      if (mounted.current && event.error !== "aborted") setError("Could not recognise speech. Check microphone access or type your instruction.");
    };
    voice.onend = () => {
      window.clearTimeout(recordingTimer.current);
      recognition.current = null;
      if (mounted.current) setListening(false);
    };
    try {
      voice.start();
      setListening(true);
      recordingTimer.current = window.setTimeout(() => voice.abort(), 60_000);
    } catch {
      recognition.current = null;
      setError("Could not start the microphone.");
    }
  }

  async function submit(value: string) {
    if (!session || !value.trim() || inFlight.current) return;
    const text = value.trim();
    const last = pending.current;
    const request = last?.message === text && last.region === session.region
      ? last : { requestId: newRequestKey(), message: text, region: session.region };
    pending.current = request;
    inFlight.current = true;
    setSending(true);
    setError("");
    try {
      const reply = await sendTurn({ token, region: session.region, revision: session.revision, requestId: request.requestId, message: text });
      pending.current = null;
      if (!mounted.current) return;
      setMessage("");
      if (readReplies && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        const voice = new SpeechSynthesisUtterance(reply);
        voice.lang = "en-ZA";
        voice.onend = voice.onerror = () => { if (mounted.current) setSpeaking(false); };
        setSpeaking(true);
        window.speechSynthesis.speak(voice);
      }
    } catch (problem) {
      if (mounted.current) setError(problem instanceof Error ? problem.message : "The instruction could not be saved.");
    } finally {
      inFlight.current = false;
      if (mounted.current) setSending(false);
    }
  }

  return <section ref={viewportPanel} role="dialog" aria-modal="true" aria-labelledby="capture-assistant-title"
    className="flex h-[var(--assistant-viewport,100dvh)] min-h-0 flex-col overflow-hidden bg-[var(--background)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] md:h-[min(43rem,85dvh)] md:p-4">
    <header className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h2 id="capture-assistant-title" className="font-semibold">Capture Assistant</h2>
        {session && <p className="text-sm">Capturing {session.date} · {REGION_LABELS[session.region]}</p>}
        {activeDraft && <p className="text-sm">Active draft for {activeDraft.date}{activeDraft.truck ? ` · Truck ${activeDraft.truck}` : ""}</p>}
      </div>
      <button type="button" className={control} onClick={onClose} aria-label="Close Capture Assistant"><X size={18} /></button>
    </header>
    {selectRegion && <label className="mb-2 flex flex-wrap items-center gap-2 text-sm">Capture region
      <select className={control} value={region ?? ""} disabled={sending || listening || voiceActive || !!message.trim() || !!officeRange}
        onChange={event => { if (isRegion(event.target.value)) selectRegion(event.target.value); }}>
        <option value="" disabled>Choose a region</option>
        {regionOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>}
    {session === null && <p className="text-sm">Choose a capture region to open your conversation.</p>}
    {session === undefined && <p className="text-sm">Loading conversation…</p>}
    {session && officeRange && <AssistantOfficeReports key={session.region} token={token} region={session.region}
      range={officeRange} onBack={() => setOfficeRange(null)} />}
    {session && !officeRange && <>
      <div className="flex flex-wrap gap-2" aria-label="Assistant mode">
        <button type="button" className={control} aria-pressed={mode === "voice"} disabled={sending || listening} onClick={() => setMode("voice")}>Voice AI</button>
        <button type="button" className={control} aria-pressed={mode === "commands"} disabled={voiceActive} onClick={() => setMode("commands")}>Command entry</button>
      </div>
      <button type="button" className={`${control} mb-2 self-start`}
        disabled={voiceActive}
        onClick={() => setOfficeRange({ startDate: session.date, endDate: session.date })}>Office reports</button>
      {mode === "voice" ? <VoiceConversation token={token} session={session} onActiveChange={setVoiceActive} onOpenReport={setOfficeRange} /> : <>
      <p className="text-xs text-[var(--nav-text-color)]">Command entry uses fixed commands and browser dictation. Complete commands save immediately. Choose Voice AI for a conversation and review before saving.</p>
      <div ref={transcript} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1" role="log" aria-label="Capture conversation">
        {!session.turns.length && <p className="text-sm">Try “Yesterday”, then “Truck 110, Shaveco, full load to Cape Town, driver Johan”.</p>}
        {session.turns.map(turn => <div key={turn._id} className="space-y-1 text-sm">
          <p className="ml-6 rounded-lg bg-[var(--card-bg)] px-3 py-2">{turn.message}</p>
          <p className="mr-6 rounded-lg border border-[var(--card-border)] px-3 py-2">{turn.reply}</p>
          {turn.reportRange && <button type="button" className="underline" onClick={() => setOfficeRange(turn.reportRange ?? null)}>Open report preparation</button>}
        </div>)}
      </div>
      {session.drafts.length > 0 && <details className="my-2 max-h-32 overflow-auto text-sm">
        <summary>{session.drafts.length} unresolved draft(s)</summary>
        <ul className="space-y-1 py-1">{session.drafts.map((draft, index) => <li key={draft.key}>
          <button type="button" className="underline" disabled={sending} aria-current={draft.key === activeDraft?.key ? "true" : undefined} onClick={() => void submit(`Resume draft ${index + 1}`)}>
            {index + 1}. {draft.date} · {draft.truck ?? "No truck"} · {draft.client ?? "No customer"}
          </button>
          {draft.issue && <p>{draft.issue}</p>}
          {draft.key === activeDraft?.key && <button type="button" className="underline" disabled={sending}
            onClick={() => void submit("Retry draft")}>Retry draft</button>}
        </li>)}</ul>
      </details>}
      <form className="mt-3 space-y-2" onSubmit={event => { event.preventDefault(); void submit(message); }}>
        <label className="sr-only" htmlFor="capture-assistant-message">Capture instruction</label>
        <textarea id="capture-assistant-message" rows={2} maxLength={500} value={message} disabled={sending}
          className="w-full rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-2 text-base"
          placeholder="Type an instruction or use the microphone" onChange={event => setMessage(event.target.value)} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={control} onClick={listen} disabled={sending} aria-pressed={listening}>
            {listening ? <Square size={16} /> : <Mic size={16} />}{listening ? "Stop listening" : "Microphone"}
          </button>
          <button type="submit" className={control} disabled={sending || listening || !message.trim()}>{sending ? "Saving…" : "Send"}</button>
          <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={readReplies} onChange={event => {
            setReadReplies(event.target.checked);
            if (!event.target.checked) { window.speechSynthesis?.cancel(); setSpeaking(false); }
          }} />Read replies</label>
        </div>
        {atLimit && <p role="status" className="text-sm text-amber-500">Your monthly instruction limit has been reached.</p>}
        <p className="text-xs text-[var(--nav-text-color)]">
          {listening ? "Listening…" : speaking ? "Speaking. Use Microphone to interrupt." : "Voice input uses your browser’s speech service. Review the transcript before sending."}
        </p>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-red-500">{error}</p>}
      </>}
    </>}
  </section>;
}
