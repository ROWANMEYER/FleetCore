export type VoiceCaption = { id: string; speaker: "user" | "assistant"; text: string };
import { isVoiceToolName, type VoiceTool } from "./toolNames";
export type { VoiceTool } from "./toolNames";
type Callbacks = {
  state: (state: string) => void; caption: (caption: VoiceCaption) => void;
  tool: (name: VoiceTool, args: Record<string, unknown>, callId: string) => Promise<unknown>;
  error: (message: string) => void; playbackBlocked: () => void;
};
export type VoiceCallbacks = Callbacks;
export type VoiceEnvironment = {
  microphone: () => Promise<MediaStream>; peer: () => RTCPeerConnection; audio: () => HTMLAudioElement;
  exchange: (sdp: string, secret: string, signal: AbortSignal) => Promise<string>;
};
const browserEnvironment: VoiceEnvironment = {
  microphone: () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }),
  peer: () => new RTCPeerConnection(), audio: () => document.createElement("audio"),
  exchange: async (sdp, secret, signal) => {
    const result = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST", body: sdp, headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/sdp" }, signal,
    });
    if (!result.ok) throw new Error("The live voice connection was rejected. Please reconnect.");
    return result.text();
  },
};

/** Audio never goes through the command parser or browser SpeechRecognition API. */
export class LiveVoiceConnection {
  private peer?: RTCPeerConnection;
  private channel?: RTCDataChannel;
  private microphone?: MediaStream;
  private audio?: HTMLAudioElement;
  private controller = new AbortController();
  private ended = false;
  private connectTimer?: ReturnType<typeof setTimeout>;
  private durationTimer?: ReturnType<typeof setTimeout>;
  private captions = new Map<string, string>();
  private calls = new Set<string>();
  private toolQueue: Promise<void> = Promise.resolve();

  constructor(private callbacks: Callbacks, private environment = browserEnvironment) {}

  async start(credentials: () => Promise<{ clientSecret: string; expiresAt: number }>) {
    try {
      this.callbacks.state("Connecting");
      this.connectTimer = setTimeout(() => this.fail("Voice could not connect in time. Please try again."), 30_000);
      this.microphone = await this.environment.microphone();
      if (this.ended) { this.microphone.getTracks().forEach(track => track.stop()); return; }
      const credential = await credentials();
      if (this.ended) return;
      if (credential.expiresAt * 1000 <= Date.now()) throw new Error("The voice session expired before connecting. Please try again.");
      this.peer = this.environment.peer();
      this.audio = this.environment.audio();
      this.audio.autoplay = true;
      this.peer.ontrack = event => {
        if (!this.audio || this.ended) return;
        this.audio.srcObject = event.streams[0] ?? new MediaStream([event.track]);
        void this.audio.play().catch(() => { if (!this.ended) this.callbacks.playbackBlocked(); });
      };
      this.microphone.getTracks().forEach(track => this.peer!.addTrack(track, this.microphone!));
      this.peer.onconnectionstatechange = () => {
        if (this.peer?.connectionState === "failed" || this.peer?.connectionState === "disconnected") this.fail("The voice connection was lost. Your staged draft is still available.");
      };
      this.channel = this.peer.createDataChannel("oai-events");
      this.channel.onopen = () => {
        if (this.ended) return;
        clearTimeout(this.connectTimer);
        this.callbacks.state("Listening");
        this.durationTimer = setTimeout(() => this.fail("The five-minute voice session ended. Your draft remains available for review."), 5 * 60_000);
        this.sendText("Start our FleetCore voice conversation. Help me resume any pending draft or ask what load I want to capture.");
      };
      this.channel.onmessage = event => { void this.handleEvent(String(event.data)).catch(() => this.fail("The voice conversation could not continue. Please reconnect.")); };
      this.channel.onclose = () => { if (!this.ended) this.fail("The voice conversation ended. Your draft remains available."); };
      const offer = await this.peer.createOffer();
      await this.peer.setLocalDescription(offer);
      const answer = await this.environment.exchange(offer.sdp ?? "", credential.clientSecret, this.controller.signal);
      if (!this.ended) await this.peer.setRemoteDescription({ type: "answer", sdp: answer });
    } catch (error) {
      if (!this.ended) this.fail(error instanceof Error && error.name === "NotAllowedError"
        ? "Microphone access was denied. Allow microphone access to use live voice."
        : error instanceof Error ? error.message : "Voice could not connect.");
    }
  }

