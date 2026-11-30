import { v } from "convex/values";
import { query, type QueryCtx } from "./_generated/server";
import { requireAssistantOperator } from "./assistantOperators";
import { captureRegion } from "./assistantFields";
import { selectScopeRegion } from "./userSessions";
import { normalizePricingName, plannerQuoteResult, quoteTariff } from "./tariffPricing";
import { validDay } from "./rateSheetFields";
import { calculateLoadAmount } from "./utils";
import { CERAMIC_MAIN_REGION } from "../src/lib/ceramic-tiles/planning";
import type { Doc } from "./_generated/dataModel";

const scopeArgs = { token: v.string(), backendId: v.string(), region: captureRegion };
const source = { backendId: v.string(), region: captureRegion };
async function scope(ctx: QueryCtx, args: { token: string; backendId: string; region: Doc<"assistantSessions">["region"] }) {
  const backendId = process.env.FLEETCORE_BACKEND_ID;
  if (!backendId || args.backendId !== backendId) throw new Error("FleetCore backend identity does not match this application.");
  const { user } = await requireAssistantOperator(ctx, args.token);
  const region = selectScopeRegion({ role: user.role, region: user.region ?? null, regions: user.regions }, args.region, true)!;
  return { backendId, region };
}
function searchTerm(value: string) {
  const term = normalizePricingName(value);
  if (term.length < 1 || term.length > 120) throw new Error("Give a name, alias or fleet number from 1 to 120 characters.");
  return term;
}
export const customers = query({
  args: { ...scopeArgs, search: v.string() },
  returns: v.object({ ...source, truncated: v.boolean(), candidates: v.array(v.object({ id: v.id("customers"), name: v.string(), accountNumber: v.optional(v.string()) })) }),
  handler: async (ctx, args) => {
    const selected = await scope(ctx, args), term = searchTerm(args.search);
    const [names, aliases] = await Promise.all([
      ctx.db.query("customers").withIndex("by_normalizedName", q => q.gte("normalizedName", term).lt("normalizedName", term + "\uffff")).take(11),
      ctx.db.query("pricingAliases").withIndex("by_name", q => q.eq("normalizedName", term)).take(11),
    ]);
    const matches = new Map(names.filter(row => row.isActive).map(row => [row._id, row]));
    for (const alias of aliases) { const row = await ctx.db.get(alias.customerId); if (row?.isActive) matches.set(row._id, row); }
    return { ...selected, truncated: names.length > 10 || aliases.length > 10 || matches.size > 10,
      candidates: [...matches.values()].slice(0, 10).map(row => ({ id: row._id, name: row.name, accountNumber: row.accountNumber })) };
  },
});
export const fleet = query({
  args: { ...scopeArgs, kind: v.union(v.literal("truck"), v.literal("driver")), search: v.string() },
  returns: v.object({ ...source, truncated: v.boolean(), candidates: v.array(v.object({ id: v.string(), name: v.string(), registration: v.optional(v.string()), trailer: v.optional(v.string()) })) }),
  handler: async (ctx, args) => {
    const selected = await scope(ctx, args), term = searchTerm(args.search);
    if (args.kind === "driver") {
      // Legacy driver names have no normalized-name index. This bounded scan fails visibly at its limit.
      const rows = await ctx.db.query("drivers").take(501);
      const matches = rows.filter(row => row.status !== "inactive" && !row.subcontractorId && normalizePricingName(row.driverName ?? row.name ?? "").includes(term));
      return { ...selected, truncated: rows.length > 500 || matches.length > 10,
        candidates: matches.slice(0, 10).map(row => ({ id: String(row._id), name: row.driverName ?? row.name ?? "" })) };
    }
    const exact = await ctx.db.query("trucks").withIndex("by_truckFleetNo", q => q.eq("truckFleetNo", args.search.trim())).take(11);
    const rows = exact.length ? exact : await ctx.db.query("trucks").take(501);
    const matches = rows.filter(row => row.status !== "inactive" && !row.subcontractorId && normalizePricingName(row.truckFleetNo ?? row.fleetNumber ?? "") === term);
    const candidates = await Promise.all(matches.slice(0, 10).map(async row => {
      const trailer = row.currentTrailerId ? await ctx.db.get(row.currentTrailerId) : null;
      return { id: String(row._id), name: row.truckFleetNo ?? row.fleetNumber ?? "", registration: row.registration, trailer: trailer?.trailerFleetNoStr };
    }));
    return { ...selected, truncated: rows.length > 500 || matches.length > 10, candidates };
  },
});
export const planner = query({
  args: { ...scopeArgs, date: v.string(), truck: v.optional(v.string()) },
  returns: v.object({ ...source, date: v.string(), truncated: v.boolean(), routes: v.array(v.object({
    id: v.id("dailyRoutes"), truck: v.optional(v.string()), driver: v.optional(v.string()), status: v.string(), amount: v.number(),
    loads: v.array(v.object({ customer: v.string(), from: v.array(v.string()), to: v.array(v.string()), quantity: v.string(), unit: v.string(), amount: v.number() })),
  })) }),
  handler: async (ctx, args) => {
    const selected = await scope(ctx, args);
    if (!validDay(args.date)) throw new Error("Use an exact YYYY-MM-DD load date.");
    if (args.truck && args.truck.length > 80) throw new Error("Use a short fleet number.");
    const rows = await ctx.db.query("dailyRoutes").withIndex("by_region_routeDate_truckFleetNoStr", q => {
      const range = q.eq("region", selected.region).eq("routeDate", args.date);
      return args.truck ? range.eq("truckFleetNoStr", args.truck.trim()) : range;
    }).take(11);
    const active = rows.filter(row => !row.isDeleted);
    const amount = (load: Doc<"dailyRoutes">["loads"][number]) => calculateLoadAmount(Number(load.quantity.replace(",", ".")) || 0, Number(load.rate.replace(",", ".")) || 0, load.rateType);
    return { ...selected, date: args.date, truncated: rows.length > 10 || active.some(row => row.loads.length > 5),
      routes: active.slice(0, 10).map(row => ({ id: row._id, truck: row.truckFleetNoStr, driver: row.driverName, status: row.status ?? "planned",
        amount: row.loads.length ? row.loads.reduce((sum, load) => sum + amount(load), 0) : row.rate,
        loads: row.loads.slice(0, 5).map(load => ({ customer: load.client, from: load.fromLocations, to: load.toLocations, quantity: load.quantity, unit: load.quantityType, amount: amount(load) })) })) };
  },
});
export const quote = query({
  args: { ...scopeArgs, date: v.string(), client: v.string(), origin: v.string(), destination: v.string(), quantity: v.string(), quantityType: v.string(), fullLoad: v.optional(v.boolean()) },
  returns: v.object({ ...source, quote: plannerQuoteResult }),
  handler: async (ctx, args) => {
    const selected = await scope(ctx, args);
    for (const value of [args.client, args.origin, args.destination, args.quantity, args.quantityType]) if (value.length > 160) throw new Error("Keep quote details under 160 characters.");
    return { ...selected, quote: await quoteTariff(ctx, args.date, { client: args.client, fromLocations: [args.origin], toLocations: [args.destination], quantity: args.quantity, quantityType: args.quantityType, fullLoad: args.fullLoad }) };
  },
});
export const ceramic = query({
  args: { ...scopeArgs, shipmentNumber: v.string() },
  returns: v.object({ ...source, shipment: v.union(v.null(), v.object({ id: v.id("ceramicShipments"), number: v.string(), version: v.number(), assigned: v.boolean(), routeDate: v.optional(v.string()), destinations: v.number() })) }),
  handler: async (ctx, args) => {
    const selected = await scope(ctx, args);
    const number = args.shipmentNumber.trim().toUpperCase();
    if (!/^SH\d{3,20}$/.test(number)) throw new Error("Give the full SH shipment reference.");
    // Shared dispatch facts only; no billing, financial totals, notes or source PDFs.
    const rows = await ctx.db.query("ceramicShipments").withIndex("by_region_number", q => q.eq("region", CERAMIC_MAIN_REGION).eq("shipmentNumber", number)).take(2);
    const matches = rows.filter(row => row.deletedAt === undefined);
    if (matches.length > 1) throw new Error("Shipment reference is ambiguous. Review Ceramics.");
    const row = matches[0];
    return { ...selected, shipment: row ? { id: row._id, number: row.shipmentNumber, version: row.version, assigned: !!row.truckId && !!row.driverId, routeDate: row.routeDate, destinations: row.snapshot.destinations.length } : null };
  },
});
