import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as sheets from "./rateSheets";
import { createDailyRoute, deleteDailyRoute, getQuickSendReport, updateLoadFields } from "./dailyRoutes";
import { get as getAssistant, turn as assistantTurn, prepareVoice, confirmVoice } from "./assistantCapture";
import * as reports from "./assistantReports";
import { getFunctionName, type FunctionReference } from "convex/server";
import { captureDate, officeCommand, parseCapture } from "./captureCommands";
import { ceramicsAnswer, parseCeramics } from "./assistantCeramics";
import type { MutationCtx } from "./_generated/server";
import * as operators from "./assistantOperators";
import * as ceramicTiles from "./ceramicTiles";
import * as ceramicBilling from "./ceramicBilling";
import * as assistantVoice from "./assistantVoice";
import * as assistantGemini from "./assistantGemini";

beforeEach(() => {
  vi.stubEnv("FLEETCORE_ASSISTANT_EMAIL", "1");
  vi.stubEnv("FLEETCORE_BACKEND_ID", "synthetic-test");
});
afterEach(() => vi.unstubAllEnvs());

type Row = Record<string, unknown> & { _id: string };
type Expression = (row: Row) => unknown;
const expressionBuilder = {
  field: (key: string): Expression => row => row[key],
  eq: (left: Expression, right: unknown): Expression => row => left(row) === right,
  neq: (left: Expression, right: unknown): Expression => row => left(row) !== right,
  and: (...expressions: Expression[]): Expression => row => expressions.every(value => value(row)),
  or: (...expressions: Expression[]): Expression => row => expressions.some(value => value(row)),
};
/** A tiny in-memory stand-in for the Convex database, enough to exercise the rate sheet rules. */
function memoryDb() {
  const rows = new Map<string, Row>();
  const tables = new Map<string, string[]>();
  let counter = 0, id = 0;
  const db = {
    get: async (key: string) => rows.get(key) ?? null,
    insert: async (table: string, value: Record<string, unknown>) => {
      const key = `${table}:${++id}`;
      rows.set(key, { ...value, _id: key, _creationTime: ++counter });
      tables.set(table, [...(tables.get(table) ?? []), key]);
      return key;
    },
    patch: async (key: string, value: Record<string, unknown>) => {
      const row = rows.get(key);
      if (!row) throw new Error(`Not found: ${key}`);
      rows.set(key, { ...row, ...value });
    },
    delete: async (key: string) => {
      rows.delete(key);
      for (const [table, keys] of tables) {
        const i = keys.indexOf(key);
        if (i >= 0) { keys.splice(i, 1); tables.set(table, keys); }
      }
    },
    query: (table: string) => {
      const all = () => (tables.get(table) ?? []).map(k => rows.get(k)!);
      const match = (rowsIn: Row[], predicate: (row: Row) => boolean) => ({
        first: async () => rowsIn.filter(predicate).at(0) ?? null,
        unique: async () => {
          const found = rowsIn.filter(predicate);
          if (found.length > 1) throw new Error("More than one match.");
          return found.at(0) ?? null;
        },
        collect: async () => rowsIn.filter(predicate),
        take: async (limit: number) => rowsIn.filter(predicate).slice(0, limit),
        paginate: async () => ({ page: rowsIn.filter(predicate), isDone: true, continueCursor: "" }),
        filter: (build: (builder: typeof expressionBuilder) => Expression) => {
          const filter = build(expressionBuilder);
          return match(rowsIn, row => predicate(row) && Boolean(filter(row)));
        },
        order: (direction: string) => match([...rowsIn].sort((a, b) => {
          const order = String(a.effectiveDate).localeCompare(String(b.effectiveDate)) || Number(a._creationTime) - Number(b._creationTime);
          return direction === "desc" ? -order : order;
        }), predicate),
      });
      return {
        ...match(all(), () => true),
        withIndex: (_index: string, filter?: (q: unknown) => unknown) => {
          const predicates: Array<(row: Row) => boolean> = [];
          const builder = {
            eq(field: string, value: unknown) {
              predicates.push(row => row[field] === value);
              return builder;
            },
            lte(field: string, value: string) {
              predicates.push(row => String(row[field]) <= value);
              return builder;
            },
            gte(field: string, value: string | number) {
              predicates.push(row => typeof value === "number" ? Number(row[field]) >= value : String(row[field]) >= value);
              return builder;
            },
            lt(field: string, value: string | number) {
              predicates.push(row => typeof value === "number" ? Number(row[field]) < value : String(row[field]) < value);
              return builder;
            },
          };
          filter?.(builder);
          return match(all(), row => predicates.every(predicate => predicate(row)));
        },
      };
    },
    all: (table: string) => (tables.get(table) ?? []).map(k => rows.get(k)!),
  };
  return db;
}

