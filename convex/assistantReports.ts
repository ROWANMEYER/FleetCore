import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { captureRegion, reportStatus } from "./assistantFields";
import { REPORT_SENDER, sendResendEmail } from "./emails";
import { validDay } from "./rateSheetFields";
import { assistantPolicy, recordAssistantUsage, requireAssistantOperator } from "./assistantOperators";
import { renderTransportReport } from "./templates/TransportReport";
import { canAccessRegion, resolveEffectiveRegion } from "./userSessions";

type Report = Doc<"assistantReports">;
type Range = Pick<Report, "startDate" | "endDate">;
type Region = Report["region"];
type ReportRow = {
  routeId: Id<"dailyRoutes">; sequence: number; routeDate: string; truckFleetNo?: string;
  trailerFleetNo?: string; driverName?: string; driverPhotoUrl?: string; clientName: string;
  fromLocation: string[]; toLocation: string[]; quantity: string; quantityType: string;
  rate: string; rateType: string; amount: number; status: string; notes: string; hasTariff: boolean;
};
const scopeArgs = { token: v.string(), region: v.optional(captureRegion) };
const rangeArgs = { startDate: v.string(), endDate: v.string() };
const columns = ["date", "truck", "trailer", "driver", "client", "from", "to", "rate"];
const retryWindow = 23 * 60 * 60 * 1000;
const lease = 2 * 60 * 1000;

function validateRange({ startDate, endDate }: Range) {
  if (!validDay(startDate) || !validDay(endDate) || endDate < startDate || Date.parse(endDate) - Date.parse(startDate) > 30 * 86_400_000) {
    throw new Error("Select a valid date range of up to 31 days.");
  }
}

async function requireScope(ctx: QueryCtx, token: string, input?: Region) {
  const { user } = await requireAssistantOperator(ctx, token);
  const region = await resolveEffectiveRegion(ctx, token, input);
  if (!region) throw new Error("Select a region to access office reports.");
  return { user, region };
}

async function fingerprint(value: unknown) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function rowReference(row: ReportRow): Promise<Report["rows"][number]> {
  return {
    routeId: row.routeId, sequence: row.sequence,
    version: await fingerprint([row.routeDate, row.truckFleetNo, row.trailerFleetNo, row.driverName, row.clientName,
      row.fromLocation, row.toLocation, row.quantity, row.quantityType, row.rate, row.rateType, row.amount, row.notes]),
  };
}

async function getRows(ctx: QueryCtx, token: string, region: Region, range: Range, completedOnly: boolean) {
  validateRange(range);
  const data = await ctx.runQuery(api.dailyRoutes.getQuickSendReport, { token, region, ...range, includeLoadReferences: true, completedOnly });
  return { rows: data.loads as ReportRow[], summary: data.summary };
}

export async function operationalAnswer(ctx: QueryCtx, token: string, region: Region, range: Range, topic: "revenue" | "loads" | "pricing" | "unreported" | "trucks") {
  const { rows, summary } = await getRows(ctx, token, region, range, false);
  const label = range.startDate === range.endDate ? range.startDate : `${range.startDate} to ${range.endDate}`;
  if (topic === "revenue") return `Recorded turnover for ${label} is R ${summary.totalRevenue.toFixed(2)} across ${rows.length} loads in this region.`;
  if (topic === "loads") return `${rows.length} loads are recorded for ${label} in this region, across all operators.`;
  const examples = (entries: ReportRow[]) => entries.slice(0, 5).map(row => `truck ${row.truckFleetNo ?? "unassigned"} · ${row.clientName} · ${row.routeDate}`).join("; ");
  if (topic === "trucks") {
    const captured = [...new Set(rows.flatMap(row => row.truckFleetNo ? [row.truckFleetNo] : []))];
    return `${captured.length} trucks have recorded loads for ${label}${captured.length ? ` (${captured.slice(0, 12).join(", ")})` : ""}. FleetCore needs an agreed expected-truck list to identify missing captures.`;
  }
  if (topic === "pricing") {
    const missing = rows.filter(row => !row.rate.trim() || !Number.isFinite(Number(row.rate.replace(",", "."))));
    const noTariff = rows.filter(row => !row.hasTariff);
    return `${missing.length} loads have a missing or invalid rate for ${label}${missing.length ? `: ${examples(missing)}` : ""}. ${noTariff.length} loads have no saved tariff reference, which also includes manual and older loads.`;
  }
  const candidates = rows.filter(row => row.status === "completed" || row.status === "locked");
  const unchecked = await Promise.all(candidates.slice(0, 300).map(async row => {
    const ref = await rowReference(row);
    const delivery = await ctx.db.query("assistantReportedLoads").withIndex("by_route_sequence_version", q =>
      q.eq("routeId", ref.routeId).eq("sequence", ref.sequence).eq("version", ref.version)).first();
    return delivery ? null : row;
  }));
  const missing = unchecked.filter(row => row !== null);
  return `${missing.length} of ${unchecked.length} checked completed loads for ${label} have no matching assistant send record${missing.length ? `: ${examples(missing)}` : ""}. Earlier sends through other workflows are outside this history.${candidates.length > 300 ? " Narrow the date range to review the remaining loads." : ""}`;
}

