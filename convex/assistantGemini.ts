import { ConvexError, v } from "convex/values";
import { api, internal } from "./_generated/api";
import { action, internalMutation, internalQuery, query } from "./_generated/server";
import { captureRegion } from "./assistantFields";
import { requireAssistantOperator, checkTurnAllowance, recordAssistantUsage } from "./assistantOperators";
import { resolveEffectiveRegion } from "./userSessions";
import { GEMINI_LIVE_MODELS, geminiSessionConfig } from "../src/lib/voice/geminiSession";

const scopeArgs = { token: v.string(), region: v.optional(captureRegion) };
export function geminiReadiness() {
  if (process.env.FLEETCORE_ENVIRONMENT === "development") return { enabled: false, message: "Voice provider calls are disabled in isolated development." };
  if (process.env.FLEETCORE_VOICE_PROVIDER !== "gemini") return { enabled: false, message: "Google Gemini voice needs server setup. Browser dictation is available under Command entry." };
  if (!process.env.GEMINI_API_KEY?.trim() || !GEMINI_LIVE_MODELS.some(model => model === process.env.FLEETCORE_GEMINI_MODEL)) return { enabled: false, message: "Google Gemini voice needs an approved Google project, server API key and Live model setup. Browser dictation is available under Command entry." };
  if (process.env.FLEETCORE_GEMINI_PROJECT_APPROVED !== "1") return { enabled: false, message: "Google Gemini voice is awaiting approval of the project's billing and company audio/data settings." };
  if (process.env.FLEETCORE_VOICE_AI !== "1") return { enabled: false, message: "Google Gemini voice is configured but has not been activated." };
  if (!process.env.FLEETCORE_BACKEND_ID) return { enabled: false, message: "Configure this FleetCore backend identity before starting voice." };
  return { enabled: true, message: "Google Gemini live voice conversation is available." };
}
function requireConfiguredGemini() {
  const readiness = geminiReadiness();
  if (!readiness.enabled) throw new ConvexError(readiness.message);
}
export const status = query({
  args: { token: v.string() }, returns: v.object({ enabled: v.boolean(), message: v.string() }),
  handler: async (ctx, { token }) => { await requireAssistantOperator(ctx, token); return geminiReadiness(); },
});
export const context = internalQuery({
  args: scopeArgs, returns: v.string(),
  handler: async (ctx, args): Promise<string> => {
    await requireAssistantOperator(ctx, args.token);
    requireConfiguredGemini();
    return await ctx.runQuery(api.assistantVoice.context, args);
  },
});
export const reserveConnection = internalMutation({
  args: scopeArgs, returns: v.null(),
  handler: async (ctx, args) => {
    const { user, policy } = await requireAssistantOperator(ctx, args.token);
    requireConfiguredGemini();
    if (!(await resolveEffectiveRegion(ctx, args.token, args.region))) throw new ConvexError("Choose a capture region first.");
    const now = Date.now();
    if (policy.lastVoiceStartedAt !== undefined && now - policy.lastVoiceStartedAt < 20_000) throw new ConvexError("Wait a few seconds before reconnecting voice.");
    await checkTurnAllowance(ctx, user._id, policy.monthlyTurnLimit, now);
    await ctx.db.patch(policy._id, { lastVoiceStartedAt: now });
    await recordAssistantUsage(ctx, user._id, now, "turn");
    return null;
  },
});
export const start = action({
  args: scopeArgs, returns: v.object({ clientSecret: v.string(), expiresAt: v.number(), model: v.string() }),
  handler: async (ctx, args): Promise<{ clientSecret: string; expiresAt: number; model: string }> => {
    await ctx.runMutation(internal.assistantGemini.reserveConnection, args);
    const context = await ctx.runQuery(internal.assistantGemini.context, args);
    // Check again in the action: each Convex invocation has its own environment snapshot.
    requireConfiguredGemini();
    const model = process.env.FLEETCORE_GEMINI_MODEL!;
    const now = Date.now(), expiresAt = Math.floor((now + 6 * 60_000) / 1000);
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
      method: "POST", headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({ uses: 1, newSessionExpireTime: new Date(now + 60_000).toISOString(), expireTime: new Date(expiresAt * 1000).toISOString(), bidiGenerateContentSetup: geminiSessionConfig(model, context) }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new ConvexError(response.status === 429 ? "Google Gemini's Live quota is unavailable. Ask the administrator to check the approved project's quota." : "Google Gemini could not start a session. Ask the administrator to check API access and Live model availability.");
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("name" in data) || typeof data.name !== "string" || !data.name.startsWith("auth_tokens/")) throw new ConvexError("Google Gemini returned an invalid connection token.");
    return { clientSecret: data.name, expiresAt, model };
  },
});
