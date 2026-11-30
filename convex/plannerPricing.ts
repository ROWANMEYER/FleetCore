import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { pricingOperator, quoteTariff } from "./tariffPricing";

type StoredLoad = Doc<"dailyRoutes">["loads"][number];
type InputLoad = Omit<StoredLoad, "tariff"> & {
  fullLoad?: boolean;
  expectedTariffVersion?: Id<"tariffVersions">;
  expectedTariffLane?: string;
  expectedTariffRate?: number;
};

export async function pricePlannerLoads(
  ctx: MutationCtx, token: string | null | undefined, date: string, loads: InputLoad[],
  existing: StoredLoad[] = [],
) {
  const operator = await pricingOperator(ctx, token);
  const carried = new Map(existing.filter(load => load.pricingId).map(load => [load.pricingId, load]));
  const seen = new Set<string>();
  return Promise.all(loads.map(async ({ fullLoad, expectedTariffVersion, expectedTariffLane, expectedTariffRate, pricingId, ...load }): Promise<StoredLoad> => {
    if (pricingId && seen.has(pricingId)) throw new Error("Duplicate pricing reference in this route.");
    if (pricingId) seen.add(pricingId);
    const prior = carried.get(pricingId);
    if (prior?.tariff) return { ...load, pricingId, tariff: prior.tariff };
    if (!operator && expectedTariffVersion) throw new Error("Sign in again to save a quoted tariff.");
    if (!operator || load.loadId) return load;
    const quote = await quoteTariff(ctx, date, { ...load, fullLoad });
    if (expectedTariffVersion && (quote.status !== "priced" || quote.tariff.versionId !== expectedTariffVersion
      || (expectedTariffLane !== undefined && quote.tariff.laneId !== expectedTariffLane)
      || (expectedTariffRate !== undefined && quote.tariff.rate !== expectedTariffRate))) {
      throw new Error("The tariff or lane changed. Remove and re-add the load to see the current quote, or enter a manual rate.");
    }
    if (!("tariff" in quote)) return "origins" in quote ? { ...load, fromLocations: quote.origins } : load;
    const tracked = { ...load, pricingId: crypto.randomUUID(), tariff: quote.tariff };
    if (load.rate.trim()) return tracked;
    if (quote.status !== "priced") return { ...load, fromLocations: quote.origins };
    return {
      ...tracked, client: quote.client, fromLocations: quote.origins, quantity: quote.quantity,
      quantityType: quote.quantityType, rate: String(quote.tariff.rate), rateType: quote.rateType,
    };
  }));
}

export async function recordLoadPricing(
  ctx: MutationCtx, routeId: Id<"dailyRoutes">, token: string | null | undefined,
  loads: StoredLoad[], previous: StoredLoad[] = [],
) {
  const prior = new Map(previous.map(load => [load.pricingId, load]));
  const changed = loads.filter(load => {
    if (!load.tariff || !load.pricingId) return false;
    const before = prior.get(load.pricingId);
    return !before || before.rate !== load.rate || before.rateType !== load.rateType;
  });
  if (!changed.length) return;
  const operator = await pricingOperator(ctx, token);
  if (!operator) throw new Error("Sign in again to update a priced load.");
  for (const { pricingId, tariff, rate, rateType } of changed) {
    if (!pricingId || !tariff) continue;
    const expectedType = tariff.unit === "full" ? "flat" : "per_unit";
    const overridden = !rate.trim() || Number(rate.replace(",", ".")) !== tariff.rate || rateType !== expectedType;
    await ctx.db.insert("loadPricingEvents", {
      routeId, pricingId, actor: operator._id, rate, rateType, tariff,
      overridden,
      reason: overridden ? (prior.has(pricingId) ? "Rate edited after capture" : "Manual rate at capture") : undefined,
    });
  }
}
