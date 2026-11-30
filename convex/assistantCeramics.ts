import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { normalizePricingName } from "./tariffPricing";
import type { Region } from "../src/lib/regions";
import { CERAMIC_MAIN_REGION } from "../src/lib/ceramic-tiles/planning";

type Scope = { token: string; region: Region };
type CeramicsCommand =
  | { kind: "queue" }
  | { kind: "lookup"; reference: string }
  | { kind: "assign"; reference: string; truck: string; driver: string };

// Generated references enforce the current assignment and billing contracts at compile time.
// Enable only after verifying them together on the development deployment.

export function parseCeramics(message: string): CeramicsCommand | null {
  const input = message.trim().replace(/[.!?]+$/, "");
  const assignment = input.match(/^(?:please\s+)?(?:assign|allocate)\s+(?:the\s+)?(?:ceramics?\s+)?shipment\s+(?:ending in\s+)?([\w-]+)\s+to\s+truck\s+([\w-]+)\s+and\s+(?:driver\s+)?([^,;\r\n]+)$/i);
  if (assignment) return { kind: "assign", reference: assignment[1], truck: assignment[2], driver: assignment[3] };
  const lookup = input.match(/^(?:show|find|look up)\s+(?:the\s+)?(?:ceramics?\s+)?shipment\s+(?:ending in\s+)?([\w-]+)$/i);
  if (lookup) return { kind: "lookup", reference: lookup[1] };
  if (/\b(?:unallocated|unassigned|remain unallocated|remain unassigned)\b/i.test(input) && /\b(?:ceramics?|shipments?)\b/i.test(input)) {
    return { kind: "queue" };
  }
  return null;
}

const compact = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");

export async function ceramicsAnswer(ctx: MutationCtx, scope: Scope, date: string, command: CeramicsCommand): Promise<{ reply: string; routeId?: Id<"dailyRoutes"> }> {
  if (process.env.FLEETCORE_ASSISTANT_CERAMICS !== "1") {
    return { reply: "The Ceramics connection is disabled in this checkout. Use the existing Ceramics screen for shipment work." };
  }
  const dispatchScope = { token: scope.token, region: CERAMIC_MAIN_REGION };
  const shipments = await ctx.runQuery(api.ceramicTiles.list, dispatchScope);
  if (command.kind === "queue") {
    const outstanding = shipments.filter(row => !row.driverId || !row.truckId);
    const examples = outstanding.slice(0, 8).map(row => row.shipmentNumber).join(", ");
    return { reply: `${outstanding.length} of the ${shipments.length} recent TRANSVAAL shipments need assignment${examples ? `: ${examples}` : ""}.` };
  }
  const reference = compact(command.reference);
  if (!/\d{3,}/.test(reference)) return { reply: "Give the full reference or at least three trailing digits." };
  const exact = shipments.filter(row => compact(row.shipmentNumber) === reference);
  if (!exact.length && shipments.length === 200) return { reply: "Give the full shipment reference. The recent shipment list reached its search limit." };
  const matches = exact.length ? exact : shipments.filter(row => compact(row.shipmentNumber).endsWith(reference));
  if (matches.length !== 1) return { reply: matches.length ? "Several shipments match. Give the full reference." : "No recent shipment in this region matches that reference." };
  const shipment = matches[0];
  const kg = shipment.snapshot.totalWeightKg;
  const tons = kg == null ? null : kg / 1000;
  if (command.kind === "lookup") {
    const weight = tons !== null && Number.isFinite(tons) ? ` · ${tons.toFixed(3)} planned tons` : "";
    return { reply: `Shipment ${shipment.shipmentNumber}, PDF revision ${shipment.version}${weight} · ${shipment.snapshot.destinations.length} destinations · ${shipment.driverId && shipment.truckId ? "assigned" : "awaiting assignment"}.` };
  }
  if (shipment.driverId || shipment.truckId) return { reply: `Shipment ${shipment.shipmentNumber} already has a driver or truck assigned. Review it in Ceramics before changing it.` };
  const { drivers, trucks } = await ctx.runQuery(api.ceramicTiles.fleetChoices, dispatchScope);
  const driverName = normalizePricingName(command.driver);
  const exactDrivers = drivers.filter(row => normalizePricingName(row.name) === driverName);
  const driverMatches = exactDrivers.length ? exactDrivers : drivers.filter(row => normalizePricingName(row.name).startsWith(`${driverName} `));
  const truckMatches = trucks.filter(row => compact(row.fleetNumber) === compact(command.truck)
    || (!!row.registration && compact(row.registration) === compact(command.truck)));
  if (driverMatches.length !== 1 || truckMatches.length !== 1) return { reply: "Give a unique fleet number and the driver's full name." };
  const result = await ctx.runMutation(api.ceramicTiles.assign, {
    ...dispatchScope, shipmentId: shipment._id, driverId: driverMatches[0].id, truckId: truckMatches[0].id,
    routeDate: date, expectedVersion: shipment.version,
  });
  if (!result.saved) return { reply: "Ceramics could not confirm the shipment assignment." };
  const prefix = `Assigned shipment ${shipment.shipmentNumber} to truck ${truckMatches[0].fleetNumber} and ${driverMatches[0].name} for ${date}.`;
  const pending = { reply: `${prefix} Review the rate in Ceramics billing.`, routeId: result.routeId };
  try {
    // PDF weight is operational weight, not an instruction to override the agreed chargeable tons.
    // The existing billing preview supplies the current default (or saved exception).
    const billing = await ctx.runQuery(api.ceramicBilling.preview, { token: scope.token, shipmentId: shipment._id });
    if (billing.readOnly || billing.calculation.issues.length || billing.calculation.mainTotal === null) return pending;
    const priced = await ctx.runMutation(api.ceramicBilling.confirm, {
      token: scope.token, shipmentId: shipment._id, chargeableTons: billing.calculation.chargeableTons,
      expectedVersion: billing.version, expectedAssignmentUpdatedAt: billing.assignmentUpdatedAt,
      expectedBillingUpdatedAt: billing.billingUpdatedAt, expectedFingerprint: billing.fingerprint,
    });
    if (priced.saved && priced.complete) {
      return { reply: `${prefix} Ceramics billing saved R ${billing.calculation.mainTotal.toFixed(2)} to the Planner.`, routeId: result.routeId };
    }
  } catch {
    // The existing billing permissions and review rules still control the confirmation.
    return pending;
  }
  return pending;
}
