import { validDay } from "@/convex/rateSheetFields";
import type { Infer } from "convex/values";
import type { voiceLoadInput } from "@/convex/assistantFields";

export function voiceLoad(args: Record<string, unknown>): Infer<typeof voiceLoadInput> {
  if (typeof args.date !== "string" || !validDay(args.date)) throw new Error("Please specify a valid capture date.");
  const draft: Infer<typeof voiceLoadInput> = { date: args.date };
  for (const field of ["truck", "driver", "client", "origin", "destination", "quantity", "quantityType"] as const) {
    if (args[field] === undefined || args[field] === null) continue;
    if (typeof args[field] !== "string" || args[field].length > 160) throw new Error(`Please clarify ${field}.`);
    if (args[field].trim()) draft[field] = args[field].trim();
  }
  if (args.fullLoad !== undefined && args.fullLoad !== null) {
    if (typeof args.fullLoad !== "boolean") throw new Error("Please clarify whether this is a full load.");
    draft.fullLoad = args.fullLoad;
  }
  if (draft.quantity) draft.fullLoad = false;
  return draft;
}
export function voiceReportRange(args: Record<string, unknown>) {
  if (typeof args.startDate !== "string" || typeof args.endDate !== "string" || !validDay(args.startDate) || !validDay(args.endDate)
    || args.endDate < args.startDate || Date.parse(args.endDate) - Date.parse(args.startDate) > 30 * 86_400_000) throw new Error("Choose an office report range of up to 31 days.");
  return { startDate: args.startDate, endDate: args.endDate };
}
