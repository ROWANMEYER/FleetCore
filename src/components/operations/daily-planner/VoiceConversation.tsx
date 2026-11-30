"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAction, useMutation, useQueries, useConvex, type RequestForQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Mic, MicOff, PhoneOff } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { newRequestKey } from "@/src/lib/requestKey";
import { formatCurrency } from "@/src/pdf/formatters";
import { type VoiceCaption } from "@/src/lib/voice/LiveVoiceConnection";
import { GeminiVoiceConnection } from "@/src/lib/voice/GeminiVoiceConnection";
import { queryKnowledge } from "@/src/lib/assistant/queryKnowledge";
import { voiceLoad, voiceReportRange } from "@/src/lib/voice/toolInput";

type Session = NonNullable<FunctionReturnType<typeof api.assistantCapture.get>>;
const button = "min-h-11 rounded-lg border border-[var(--card-border)] px-3 py-2 text-sm disabled:opacity-50";
type Range = { startDate: string; endDate: string };

export function VoiceConversation({ token, session, onActiveChange, onOpenReport }: {
  token: string; session: Session; onActiveChange: (active: boolean) => void; onOpenReport: (range: Range) => void;
}) {
  const queries = useMemo<RequestForQueries>(() => ({ status: { query: api.assistantGemini.status, args: { token } } }), [token]);
  const result = useQueries(queries).status as FunctionReturnType<typeof api.assistantGemini.status> | Error | undefined;
  const status = result instanceof Error ? undefined : result;
  const convex = useConvex();
  const startSession = useAction(api.assistantGemini.start);
  const stage = useMutation(api.assistantCapture.prepareVoice);
  const confirm = useMutation(api.assistantCapture.confirmVoice);
  const [state, setState] = useState("Ready");
  const [captions, setCaptions] = useState<VoiceCaption[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [muted, setMuted] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [text, setText] = useState("");
  const [reportRange, setReportRange] = useState<Range | null>(null);
  const connection = useRef<GeminiVoiceConnection | null>(null);
  const mounted = useRef(false);
  const revision = useRef(session.revision);
  const saveRequest = useRef<{ key: string; id: string } | null>(null);
  const connected = state === "Listening" || state === "Speaking";
  const active = connected || state === "Connecting";
  const review = session.voiceReview;

  useEffect(() => { if (session.revision > revision.current) revision.current = session.revision; }, [session.revision]);
  useEffect(() => {
    mounted.current = true;
    const hide = () => { if (document.hidden) connection.current?.stop(); };
    document.addEventListener("visibilitychange", hide);
    return () => { mounted.current = false; document.removeEventListener("visibilitychange", hide); connection.current?.stop(); onActiveChange(false); };
  }, [onActiveChange]);
  useEffect(() => { onActiveChange(active); }, [active, onActiveChange]);

  function caption(item: VoiceCaption) {
    if (!mounted.current) return;
    setCaptions(previous => {
      const found = previous.some(row => row.id === item.id);
      return (found ? previous.map(row => row.id === item.id ? item : row) : [...previous, item]).slice(-60);
    });
  }

  async function start() {
    if (active || !status?.enabled) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof WebSocket === "undefined" || typeof AudioContext === "undefined") {
      setError("This browser does not support live voice. Open FleetCore in a current Chrome, Edge or Safari browser with microphone access."); return;
    }
    setError(""); setNotice(""); setMuted(false); setPlaybackBlocked(false);
    connection.current?.stop();
    const call = new GeminiVoiceConnection({
      state: value => { if (mounted.current) setState(value); }, caption,
      error: message => { if (mounted.current) setError(message); },
      playbackBlocked: () => { if (mounted.current) setPlaybackBlocked(true); },
      tool: async (name, args) => {
        if (name === "prepare_office_report") {
          const range = voiceReportRange(args);
          if (mounted.current) setReportRange(range);
          return { message: "The office report range is ready. Ask the operator to open report preparation and choose recipients. No email has been sent.", ...range };
        }
        if (name !== "prepare_load") return queryKnowledge(convex, { token, region: session.region,
          backendId: process.env.NEXT_PUBLIC_FLEETCORE_BACKEND_ID ?? "" }, name, args);
        const prepared = await stage({ token, region: session.region, revision: revision.current,
          requestId: newRequestKey(), draft: voiceLoad(args) });
        revision.current = prepared.revision;
        if (mounted.current) setNotice(prepared.reply);
        return prepared;
      },
    });
    connection.current = call;
    await call.start(() => startSession({ token, region: session.region }));
  }

  async function save() {
    if (!review || saving) return;
    const key = `${review.draftKey}:${review.fingerprint}`;
    if (saveRequest.current?.key !== key) saveRequest.current = { key, id: newRequestKey() };
    const requestId = saveRequest.current.id;
    const previouslyMuted = muted;
    connection.current?.mute(true); setMuted(true); setSaving(true); setError("");
    try {
      const reply = await confirm({ token, region: session.region, requestId, revision: session.revision,
        draftKey: review.draftKey, fingerprint: review.fingerprint });
      if (mounted.current) { setNotice(reply); caption({ id: requestId, speaker: "assistant", text: reply }); }
      connection.current?.sendText(`Application save result: ${reply}. The operator has pressed the review Save button. Ask if they want to capture another load.`);
    } catch (problem) { if (mounted.current) setError(problem instanceof Error ? problem.message : "The reviewed load could not be saved."); }
    finally { connection.current?.mute(previouslyMuted); if (mounted.current) { setSaving(false); setMuted(previouslyMuted); } }
  }

  return <section className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain" aria-label="Live voice AI">
    <div className="rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-3">
      <h3 className="font-semibold">Talk to FleetCore · Google Gemini</h3>
      <p className="mt-1 text-sm">Speak naturally. The AI will reply, ask for missing details, and prepare a load for your review.</p>
      <p className="mt-2 text-sm" role="status">{active ? (muted ? "Microphone muted" : state) : status?.message ?? (result instanceof Error ? "The live voice backend needs to be updated or restored before it can connect." : "Checking live voice availability…")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {!active ? <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          disabled={!status?.enabled || saving} onClick={() => void start()}><Mic size={17} />Start voice conversation</button>
          : <><button type="button" className={`${button} inline-flex items-center gap-2`} onClick={() => connection.current?.stop()}><PhoneOff size={17} />End conversation</button>
            <button type="button" className={`${button} inline-flex items-center gap-2`} disabled={!connected || saving} aria-pressed={muted}
              onClick={() => { connection.current?.mute(!muted); setMuted(!muted); }}>{muted ? <MicOff size={17} /> : <Mic size={17} />}{muted ? "Unmute" : "Mute"}</button></>}
        {playbackBlocked && <button type="button" className={button} onClick={() => void connection.current?.play().then(() => setPlaybackBlocked(false)).catch(() => setError("Allow microphone and audio access, then tap Enable microphone and audio again."))}>Enable microphone and audio</button>}
      </div>
      <p className="mt-2 text-xs text-[var(--nav-text-color)]">Audio is shared with Google Gemini during the call. You can interrupt. Calls end after five minutes or when you leave this screen.</p>
      {active && playbackBlocked && <p className="mt-2 text-sm" role="status">Your browser paused microphone and audio. Tap Enable microphone and audio to continue.</p>}
    </div>
    <div role="log" aria-label="Voice conversation captions" className="max-h-48 min-h-20 min-w-0 space-y-2 overflow-y-auto overscroll-contain">
      {!captions.length && <p className="text-sm text-[var(--nav-text-color)]">Try saying: “Yesterday truck 110 took a full load for Shaveco to Cape Town. Johan was driving.”</p>}
      {captions.map(item => <p key={item.id} className={`whitespace-pre-wrap break-words rounded-lg border border-[var(--card-border)] p-2 text-sm ${item.speaker === "user" ? "ml-5 bg-[var(--card-bg)]" : "mr-5"}`}>
        <span className="mb-1 block text-xs font-semibold">{item.speaker === "user" ? "You" : "FleetCore"}</span>{item.text}
      </p>)}
    </div>
    {review && <section className="max-h-64 shrink-0 space-y-2 overflow-auto rounded-xl border-2 border-cyan-600 p-3" aria-label="Review load before saving">
      <h3 className="font-semibold">Review load before saving</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt>Date</dt><dd>{review.preview.date}</dd><dt>Truck</dt><dd>{review.preview.truck}</dd>
        <dt>Customer</dt><dd>{review.preview.client}</dd><dt>Driver</dt><dd>{review.preview.driver}</dd>
        <dt>Route</dt><dd>{review.preview.origin} → {review.preview.destination}</dd>
        <dt>Quantity</dt><dd>{review.preview.quantity || "Full load"} {review.preview.quantityType}</dd>
        <dt>Total</dt><dd className="font-semibold">{formatCurrency(review.preview.amount)}</dd>
      </dl>
      <p className="text-xs">Published tariff checked. Nothing is saved until you press the button. To correct it, tell the assistant what should change.</p>
      <button type="button" className="min-h-11 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={saving} onClick={() => void save()}>{saving ? "Saving reviewed load…" : "Save this load"}</button>
    </section>}
    {reportRange && <button type="button" className={button} onClick={() => { connection.current?.stop(); onOpenReport(reportRange); }}>Open office report preparation · {reportRange.startDate} to {reportRange.endDate}</button>}
    {connected && <form className="flex gap-2" onSubmit={event => { event.preventDefault(); if (!text.trim() || saving) return; connection.current?.sendText(text); caption({ id: newRequestKey(), speaker: "user", text }); setText(""); }}>
      <input aria-label="Message the voice assistant" className="min-w-0 flex-1 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] p-2 text-base" value={text} maxLength={500} onChange={event => setText(event.target.value)} placeholder="Or type to the live AI" />
      <button type="submit" className={button} disabled={!text.trim() || saving}>Send</button>
    </form>}
    {notice && <p className="text-sm" role="status">{notice}</p>}
    {error && <p className="text-sm text-red-500" role="alert">{error}</p>}
  </section>;
}
