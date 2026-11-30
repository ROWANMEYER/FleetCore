import { v } from "convex/values";
import { regionValidator } from "./regionFields";

export const captureRegion = regionValidator;
export const assistantDateRange = v.object({ startDate: v.string(), endDate: v.string() });
export const captureDraft = v.object({
  key: v.string(), date: v.string(), truck: v.optional(v.string()), driver: v.optional(v.string()),
  client: v.optional(v.string()), origin: v.optional(v.string()), destination: v.optional(v.string()),
  quantity: v.optional(v.string()), quantityType: v.optional(v.string()), fullLoad: v.optional(v.boolean()),
  issue: v.optional(v.string()),
});
export const voiceLoadFields = {
  date: v.string(), truck: v.optional(v.string()), driver: v.optional(v.string()), client: v.optional(v.string()),
  origin: v.optional(v.string()), destination: v.optional(v.string()), quantity: v.optional(v.string()),
  quantityType: v.optional(v.string()), fullLoad: v.optional(v.boolean()),
};
export const voiceLoadInput = v.object(voiceLoadFields);
export const captureReview = v.object({
  date: v.string(), truck: v.string(), driver: v.string(), client: v.string(), origin: v.string(), destination: v.string(),
  quantity: v.string(), quantityType: v.string(), amount: v.number(), rate: v.number(),
  rateType: v.string(), tariffVersionId: v.id("tariffVersions"), tariffLaneId: v.string(),
});
export const voiceReview = v.object({ draftKey: v.string(), fingerprint: v.string(), preview: captureReview });

export const assistantConversation = v.object({
  date: v.string(), region: captureRegion, revision: v.number(), drafts: v.array(captureDraft),
  activeDraft: v.optional(v.string()),
  voiceReview: v.optional(voiceReview),
  turns: v.array(v.object({ _id: v.id("assistantTurns"), message: v.string(), reply: v.string(),
    routeId: v.optional(v.id("dailyRoutes")),
    operation: v.optional(v.union(v.literal("capture"), v.literal("quantity"), v.literal("undo"))),
    reportRange: v.optional(assistantDateRange) })),
});
export const reportStatus = v.union(v.literal("draft"), v.literal("queued"), v.literal("sending"), v.literal("sent"), v.literal("failed"));
export const usageCounts = v.object({ turns: v.number(), captures: v.number(), reports: v.number() });
