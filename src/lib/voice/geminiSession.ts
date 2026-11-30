import { voiceSessionConfig, voiceTools } from "./sessionConfig";

export const GEMINI_LIVE_MODELS = ["gemini-3.8-live"] as const;

/** Constrained on the server when the single-use connection token is issued. */
export function geminiSessionConfig(model: string, context: string) {
  return {
    model: `models/${model}`,
    generationConfig: {
      responseModalities: ["AUDIO"], maxOutputTokens: 700,
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } },
    },
    systemInstruction: { parts: [{ text: voiceSessionConfig(model, context).instructions }] },
    tools: [{ functionDeclarations: voiceTools.map(tool => ({
      name: tool.name, description: tool.description, parametersJsonSchema: tool.parameters,
    })) }],
    inputAudioTranscription: {}, outputAudioTranscription: {},
    realtimeInputConfig: { automaticActivityDetection: { silenceDurationMs: 650 } },
  };
}
