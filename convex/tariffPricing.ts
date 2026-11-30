import { v, type Infer } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { type PricingUnit, loadTariff, pricingUnit, pricingUnits, validDay } from "./rateSheetFields";
import { cents } from "./fuelPriceFields";
import { resolveUserScope } from "./userSessions";
import { ceramicRateOnDate } from "../src/lib/ceramic-tiles/tariffs";

export type Tariff = Infer<typeof loadTariff>;
export const plannerDefaults = v.object({ origin: v.optional(v.string()), fullLoadQuantity: v.optional(v.number()), fullLoadUnit: v.optional(pricingUnit) });
const quoteDetails = { client: v.string(), origins: v.array(v.string()), defaults: v.optional(plannerDefaults) };
export const plannerQuoteResult = v.union(
  v.object({ status: v.literal("incomplete") }),
  v.object({ status: v.literal("ambiguous_customer") }),
  v.object({ status: v.literal("missing_customer") }),
  v.object({ status: v.literal("incomplete"), ...quoteDetails }),
  v.object({ status: v.literal("missing_tariff"), ...quoteDetails }),
  v.object({ status: v.literal("needs_quantity"), quantityType: v.string(), tariff: loadTariff, ...quoteDetails }),
  v.object({ status: v.literal("priced"), quantity: v.string(), quantityType: v.string(), rateType: v.union(v.literal("flat"), v.literal("per_unit")), amount: v.number(), tariff: loadTariff, ...quoteDetails }),
);
export const normalizePricingName = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
const plannerUnits: Record<Exclude<PricingUnit, "full">, string> = {
  ton: "tons", bag: "bags", pallet: "pallets", bale: "bales",
};

export async function pricingOperator(ctx: QueryCtx, token?: string | null) {
  if (!token || !(await resolveUserScope(ctx, token))) return null;
  const session = await ctx.db.query("sessions").withIndex("by_token", q => q.eq("token", token)).first();
  if (!session || session.expiresAt <= Date.now()) return null;
  const user = await ctx.db.get(session.userId);
  return user;
}

export type PricingInput = {
  client: string;
  fromLocations: string[];
  toLocations: string[];
  quantity: string;
  quantityType: string;
  fullLoad?: boolean;
};

export async function quoteTariff(ctx: QueryCtx, date: string, input: PricingInput) {
  const client = normalizePricingName(input.client);
  if (!client || !validDay(date)) return { status: "incomplete" } as const;
  const [customers, aliases] = await Promise.all([
    ctx.db.query("customers").withIndex("by_normalizedName", q => q.eq("normalizedName", client)).take(22),
    ctx.db.query("pricingAliases").withIndex("by_name", q => q.eq("normalizedName", client)).take(22),
  ]);
  const matches = new Map(customers.filter(row => row.isActive).map(row => [row._id, row]));
  for (const alias of aliases) {
    const row = await ctx.db.get(alias.customerId);
    if (row?.isActive) matches.set(row._id, row);
  }
  if (matches.size > 1) return { status: "ambiguous_customer" } as const;
  const customer = matches.values().next().value;
  if (!customer) return { status: "missing_customer" } as const;
  const defaults = customer.pricingDefaults;
  const origins = input.fromLocations.map(s => s.trim()).filter(Boolean);
  const destinations = input.toLocations.map(s => s.trim()).filter(Boolean);
  if (origins.length === 0 && defaults?.origin) origins.push(defaults.origin);
  const details = { client: customer.name, origins, defaults };
  if (origins.length !== 1 || destinations.length !== 1) return { status: "incomplete", ...details } as const;
  const version = await ctx.db.query("tariffVersions")
    .withIndex("by_customer_date", q => q.eq("customerId", customer._id).lte("effectiveDate", date))
    .order("desc").first();
  const tariff = version && matchTariffLane(version, origins[0], destinations[0], date);
  if (!tariff) return { status: "missing_tariff", ...details } as const;
  const fuel = await ctx.db.query("fuelPrices").withIndex("by_effectiveDate", q => q.lte("effectiveDate", date)).take(2001);
  if (fuel.length > 2000) throw new Error("Fuel history exceeds the pricing review limit.");
  const notices = version.sourceSheetId && version.agreementType === "customer_notified"
    ? await ctx.db.query("customerRateAdjustments").withIndex("by_sheet_effectiveDate", q => q.eq("sheetId", version.sourceSheetId!).lte("effectiveDate", date)).take(201) : [];
  if (notices.length > 200) throw new Error("Customer notice history exceeds the pricing review limit.");
  const rate = ceramicRateOnDate(tariff.rate, tariff.effectiveDate, date, fuel, {
    agreementType: version.agreementType, fuelCompositionPercent: version.fuelCompositionPercent,
    sheetId: version.sourceSheetId, laneId: tariff.laneId, customerAdjustments: notices,
  });
  if (rate === null) return { status: "missing_tariff", ...details } as const;
  tariff.rate = rate;
  return { ...priceQuantity(tariff, input, defaults), ...details, tariff };
}

export function matchTariffLane(version: Doc<"tariffVersions">, origin: string, destination: string, date: string): Tariff | null {
  const lane = version.lanes.find(item =>
    normalizePricingName(item.loadingPoint) === normalizePricingName(origin)
    && normalizePricingName(item.destination) === normalizePricingName(destination)
    && (item.date || version.effectiveDate) <= date);
  if (!lane) return null;
  const unit = pricingUnits.find(value => value === lane.pricingUnit) ?? version.defaultPricingUnit;
  return { versionId: version._id, laneId: lane.id, effectiveDate: lane.date || version.effectiveDate, unit, rate: lane.rate };
}

export function priceQuantity(tariff: Tariff, input: PricingInput, defaults?: Doc<"customers">["pricingDefaults"]) {
  const { unit, rate } = tariff;
  const quantityType = unit === "full" ? input.quantityType : plannerUnits[unit];
  const useDefault = input.fullLoad && !input.quantity.trim() && defaults?.fullLoadUnit === unit && defaults.fullLoadQuantity !== undefined;
  const quantity = useDefault
    ? String(defaults.fullLoadQuantity) : input.quantity;
  if (unit === "full") return { status: "priced", quantity, quantityType, rateType: "flat", amount: rate } as const;
  const decimal = quantity.trim().replace(",", ".");
  const number = Number(decimal);
  if ((!useDefault && input.quantityType !== quantityType)
    || !/^\+?(?:\d+(?:\.\d*)?|\.\d+)$/.test(decimal) || !Number.isFinite(number) || number <= 0) {
    return { status: "needs_quantity", quantityType } as const;
  }
  const amount = cents(number * rate);
  if (!Number.isFinite(amount)) return { status: "needs_quantity", quantityType } as const;
  return { status: "priced", quantity, quantityType, rateType: "per_unit", amount } as const;
}
