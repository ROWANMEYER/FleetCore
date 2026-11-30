export type GeminiAudio = { mute: (muted: boolean) => void; play: (pcm: string, rate: number) => void; interrupt: () => void; resume: () => Promise<void>; stop: () => void };
export function pcmBase64(data: ArrayBuffer) {
  const bytes = new Uint8Array(data); let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
export async function browserGeminiAudio(packet: (base64: string) => void, blocked: () => void): Promise<GeminiAudio> {
  // Mobile browsers need this inside the Start button gesture, before permission
  // prompts or worklet downloads consume transient user activation.
  const context = new AudioContext({ latencyHint: "interactive" });
  let stream: MediaStream | undefined, source: MediaStreamAudioSourceNode | undefined, capture: AudioWorkletNode | undefined;
  const playing = new Set<AudioBufferSourceNode>(); let next = 0, stopped = false, muted = false;
  const interrupt = () => { for (const item of playing) item.stop(); playing.clear(); next = 0; };
  const stop = () => {
    if (stopped) return; stopped = true; stream?.getTracks().forEach(track => track.stop());
    context.onstatechange = null;
    interrupt(); capture?.disconnect(); source?.disconnect(); void context.close().catch(() => {});
  };
  try {
    void context.resume().catch(() => { if (!stopped) blocked(); });
    context.onstatechange = () => { if (!stopped && context.state !== "running") blocked(); };
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
    if (!context.audioWorklet || typeof AudioWorkletNode === "undefined") throw new Error("This browser cannot start voice audio. Update Chrome and reopen FleetCore.");
    await context.audioWorklet.addModule("/voice/pcm-capture.worklet.js");
    source = context.createMediaStreamSource(stream);
    capture = new AudioWorkletNode(context, "fleetcore-pcm-capture");
    capture.port.onmessage = (event: MessageEvent<ArrayBuffer>) => { if (!muted && !stopped) packet(pcmBase64(event.data)); };
    source.connect(capture); capture.connect(context.destination);
    // resume() can remain pending rather than reject when autoplay is blocked.
    // Surface that state even before any Gemini audio arrives: capture is paused too.
    if (context.state !== "running") blocked();
    return { mute: value => { muted = value; stream!.getAudioTracks().forEach(track => { track.enabled = !value; }); }, interrupt, stop,
      resume: async () => {
        await context.resume();
        if (context.state !== "running") throw new Error("Tap Enable microphone and audio to resume the conversation.");
      },
      play: (base64, rate) => {
        if (stopped || base64.length > 1_000_000) return;
        if (context.state !== "running") blocked();
        const bytes = atob(base64); if (bytes.length % 2) throw new Error("Invalid Gemini audio.");
        const data = new DataView(Uint8Array.from(bytes, char => char.charCodeAt(0)).buffer);
        const buffer = context!.createBuffer(1, bytes.length / 2, rate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = data.getInt16(i * 2, true) / 32768;
        if (next - context!.currentTime > 30) throw new Error("Gemini's audio buffer is full. End the conversation and retry.");
        const item = context!.createBufferSource(); item.buffer = buffer; item.connect(context!.destination);
        playing.add(item); item.onended = () => { playing.delete(item); item.disconnect(); };
        const at = Math.max(context!.currentTime, next); item.start(at); next = at + buffer.duration;
      } };
  } catch (error) { stop(); throw error; }
}
