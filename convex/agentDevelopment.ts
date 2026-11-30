/** Internal synthetic fixture; rejects every backend except this isolated local instance. */
import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

export const seed = internalMutation({
  args: { passwordHash: v.string(), adminToken: v.string(), regionalToken: v.string(), expiredToken: v.string() },
  returns: v.object({ customerId: v.id("customers"), adminId: v.id("users"), regionalId: v.id("users"), truckId: v.id("trucks"), driverId: v.id("drivers"), otherRouteId: v.id("dailyRoutes") }),
  handler: async (ctx, args) => {
    if (process.env.FLEETCORE_ENVIRONMENT !== "development" || process.env.FLEETCORE_BACKEND_ID !== "fleetcore-agent-development"
      || process.env.CONVEX_CLOUD_URL !== "http://127.0.0.1:3520" || process.env.FLEETCORE_SYNTHETIC_SEED !== "1") throw new Error("Synthetic seed is disabled on this backend.");
    if (await ctx.db.query("users").first()) throw new Error("Seed requires an empty synthetic backend. Existing records were preserved.");
    if (!/^\$2[aby]\$/.test(args.passwordHash) || [args.adminToken, args.regionalToken, args.expiredToken].some(token => token.length < 32)) throw new Error("Use generated synthetic credentials.");
    const now = Date.now();
    const adminId = await ctx.db.insert("users", { email: "agent-admin@example.invalid", passwordHash: args.passwordHash, role: "admin" });
    const regionalId = await ctx.db.insert("users", { email: "agent-regional@example.invalid", passwordHash: args.passwordHash, role: "regional", region: "garden_route", regions: ["garden_route"] });
    for (const [userId, token, expiresAt] of [[adminId,args.adminToken,now+7*86400000],[regionalId,args.regionalToken,now+7*86400000],[adminId,args.expiredToken,now-1000]] as const) await ctx.db.insert("sessions", { userId, token, expiresAt, createdAt: now, device: "Synthetic acceptance" });
    for (const userId of [adminId,regionalId]) await ctx.db.insert("assistantOperators", { userId, enabled: true, monthlyTurnLimit: 1000, updatedBy: adminId, updatedAt: now });
    const customerId = await ctx.db.insert("customers", { name: "Synthetic Transport Customer", normalizedName: "synthetic transport customer", accountNumber: "SYNTHETIC", isActive: true, createdAt: now, pricingDefaults: { origin: "George", fullLoadQuantity: 400, fullLoadUnit: "bag" } });
    await ctx.db.insert("pricingAliases", { normalizedName: "test cargo", customerId });
    const driverId = await ctx.db.insert("drivers", { driverName: "Synthetic Driver", status: "active" });
    const truckId = await ctx.db.insert("trucks", { truckFleetNo: "T100", registration: "SYNTHETIC", status: "active" });
    await ctx.db.insert("tariffVersions", { customerId, effectiveDate: "2026-11-01", sourceRevision: 1, agreementType: "fixed", defaultPricingUnit: "bag", lanes: [{ id: "synthetic-lane", loadingPoint: "George", destination: "Cape Town", rate: 10, sortOrder: 0 }], publishedBy: adminId });
    const otherRouteId = await ctx.db.insert("dailyRoutes", { routeDate: "2026-11-30", region: "transvaal", client: "Synthetic only", driverName: "Synthetic Driver", truckFleetNoStr: "T100", kilometers: 10, notes: "Synthetic only", rate: 50, toLocations: ["George"], createdAt: now, status: "planned", loads: [] });
    return { customerId, adminId, regionalId, truckId, driverId, otherRouteId };
  },
});