export const list = query({
  args: scopeArgs,
  returns: v.object({
    recipients: v.array(v.object({ _id: v.id("recipients"), _creationTime: v.number(), name: v.string(), email: v.string() })),
    reports: v.array(v.object({ _id: v.id("assistantReports"), startDate: v.string(), endDate: v.string(), status: reportStatus,
      subject: v.string(), providerId: v.optional(v.string()), error: v.optional(v.string()) })),
  }),
  handler: async (ctx, args) => {
    const { user, region } = await requireScope(ctx, args.token, args.region);
    const [recipients, reports] = await Promise.all([
      ctx.db.query("recipients").take(100),
      ctx.db.query("assistantReports").withIndex("by_user_region", q => q.eq("userId", user._id).eq("region", region)).order("desc").take(10),
    ]);
    return {
      recipients,
      reports: reports.map(({ _id, startDate, endDate, status, subject, providerId, error }) =>
        ({ _id, startDate, endDate, status, subject, providerId, error })),
    };
  },
});

async function ownReport(ctx: QueryCtx, token: string, id: Id<"assistantReports">) {
  const report = await ctx.db.get(id);
  if (!report) throw new Error("Report unavailable.");
  const { user, region } = await requireScope(ctx, token, report.region);
  if (report.userId !== user._id || report.region !== region) throw new Error("Report unavailable.");
  return report;
}

export const preview = query({
  args: { token: v.string(), id: v.id("assistantReports") },
  returns: v.object({ deliveryEnabled: v.boolean(), html: v.string(), subject: v.string(), recipients: v.array(v.string()), status: reportStatus,
    rowCount: v.number(), startDate: v.string(), endDate: v.string(), error: v.optional(v.string()), providerId: v.optional(v.string()) }),
  handler: async (ctx, args) => {
    const report = await ownReport(ctx, args.token, args.id);
    return {
      deliveryEnabled: process.env.FLEETCORE_ASSISTANT_EMAIL === "1",
      html: report.html, subject: report.subject, recipients: report.recipients, status: report.status,
      rowCount: report.rows.length, startDate: report.startDate, endDate: report.endDate,
      error: report.error, providerId: report.providerId,
    };
  },
});

const escape = (value?: string) => String(value ?? "").replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);

export const prepare = mutation({
  args: { ...scopeArgs, ...rangeArgs, recipientIds: v.array(v.id("recipients")) },
  returns: v.id("assistantReports"),
  handler: async (ctx, args): Promise<Id<"assistantReports">> => {
    const { user, region } = await requireScope(ctx, args.token, args.region);
    const recipientIds = [...new Set(args.recipientIds)].sort();
    if (!recipientIds.length || recipientIds.length > 20) throw new Error("Select one to twenty saved recipients.");
    const selected = await Promise.all(recipientIds.map(id => ctx.db.get(id)));
    if (selected.some(item => !item || !/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(item.email.trim()))) {
      throw new Error("Every selected recipient must have a valid saved email address.");
    }
    const recipients = [...new Set(selected.flatMap(item => item ? [item.email.trim().toLowerCase()] : []))].sort();
    const range = { startDate: args.startDate, endDate: args.endDate };
    const { rows, summary } = await getRows(ctx, args.token, region, range, true);
    if (!rows.length) throw new Error("No completed or locked loads were found in this date range.");
    if (rows.length > 250) throw new Error("Choose a shorter range for this report. A preview can contain up to 250 loads.");
    const html = renderTransportReport({
      data: { summary, loads: rows.map(row => ({
        ...row, routeDate: escape(row.routeDate), truckFleetNo: escape(row.truckFleetNo),
        trailerFleetNo: escape(row.trailerFleetNo), clientName: escape(row.clientName),
        fromLocation: row.fromLocation.map(escape), toLocation: row.toLocation.map(escape),
        driverPhotoUrl: row.driverPhotoUrl?.startsWith("https://") ? row.driverPhotoUrl : "",
      })) },
      ...range, activeColumns: columns, columnNotes: [],
    });
    const refs = await Promise.all(rows.map(rowReference));
    if (html.length + JSON.stringify(refs).length > 200_000) throw new Error("Choose a shorter date range for this report.");
    const subject = `FleetCore transport report · ${args.startDate}${args.startDate === args.endDate ? "" : ` to ${args.endDate}`}`;
    const signature = await fingerprint([region, recipients, refs]);
    const recent = await ctx.db.query("assistantReports").withIndex("by_signature_user", q =>
      q.eq("signature", signature).eq("userId", user._id)).order("desc").take(4);
    const existing = recent.find(report => report.startDate === range.startDate && report.endDate === range.endDate
      && JSON.stringify(report.recipientIds) === JSON.stringify(recipientIds));
    if (existing) return existing._id;
    return ctx.db.insert("assistantReports", {
      userId: user._id, region, ...range, recipientIds, recipients, subject, sender: REPORT_SENDER,
      html, rows: refs, signature, status: "draft", attempt: 0,
    });
  },
});

