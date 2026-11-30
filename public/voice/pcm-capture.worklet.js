/* global AudioWorkletProcessor, sampleRate, registerProcessor */
// Capture mono PCM16 at 16 kHz. No audio is persisted.
class FleetCorePcmCapture extends AudioWorkletProcessor {
  constructor() {
    super(); this.phase = 0; this.sum = 0; this.count = 0; this.offset = 0; this.packet = new Int16Array(1600);
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      this.sum += sample; this.count++; this.phase += 16000;
      if (this.phase >= sampleRate) {
        this.phase -= sampleRate;
        const value = Math.max(-1, Math.min(1, this.sum / this.count));
        this.packet[this.offset++] = Math.round(value * (value < 0 ? 32768 : 32767));
        this.sum = 0; this.count = 0;
        if (this.offset === this.packet.length) {
          this.port.postMessage(this.packet.buffer, [this.packet.buffer]); this.packet = new Int16Array(1600); this.offset = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("fleetcore-pcm-capture", FleetCorePcmCapture);
