import { operationalKnowledge } from "../src/lib/assistant/knowledge";
import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import { action, internalMutation, query } from "./_generated/server";
import { captureRegion } from "./assistantFields";
import { requireAssistantOperator, checkTurnAllowance, recordAssistantUsage } from "./assistantOperators";
import { resolveEffectiveRegion } from "./userSessions";
import { captureDate } from "./captureCommands";
import { voiceSessionConfig } from "../src/lib/voice/sessionConfig";

const scopeArgs = { token: v.string(), region: v.optional(captureRegion) };
function configured() {
  if (process.env.FLEETCORE_ENVIRONMENT === "development") return false;
  return !!process.env.FLEETCORE_BACKEND_ID && process.env.FLEETCORE_VOICE_PROVIDER !== "gemini" && process.env.FLEETCORE_VOICE_AI === "1" && !!process.env.OPENAI_API_KEY && !!process.env.FLEETCORE_REALTIME_MODEL;
}
export const status = query({
  args: { token: v.string() }, returns: v.object({ enabled: v.boolean(), message: v.string() }),
  handler: async (ctx, { token }) => {
    await requireAssistantOperator(ctx, token);
    return { enabled: configured(), message: configured() ? "Live voice conversation is available." : "Live voice AI needs server setup and API activation. Browser dictation is available under Command entry." };
  },
});

export const context = query({
  args: scopeArgs, returns: v.string(),
  handler: async (ctx, args): Promise<string> => {
    await requireAssistantOperator(ctx, args.token);
    const region = await resolveEffectiveRegion(ctx, args.token, args.region);
    if (!region) throw new Error("Choose a capture region first.");
    const session = await ctx.runQuery(api.assistantCapture.get, { ...args, region });
    const backendId = process.env.FLEETCORE_BACKEND_ID;
    if (!backendId) throw new Error("Configure this backend's FleetCore identity before starting voice.");
    const active = session?.drafts.find(draft => draft.key === session.activeDraft);
    return JSON.stringify({ today: captureDate(Date.now()), timezone: "Africa/Johannesburg", backendId, region,
      knowledge: operationalKnowledge, captureDate: session?.date,
      draft: active ? { date: active.date, truck: active.truck, driver: active.driver, client: active.client,
        origin: active.origin, destination: active.destination, quantity: active.quantity, quantityType: active.quantityType, fullLoad: active.fullLoad } : undefined,
      review: session?.voiceReview?.preview,
      recentHistory: session?.turns.slice(-4).map(row => ({ operator: row.message.slice(0, 500), assistant: row.reply.slice(0, 500) })),
      retrieval: "Use the approved read tools for live facts. Names and records are not preloaded. Truncated results are partial; clarify before making claims.",
    });
  },
});

export const reserveConnection = internalMutation({
  args: scopeArgs, returns: v.null(),
  handler: async (ctx, args) => {
    const { user, policy } = await requireAssistantOperator(ctx, args.token);
    if (!configured()) throw new Error("Live voice AI has not been activated. No voice API was called.");
    if (!(await resolveEffectiveRegion(ctx, args.token, args.region))) throw new Error("Choose a capture region first.");
    const now = Date.now();
    if (policy.lastVoiceStartedAt !== undefined && now - policy.lastVoiceStartedAt < 20_000) throw new Error("Wait a few seconds before reconnecting voice.");
    await checkTurnAllowance(ctx, user._id, policy.monthlyTurnLimit, now);
    await ctx.db.patch(policy._id, { lastVoiceStartedAt: now });
    await recordAssistantUsage(ctx, user._id, now, "turn");
  },
});

export const start = action({
  args: scopeArgs, returns: v.object({ clientSecret: v.string(), expiresAt: v.number() }),
  handler: async (ctx, args): Promise<{ clientSecret: string; expiresAt: number }> => {
    await ctx.runMutation(internal.assistantVoice.reserveConnection, args);
    const context = await ctx.runQuery(api.assistantVoice.context, args);
    const response = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
      method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ expires_after: { anchor: "created_at", seconds: 60 }, session: voiceSessionConfig(process.env.FLEETCORE_REALTIME_MODEL!, context) }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error("The voice provider could not start a session. Ask the administrator to check the voice API setup.");
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("value" in data) || typeof data.value !== "string" || !("expires_at" in data) || typeof data.expires_at !== "number") throw new Error("The voice provider returned an invalid session.");
    return { clientSecret: data.value, expiresAt: data.expires_at };
  },
});
