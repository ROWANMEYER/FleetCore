import { afterEach, describe, expect, it, vi } from "vitest";
import { LiveVoiceConnection, type VoiceEnvironment } from "./LiveVoiceConnection";
import { voiceLoad, voiceReportRange } from "./toolInput";
import { voiceSessionConfig } from "./sessionConfig";

const open: LiveVoiceConnection[] = [];
afterEach(() => { open.forEach(call => call.stop()); open.length = 0; });
function fixture() {
  const track = { enabled: true, stop: vi.fn() };
  const microphone = { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream;
  const channel = { readyState: "open", send: vi.fn(), close: vi.fn(), onopen: undefined as (() => void) | undefined, onmessage: undefined };
  const peer = { addTrack: vi.fn(), createDataChannel: () => channel, createOffer: vi.fn().mockResolvedValue({ type: "offer", sdp: "synthetic-sdp" }),
    setLocalDescription: vi.fn(), setRemoteDescription: vi.fn(), close: vi.fn() };
  const audio = { autoplay: false, pause: vi.fn(), remove: vi.fn(), play: vi.fn().mockResolvedValue(undefined), srcObject: null };
  const environment: VoiceEnvironment = { microphone: vi.fn().mockResolvedValue(microphone), peer: () => peer as unknown as RTCPeerConnection,
    audio: () => audio as unknown as HTMLAudioElement, exchange: vi.fn().mockResolvedValue("synthetic-answer") };
  const callbacks = { state: vi.fn(), caption: vi.fn(), error: vi.fn(), playbackBlocked: vi.fn(), tool: vi.fn().mockResolvedValue({ reply: "Review before saving", revision: 1 }) };
  const call = new LiveVoiceConnection(callbacks, environment); open.push(call);
  const connect = async () => { await call.start(async () => ({ clientSecret: "ephemeral", expiresAt: Date.now()/1000 + 60 })); channel.onopen?.(); };
  return { call, callbacks, environment, track, channel, peer, audio, connect };
}
const toolEvent = (name = "prepare_load", callId = "call-1") => JSON.stringify({ type: "response.done", response: { status: "completed", output: [
  { type: "function_call", call_id: callId, name, arguments: JSON.stringify({ date: "2026-11-28", truck: "110", client: "Shaveco", destination: "Cape Town", driver: "Johan", fullLoad: true }) },
] } });

describe("live speech-to-speech transport", () => {
  it("connects using ephemeral credentials, delivers captions and stages one tool call once", async () => {
    const h = fixture(); await h.connect();
    expect(h.environment.exchange).toHaveBeenCalledWith("synthetic-sdp", "ephemeral", expect.any(AbortSignal));
    expect(h.peer.setRemoteDescription).toHaveBeenCalledWith({ type: "answer", sdp: "synthetic-answer" });
    await h.call.handleEvent(JSON.stringify({ type: "conversation.item.input_audio_transcription.completed", item_id: "u1", transcript: "Yesterday truck 110 Shaveco full load to Cape Town, driver Johan" }));
    await h.call.handleEvent(JSON.stringify({ type: "response.output_audio_transcript.delta", item_id: "a1", delta: "Let me check that load." }));
    expect(h.callbacks.caption).toHaveBeenCalledWith(expect.objectContaining({ speaker: "user", text: expect.stringContaining("Yesterday truck") }));
    expect(h.callbacks.caption).toHaveBeenCalledWith(expect.objectContaining({ speaker: "assistant", text: "Let me check that load." }));
    await h.call.handleEvent(toolEvent()); await h.call.handleEvent(toolEvent());
    expect(h.callbacks.tool).toHaveBeenCalledTimes(1);
    expect(h.callbacks.tool).toHaveBeenCalledWith("prepare_load", expect.objectContaining({ fullLoad: true }), "call-1");
    expect(h.channel.send.mock.calls.map(([value]) => JSON.parse(value)).filter(row => row.item?.type === "function_call_output")).toHaveLength(1);
  });

  it("refuses save/delete/email tools regardless of what the model emits", async () => {
    const h = fixture(); await h.connect();
    for (const name of ["save_load", "confirmVoice", "send_email", "delete_route"]) await h.call.handleEvent(toolEvent(name, name));
    expect(h.callbacks.tool).not.toHaveBeenCalled();
    const outputs = h.channel.send.mock.calls.map(([value]) => JSON.parse(value)).filter(row => row.item?.type === "function_call_output");
    expect(outputs).toHaveLength(4);
    expect(outputs.every(row => JSON.parse(row.item.output).error.includes("review button"))).toBe(true);
    expect(voiceSessionConfig("configured-model", "{}").tools.map(tool => tool.name)).toEqual(["prepare_load", "prepare_office_report", "find_customers", "find_fleet", "get_planner_loads", "quote_load", "get_ceramic_shipment"]);
  });

  it("stops the microphone and peer on end and on startup failure", async () => {
    const h = fixture(); await h.connect(); h.call.mute(true); expect(h.track.enabled).toBe(false);
    h.call.stop(); h.call.stop();
    expect(h.track.stop).toHaveBeenCalledTimes(1); expect(h.peer.close).toHaveBeenCalledTimes(1); expect(h.audio.pause).toHaveBeenCalledTimes(1);
    await h.call.handleEvent(toolEvent()); expect(h.callbacks.tool).not.toHaveBeenCalled();
    const failing = fixture();
    await failing.call.start(async () => { throw new Error("Voice has not been activated"); });
    expect(failing.track.stop).toHaveBeenCalledTimes(1);
    expect(failing.environment.exchange).not.toHaveBeenCalled();
  });

  it("validates structured details and report ranges without trusting model-supplied prices or approval", () => {
    expect(voiceLoad({ date: "2026-11-28", truck: "110", quantity: "460", fullLoad: true, rate: 1, approved: true })).toEqual({ date: "2026-11-28", truck: "110", quantity: "460", fullLoad: false });
    expect(() => voiceLoad({ date: "2026-02-31" })).toThrow("valid capture date");
    expect(() => voiceLoad({ date: "2026-11-28", quantity: 460 })).toThrow("clarify quantity");
    expect(() => voiceReportRange({ startDate: "2026-11-28", endDate: "2026-11-27" })).toThrow("31 days");
  });
});
