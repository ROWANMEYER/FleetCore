/** Real endpoint smoke test. Creates/reuses only named synthetic records on the verified dev deployment. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import bcrypt from "bcryptjs";
import { ConvexHttpClient } from "convex/browser";

const root = resolve(import.meta.dirname, "..");
const env = readFileSync(resolve(root, ".env.local"), "utf8");
assert.match(env, /^CONVEX_DEPLOYMENT=dev:quixotic-gopher-969(?:\s|$)/m);
assert.match(env, /^NEXT_PUBLIC_CONVEX_URL=https:\/\/quixotic-gopher-969\.convex\.cloud\s*$/m);
assert.ok(!process.env.CONVEX_DEPLOY_KEY, "Unset deployment keys before running a development smoke test.");
const client = new ConvexHttpClient("https://quixotic-gopher-969.convex.cloud");
const out = resolve(root, "output/capture-assistant");
mkdirSync(out, { recursive: true });
const credentialPath = resolve(out, "pilot.json");
const cli = (name, args) => {
  const output = execFileSync(process.execPath, [resolve(root, "node_modules/convex/bin/main.js"), "run", "--env-file", ".env.local", name, JSON.stringify(args)], { cwd: root, encoding: "utf8", timeout: 60_000 });
  return output.trim() ? JSON.parse(output) : null;
};
let pilot;
if (existsSync(credentialPath)) pilot = JSON.parse(readFileSync(credentialPath, "utf8"));
else {
  const password = `Pilot-${randomBytes(18).toString("base64url")}!`;
  const token = randomBytes(32).toString("hex");
  const ids = cli("assistantPilot:create", { passwordHash: await bcrypt.hash(password, 10), token });
  pilot = { email: "capture-pilot@example.invalid", password, token, ...ids };
  writeFileSync(credentialPath, JSON.stringify(pilot, null, 2));
}
const checks = [];
const pass = text => { checks.push(text); console.log(`PASS ${text}`); };
const scope = { token: pilot.token, region: "garden_route" };
const call = (name, args) => client.mutation(name, args);
const query = (name, args) => client.query(name, args);
await call("assistantOperators:configure", { token: pilot.token, userId: pilot.userId, enabled: false });
assert.deepEqual(await query("assistantOperators:access", { token: pilot.token }), { enabled: false });
pass("disabled account has no assistant access");
await call("assistantOperators:configure", { token: pilot.token, userId: pilot.userId, enabled: true, monthlyTurnLimit: 500 });
assert.equal((await query("assistantOperators:access", { token: pilot.token })).enabled, true);
pass("pilot account enabled through existing per-account configuration");
await call("rateSheets:create", { token: pilot.token, customerId: pilot.customerId, defaultPricingUnit: "bag" });
let sheet = await query("rateSheets:get", { token: pilot.token, customerId: pilot.customerId });
if (!sheet.lanes.length) {
  await call("rateSheets:saveLanes", { token: pilot.token, customerId: pilot.customerId, expectedRevision: sheet.revision,
    effectiveDate: "2026-11-01", notes: "Synthetic pilot rates. No real billing or delivery.", oldDieselPrice: 0, newDieselPrice: 0,
    agreementType: "fixed", lanes: [{ id: "", loadingPoint: "George", destination: "Cape Town", rate: 10, sortOrder: 0 }] });
  sheet = await query("rateSheets:get", { token: pilot.token, customerId: pilot.customerId });
}
await call("rateSheets:publishPlannerTariffs", { token: pilot.token, customerId: pilot.customerId, effectiveDate: "2026-11-01", revision: sheet.revision });
const turn = async message => {
  const session = await query("assistantCapture:get", scope);
  const args = { ...scope, message, revision: session.revision, requestId: randomBytes(16).toString("hex") };
  return { reply: await call("assistantCapture:turn", args), args };
};
await turn("2026-11-27");
const load = "Truck CAPTURE-PILOT, Capture Pilot Test Customer, 350 bags to Cape Town, driver Capture Pilot Driver";
let result = await turn(load);
// Make the script repeatable without touching unrelated data.
if (result.reply.includes("matching load already exists")) {
  await turn("Discard draft 1");
  pass("repeat run protected the existing synthetic load");
} else {
  assert.match(result.reply, /R 3500\.00/);
  assert.equal(await call("assistantCapture:turn", result.args), result.reply);
  pass("captured published-rate load and replayed the same request without a duplicate");
  assert.match((await turn("Change that to 360 bags")).reply, /R 3600\.00/);
  assert.match((await turn("Undo")).reply, /R 3500\.00/);
  pass("quantity correction and undo preserved the saved tariff");
}
result = await turn(load);
assert.match(result.reply, /matching load already exists/);
await turn("Discard draft 1");
pass("a fresh duplicate instruction was blocked");
const reportId = await call("assistantReports:prepare", { ...scope, startDate: "2026-11-27", endDate: "2026-11-27", recipientIds: [pilot.recipientId] });
const preview = await query("assistantReports:preview", { token: pilot.token, id: reportId });
assert.equal(preview.status, "draft");
assert.equal(preview.deliveryEnabled, false);
assert.ok(preview.html.includes("Capture Pilot Test Customer"));
await assert.rejects(call("assistantReports:approve", { token: pilot.token, id: reportId }), /delivery is disabled/);
pass("saved office preview and blocked real email approval/delivery");
await turn("Truck CAPTURE-PILOT, Capture Pilot Test Customer, full load to Unmatched Pilot Town, driver Capture Pilot Driver");
const secondToken = randomBytes(32).toString("hex");
assert.equal((await client.action("users:login", { email: pilot.email, password: pilot.password, token: secondToken, device: "Capture pilot second device" })).ok, true);
const resumed = await query("assistantCapture:get", { token: secondToken, region: "garden_route" });
assert.ok(resumed.drafts.some(row => row.destination === "Unmatched Pilot Town"));
await call("userSessions:logout", { token: secondToken });
pass("a second authenticated device resumed the saved draft");
// Exercise correction/undo indexes even when the persistent demo load already exists.
await turn("2026-11-26");
const testQuantity = 1000 + randomBytes(2).readUInt16BE();
assert.match((await turn(`Truck CAPTURE-PILOT, Capture Pilot Test Customer, ${testQuantity} bags to Cape Town, driver Capture Pilot Driver`)).reply, /Saved truck/);
assert.match((await turn(`Change that to ${testQuantity + 1} bags`)).reply, /Updated to/);
assert.match((await turn("Undo")).reply, new RegExp(`Restored ${testQuantity} bags`));
assert.match((await turn("Undo")).reply, /Undid the last captured load/);
pass("fresh capture/correction/undo transaction sequence, with the transient test load removed");

// Ceramics is tested through the real existing functions before its assistant flag is enabled.
const ceramicsPath = resolve(out, "ceramics-fixture.json");
const previousFixture = existsSync(ceramicsPath) ? JSON.parse(readFileSync(ceramicsPath, "utf8")) : null;
const fixture = previousFixture ?? cli("assistantPilot:createCeramics", { userId: pilot.userId });
writeFileSync(ceramicsPath, JSON.stringify(fixture, null, 2));
try {
  const dispatch = { token: pilot.token, region: "transvaal" };
  if (process.argv.includes("--assistant-ceramics")) {
    await turn("2001-01-15");
    assert.match((await turn("Show shipment SH00999888")).reply, /34\.000 planned tons/);
    const allocated = await turn("Allocate shipment SH00999888 to truck CAPTURE-PILOT and driver Capture Pilot Driver");
    assert.match(allocated.reply, /Ceramics billing saved/);
    pass("assistant adapter looked up, allocated and confirmed billing through the current Ceramic functions");
  }
  const shipments = await query("ceramicTiles:list", dispatch);
  assert.ok(shipments.some(row => row._id === fixture.shipmentId));
  const choices = await query("ceramicTiles:fleetChoices", dispatch);
  assert.ok(choices.trucks.some(row => row.id === pilot.truckId));
  const assigned = await call("ceramicTiles:assign", { ...dispatch, shipmentId: fixture.shipmentId, driverId: pilot.driverId,
    truckId: pilot.truckId, routeDate: "2001-01-15", expectedVersion: 1 });
  assert.equal(assigned.saved, true);
  const billing = await query("ceramicBilling:preview", { token: pilot.token, shipmentId: fixture.shipmentId, chargeableTons: 34 });
  assert.deepEqual(billing.calculation.issues, []);
  assert.equal(billing.calculation.pickupTownCount, 3);
  assert.equal(billing.calculation.extraPickups, 1);
  const confirmed = await call("ceramicBilling:confirm", { token: pilot.token, shipmentId: fixture.shipmentId, chargeableTons: 34,
    expectedVersion: billing.version, expectedAssignmentUpdatedAt: billing.assignmentUpdatedAt,
    expectedBillingUpdatedAt: billing.billingUpdatedAt, expectedFingerprint: billing.fingerprint });
  assert.equal(confirmed.complete, true);
  const ceramicReport = await query("ceramicTiles:report", { ...dispatch, month: "2001-01", startDate: "2001-01-15", endDate: "2001-01-15", paginationOpts: { numItems: 50, cursor: null } });
  const row = ceramicReport.page.find(row => row.shipmentId === fixture.shipmentId);
  assert.equal(row.region, "transvaal");
  assert.ok(row.billing.locals.some(local => local.from === "GEORGE" && local.to === "GEORGE"));
  pass("current Ceramic shipment lookup, allocation, town-based billing and GEORGE local report legs");
} finally {
  cli("assistantPilot:cleanupCeramics", fixture);
  writeFileSync(ceramicsPath, "null\n");
  await turn("2026-11-28");
}
writeFileSync(resolve(out, "endpoint-results.json"), JSON.stringify({ deployment: "dev:quixotic-gopher-969", checks, reportId, completedAt: new Date().toISOString() }, null, 2));
console.log(`Pilot credentials saved locally: ${credentialPath}`);
