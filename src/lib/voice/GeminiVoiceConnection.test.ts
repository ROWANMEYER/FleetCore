import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { GeminiVoiceConnection, type GeminiEnvironment } from "./GeminiVoiceConnection";
import { geminiSessionConfig } from "./geminiSession";
import { pcmBase64 } from "./geminiAudio";
const active: GeminiVoiceConnection[] = [];
afterEach(() => { active.forEach(call => call.stop()); active.length = 0; });
function fixture() {
  const audio = { mute: vi.fn(), play: vi.fn(), interrupt: vi.fn(), stop: vi.fn(), resume: vi.fn().mockResolvedValue(undefined) };
  const socket = { readyState: 1, send: vi.fn(), close: vi.fn(), onopen: undefined as (() => void) | undefined };
  const env: GeminiEnvironment = { audio: vi.fn().mockResolvedValue(audio), socket: vi.fn().mockReturnValue(socket) };
  const callbacks = { state: vi.fn(), caption: vi.fn(), tool: vi.fn().mockResolvedValue({ reply: "Review this test load", revision: 1 }), error: vi.fn(), playbackBlocked: vi.fn() };
  const call = new GeminiVoiceConnection(callbacks, env); active.push(call);
  const connect = async () => { await call.start(async () => ({ clientSecret: "auth_tokens/test", expiresAt: Date.now()/1000+60, model: "gemini-3.8-live" })); socket.onopen?.(); await call.handleEvent('{"setupComplete":{}}'); };
  return { call, callbacks, audio, socket, env, connect };
}
describe("Gemini live transport", () => {
  it("waits for setup, streams PCM, renders captions and interrupts playback", async () => {
    const h = fixture(); await h.connect();
    expect(h.env.socket).toHaveBeenCalledWith("auth_tokens/test");
    const messages = h.socket.send.mock.calls.map(([value]) => JSON.parse(value));
    expect(messages[0]).toEqual({ setup: { model: "models/gemini-3.8-live" } });
    expect(messages[1].clientContent.turnComplete).toBe(true);
    const packet = vi.mocked(h.env.audio).mock.calls[0][0]; packet("PCM");
    expect(JSON.parse(h.socket.send.mock.calls.at(-1)![0])).toEqual({ realtimeInput: { audio: { data: "PCM", mimeType: "audio/pcm;rate=16000" } } });
    await h.call.handleEvent(JSON.stringify({ serverContent: { inputTranscription: { text: "400 bags" }, outputTranscription: { text: "Review the draft" }, modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: "AAAA" } }] } } }));
    expect(h.callbacks.caption).toHaveBeenCalledWith(expect.objectContaining({ speaker: "user", text: "400 bags" }));
    expect(h.audio.play).toHaveBeenCalledWith("AAAA", 24000);
    await h.call.handleEvent('{"serverContent":{"interrupted":true}}'); expect(h.audio.interrupt).toHaveBeenCalledTimes(1);
    h.call.mute(true); packet("SECRET"); expect(h.socket.send.mock.calls.at(-1)![0]).not.toContain("SECRET");
    h.call.stop(); expect(h.audio.stop).toHaveBeenCalledTimes(1); expect(h.socket.close).toHaveBeenCalledTimes(1);
  });
  it("deduplicates tools and never invokes a save or email tool", async () => {
    const h = fixture(); await h.connect();
    const tool = (id: string, name: string) => JSON.stringify({ toolCall: { functionCalls: [{ id, name, args: { date: "2026-11-29" } }] } });
    await h.call.handleEvent(tool("one", "prepare_load")); await h.call.handleEvent(tool("one", "prepare_load"));
    await h.call.handleEvent(tool("two", "send_email"));
    expect(h.callbacks.tool).toHaveBeenCalledTimes(1); expect(h.socket.send.mock.calls.at(-1)![0]).toContain("review buttons");
  });
  it("dispatches a bounded read lookup once without opening a write capability", async () => {
    const h = fixture(); await h.connect();
    const event = JSON.stringify({ toolCall: { functionCalls: [{ id: "lookup", name: "find_customers", args: { search: "Synthetic" } }] } });
    await h.call.handleEvent(event); await h.call.handleEvent(event);
    expect(h.callbacks.tool).toHaveBeenCalledExactlyOnceWith("find_customers", { search: "Synthetic" }, "lookup");
    await h.call.handleEvent(JSON.stringify({ toolCall: { functionCalls: [{ id: "write", name: "delete_route", args: {} }] } }));
    expect(h.callbacks.tool).toHaveBeenCalledTimes(1);
  });
  it("releases audio on expired credentials and never opens a socket", async () => {
    const h = fixture(); await h.call.start(async () => ({ clientSecret: "expired", expiresAt: 1, model: "gemini-3.8-live" }));
    expect(h.audio.stop).toHaveBeenCalledTimes(1); expect(h.env.socket).not.toHaveBeenCalled();
  });
  it("locks server tools and uses the authenticated FleetCore context", () => {
    const config = geminiSessionConfig("gemini-3.8-live", '{"region":"garden_route","customers":["Approved Customer"]}');
    expect(config.tools[0].functionDeclarations.map(tool => tool.name)).toEqual(["prepare_load", "prepare_office_report", "find_customers", "find_fleet", "get_planner_loads", "quote_load", "get_ceramic_shipment"]);
    expect(config.systemInstruction.parts[0].text).toContain("Approved Customer");
    expect(config.tools[0].functionDeclarations[0].parametersJsonSchema).toBeDefined();
    expect(config.systemInstruction.parts[0].text).toContain("NO save tool");
  });
  it("resamples microphone frames into 100 ms mono PCM16 packets", () => {
    const postMessage = vi.fn(); let Processor: (new () => { process: (input: Float32Array[][]) => boolean }) | undefined;
    vm.runInNewContext(readFileSync(new URL("../../../public/voice/pcm-capture.worklet.js", import.meta.url), "utf8"), {
      AudioWorkletProcessor: class { port = { postMessage }; }, sampleRate: 48000,
      registerProcessor: (_name: string, value: typeof Processor) => { Processor = value; },
    });
    const processor = new Processor!(); processor.process([[new Float32Array(4800).fill(0.5)]]);
    expect(postMessage).toHaveBeenCalledTimes(1);
    const packet = new Int16Array(postMessage.mock.calls[0][0]); expect(packet.length).toBe(1600); expect(packet[0]).toBe(16384);
    expect(pcmBase64(new Uint8Array([0, 0, 255, 127]).buffer)).toBe("AAD/fw==");
  });
});