export const approve = mutation({
  args: { token: v.string(), id: v.id("assistantReports") },
  returns: v.boolean(),
  handler: async (ctx, args): Promise<boolean> => {
    const report = await ownReport(ctx, args.token, args.id);
    if (process.env.FLEETCORE_ASSISTANT_EMAIL !== "1") throw new Error("Assistant email delivery is disabled. You can review and save previews.");
    if (report.status === "sent") return false;
    const now = Date.now();
    if ((report.status === "sending" || report.status === "queued") && now - (report.startedAt ?? now) < lease) return false;
    if (report.approvedAt && now - report.approvedAt >= retryWindow) {
      throw new Error("This send is outside the retry window. Check the provider history before taking further action.");
    }
    const claim = await ctx.db.query("assistantReportApprovals").withIndex("by_signature", q => q.eq("signature", report.signature)).unique();
    if (claim && claim.reportId !== report._id) {
      throw new Error("An equivalent report has already been approved for these recipients. Check send history.");
    }
    const currentRecipients = await Promise.all(report.recipientIds.map(id => ctx.db.get(id)));
    const currentAddresses = [...new Set(currentRecipients.flatMap(row => row ? [row.email.trim().toLowerCase()] : []))].sort();
    if (currentRecipients.some(item => !item) || JSON.stringify(currentAddresses) !== JSON.stringify(report.recipients)) {
      throw new Error("A saved recipient changed. Prepare and review a new preview.");
    }
    const attempt = report.attempt + 1;
    if (!claim) await ctx.db.insert("assistantReportApprovals", { signature: report.signature, reportId: report._id });
    await ctx.db.patch(args.id, { status: "queued", approvedAt: report.approvedAt ?? now, startedAt: now, attempt, error: undefined });
    await ctx.scheduler.runAfter(0, internal.assistantReports.deliver, { id: args.id, attempt });
    return true;
  },
});

export const startDelivery = internalMutation({
  args: { id: v.id("assistantReports"), attempt: v.number() },
  returns: v.union(v.null(), v.object({ sender: v.string(), recipients: v.array(v.string()), subject: v.string(), html: v.string() })),
  handler: async (ctx, { id, attempt }) => {
    const report = await ctx.db.get(id);
    if (!report || report.status !== "queued" || report.attempt !== attempt) return null;
    const user = await ctx.db.get(report.userId);
    const policy = user && await assistantPolicy(ctx, user._id);
    if (process.env.FLEETCORE_ASSISTANT_EMAIL !== "1" || !policy?.enabled || !user || !canAccessRegion({ ...user, region: user.region ?? null }, report.region)) {
      await ctx.db.patch(id, { status: "failed", error: "The approving operator no longer has access to send this report." });
      return null;
    }
    if (!report.approvedAt || Date.now() - report.approvedAt >= retryWindow) {
      await ctx.db.patch(id, { status: "failed", error: "The approved retry window expired before delivery started." });
      return null;
    }
    await ctx.db.patch(id, { status: "sending", startedAt: Date.now() });
    return { sender: report.sender, recipients: report.recipients, subject: report.subject, html: report.html };
  },
});

async function recordCoverage(ctx: MutationCtx, rows: Report["rows"]) {
  for (const ref of rows) {
    const existing = await ctx.db.query("assistantReportedLoads").withIndex("by_route_sequence_version", q =>
      q.eq("routeId", ref.routeId).eq("sequence", ref.sequence).eq("version", ref.version)).first();
    if (!existing) await ctx.db.insert("assistantReportedLoads", ref);
  }
}

export const finishDelivery = internalMutation({
  args: { id: v.id("assistantReports"), attempt: v.number(), providerId: v.optional(v.string()), error: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.id);
    if (!report || report.status !== "sending" || report.attempt !== args.attempt) return;
    if (args.providerId) {
      await recordCoverage(ctx, report.rows);
      await ctx.db.patch(args.id, { status: "sent", providerId: args.providerId, error: undefined });
      await recordAssistantUsage(ctx, report.userId, Date.now(), "report");
    } else {
      await ctx.db.patch(args.id, { status: "failed", error: args.error ?? "Delivery could not be confirmed." });
    }
  },
});

export const deliver = internalAction({
  args: { id: v.id("assistantReports"), attempt: v.number() },
  returns: v.null(),
  handler: async (ctx, args): Promise<void> => {
    const snapshot = await ctx.runMutation(internal.assistantReports.startDelivery, args);
    if (!snapshot) return;
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      await ctx.runMutation(internal.assistantReports.finishDelivery, { ...args, error: "The report email provider is not configured." });
      return;
    }
    let providerId: string | undefined;
    try {
      const result = await sendResendEmail({
        apiKey, from: snapshot.sender, to: snapshot.recipients, subject: snapshot.subject,
        html: snapshot.html, idempotencyKey: `fleetcore-assistant-report/${args.id}`,
      });
      providerId = result.id;
    } catch {
      await ctx.runMutation(internal.assistantReports.finishDelivery, { ...args, error: "Delivery was not confirmed. Check the provider or retry this same report." });
      return;
    }
    await ctx.runMutation(internal.assistantReports.finishDelivery, { ...args, providerId });
  },
});