async function fixture() {
  const db = memoryDb();
  // The registered query and mutation objects are invoked through their handler, which is the only part that holds the rules being tested here.
  const routeMutations: Record<string, unknown> = {
    "dailyRoutes:createDailyRoute": createDailyRoute,
    "dailyRoutes:updateLoadFields": updateLoadFields,
    "dailyRoutes:deleteDailyRoute": deleteDailyRoute,
    "assistantReports:startDelivery": reports.startDelivery,
    "assistantReports:finishDelivery": reports.finishDelivery,
    "ceramicTiles:assign": ceramicTiles.assign,
    "ceramicBilling:confirm": ceramicBilling.confirm,
    "assistantVoice:reserveConnection": assistantVoice.reserveConnection,
    "assistantGemini:reserveConnection": assistantGemini.reserveConnection,
  };
  const runMutation = (reference: FunctionReference<"mutation">, args: Record<string, unknown>) => {
    const fn = routeMutations[getFunctionName(reference)];
    if (!fn) throw new Error("Unexpected mutation");
    return call(fn, args);
  };
  const runQuery = (reference: FunctionReference<"query">, args: Record<string, unknown>) => {
    const queries: Record<string, unknown> = { "dailyRoutes:getQuickSendReport": getQuickSendReport,
      "ceramicTiles:list": ceramicTiles.list, "ceramicTiles:fleetChoices": ceramicTiles.fleetChoices,
      "ceramicBilling:preview": ceramicBilling.preview, "assistantVoice:context": assistantVoice.context,
      "assistantCapture:get": getAssistant, "assistantGemini:context": assistantGemini.context };
    const fn = queries[getFunctionName(reference)];
    if (!fn) throw new Error("Unexpected query");
    return call(fn, args);
  };
  const queued: unknown[][] = [];
  const scheduler = { runAfter: async (...args: unknown[]) => { queued.push(args); } };
  const call = (fn: unknown, args: Record<string, unknown>): Promise<unknown> =>
    (fn as { _handler: (ctx: { db: ReturnType<typeof memoryDb>; runMutation: typeof runMutation; runQuery: typeof runQuery; scheduler: typeof scheduler }, args: Record<string, unknown>) => Promise<unknown> })
      ._handler({ db, runMutation, runQuery, scheduler }, args);
  const userId = await db.insert("users", { email: "admin@example.com", role: "admin" });
  const customerId = await db.insert("customers", { name: "George Agri", normalizedName: "george agri", isActive: true });
  const inactiveId = await db.insert("customers", { name: "Dormant Ltd", isActive: false });
  await db.insert("sessions", { userId, token: "valid", expiresAt: Date.now() + 60_000 });
  await db.insert("sessions", { userId, token: "expired", expiresAt: Date.now() - 1 });
  const regionalId = await db.insert("users", { email: "regional@example.com", role: "regional", region: "garden_route" });
  const regionalSession = await db.insert("sessions", { userId: regionalId, token: "regional", expiresAt: Date.now() + 60_000 });
  for (const id of [userId, regionalId]) await call(operators.configure, { token: "valid", userId: id, enabled: true });
  const args = { token: "valid", customerId };
  const lane = (id: string, rate: number, sortOrder = 0): { id: string; loadingPoint: string; destination: string; rate: number; sortOrder: number; pricingUnit?: string } =>
    ({ id, loadingPoint: "George", destination: id === "a" ? "Cape Town" : "Durban", rate, sortOrder });
  const save = (lanes: ReturnType<typeof lane>[], patch: Record<string, unknown> = {}) =>
    call(sheets.saveLanes, { ...args, effectiveDate: "2026-09-02", notes: "", oldDieselPrice: 20, newDieselPrice: 23.15, lanes, agreementType: "fixed", ...patch });
  return { db, call, args, lane, save, userId, customerId, inactiveId, regionalSession, regionalId, queued,
    ctx: { db, runQuery, runMutation, scheduler } as unknown as MutationCtx };
}

describe("assistant operator rollout", () => {
  it("defaults to disabled and only allows admins to configure accounts", async () => {
    const h = await fixture();
    const userId = await h.db.insert("users", { email: "pilot@example.com", role: "regional", region: "garden_route" });
    await h.db.insert("sessions", { userId, token: "pilot", expiresAt: Date.now() + 60_000 });
    await expect(h.call(operators.access, { token: "pilot" })).resolves.toEqual({ enabled: false });
    await expect(h.call(operators.configure, { token: "pilot", userId, enabled: true })).rejects.toThrow("Administrator");
    await expect(h.call(operators.list, { token: "pilot" })).rejects.toThrow("Administrator");
    await expect(h.call(assistantTurn, { token: "pilot", message: "yesterday", revision: 0, requestId: "phase4-test-0001" })).rejects.toThrow("Enable assistant access");
  });

  it("resumes on a second device, isolates operators, and shares the monthly limit across sessions", async () => {
    const h = await fixture();
    await h.call(operators.configure, { token: "valid", userId: h.regionalId, enabled: true, monthlyTurnLimit: 1 });
    await h.db.insert("sessions", { userId: h.regionalId, token: "second-device", expiresAt: Date.now() + 60_000 });
    const args = { message: "2026-09-04", revision: 0, requestId: "phase4-test-0002" };
    await expect(h.call(assistantTurn, { token: "regional", ...args })).resolves.toContain("2026-09-04");
    await expect(h.call(getAssistant, { token: "second-device", region: "eastern_cape" })).resolves.toMatchObject({
      region: "garden_route", revision: 1, date: "2026-09-04",
    });
    await expect(h.call(getAssistant, { token: "valid", region: "garden_route" })).resolves.toMatchObject({ revision: 0, turns: [] });
    await expect(h.call(assistantTurn, { token: "second-device", ...args })).resolves.toContain("2026-09-04");
    await expect(h.call(assistantTurn, { token: "second-device", ...args, revision: 1, requestId: "phase4-test-0003" })).rejects.toThrow("monthly assistant instruction limit");
    await expect(h.call(operators.access, { token: "regional" })).resolves.toMatchObject({ enabled: true, monthlyTurnLimit: 1, monthTurns: 1 });
    const usage = h.db.all("assistantUsage");
    expect(usage).toHaveLength(2);
    expect(usage.every(row => row.turns === 1 && row.userId === h.regionalId)).toBe(true);
    await expect(h.call(operators.list, { token: "valid" })).resolves.toEqual(expect.arrayContaining([
      expect.objectContaining({ userId: h.regionalId, enabled: true, day: { turns: 1, captures: 0, reports: 0 } }),
    ]));
  });
});

