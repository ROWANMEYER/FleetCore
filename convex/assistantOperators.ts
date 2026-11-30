import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { captureDate } from "./captureCommands";
import { pricingOperator } from "./tariffPricing";
import { usageCounts } from "./assistantFields";

export const assistantPolicy = (ctx: QueryCtx, userId: Id<"users">) =>
  ctx.db.query("assistantOperators").withIndex("by_user", q => q.eq("userId", userId)).unique();

export async function requireAssistantOperator(ctx: QueryCtx, token: string) {
  const user = await pricingOperator(ctx, token);
  if (!user) throw new Error("Sign in again to use Capture Assistant.");
  const policy = await assistantPolicy(ctx, user._id);
  if (!policy?.enabled) throw new Error("Capture Assistant is disabled for this account.");
  return { user, policy };
}

function periods(now: number) {
  const day = captureDate(now)!;
  return { day, month: day.slice(0, 7) };
}

const readUsage = (ctx: QueryCtx, userId: Id<"users">, period: string) =>
  ctx.db.query("assistantUsage").withIndex("by_user_period", q => q.eq("userId", userId).eq("period", period)).unique();

export async function checkTurnAllowance(ctx: QueryCtx, userId: Id<"users">, limit: number | undefined, now: number) {
  if (limit === undefined) return;
  const usage = await readUsage(ctx, userId, periods(now).month);
  if ((usage?.turns ?? 0) >= limit) throw new Error("Your monthly assistant instruction limit has been reached.");
}

export async function recordAssistantUsage(ctx: MutationCtx, userId: Id<"users">, now: number, kind: "turn" | "capture" | "report") {
  const { day, month } = periods(now);
  for (const period of [day, month]) {
    const current = await readUsage(ctx, userId, period);
    const counts = {
      turns: (current?.turns ?? 0) + (kind === "report" ? 0 : 1),
      captures: (current?.captures ?? 0) + (kind === "capture" ? 1 : 0),
      reports: (current?.reports ?? 0) + (kind === "report" ? 1 : 0),
    };
    if (current) await ctx.db.patch(current._id, counts);
    else await ctx.db.insert("assistantUsage", { userId, period, ...counts });
  }
}

function counts(row: Awaited<ReturnType<typeof readUsage>>) {
  return { turns: row?.turns ?? 0, captures: row?.captures ?? 0, reports: row?.reports ?? 0 };
}

export const access = query({
  args: { token: v.string() },
  returns: v.union(v.object({ enabled: v.literal(false) }), v.object({ enabled: v.literal(true), monthlyTurnLimit: v.optional(v.number()), monthTurns: v.number() })),
  handler: async (ctx, { token }) => {
    const user = await pricingOperator(ctx, token);
    if (!user) return { enabled: false } as const;
    const policy = await assistantPolicy(ctx, user._id);
    if (!policy?.enabled) return { enabled: false } as const;
    const { month } = periods(Date.now());
    const usage = await readUsage(ctx, user._id, month);
    return { enabled: true, monthlyTurnLimit: policy.monthlyTurnLimit, monthTurns: usage?.turns ?? 0 } as const;
  },
});

async function requireAdmin(ctx: QueryCtx, token: string) {
  const admin = await pricingOperator(ctx, token);
  if (admin?.role !== "admin") throw new Error("Administrator access required.");
  return admin;
}

export const list = query({
  args: { token: v.string() },
  returns: v.array(v.object({ userId: v.id("users"), email: v.string(), enabled: v.boolean(), monthlyTurnLimit: v.optional(v.number()), day: usageCounts, month: usageCounts })),
  handler: async (ctx, { token }) => {
    await requireAdmin(ctx, token);
    const { day, month } = periods(Date.now());
    const users = await ctx.db.query("users").withIndex("by_email").take(501);
    if (users.length > 500) throw new Error("Too many accounts to display together.");
    return Promise.all(users.map(async user => {
      const [policy, daily, monthly] = await Promise.all([
        assistantPolicy(ctx, user._id), readUsage(ctx, user._id, day), readUsage(ctx, user._id, month),
      ]);
      return {
        userId: user._id, email: user.email, enabled: policy?.enabled ?? false, monthlyTurnLimit: policy?.monthlyTurnLimit,
        day: counts(daily), month: counts(monthly),
      };
    }));
  },
});

export const configure = mutation({
  args: { token: v.string(), userId: v.id("users"), enabled: v.boolean(), monthlyTurnLimit: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx, args.token);
    if (!(await ctx.db.get(args.userId))) throw new Error("User unavailable.");
    const monthlyTurnLimit = args.monthlyTurnLimit;
    if (monthlyTurnLimit !== undefined && (!Number.isInteger(monthlyTurnLimit) || monthlyTurnLimit < 1 || monthlyTurnLimit > 100_000)) {
      throw new Error("Enter a whole-number monthly limit from 1 to 100,000, or leave it blank.");
    }
    const previous = await assistantPolicy(ctx, args.userId);
    const settings = { enabled: args.enabled, monthlyTurnLimit, updatedBy: admin._id, updatedAt: Date.now() };
    if (previous) await ctx.db.patch(previous._id, settings);
    else await ctx.db.insert("assistantOperators", { userId: args.userId, ...settings });
  },
});