  private send(value: unknown) {
    if (!this.ended && this.channel?.readyState === "open") this.channel.send(JSON.stringify(value));
  }
  sendText(text: string) {
    if (!text.trim() || text.length > 2000) return;
    this.send({ type: "conversation.item.create", item: { type: "message", role: "user", content: [{ type: "input_text", text }] } });
    this.send({ type: "response.create" });
  }
  mute(muted: boolean) { this.microphone?.getAudioTracks().forEach(track => { track.enabled = !muted; }); }
  async play() { await this.audio?.play(); }

  async handleEvent(raw: string) {
    if (this.ended || raw.length > 100_000) return;
    let event: Record<string, unknown>;
    try { event = JSON.parse(raw) as Record<string, unknown>; } catch { return; }
    if (!event || typeof event !== "object") return;
    if (event.type === "error") { this.fail("The voice service reported an error. End the call and reconnect."); return; }
    if (event.type === "input_audio_buffer.speech_started") this.callbacks.state("Listening");
    if (event.type === "output_audio_buffer.started") this.callbacks.state("Speaking");
    if (event.type === "output_audio_buffer.stopped") this.callbacks.state("Listening");
    if (event.type === "conversation.item.input_audio_transcription.completed" && typeof event.transcript === "string" && typeof event.item_id === "string") {
      this.callbacks.caption({ id: event.item_id, speaker: "user", text: event.transcript });
    }
    if ((event.type === "response.output_audio_transcript.delta" || event.type === "response.output_audio_transcript.done") && typeof event.item_id === "string") {
      const text = typeof event.transcript === "string" ? event.transcript : `${this.captions.get(event.item_id) ?? ""}${typeof event.delta === "string" ? event.delta : ""}`;
      this.captions.set(event.item_id, text.slice(-8000));
      this.callbacks.caption({ id: event.item_id, speaker: "assistant", text: text.slice(-8000) });
    }
    if (event.type !== "response.done" || !event.response || typeof event.response !== "object") return;
    const response = event.response as { status?: string; output?: unknown[] };
    if (response.status === "failed") { this.fail("The voice service could not finish its reply. Please reconnect."); return; }
    const outputs = Array.isArray(response.output) ? response.output : [];
    const calls = outputs.filter((item): item is { type: string; call_id: string; name: string; arguments: string } =>
      !!item && typeof item === "object" && "type" in item && item.type === "function_call" && "call_id" in item && typeof item.call_id === "string"
        && "name" in item && typeof item.name === "string" && "arguments" in item && typeof item.arguments === "string");
    // Serialize tool work: every stage sees the prior successful revision, even across two response events.
    this.toolQueue = this.toolQueue.then(async () => {
      let completed = false;
      for (const call of calls) {
        if (this.ended || this.calls.has(call.call_id)) continue;
        if (this.calls.size >= 32) { this.fail("This voice session reached its instruction limit. Reconnect to continue."); return; }
        this.calls.add(call.call_id);
        let result: unknown;
        try {
          if (!isVoiceToolName(call.name)) throw new Error("That action is unavailable. Loads require the review button; emails require office approval.");
          const args: unknown = JSON.parse(call.arguments);
          if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("Please clarify the load details.");
          result = await this.callbacks.tool(call.name, args as Record<string, unknown>, call.call_id);
        } catch (error) { result = { error: error instanceof Error ? error.message : "The draft could not be prepared." }; }
        this.send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: call.call_id, output: JSON.stringify(result) } });
        completed = true;
      }
      if (completed) this.send({ type: "response.create" });
    });
    await this.toolQueue;
  }

  private fail(message: string) { if (this.ended) return; this.callbacks.error(message); this.stop(); }
  stop() {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.connectTimer); clearTimeout(this.durationTimer); this.controller.abort();
    this.microphone?.getTracks().forEach(track => track.stop());
    this.channel?.close(); this.peer?.close();
    if (this.audio) { this.audio.pause(); this.audio.srcObject = null; this.audio.remove(); }
    this.callbacks.state("Ended");
  }
}
