export type GeminiAudio = { mute: (muted: boolean) => void; play: (pcm: string, rate: number) => void; interrupt: () => void; resume: () => Promise<void>; stop: () => void };
export function pcmBase64(data: ArrayBuffer) {
  const bytes = new Uint8Array(data); let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
export async function browserGeminiAudio(packet: (base64: string) => void, blocked: () => void): Promise<GeminiAudio> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
  let context: AudioContext | undefined, source: MediaStreamAudioSourceNode | undefined, capture: AudioWorkletNode | undefined;
  const playing = new Set<AudioBufferSourceNode>(); let next = 0, stopped = false, muted = false;
  const interrupt = () => { for (const item of playing) item.stop(); playing.clear(); next = 0; };
  const stop = () => {
    if (stopped) return; stopped = true; stream.getTracks().forEach(track => track.stop());
    interrupt(); capture?.disconnect(); source?.disconnect(); if (context) void context.close();
  };
  try {
    context = new AudioContext({ latencyHint: "interactive" });
    await context.audioWorklet.addModule("/voice/pcm-capture.worklet.js");
    source = context.createMediaStreamSource(stream);
    capture = new AudioWorkletNode(context, "fleetcore-pcm-capture");
    capture.port.onmessage = (event: MessageEvent<ArrayBuffer>) => { if (!muted && !stopped) packet(pcmBase64(event.data)); };
    source.connect(capture); capture.connect(context.destination);
    void context.resume().catch(blocked);
    return { mute: value => { muted = value; stream.getAudioTracks().forEach(track => { track.enabled = !value; }); }, interrupt, stop,
      resume: () => context!.resume(),
      play: (base64, rate) => {
        if (stopped || base64.length > 1_000_000) return;
        if (context!.state === "suspended") blocked();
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
