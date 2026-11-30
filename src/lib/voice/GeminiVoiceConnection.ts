import { isVoiceToolName } from "./toolNames";
import type { VoiceCallbacks } from "./LiveVoiceConnection";
import { browserGeminiAudio, type GeminiAudio } from "./geminiAudio";
import { GEMINI_LIVE_MODELS } from "./geminiSession";

export type GeminiEnvironment = {
  audio: (packet: (base64: string) => void, blocked: () => void) => Promise<GeminiAudio>;
  socket: (secret: string) => WebSocket;
};
const environment: GeminiEnvironment = { audio: browserGeminiAudio,
  socket: secret => new WebSocket(`wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(secret)}`) };
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
export class GeminiVoiceConnection {
  private audio?: GeminiAudio;
  private socket?: WebSocket;
  private ended = false;
  private ready = false;
  private muted = false;
  private timer?: ReturnType<typeof setTimeout>;
  private duration?: ReturnType<typeof setTimeout>;
  private incoming: Promise<void> = Promise.resolve();
  private seen = new Set<string>();
  private cancelled = new Set<string>();
  private turn = 0;
  private input = "";
  private output = "";

  constructor(private callbacks: VoiceCallbacks, private env = environment) {}
  async start(credentials: () => Promise<{ clientSecret: string; expiresAt: number; model?: string }>) {
    try {
      this.callbacks.state("Connecting");
      this.timer = setTimeout(() => this.fail("Gemini could not connect in time. Check the Live API setup and retry."), 30_000);
      this.audio = await this.env.audio(data => {
        if (this.ready && !this.muted) this.send({ realtimeInput: { audio: { data, mimeType: "audio/pcm;rate=16000" } } });
      }, this.callbacks.playbackBlocked);
      if (this.ended) { this.audio.stop(); return; }
      this.audio.mute(this.muted);
      const credential = await credentials();
      if (this.ended) return;
      if (credential.expiresAt * 1000 <= Date.now() || !GEMINI_LIVE_MODELS.some(model => model === credential.model)) throw new Error("The Gemini credential expired or has an unsupported model. Reconnect.");
      this.socket = this.env.socket(credential.clientSecret);
      this.socket.onopen = () => this.send({ setup: { model: `models/${credential.model}` } });
      this.socket.onmessage = event => {
        this.incoming = this.incoming.then(async () => {
          const raw = event.data instanceof Blob ? await event.data.text() : String(event.data);
          await this.handleEvent(raw);
        }).catch(() => this.fail("Gemini could not continue the conversation. Your draft remains saved for review."));
      };
      this.socket.onerror = () => this.fail("Gemini could not open the voice connection. Check network access and the project's Live API quota.");
      this.socket.onclose = event => {
        if (this.ended) return;
        const reason = event.reason.toLowerCase();
        this.fail(/quota|resource.exhausted|rate.limit/.test(reason)
          ? "Gemini's Live quota is unavailable or exhausted. Check the approved project quota or try again later."
          : /permission|not.found|not.supported|not.available|unauth/.test(reason)
            ? "Gemini denied this Live connection. Check key permissions and whether the selected model is available to this project."
            : `Gemini closed the voice connection (code ${event.code}). Your draft remains available; reconnect to retry.`);
      };
    } catch (error) {
      if (!this.ended) this.fail(error instanceof Error && error.name === "NotAllowedError" ? "Allow microphone access to use Gemini voice."
        : error instanceof Error ? error.message : "Gemini could not connect.");
    }
  }
  private send(message: unknown) { if (!this.ended && this.socket?.readyState === 1) this.socket.send(JSON.stringify(message)); }
  sendText(text: string) {
    if (!this.ready || !text.trim() || text.length > 2000) return;
    this.send({ clientContent: { turns: [{ role: "user", parts: [{ text }] }], turnComplete: true } });
  }
  mute(value: boolean) {
    this.muted = value; this.audio?.mute(value);
    if (value && this.ready) this.send({ realtimeInput: { audioStreamEnd: true } });
  }
  async play() { await this.audio?.resume(); }
  async handleEvent(raw: string) {
    if (this.ended || raw.length > 2_000_000) return;
    const event = record(JSON.parse(raw));
    if (event.error) { this.fail("Gemini rejected the session. Check the project quota, API key and Live model access."); return; }
    if (event.setupComplete && !this.ready) {
      this.ready = true; clearTimeout(this.timer); this.callbacks.state("Listening");
      this.duration = setTimeout(() => this.fail("The five-minute Gemini call ended. Your draft remains available."), 5 * 60_000);
      this.sendText("Ask what FleetCore load I want to prepare and remind me to review before saving.");
    }
    const content = record(event.serverContent);
    if (content.interrupted) { this.audio?.interrupt(); this.callbacks.state("Listening"); }
    const input = record(content.inputTranscription), output = record(content.outputTranscription);
    if (typeof input.text === "string") {
      this.input = (this.input + input.text).slice(-8000);
      this.callbacks.caption({ id: `gemini-user-${this.turn}`, speaker: "user", text: this.input });
    }
    if (typeof output.text === "string") {
      this.output = (this.output + output.text).slice(-8000);
      this.callbacks.caption({ id: `gemini-assistant-${this.turn}`, speaker: "assistant", text: this.output });
    }
    const parts = record(content.modelTurn).parts;
    if (Array.isArray(parts)) for (const part of parts) {
      const audio = record(record(part).inlineData);
      if (typeof audio.data === "string" && typeof audio.mimeType === "string" && audio.mimeType.startsWith("audio/pcm")) {
        this.audio?.play(audio.data, 24000); this.callbacks.state("Speaking");
      }
    }
    if (content.turnComplete) { this.turn++; this.input = ""; this.output = ""; this.callbacks.state("Listening"); }
    const cancelled = record(event.toolCallCancellation).ids;
    if (Array.isArray(cancelled)) for (const id of cancelled) if (typeof id === "string") this.cancelled.add(id);
    const calls = record(event.toolCall).functionCalls;
    if (!Array.isArray(calls)) return;
    for (const value of calls) {
      const call = record(value);
      if (typeof call.id !== "string" || typeof call.name !== "string" || this.seen.has(call.id) || this.cancelled.has(call.id)) continue;
      if (this.seen.size >= 32) { this.fail("This Gemini conversation reached its instruction limit. Reconnect to continue."); return; }
      this.seen.add(call.id);
      let response: unknown;
      try {
        if (!isVoiceToolName(call.name)) throw new Error("Only draft and report preparation are available. Saving and email sending require their review buttons.");
        response = await this.callbacks.tool(call.name, record(call.args), call.id);
      } catch (error) { response = { error: error instanceof Error ? error.message : "The draft could not be prepared." }; }
      if (!this.cancelled.has(call.id)) this.send({ toolResponse: { functionResponses: [{ id: call.id, name: call.name, response }] } });
    }
  }
  private fail(message: string) { if (!this.ended) { this.callbacks.error(message); this.stop(); } }
  stop() {
    if (this.ended) return; this.ended = true; this.ready = false;
    clearTimeout(this.timer); clearTimeout(this.duration); this.audio?.stop(); this.socket?.close(); this.callbacks.state("Ended");
  }
}