describe("assistant office reporting", () => {
  async function setup() {
    const h = await fixture();
    const range = { startDate: "2026-09-04", endDate: "2026-09-04" };
    const scope = { token: "regional", region: "eastern_cape" };
    const recipient = await h.db.insert("recipients", { name: "Office", email: "office@example.com" });
    const insert = (region: string, status: string, client: string) => h.db.insert("dailyRoutes", {
      routeDate: range.startDate, truckFleetNoStr: "110", region, status, kilometers: 20, notes: "",
      loads: [{ client, fromLocations: ["George"], toLocations: ["Cape Town"], quantity: "10", quantityType: "bags", rate: "12", rateType: "per_unit" }],
    });
    const route = await insert("garden_route", "completed", "Example <markup>");
    await insert("garden_route", "planned", "Planned route");
    await insert("eastern_cape", "completed", "Other region");
    const prepare = (extra = {}) => h.call(reports.prepare, { ...scope, ...range, recipientIds: [recipient], ...extra });
    return { ...h, range, scope, recipient, route, prepare };
  }

  it("interprets report and operational dates without treating spoken send as approval", () => {
    const now = Date.parse("2026-11-28T15:00:00Z");
    expect(officeCommand("Prepare yesterday's loads for the office", now, "2026-10-01")).toMatchObject({
      kind: "office", topic: "report", range: { startDate: "2026-11-27", endDate: "2026-11-27" },
    });
    expect(officeCommand("What was my turnover over the last three days?", now, "2026-10-01")).toMatchObject({
      topic: "revenue", range: { startDate: "2026-11-25", endDate: "2026-11-27" },
    });
    expect(officeCommand("How many loads have I captured today?", now, "2026-10-01")).toMatchObject({ topic: "mine" });
    expect(officeCommand("Send the prepared email", now, "2026-10-01")).toEqual({ kind: "send" });
  });

  it("scopes and escapes output, queues only after approval, and records the exact versions accepted", async () => {
    const h = await setup();
    const id = await h.prepare();
    expect(await h.prepare()).toBe(id);
    expect(h.queued).toHaveLength(0);
    const first = await h.call(reports.preview, { token: "regional", id }) as { html: string };
    expect(first.html).toContain("Example &lt;markup&gt;");
    expect(first.html).not.toContain("Other region");
    expect(first.html).not.toContain("Planned route");
    await expect(h.call(reports.preview, { token: "valid", id })).rejects.toThrow("Report unavailable");
    await expect(h.call(reports.approve, { token: "regional", id })).resolves.toBe(true);
    await expect(h.call(reports.approve, { token: "regional", id })).resolves.toBe(false);
    const duplicate = await h.prepare({ token: "valid", region: "garden_route" });
    await expect(h.call(reports.approve, { token: "valid", id: duplicate })).rejects.toThrow("already been approved");
    expect(h.queued).toHaveLength(1);
    await h.call(updateLoadFields, { routeId: h.route, loadIndex: 0, token: "regional", patch: { rate: "15" } });
    await expect(h.call(reports.startDelivery, { id, attempt: 1 })).resolves.toMatchObject({ html: first.html, recipients: ["office@example.com"] });
    await h.call(reports.finishDelivery, { id, attempt: 1, providerId: "mock-send" });
    expect(h.db.all("assistantReportedLoads")).toMatchObject([{ routeId: h.route, sequence: 0 }]);
    await expect(h.call(reports.preview, { token: "regional", id })).resolves.toMatchObject({ status: "sent", providerId: "mock-send" });
    await expect(h.call(assistantTurn, { ...h.scope, revision: 0, requestId: "office-report-test-01", message: "Which loads have not been communicated on 2026-09-04?" }))
      .resolves.toContain("1 of 1 checked completed loads");
  });

  it("requires another preview when a saved recipient changes before approval", async () => {
    const h = await setup();
    const id = await h.prepare();
    await h.db.patch(h.recipient, { email: "changed@example.com" });
    await expect(h.call(reports.approve, { token: "regional", id })).rejects.toThrow("recipient changed");
    expect(h.queued).toHaveLength(0);
  });

  it("stops an approved queued delivery if assistant access is revoked", async () => {
    const h = await setup();
    const id = await h.prepare();
    await h.call(reports.approve, { token: "regional", id });
    await h.call(operators.configure, { token: "valid", userId: h.regionalId, enabled: false });
    await expect(h.call(reports.startDelivery, { id, attempt: 1 })).resolves.toBeNull();
    expect(h.db.all("assistantReports")).toMatchObject([{ status: "failed", error: expect.stringContaining("no longer has access") }]);
  });

  it("uses the same provider key on retry and sends the frozen preview", async () => {
    const h = await setup();
    const id = await h.prepare();
    const preview = await h.call(reports.preview, { token: "regional", id }) as { html: string };
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockRejectedValueOnce(new Error("connection lost"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "test-provider-id" }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("RESEND_API_KEY", "mock-key");
    try {
      await h.call(reports.approve, { token: "regional", id });
      await h.call(reports.deliver, { id, attempt: 1 });
      await expect(h.call(reports.preview, { token: "regional", id })).resolves.toMatchObject({ status: "failed" });
      await h.call(reports.approve, { token: "regional", id });
      await h.call(reports.deliver, { id, attempt: 2 });
      expect(fetch).toHaveBeenCalledTimes(2);
      for (const [, init] of fetch.mock.calls) {
        expect(init?.headers).toMatchObject({ "Idempotency-Key": `fleetcore-assistant-report/${id}` });
        expect(JSON.parse(String(init?.body))).toMatchObject({ html: preview.html, to: ["office@example.com"] });
      }
      await expect(h.call(reports.preview, { token: "regional", id })).resolves.toMatchObject({ status: "sent", providerId: "test-provider-id" });
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});

describe("Ceramics assistant adapter", () => {
  const scope = { token: "valid", region: "garden_route" } as const;
  const first = { _id: "shipment-a", region: scope.region, shipmentNumber: "SH00130288", version: 3,
    snapshot: { totalWeightKg: 31750, destinations: [{}] } };
  const command = parseCeramics("Allocate shipment ending in 288 to truck 110 and driver Johan")!;

  it("reuses allocation and the current billing default rather than treating PDF weight as a tonnage override", async () => {
    const runQuery = vi.fn(async (reference: FunctionReference<"query">) => {
      switch (getFunctionName(reference)) {
        case "ceramicTiles:list": return [first];
        case "ceramicTiles:fleetChoices": return { drivers: [{ id: "driver-a", name: "Johan Smit" }], trucks: [{ id: "truck-a", fleetNumber: "110" }] };
        case "ceramicBilling:preview": return { version: 3, assignmentUpdatedAt: 4, billingUpdatedAt: 5, fingerprint: "current",
          readOnly: false, calculation: { issues: [], mainTotal: 2500, chargeableTons: 34 } };
        default: throw new Error("Unexpected query");
      }
    });
    const runMutation = vi.fn(async (reference: FunctionReference<"mutation">) =>
      getFunctionName(reference) === "ceramicTiles:assign" ? { saved: true, routeId: "route-a" } : { saved: true, complete: true });
    vi.stubEnv("FLEETCORE_ASSISTANT_CERAMICS", "1");
    try {
      const ctx = { runQuery, runMutation } as unknown as MutationCtx;
      await expect(ceramicsAnswer(ctx, scope, "2026-09-04", command)).resolves.toMatchObject({ reply: expect.stringContaining("R 2500.00"), routeId: "route-a" });
      expect(runMutation.mock.calls.map(([reference]) => getFunctionName(reference))).toEqual(["ceramicTiles:assign", "ceramicBilling:confirm"]);
      expect(runMutation).toHaveBeenNthCalledWith(1, expect.anything(), expect.objectContaining({ routeDate: "2026-09-04", expectedVersion: 3 }));
      expect(runMutation).toHaveBeenNthCalledWith(2, expect.anything(), expect.objectContaining({ chargeableTons: 34, expectedFingerprint: "current" }));
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("blocks ambiguity before assignment and remains disabled on the older checkout", async () => {
    const runQuery = vi.fn(async () => [first, { ...first, _id: "shipment-b", shipmentNumber: "SH00135288" }]);
    const runMutation = vi.fn();
    const ctx = { runQuery, runMutation } as unknown as MutationCtx;
    vi.stubEnv("FLEETCORE_ASSISTANT_CERAMICS", "0");
    try {
      await expect(ceramicsAnswer(ctx, scope, "2026-09-04", command)).resolves.toMatchObject({ reply: expect.stringContaining("disabled") });
      expect(runQuery).not.toHaveBeenCalled();
      vi.stubEnv("FLEETCORE_ASSISTANT_CERAMICS", "1");
      await expect(ceramicsAnswer(ctx, scope, "2026-09-04", command)).resolves.toMatchObject({ reply: expect.stringContaining("Several shipments") });
      expect(runMutation).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("assistant capture pilot with published tariffs", () => {
  async function setup() {
    const h = await fixture();
    await h.call(sheets.create, { ...h.args, defaultPricingUnit: "bag" });
    await h.save([h.lane("a", 10)]);
    await h.call(sheets.savePlannerDefaults, { ...h.args, origin: "George", aliases: ["Shaveco"], fullLoadQuantity: 490, fullLoadUnit: "bag" });
    await h.call(sheets.publishPlannerTariffs, { ...h.args, revision: 1, effectiveDate: "2026-09-02" });
    await h.db.insert("trucks", { truckFleetNo: "110", status: "active" });
    await h.db.insert("drivers", { driverName: "Johan Smit", status: "active" });
    let sequence = 0;
    const message = (text: string, revision: number, requestId = `assistant-test-${++sequence}`) =>
      h.call(assistantTurn, { token: "regional", region: "eastern_cape", message: text, revision, requestId });
    return { ...h, message };
  }

  it("uses Johannesburg dates and rejects unrelated sentences as load instructions", () => {
    const now = Date.parse("2026-11-28T22:15:00Z");
    expect(captureDate(now, "yesterday")).toBe("2026-11-28");
    expect(parseCapture("We're capturing yesterday's loads", now)).toEqual({ kind: "date", date: "2026-11-28" });
    expect(parseCapture("Prepare the email to the office", now)).toEqual({ kind: "unknown" });
    expect(parseCapture("Truck 110, Shaveco, full load to Cape Town, driver Johan, don't save", now)).toEqual({ kind: "unknown" });
    expect(parseCapture("Actually, change that to 460 bags", now)).toMatchObject({ kind: "quantity", quantity: "460", unit: "bags" });
    expect(parseCapture("Next truck 115 Shaveco 350 bags to Gqeberha", now)).toMatchObject({
      kind: "load", details: { truck: "115", client: "Shaveco", quantity: "350", destination: "Gqeberha" },
    });
  });

  it("keeps incomplete instructions as drafts and resumes, prices, corrects and undoes an owned load", async () => {
    const h = await setup();
    await h.message("2026-09-04", 0);
    await expect(h.message("Truck 110, Shaveco, full load to Cape Town", 1)).resolves.toContain("Who drove");
    expect(h.db.all("dailyRoutes")).toHaveLength(0);
    await expect(h.call(getAssistant, { token: "regional" })).resolves.toMatchObject({
      date: "2026-09-04", region: "garden_route", drafts: [{ truck: "110" }],
    });
    await expect(h.message("Driver Johan", 2, "request-driver-0001")).resolves.toContain("R 4900.00");
    await expect(h.message("Driver Johan", 2, "request-driver-0001")).resolves.toContain("R 4900.00");
    expect(h.db.all("dailyRoutes")).toMatchObject([{ region: "garden_route", rate: 4900 }]);
    await expect(h.message("Change that to 460 bags", 2)).rejects.toThrow("another device");
    await expect(h.message("Change that to 460 bags", 3)).resolves.toContain("R 4600.00");
    await expect(h.message("Undo", 4)).resolves.toContain("R 4900.00");
    await expect(h.message("Undo", 5)).resolves.toContain("Undid the last captured load");
    expect(h.db.all("dailyRoutes")).toHaveLength(0);
  });

  it("flags a matching route and refuses to change a route that has since been locked", async () => {
    const h = await setup();
    await h.message("2026-09-04", 0);
    const command = "Truck 110, Shaveco, full load to Cape Town, driver Johan";
    await expect(h.message(command, 1)).resolves.toContain("Saved truck 110");
    await expect(h.message(command, 2)).resolves.toContain("A matching load already exists");
    await h.message("Discard draft 1", 3);
    await h.db.patch(h.db.all("dailyRoutes")[0]._id, { status: "locked" });
    await expect(h.message("Change that to 460 bags", 4)).resolves.toContain("locked");
    expect(h.db.all("dailyRoutes")).toMatchObject([{ status: "locked", rate: 4900 }]);
    await expect(h.call(getAssistant, { token: "expired" })).rejects.toThrow("Sign in again");
  });

  it("blocks corrections that duplicate another load and protects invoiced assistant captures", async () => {
    const h = await setup();
    await h.message("2026-09-04", 0);
    await h.message("Truck 110, Shaveco, 350 bags to Cape Town, driver Johan", 1);
    await h.message("Truck 110, Shaveco, 400 bags to Cape Town, driver Johan", 2);
    await expect(h.message("Change that to 350 bags", 3)).resolves.toContain("match another load");
    const routes = h.db.all("dailyRoutes");
    expect(routes.map(route => route.rate)).toEqual([3500, 4000]);
    await h.db.insert("invoices", { routeId: routes[1]._id });
    await expect(h.message("Change that to 410 bags", 4)).resolves.toContain("has an invoice");
    await expect(h.message("Undo", 5)).resolves.toContain("has an invoice");
    expect(h.db.all("dailyRoutes")).toHaveLength(2);
  });

  it("runs a two-day morning capture through an exception, a handoff and report preparation", async () => {
    const h = await setup();
    const began = performance.now();
    await h.message("2026-09-04", 0);
    await expect(h.message("Truck 110, Shaveco, full load to Durban, driver Johan", 1)).resolves.toContain("No published tariff");
    await h.message("2026-09-05", 2);
    await expect(h.message("Truck 110, Shaveco, 350 bags to Cape Town, driver Johan", 3)).resolves.toContain("R 3500.00");
    await expect(h.message("Actually, change that to 360 bags", 4)).resolves.toContain("R 3600.00");
    await h.save([h.lane("a", 10), h.lane("b", 12, 1)]);
    await h.call(sheets.publishPlannerTariffs, { ...h.args, effectiveDate: "2026-09-04", revision: 2 });
    await h.db.insert("sessions", { userId: h.regionalId, token: "pilot-phone", expiresAt: Date.now() + 60_000 });
    const phone = (message: string, revision: number, requestId: string) =>
      h.call(assistantTurn, { token: "pilot-phone", message, revision, requestId });
    await expect(phone("Resume draft 1", 5, "morning-pilot-0006")).resolves.toContain("2026-09-04");
    await expect(phone("Retry draft", 6, "morning-pilot-0007")).resolves.toContain("R 5880.00");
    await expect(phone("Retry draft", 6, "morning-pilot-0007")).resolves.toContain("R 5880.00");
    await expect(phone("What was the turnover from 2026-09-04 to 2026-09-05?", 7, "morning-pilot-0008")).resolves.toContain("R 9480.00");
    await expect(phone("Prepare the office report from 2026-09-04 to 2026-09-05", 8, "morning-pilot-0009")).resolves.toContain("review the preview");
    expect(h.db.all("dailyRoutes")).toMatchObject([{ routeDate: "2026-09-05", rate: 3600 }, { routeDate: "2026-09-04", rate: 5880 }]);
    expect(h.db.all("assistantReports")).toHaveLength(0);
    expect(h.queued).toHaveLength(0);
    expect(h.db.all("assistantUsage").filter(row => row.period && String(row.period).length === 7)).toMatchObject([{ turns: 9, captures: 2, reports: 0 }]);
    console.info(`Morning capture fixture: 9 accepted instructions, 2 saved loads, 1 replay, ${Math.round(performance.now() - began)} ms in memory.`);
  });
});

describe("published Planner tariffs", () => {
  async function setup() {
    const h = await fixture();
    await h.call(sheets.create, { ...h.args, defaultPricingUnit: "bag" });
    await h.save([h.lane("a", 10)]);
    await h.call(sheets.savePlannerDefaults, {
      ...h.args, origin: "George", aliases: [" Shaveco "], fullLoadQuantity: 490, fullLoadUnit: "bag",
    });
    const first = await h.call(sheets.publishPlannerTariffs, { ...h.args, effectiveDate: "2026-09-02", revision: 1 });
    const load = { client: "SHAVECO", fromLocations: [], toLocations: ["Cape Town"], quantity: "", quantityType: "bags" };
    return { ...h, first, load };
  }

  it("selects the applicable version by exact day, applies full-load defaults, and respects actual quantity", async () => {
    const h = await setup();
    await h.save([h.lane("a", 12)]);
    await h.call(sheets.publishPlannerTariffs, { ...h.args, effectiveDate: "2026-10-07", revision: 2 });
    const quote = (date: string, details = {}, token = "regional") =>
      h.call(sheets.plannerQuote, { ...h.load, token, date, ...details });
    await expect(quote("2026-09-01")).resolves.toMatchObject({ status: "missing_tariff" });
    await expect(quote("2026-10-06", { fullLoad: true })).resolves.toMatchObject({
      status: "priced", quantity: "490", amount: 4900, origins: ["George"], tariff: { versionId: h.first },
    });
    await expect(quote("2026-10-07", { quantity: "460" })).resolves.toMatchObject({ amount: 5520 });
    await expect(quote("2026-10-07", { quantity: "460", quantityType: "tons" })).resolves.toMatchObject({ status: "needs_quantity" });
    await expect(quote("2026-10-07", { quantity: "9".repeat(307) })).resolves.toMatchObject({ status: "needs_quantity" });
    await expect(quote("2026-10-07", { fromLocations: ["Mossel Bay"] })).resolves.toMatchObject({ status: "missing_tariff" });
    await expect(quote("2026-10-07", {}, "expired")).rejects.toThrow("Sign in again");
  });

  it("stores the tariff with the load and keeps it when Sheets overrides the rate", async () => {
    const h = await setup();
    const routeId = await h.call(createDailyRoute, {
      routeDate: "2026-09-05", driverName: "Johan", truckFleetNo: "110", kilometers: 0, token: "regional",
      loads: [{ ...h.load, fullLoad: true, rate: "", rateType: "per_unit", expectedTariffVersion: h.first }],
    });
    expect(h.db.all("dailyRoutes")[0]).toMatchObject({
      rate: 4900, loads: [{ quantity: "490", rate: "10", tariff: { versionId: h.first } }],
    });
    await h.call(updateLoadFields, { routeId, loadIndex: 0, token: "regional", patch: { quantity: "460", rate: "11" } });
    expect(h.db.all("dailyRoutes")[0]).toMatchObject({
      rate: 5060, loads: [{ rate: "11", tariff: { versionId: h.first, rate: 10 } }],
    });
    expect(h.db.all("loadPricingEvents")).toMatchObject([
      { rate: "10", overridden: false },
      { rate: "11", overridden: true },
    ]);
  });

  it("rejects a stale quoted tariff before inserting a route", async () => {
    const h = await setup();
    await h.save([h.lane("a", 12)]);
    await h.call(sheets.publishPlannerTariffs, { ...h.args, effectiveDate: "2026-09-02", revision: 2 });
    await expect(h.call(createDailyRoute, {
      routeDate: "2026-09-05", driverName: "Johan", truckFleetNo: "110", kilometers: 0, token: "regional",
      loads: [{ ...h.load, fullLoad: true, rate: "", rateType: "per_unit", expectedTariffVersion: h.first }],
    })).rejects.toThrow("tariff or lane changed");
    expect(h.db.all("dailyRoutes")).toHaveLength(0);
    expect(h.db.all("tariffVersions")).toHaveLength(2);
  });
});


describe("current checkout integration safeguards", () => {
  it("uses assigned regions across devices while rejecting unassigned scope", async () => {
    const h = await fixture();
    await h.db.patch(h.regionalId, { regions: ["kaap", "durban"], region: "kaap" });
    await h.call(assistantTurn, { token: "regional", region: "durban", message: "2026-11-27", revision: 0, requestId: "multi-region-test-001" });
    await expect(h.call(getAssistant, { token: "regional", region: "durban" })).resolves.toMatchObject({ region: "durban", revision: 1 });
    await expect(h.call(getAssistant, { token: "regional", region: "transvaal" })).resolves.toMatchObject({ region: "kaap", revision: 0 });
  });

  it("retains tariff history and uses existing fuel and customer notice calculations", async () => {
    const h = await fixture();
    await h.call(sheets.create, { ...h.args, defaultPricingUnit: "bag" });
    await h.save([h.lane("a", 10)], { agreementType: "fuel_linked", fuelCompositionPercent: 45 });
    await h.db.insert("fuelPrices", { effectiveDate: "2026-09-02", pricePerLitre: 20 });
    await h.db.insert("fuelPrices", { effectiveDate: "2026-10-07", pricePerLitre: 22 });
    const version = await h.call(sheets.publishPlannerTariffs, { ...h.args, effectiveDate: "2026-09-02", revision: 1 });
    const load = { client: "George Agri", fromLocations: ["George"], toLocations: ["Cape Town"], quantity: "100", quantityType: "bags" };
    const quote = (date: string) => h.call(sheets.plannerQuote, { token: "regional", ...load, date });
    await expect(quote("2026-10-06")).resolves.toMatchObject({ amount: 1000 });
    await expect(quote("2026-10-07")).resolves.toMatchObject({ amount: 1045, tariff: { versionId: version, rate: 10.45 } });
    expect(h.db.all("rateSheetHistory")).toHaveLength(2);
    await expect(h.call(createDailyRoute, { token: "regional", routeDate: "2026-10-07", truckFleetNo: "110", kilometers: 0,
      loads: [{ ...load, rate: "", rateType: "per_unit", expectedTariffVersion: version, expectedTariffRate: 10 }] })).rejects.toThrow("tariff or lane changed");
    expect(h.db.all("dailyRoutes")).toHaveLength(0);
    const sheet = h.db.all("rateSheets")[0];
    const laneId = (sheet.lanes as { id: string }[])[0].id;
    await h.save([{ ...h.lane(laneId, 10), destination: "Cape Town" }], { agreementType: "customer_notified" });
    await h.call(sheets.publishPlannerTariffs, { ...h.args, effectiveDate: "2026-09-02", revision: 2 });
    await h.call(sheets.saveCustomerAdjustment, { ...h.args, expectedRevision: 2, effectiveDate: "2026-10-07", percentage: 10,
      rates: [{ laneId, rate: 12 }], reference: "Synthetic notice" });
    await expect(quote("2026-10-07")).resolves.toMatchObject({ amount: 1200 });
    expect(h.db.all("tariffVersions")).toHaveLength(2);
  });

  it("keeps preview preparation available while email delivery is disabled", async () => {
    const h = await fixture();
    vi.stubEnv("FLEETCORE_ASSISTANT_EMAIL", "0");
    const recipient = await h.db.insert("recipients", { name: "Test office", email: "office@example.invalid" });
    await h.db.insert("dailyRoutes", { routeDate: "2026-11-27", truckFleetNoStr: "110", region: "garden_route", status: "completed", kilometers: 0,
      loads: [{ client: "Test", fromLocations: ["George"], toLocations: ["Cape Town"], rate: "10", quantity: "100", quantityType: "bags", rateType: "per_unit" }] });
    const id = await h.call(reports.prepare, { token: "regional", startDate: "2026-11-27", endDate: "2026-11-27", recipientIds: [recipient] });
    await expect(h.call(reports.preview, { token: "regional", id })).resolves.toMatchObject({ deliveryEnabled: false, status: "draft" });
    await expect(h.call(reports.approve, { token: "regional", id })).rejects.toThrow("delivery is disabled");
    expect(h.queued).toHaveLength(0);
  });

  it("uses the real current Ceramic lookup, allocation and town-based billing without adding local legs to Planner", async () => {
    const h = await fixture();
    vi.stubEnv("FLEETCORE_ASSISTANT_CERAMICS", "1");
    await h.db.patch(h.customerId, { name: "Ceramic Tile Marketing", normalizedName: "ceramic tile marketing" });
    const driverId = await h.db.insert("drivers", { driverName: "Synthetic Driver", status: "active" });
    const truckId = await h.db.insert("trucks", { truckFleetNo: "PILOT110", status: "active" });
    await h.call(sheets.create, { ...h.args, defaultPricingUnit: "ton" });
    await h.save(["GEORGE", "KNYSNA"].map((destination, i) => ({ id: "", loadingPoint: "BABALEGI + KRUGERSDORP + VEREENIGING", destination, rate: 600, sortOrder: i })));
    const snapshot = { shipmentNumber: "SH00999110", version: 1, totalWeightKg: 34000, totalPallets: 24,
      transporter: null, plannedLoadingDate: "2026-11-27", plannedDeliveryDate: "2026-11-28", warnings: [],
      destinations: ["ITALTILE GEORGE", "KNYSNA STORE 1", "KNYSNA STORE 2"].map((name, i) => ({ name, addressLines: [],
        orders: [{ deliveryNumber: String(9900 + i), orderNumber: "TEST", weightKg: [5200, 12800, 16000][i], palletsEstimate: [4, 8, 12][i], collectFrom: ["Betta Krugersdorp", "Vitro Vereeniging", "Samca Babalegi"][i] }] })) };
    const shipmentId = await h.db.insert("ceramicShipments", { shipmentNumber: snapshot.shipmentNumber, version: 1, snapshot,
      region: "transvaal", fileHash: "a".repeat(64), createdAt: 1, updatedAt: 1, updatedBy: "test" });
    const scope = { token: "regional", region: "garden_route" } as const;
    await expect(ceramicsAnswer(h.ctx, scope, "2026-11-27", parseCeramics("Show shipment 999110")!)).resolves.toMatchObject({ reply: expect.stringContaining("34.000 planned tons") });
    await expect(ceramicsAnswer(h.ctx, scope, "2026-11-27", parseCeramics("Allocate shipment 999110 to truck PILOT110 and driver Synthetic Driver")!)).resolves.toMatchObject({ reply: expect.stringContaining("billing saved") });
    const routes = h.db.all("dailyRoutes");
    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({ region: "transvaal", ceramicShipmentId: shipmentId });
    expect(routes[0].loads).toHaveLength(1);
    const assignment = h.db.all("ceramicAssignments")[0];
    expect(assignment).toMatchObject({ driverId, truckId, billing: { automation: { pickupTownCount: 3, extraPickups: 1, status: "confirmed", chargeableTons: 34 } } });
    const report = await h.call(ceramicTiles.report, { token: "valid", region: "transvaal", month: "2026-12", paginationOpts: { numItems: 50, cursor: null } }) as { page: { billing: { locals: { from: string; to: string }[] } }[] };
    expect(report.page).toHaveLength(1);
    expect(report.page[0].billing.locals).toEqual(expect.arrayContaining([expect.objectContaining({ from: "GEORGE", to: "GEORGE" })]));
    await expect(ceramicsAnswer(h.ctx, scope, "2026-11-27", parseCeramics("Allocate shipment 999110 to truck PILOT110 and driver Synthetic Driver")!)).resolves.toMatchObject({ reply: expect.stringContaining("already has") });
    expect(h.db.all("dailyRoutes")).toHaveLength(1);
  });
});

describe("live voice load review and provider gates", () => {
  async function setup() {
    const h = await fixture();
    await h.call(sheets.create, { ...h.args, defaultPricingUnit: "bag" });
    await h.save([h.lane("a", 10)]);
    await h.call(sheets.savePlannerDefaults, { ...h.args, origin: "George", aliases: ["Shaveco"], fullLoadQuantity: 490, fullLoadUnit: "bag" });
    await h.call(sheets.publishPlannerTariffs, { ...h.args, revision: 1, effectiveDate: "2026-09-02" });
    await h.db.insert("trucks", { truckFleetNo: "110", status: "active" });
    await h.db.insert("drivers", { driverName: "Johan Smit", status: "active" });
    const draft = { date: "2026-11-28", truck: "110", client: "Shaveco", driver: "Johan", destination: "Cape Town", fullLoad: true };
    type Prepared = { reply: string; revision: number; review?: { draftKey: string; fingerprint: string; preview: { amount: number; quantity: string } } };
    let sequence = 0;
    const stage = (revision = 0, changes = {}) => h.call(prepareVoice, { token: "regional", region: "eastern_cape", revision,
      requestId: `voice-stage-test-${++sequence}`, draft: { ...draft, ...changes } }) as Promise<Prepared>;
    const save = (prepared: Prepared, changes = {}) => h.call(confirmVoice, { token: "regional", region: "garden_route", revision: prepared.revision,
      draftKey: prepared.review!.draftKey, fingerprint: prepared.review!.fingerprint, requestId: "voice-save-test-00001", ...changes });
    return { ...h, draft, stage, approve: save };
  }

  it("stages the screenshot's full sentence as structured data, resolves names/rates and writes nothing to Planner before review", async () => {
    const h = await setup(), prepared = await h.stage();
    expect(prepared.review?.preview).toMatchObject({ date: "2026-11-28", truck: "110", client: "George Agri", driver: "Johan Smit", quantity: "490", amount: 4900 });
    expect(h.db.all("dailyRoutes")).toHaveLength(0);
    expect(h.db.all("loadPricingEvents")).toHaveLength(0);
    await h.db.insert("sessions", { userId: h.regionalId, token: "voice-phone", expiresAt: Date.now() + 60000 });
    await expect(h.call(getAssistant, { token: "voice-phone" })).resolves.toMatchObject({ voiceReview: prepared.review, drafts: [{ client: "Shaveco" }] });
    await expect(h.approve(prepared)).resolves.toContain("Saved truck 110");
    await expect(h.approve(prepared)).resolves.toContain("Saved truck 110");
    expect(h.db.all("dailyRoutes")).toHaveLength(1);
    expect(h.db.all("dailyRoutes")[0]).toMatchObject({ region: "garden_route", rate: 4900 });
  });

  it("keeps missing details as an unsaved draft and lets a spoken correction replace a full-load default", async () => {
    const h = await setup();
    const missing = await h.stage(0, { driver: "" });
    expect(missing.review).toBeUndefined(); expect(missing.reply).toContain("Who drove");
    const complete = await h.stage(1);
    const corrected = await h.stage(2, { quantity: "460", quantityType: "bags" });
    expect(corrected.review?.preview).toMatchObject({ quantity: "460", amount: 4600 });
    expect(h.db.all("dailyRoutes")).toHaveLength(0);
    await expect(h.approve(complete)).rejects.toThrow("draft changed");
    await expect(h.approve(corrected)).resolves.toContain("R 4600.00");
  });

  it("rejects stale price approval and revoked accounts", async () => {
    const h = await setup(), prepared = await h.stage();
    await h.save([h.lane("a", 12)]);
    await h.call(sheets.publishPlannerTariffs, { ...h.args, revision: 2, effectiveDate: "2026-09-02" });
    await expect(h.call(confirmVoice, { token: "regional", revision: prepared.revision, draftKey: prepared.review!.draftKey,
      fingerprint: prepared.review!.fingerprint, requestId: "voice-stale-price-001" })).rejects.toThrow("check changed");
    expect(h.db.all("dailyRoutes")).toHaveLength(0);
    await h.call(operators.configure, { token: "valid", userId: h.regionalId, enabled: false });
    await expect(h.stage(1)).rejects.toThrow("Enable assistant access");
  });

  it("fails closed without paid activation and never calls the provider", async () => {
    const h = await setup();
    vi.stubEnv("FLEETCORE_VOICE_AI", "0");
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    try {
      await expect(h.call(assistantVoice.status, { token: "regional" })).resolves.toMatchObject({ enabled: false });
      await expect(h.call(assistantVoice.start, { token: "regional", region: "garden_route" })).rejects.toThrow("has not been activated");
      expect(fetch).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it("mints only a short-lived credential with preparation tools and rate-limits reconnects", async () => {
    const h = await setup();
    vi.stubEnv("FLEETCORE_VOICE_AI", "1"); vi.stubEnv("OPENAI_API_KEY", "private-test-key"); vi.stubEnv("FLEETCORE_REALTIME_MODEL", "configured-test-model");
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ value: "ephemeral-test-secret", expires_at: Math.floor(Date.now()/1000) + 60 }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    try {
      const reply = await h.call(assistantVoice.start, { token: "regional", region: "garden_route" });
      expect(reply).toMatchObject({ clientSecret: "ephemeral-test-secret" });
      expect(JSON.stringify(reply)).not.toContain("private-test-key");
      const body = JSON.parse(fetch.mock.calls[0][1].body);
      expect(body).toMatchObject({ expires_after: { seconds: 60 }, session: { type: "realtime", model: "configured-test-model", output_modalities: ["audio"] } });
      expect(body.session.tools.map((tool: { name: string }) => tool.name)).toEqual(["prepare_load", "prepare_office_report", "find_customers", "find_fleet", "get_planner_loads", "quote_load", "get_ceramic_shipment"]);
      await expect(h.call(assistantVoice.start, { token: "regional", region: "garden_route" })).rejects.toThrow("before reconnecting");
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });
});


describe("production Google Gemini voice gates", () => {
  function ready() {
    vi.stubEnv("FLEETCORE_VOICE_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "private-gemini-test-key");
    vi.stubEnv("FLEETCORE_GEMINI_MODEL", "gemini-3.8-live");
    vi.stubEnv("FLEETCORE_GEMINI_PROJECT_APPROVED", "1");
    vi.stubEnv("FLEETCORE_VOICE_AI", "1");
  }
  afterEach(() => vi.unstubAllGlobals());
  it.each([
    ["FLEETCORE_VOICE_PROVIDER", "openai"], ["GEMINI_API_KEY", ""],
    ["FLEETCORE_GEMINI_MODEL", "unsupported"], ["FLEETCORE_GEMINI_PROJECT_APPROVED", "0"],
    ["FLEETCORE_VOICE_AI", "0"],
  ])("blocks %s before catalogue access, usage or provider calls", async (name, value) => {
    const h = await fixture(); ready(); vi.stubEnv(name, value);
    const provider = vi.fn(); vi.stubGlobal("fetch", provider);
    const query = vi.spyOn(h.db, "query");
    await expect(h.call(assistantGemini.status, { token: "regional" })).resolves.toMatchObject({ enabled: false });
    await expect(h.call(assistantGemini.start, { token: "regional" })).rejects.toThrow();
    expect(query.mock.calls.map(([table]) => table)).not.toContain("customers");
    expect(h.db.all("assistantUsage")).toHaveLength(0);
    expect(provider).not.toHaveBeenCalled();
  });
  it("issues a constrained single-use token for a real enabled operator and enforces their region", async () => {
    const h = await fixture(); ready();
    const provider = vi.fn().mockResolvedValue(new Response(JSON.stringify({ name: "auth_tokens/ephemeral-test" })));
    vi.stubGlobal("fetch", provider);
    const before = Date.now();
    const reply = await h.call(assistantGemini.start, { token: "regional", region: "eastern_cape" });
    expect(reply).toMatchObject({ clientSecret: "auth_tokens/ephemeral-test", model: "gemini-3.8-live" });
    expect(JSON.stringify(reply)).not.toContain("private-gemini-test-key");
    expect(provider).toHaveBeenCalledWith("https://generativelanguage.googleapis.com/v1beta/auth_tokens", expect.objectContaining({
      headers: { "x-goog-api-key": "private-gemini-test-key", "Content-Type": "application/json" },
    }));
    const body = JSON.parse(provider.mock.calls[0][1].body);
    expect(body.uses).toBe(1);
    expect(Date.parse(body.newSessionExpireTime) - before).toBeGreaterThanOrEqual(60_000);
    expect(Date.parse(body.expireTime) - before).toBeLessThanOrEqual(360_000);
    expect(body.bidiGenerateContentSetup.model).toBe("models/gemini-3.8-live");
    expect(body.bidiGenerateContentSetup.systemInstruction.parts[0].text).toContain('"region":"garden_route"');
    expect(body.bidiGenerateContentSetup.systemInstruction.parts[0].text).not.toContain("George Agri");
    expect(body.bidiGenerateContentSetup.systemInstruction.parts[0].text).toContain("find_customers");
    expect(body.bidiGenerateContentSetup.tools[0].functionDeclarations.map((tool: { name: string }) => tool.name)).toEqual(["prepare_load", "prepare_office_report", "find_customers", "find_fleet", "get_planner_loads", "quote_load", "get_ceramic_shipment"]);
    await expect(h.call(assistantGemini.start, { token: "regional" })).rejects.toThrow("before reconnecting");
    expect(provider).toHaveBeenCalledTimes(1);
    await expect(h.call(assistantVoice.start, { token: "regional" })).rejects.toThrow("has not been activated");
    expect(provider).toHaveBeenCalledTimes(1);
  });
  it("denies expired/revoked operators and exhausted monthly allowance before provider access", async () => {
    const h = await fixture(); ready();
    const provider = vi.fn(); vi.stubGlobal("fetch", provider);
    await expect(h.call(assistantGemini.start, { token: "expired" })).rejects.toThrow();
    await h.call(operators.configure, { token: "valid", userId: h.regionalId, enabled: false });
    await expect(h.call(assistantGemini.start, { token: "regional" })).rejects.toThrow("disabled for this account");
    await h.call(operators.configure, { token: "valid", userId: h.regionalId, enabled: true, monthlyTurnLimit: 1 });
    await h.call(assistantGemini.reserveConnection, { token: "regional" });
    const policy = h.db.all("assistantOperators").find(row => row.userId === h.regionalId)!;
    await h.db.patch(policy._id, { lastVoiceStartedAt: Date.now() - 21_000 });
    await expect(h.call(assistantGemini.start, { token: "regional" })).rejects.toThrow("limit");
    expect(provider).not.toHaveBeenCalled();
  });
  it("sanitizes provider errors and rejects malformed tokens", async () => {
    ready();
    const provider = vi.fn().mockResolvedValueOnce(new Response("private-provider-details", { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: "not-a-token" })));
    vi.stubGlobal("fetch", provider);
    const first = await fixture();
    await expect(first.call(assistantGemini.start, { token: "regional" })).rejects.toThrow("quota");
    const second = await fixture();
    await expect(second.call(assistantGemini.start, { token: "regional" })).rejects.toThrow("invalid connection token");
  });
});
