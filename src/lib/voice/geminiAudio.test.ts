import { afterEach, describe, expect, it, vi } from "vitest";
import { browserGeminiAudio, type GeminiAudio } from "./geminiAudio";

const active: GeminiAudio[] = [];
afterEach(() => { active.forEach(audio => audio.stop()); active.length = 0; vi.unstubAllGlobals(); });

function browser() {
  let gesture = true;
  const track = { enabled: true, stop: vi.fn() };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const media = vi.fn().mockResolvedValue(stream);
  const source = { connect: vi.fn(), disconnect: vi.fn() };
  const capture = { port: { onmessage: undefined as ((event: { data: ArrayBuffer }) => void) | undefined }, connect: vi.fn(), disconnect: vi.fn() };
  class Context {
    static instances: Context[] = [];
    state = "suspended";
    onstatechange: (() => void) | null = null;
    audioWorklet = { addModule: vi.fn().mockResolvedValue(undefined) };
    destination = {};
    resume = vi.fn(() => {
      if (gesture) { this.state = "running"; this.onstatechange?.(); return Promise.resolve(); }
      // Chrome may leave resume pending when it needs another user gesture.
      return new Promise<void>(() => {});
    });
    close = vi.fn(async () => { this.state = "closed"; });
    createMediaStreamSource = vi.fn(() => source);
    constructor() { Context.instances.push(this); }
  }
  vi.stubGlobal("AudioContext", Context);
  vi.stubGlobal("AudioWorkletNode", class { constructor() { return capture; } });
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: media } });
  return { Context, media, stream, track, source, capture, gesture: (value: boolean) => { gesture = value; } };
}

describe("Gemini mobile microphone and playback activation", () => {
  it("unlocks audio during the Start tap before waiting for microphone permission", async () => {
    const h = browser();
    let allow!: (stream: typeof h.stream) => void;
    h.media.mockReturnValue(new Promise(resolve => { allow = resolve; }));
    const packet = vi.fn(), blocked = vi.fn();
    const connecting = browserGeminiAudio(packet, blocked);
    expect(h.Context.instances).toHaveLength(1);
    const context = h.Context.instances[0];
    expect(context.resume).toHaveBeenCalledTimes(1);
    h.gesture(false); allow(h.stream);
    const audio = await connecting; active.push(audio);
    expect(context.state).toBe("running");
    expect(blocked).not.toHaveBeenCalled();
    h.capture.port.onmessage?.({ data: new Uint8Array([0, 0]).buffer });
    expect(packet).toHaveBeenCalledWith("AAA=");
    audio.mute(true);
    expect(h.track.enabled).toBe(false);
    h.capture.port.onmessage?.({ data: new Uint8Array([0, 0]).buffer });
    expect(packet).toHaveBeenCalledTimes(1);
    audio.stop(); audio.stop();
    expect(h.track.stop).toHaveBeenCalledTimes(1);
    expect(context.close).toHaveBeenCalledTimes(1);
  });

  it("reports suspended capture even when resume never settles, and recovers on another tap", async () => {
    const h = browser(); h.gesture(false);
    const blocked = vi.fn();
    const audio = await browserGeminiAudio(vi.fn(), blocked); active.push(audio);
    expect(blocked).toHaveBeenCalledTimes(1);
    h.gesture(true); await audio.resume();
    const context = h.Context.instances[0];
    expect(context.state).toBe("running");
    context.state = "interrupted"; context.onstatechange?.();
    expect(blocked).toHaveBeenCalledTimes(2);
    audio.stop(); expect(context.onstatechange).toBeNull();
  });

  it("closes the unlocked context if microphone permission is refused", async () => {
    const h = browser();
    h.media.mockRejectedValue(new DOMException("Microphone blocked", "NotAllowedError"));
    await expect(browserGeminiAudio(vi.fn(), vi.fn())).rejects.toThrow("Microphone blocked");
    expect(h.Context.instances[0].close).toHaveBeenCalledTimes(1);
  });

  it("releases the microphone if loading the capture worklet fails", async () => {
    const h = browser();
    const connecting = browserGeminiAudio(vi.fn(), vi.fn());
    h.Context.instances[0].audioWorklet.addModule.mockRejectedValue(new Error("Worklet unavailable"));
    await expect(connecting).rejects.toThrow("Worklet unavailable");
    expect(h.track.stop).toHaveBeenCalledTimes(1);
    expect(h.Context.instances[0].close).toHaveBeenCalledTimes(1);
  });
});
