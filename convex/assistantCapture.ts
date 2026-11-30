import { v, type Infer } from "convex/values";
import { api } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { assistantConversation, captureRegion, voiceLoadInput, voiceReview, type captureReview } from "./assistantFields";
import { validDay } from "./rateSheetFields";
import { captureDate, officeCommand, parseCapture } from "./captureCommands";
import { operationalAnswer } from "./assistantReports";
import { ceramicsAnswer, parseCeramics } from "./assistantCeramics";
import { normalizePricingName, pricingOperator, quoteTariff } from "./tariffPricing";
import { assistantPolicy, checkTurnAllowance, recordAssistantUsage } from "./assistantOperators";
import { resolveEffectiveRegion } from "./userSessions";

type Session = Doc<"assistantSessions">;
type Draft = Session["drafts"][number];
type Turn = Pick<Doc<"assistantTurns">, "reply" | "routeId" | "operation" | "previousQuantity" | "fingerprint" | "reportRange">;
type Operator = Pick<Doc<"users">, "_id">;
const sessionArgs = { token: v.string(), region: v.optional(captureRegion) };
const normalize = normalizePricingName;

async function scope(ctx: QueryCtx, token: string, requested?: Session["region"]) {
  const user = await pricingOperator(ctx, token);
  if (!user) throw new Error("Sign in again to use Capture Assistant.");
  const policy = await assistantPolicy(ctx, user._id);
  if (!policy?.enabled) return null;
  const region = await resolveEffectiveRegion(ctx, token, requested);
  if (!region) return null;
  const session = await ctx.db.query("assistantSessions")
    .withIndex("by_user_region", q => q.eq("userId", user._id).eq("region", region)).unique();
  return { user, policy, region, session };
}

export const get = query({
  args: sessionArgs,
  returns: v.union(assistantConversation, v.null()),
  handler: async (ctx, args) => {
    const scoped = await scope(ctx, args.token, args.region);
    if (!scoped) return null;
    const session = scoped.session;
    const turns = session ? await ctx.db.query("assistantTurns")
      .withIndex("by_session", q => q.eq("sessionId", session._id)).order("desc").take(24) : [];
    return {
      date: session?.date ?? captureDate(Date.now(), "yesterday")!,
      region: scoped.region, revision: session?.revision ?? 0,
      drafts: session?.drafts ?? [],
      activeDraft: session?.activeDraft,
      voiceReview: session?.voiceReview,
      turns: turns.reverse().map(({ _id, message, reply, routeId, operation, reportRange }) => ({ _id, message, reply, routeId, operation, reportRange })),
    };
  },
});

function routeFingerprint(route: Doc<"dailyRoutes">) {
  return JSON.stringify(route);
}

async function latestChange(ctx: QueryCtx, sessionId: Id<"assistantSessions">) {
  const turns = await Promise.all((["capture", "quantity"] as const).map(operation =>
    ctx.db.query("assistantTurns").withIndex("by_session_operation_undone", q =>
      q.eq("sessionId", sessionId).eq("operation", operation).eq("undone", undefined)).order("desc").first()));
  return turns.filter((turn): turn is Doc<"assistantTurns"> => turn !== null)
    .sort((a, b) => b._creationTime - a._creationTime)[0] ?? null;
}

async function saveDraft(ctx: MutationCtx, session: Session, draft: Draft, token: string, operator: Operator, previewOnly = false): Promise<Turn & { review?: Infer<typeof captureReview> }> {
  const pending = (issue: string) => {
    draft.issue = issue;
    return { reply: `Draft saved for ${draft.date}. ${issue}` };
  };
  if (!draft.truck || !draft.client || !draft.destination) return pending("I still need the truck, customer and destination where missing.");
  const truckNumber = draft.truck;
  const truckMatches = await ctx.db.query("trucks").withIndex("by_truckFleetNo", q => q.eq("truckFleetNo", truckNumber)).take(2);
  const fleet = truckMatches.length ? truckMatches : await ctx.db.query("trucks").take(5001);
  if (fleet.length > 5000) return pending("The fleet exceeds the lookup limit. Use the Planner to review this truck.");
  const trucks = fleet
    .filter(row => row.status !== "inactive" && !row.subcontractorId && normalize(row.truckFleetNo ?? row.fleetNumber ?? "") === normalize(truckNumber));
  if (trucks.length !== 1) return pending(`Truck ${truckNumber} did not resolve to one active fleet truck.`);
  const truck = trucks[0].truckFleetNo ?? trucks[0].fleetNumber ?? truckNumber;
  const routes = await ctx.db.query("dailyRoutes").withIndex("by_routeDate", q => q.eq("routeDate", draft.date)).take(5001);
  if (routes.length > 5000) return pending("This day exceeds the duplicate-check limit. Review it in the Planner.");
  const sameDay = routes.filter(route => !route.isDeleted && route.region === session.region
    && normalize(route.truckFleetNoStr ?? String(route.truckFleetNo ?? "")) === normalize(truck));
  const knownDrivers = [...new Set(sameDay.map(route => route.driverName?.trim()).filter(Boolean))];
  if (!draft.driver && knownDrivers.length === 1) draft.driver = knownDrivers[0];
  if (!draft.driver) return pending('Who drove this load? Say “driver” followed by the name.');
  const driverName = normalize(draft.driver);
  const driverRows = await ctx.db.query("drivers").take(5001);
  if (driverRows.length > 5000) return pending("The driver list exceeds the lookup limit. Use the Planner.");
  const drivers = driverRows.filter(row => row.status !== "inactive" && !row.subcontractorId)
    .map(row => ({ name: (row.driverName ?? row.name ?? "").trim() }))
    .filter(row => row.name);
  const exactDrivers = drivers.filter(row => normalize(row.name) === driverName);
  const possibleDrivers = exactDrivers.length ? exactDrivers : drivers.filter(row => normalize(row.name).startsWith(`${driverName} `));
  if (possibleDrivers.length !== 1) return pending("The driver did not resolve uniquely. Give the full name.");

  const pricing = {
    client: draft.client, fromLocations: draft.origin ? [draft.origin] : [], toLocations: [draft.destination],
    quantity: draft.fullLoad ? "" : draft.quantity ?? "", quantityType: draft.quantityType ?? "", fullLoad: draft.fullLoad,
  };
  const quote = await quoteTariff(ctx, draft.date, pricing);
  if (quote.status !== "priced") {
    const issue = quote.status === "needs_quantity" ? `Give the actual quantity in ${quote.quantityType}.`
      : quote.status === "missing_customer" || quote.status === "ambiguous_customer" ? "Give the exact customer name from FleetCore."
        : quote.status === "incomplete" ? "Give the pickup point and destination." : "No published tariff matches this lane and load date.";
    return pending(issue);
  }
  const duplicate = sameDay.some(route => route.loads.some(load =>
    normalize(load.client) === normalize(quote.client) &&
    load.fromLocations.map(normalize).join("|") === quote.origins.map(normalize).join("|") &&
    load.toLocations.map(normalize).join("|") === pricing.toLocations.map(normalize).join("|") &&
    (quote.rateType === "flat" || (load.quantityType === quote.quantityType
      && Number(load.quantity.replace(",", ".")) === Number(quote.quantity)))));
  if (duplicate) return pending("A matching load already exists for this truck, lane, date and quantity. Check the Planner before capturing it again.");
  if (previewOnly) return {
    reply: "The load is ready for review. It has not been saved. Check the review card and select Save this load.",
    review: { date: draft.date, truck, driver: possibleDrivers[0].name, client: quote.client,
      origin: quote.origins[0], destination: draft.destination, quantity: quote.quantity, quantityType: quote.quantityType,
      amount: quote.amount, rate: quote.tariff.rate, rateType: quote.rateType,
      tariffVersionId: quote.tariff.versionId, tariffLaneId: quote.tariff.laneId },
  };
  const routeId = await ctx.runMutation(api.dailyRoutes.createDailyRoute, {
    token, region: session.region, routeDate: draft.date, truckFleetNo: truck,
    driverName: possibleDrivers[0].name, kilometers: 0, offlineKey: `assistant-${operator._id}-${draft.key}`,
    loads: [{
      ...pricing, rate: "", rateType: quote.rateType,
      expectedTariffVersion: quote.tariff.versionId, expectedTariffLane: quote.tariff.laneId, expectedTariffRate: quote.tariff.rate,
    }],
  });
  const saved = await ctx.db.get(routeId);
  if (!saved) throw new Error("The route save could not be verified.");
  session.drafts = session.drafts.filter(value => value.key !== draft.key);
  session.activeDraft = undefined;
  session.lastRoute = routeId;
  session.lastFingerprint = routeFingerprint(saved);
  return {
    reply: `Saved truck ${truck}, ${quote.client}, ${quote.origins.join(", ")} to ${draft.destination}, for ${draft.date}. ${quote.quantity ? `${quote.quantity} ${quote.quantityType}. ` : ""}Amount R ${quote.amount.toFixed(2)}.`,
    operation: "capture", routeId, fingerprint: session.lastFingerprint,
  };
}

async function changeSavedRoute(ctx: MutationCtx, session: Session, token: string, command: { kind: "undo" } | { kind: "quantity"; quantity: string; unit?: string }): Promise<Turn> {
  const latest = command.kind === "undo" ? await latestChange(ctx, session._id) : null;
  const routeId = command.kind === "undo" ? latest?.routeId : session.lastRoute;
  if (!routeId) return { reply: "There is no saved assistant load to change." };
  const route = await ctx.db.get(routeId);
  const expected = command.kind === "undo" ? latest?.fingerprint : session.lastFingerprint;
  if (!route || route.isDeleted || route.region !== session.region || route.status === "locked" || routeFingerprint(route) !== expected || route.loads.length !== 1) {
    return { reply: "That route was changed, removed or locked. Open the Planner to review it." };
  }
  const invoice = await ctx.db.query("invoices").withIndex("by_routeId", q => q.eq("routeId", routeId)).first();
  if (invoice) return { reply: "This route has an invoice. Review it in the Planner before changing it." };
  if (command.kind === "undo" && latest?.operation === "capture") {
    const linked = await ctx.db.query("planningLoads").withIndex("by_allocatedRouteId", q => q.eq("allocatedRouteId", routeId)).first();
    if (linked) return { reply: "This route is linked to the Planner Board. Review it there before removing it." };
    await ctx.runMutation(api.dailyRoutes.deleteDailyRoute, { id: routeId, token });
    await ctx.db.patch(latest._id, { undone: true });
    const prior = await latestChange(ctx, session._id);
    session.lastRoute = prior?.routeId;
    session.lastFingerprint = prior?.fingerprint;
    return { reply: "Undid the last captured load.", operation: "undo", routeId };
  }
  const load = route.loads[0];
  if (command.kind === "quantity" && command.unit && command.unit !== load.quantityType) {
    return { reply: `That load is priced in ${load.quantityType}. Give the quantity in that unit.` };
  }
  const quantity = command.kind === "undo" ? latest?.previousQuantity : command.quantity;
  if (quantity === undefined || (command.kind === "quantity" && (!Number.isFinite(Number(quantity)) || Number(quantity) <= 0
    || !Number.isFinite(Number(quantity) * Number(load.rate))))) {
    return { reply: "Give a positive quantity to make that correction." };
  }
  if (quantity === load.quantity && command.kind === "quantity") return { reply: "That quantity is already saved." };
  const sameDay = await ctx.db.query("dailyRoutes").withIndex("by_routeDate_truckFleetNoStr", q =>
    q.eq("routeDate", route.routeDate).eq("truckFleetNoStr", route.truckFleetNoStr)).take(501);
  if (sameDay.length > 500) return { reply: "This truck's day exceeds the duplicate-check limit. Review it in the Planner." };
  const duplicate = sameDay.some(other => other._id !== routeId && !other.isDeleted && other.region === session.region
    && other.loads.some(item => normalize(item.client) === normalize(load.client)
      && item.fromLocations.map(normalize).join("|") === load.fromLocations.map(normalize).join("|")
      && item.toLocations.map(normalize).join("|") === load.toLocations.map(normalize).join("|")
      && item.quantityType === load.quantityType && Number(item.quantity.replace(",", ".")) === Number(quantity)));
  if (duplicate) return { reply: "That correction would match another load for this truck, lane, date and quantity. Review the Planner first." };
  await ctx.runMutation(api.dailyRoutes.updateLoadFields, { routeId, loadIndex: 0, token, patch: { quantity } });
  const saved = await ctx.db.get(routeId);
  if (!saved) throw new Error("The quantity update could not be verified.");
  session.lastRoute = routeId;
  session.lastFingerprint = routeFingerprint(saved);
  if (command.kind === "undo" && latest) await ctx.db.patch(latest._id, { undone: true });
  return {
    reply: `${command.kind === "undo" ? "Restored" : "Updated to"} ${quantity || "blank"} ${load.quantityType}. Amount R ${saved.rate.toFixed(2)}.`,
    operation: command.kind === "undo" ? "undo" : "quantity", routeId,
    previousQuantity: load.quantity, fingerprint: session.lastFingerprint,
  };
}

export const turn = mutation({
  args: { ...sessionArgs, requestId: v.string(), message: v.string(), revision: v.number() },
  returns: v.string(),
  handler: async (ctx, args): Promise<string> => {
    const scoped = await scope(ctx, args.token, args.region);
    if (!scoped) throw new Error("Enable assistant access for this account and select a capture region.");
    const message = args.message.trim();
    if (!message || message.length > 500 || !/^[a-zA-Z0-9-]{16,80}$/.test(args.requestId)) throw new Error("Enter a short capture instruction.");
    const existing = scoped.session;
    const previous = existing && await ctx.db.query("assistantTurns").withIndex("by_request", q =>
      q.eq("sessionId", existing._id).eq("requestId", args.requestId)).unique();
    if (previous) return previous.reply;
    if (args.revision !== (existing?.revision ?? 0)) throw new Error("This conversation changed on another device. Review the latest turn and try again.");
    const now = Date.now();
    await checkTurnAllowance(ctx, scoped.user._id, scoped.policy.monthlyTurnLimit, now);
    const sessionId = existing?._id ?? await ctx.db.insert("assistantSessions", {
      userId: scoped.user._id, region: scoped.region, date: captureDate(Date.now(), "yesterday")!, revision: 0, drafts: [],
    });
    const session = await ctx.db.get(sessionId);
    if (!session) throw new Error("Capture session unavailable.");
    const office = officeCommand(message, now, session.date);
    const ceramics = parseCeramics(message);
    const command = parseCapture(message, now);
    const active = session.drafts.find(draft => draft.key === session.activeDraft);
    let result: Turn;
    if (ceramics) {
      result = await ceramicsAnswer(ctx, { token: args.token, region: session.region }, session.date, ceramics);
    } else if (office?.kind === "office") {
      if (office.topic === "report") {
        result = { reply: "Choose saved recipients and review the preview before sending.", reportRange: office.range };
      } else if (office.topic === "mine") {
        const from = Date.parse(`${office.range.startDate}T00:00:00+02:00`);
        const until = Date.parse(`${office.range.endDate}T00:00:00+02:00`) + 86_400_000;
        const captures = await ctx.db.query("assistantTurns").withIndex("by_session_operation_undone", q =>
          q.eq("sessionId", session._id).eq("operation", "capture").eq("undone", undefined)
            .gte("_creationTime", from).lt("_creationTime", until)).take(2001);
        result = { reply: `You captured ${captures.length > 2000 ? "at least 2000" : captures.length} loads through this assistant from ${office.range.startDate} through ${office.range.endDate}, by capture time.` };
      } else {
        result = { reply: await operationalAnswer(ctx, args.token, session.region, office.range, office.topic) };
      }
    } else if (office?.kind === "send") {
      result = { reply: "Open the prepared office report and select Approve and send to confirm." };
    } else if (office?.kind === "shipments") {
      result = { reply: 'Try “show shipment 130288”, “which shipments are unassigned”, or “allocate shipment 130288 to truck 110 and driver Johan”.' };
    } else if (office?.kind === "invalid") {
      result = { reply: "Choose a valid range of up to 31 days." };
    } else if (command.kind === "date") {
      if (command.date) {
        session.date = command.date;
        session.activeDraft = undefined;
      }
      result = { reply: command.date ? `Capture date set to ${command.date}.` : "Give a date in YYYY-MM-DD format." };
    } else if (command.kind === "new") {
      session.activeDraft = undefined;
      result = { reply: `Ready for a new load for ${session.date}.` };
    } else if (command.kind === "resume") {
      const draft = session.drafts[command.number - 1];
      if (draft) session.activeDraft = draft.key;
      result = { reply: draft ? `Draft ${command.number} reopened for ${draft.date}. ${draft.issue ?? ""}` : "That draft number is unavailable." };
    } else if (command.kind === "retry") {
      result = active
        ? await saveDraft(ctx, session, active, args.token, scoped.user)
        : { reply: "Resume a draft before retrying it." };
    } else if (command.kind === "discard") {
      const draft = session.drafts[command.number - 1];
      if (draft) {
        session.drafts = session.drafts.filter(item => item.key !== draft.key);
        if (session.activeDraft === draft.key) session.activeDraft = undefined;
      }
      result = { reply: draft ? `Discarded draft ${command.number}.` : "That draft number is unavailable." };
    } else if (command.kind === "status") {
      result = { reply: `Capture date ${session.date}. ${session.drafts.length} unresolved draft(s).` };
    } else if (command.kind === "undo" || (command.kind === "quantity" && !active)) {
      result = command.kind === "quantity" && command.invalidUnit ? { reply: "That quantity unit is unsupported." } : await changeSavedRoute(ctx, session, args.token, command);
    } else if (command.kind === "load" || (command.kind === "quantity" && active)) {
      const startNew = command.kind === "load" && command.details.truck && active?.truck && normalize(command.details.truck) !== normalize(active.truck);
      const current = startNew ? undefined : active;
      if (!current && session.drafts.length >= 20) throw new Error("Finish an existing draft before creating another.");
      if (command.kind === "quantity" && command.invalidUnit) throw new Error("That quantity unit is unsupported.");
      const draft: Draft = current ?? { key: args.requestId, date: session.date };
      if (!current) session.drafts.push(draft);
      if (command.kind === "load") Object.assign(draft, command.details);
      else {
        draft.quantity = command.quantity;
        draft.quantityType = command.unit ?? draft.quantityType;
        draft.fullLoad = false;
      }
      session.activeDraft = draft.key;
      result = await saveDraft(ctx, session, draft, args.token, scoped.user);
    } else {
      result = { reply: 'Try “yesterday”, “truck 110, Shaveco, full load to Cape Town”, or “driver Johan”.' };
    }
    await ctx.db.patch(sessionId, {
      date: session.date, drafts: session.drafts, activeDraft: session.activeDraft,
      lastRoute: session.lastRoute, lastFingerprint: session.lastFingerprint, revision: session.revision + 1,
      voiceReview: undefined,
    });
    await ctx.db.insert("assistantTurns", { sessionId, requestId: args.requestId, message, ...result });
    await recordAssistantUsage(ctx, scoped.user._id, now, result.operation === "capture" || (ceramics?.kind === "assign" && result.routeId) ? "capture" : "turn");
    return result.reply;
  },
});

/** The model may only stage data; this endpoint cannot create a Planner route. */
export const prepareVoice = mutation({
  args: { ...sessionArgs, requestId: v.string(), revision: v.number(), draft: voiceLoadInput },
  returns: v.object({ reply: v.string(), revision: v.number(), review: v.optional(voiceReview) }),
  handler: async (ctx, args) => {
    const scoped = await scope(ctx, args.token, args.region);
    if (!scoped) throw new Error("Enable assistant access and select a capture region.");
    if (!validDay(args.draft.date) || !/^[a-zA-Z0-9-]{16,80}$/.test(args.requestId)) throw new Error("Use a valid capture date and request reference.");
    for (const value of Object.values(args.draft)) if (typeof value === "string" && value.length > 160) throw new Error("Keep each load detail under 160 characters.");
    const previous = scoped.session && await ctx.db.query("assistantTurns").withIndex("by_request", q => q.eq("sessionId", scoped.session!._id).eq("requestId", args.requestId)).unique();
    if (previous) return { reply: previous.reply, revision: scoped.session!.revision, review: scoped.session!.voiceReview };
    if (args.revision !== (scoped.session?.revision ?? 0)) throw new Error("This draft changed on another device. Review the latest draft and try again.");
    await checkTurnAllowance(ctx, scoped.user._id, scoped.policy.monthlyTurnLimit, Date.now());
    const sessionId = scoped.session?._id ?? await ctx.db.insert("assistantSessions", { userId: scoped.user._id, region: scoped.region, date: args.draft.date, revision: 0, drafts: [] });
    const session = (await ctx.db.get(sessionId))!;
    const current = session.drafts.find(row => row.key === session.activeDraft);
    const reuse = current?.date === args.draft.date && (!args.draft.truck || !current.truck || normalize(current.truck) === normalize(args.draft.truck));
    if (!reuse && session.drafts.length >= 20) throw new Error("Finish or discard an existing draft before starting another.");
    const draft: Draft = reuse && current ? { ...current, ...args.draft } : { key: args.requestId, ...args.draft };
    if (args.draft.quantity?.trim()) draft.fullLoad = false;
    delete draft.issue;
    const result = await saveDraft(ctx, session, draft, args.token, scoped.user, true);
    session.drafts = session.drafts.filter(row => row.key !== draft.key);
    session.drafts.push(draft);
    const review = result.review ? { draftKey: draft.key, fingerprint: JSON.stringify(result.review), preview: result.review } : undefined;
    await ctx.db.patch(sessionId, { date: draft.date, drafts: session.drafts, activeDraft: draft.key, voiceReview: review, revision: session.revision + 1 });
    await ctx.db.insert("assistantTurns", { sessionId, requestId: args.requestId, message: "Voice AI updated the load draft for review.", reply: result.reply });
    await recordAssistantUsage(ctx, scoped.user._id, Date.now(), "turn");
    return { reply: result.reply, revision: session.revision + 1, review };
  },
});

/** Called by the review button, never exposed as a voice-model tool. */
export const confirmVoice = mutation({
  args: { ...sessionArgs, requestId: v.string(), revision: v.number(), draftKey: v.string(), fingerprint: v.string() },
  returns: v.string(),
  handler: async (ctx, args) => {
    const scoped = await scope(ctx, args.token, args.region);
    if (!scoped?.session) throw new Error("The reviewed draft is unavailable.");
    if (!/^[a-zA-Z0-9-]{16,80}$/.test(args.requestId)) throw new Error("Invalid save reference.");
    const session = scoped.session;
    const replay = await ctx.db.query("assistantTurns").withIndex("by_request", q => q.eq("sessionId", session._id).eq("requestId", args.requestId)).unique();
    if (replay?.operation === "capture") return replay.reply;
    if (replay) throw new Error("Use a new save reference.");
    if (session.revision !== args.revision || session.voiceReview?.draftKey !== args.draftKey || session.voiceReview.fingerprint !== args.fingerprint) throw new Error("The draft changed. Review its latest details before saving.");
    const draft = session.drafts.find(row => row.key === args.draftKey);
    if (!draft) throw new Error("The reviewed draft is unavailable.");
    const current = await saveDraft(ctx, session, draft, args.token, scoped.user, true);
    if (!current.review || JSON.stringify(current.review) !== args.fingerprint) throw new Error("The rate, assignment or duplicate check changed. Ask the assistant to refresh the review before saving.");
    const result = await saveDraft(ctx, session, draft, args.token, scoped.user);
    if (!result.routeId) throw new Error("The load could not be saved. Refresh the review.");
    await ctx.db.patch(session._id, { drafts: session.drafts, activeDraft: undefined, voiceReview: undefined,
      lastRoute: session.lastRoute, lastFingerprint: session.lastFingerprint, revision: session.revision + 1 });
    await ctx.db.insert("assistantTurns", { sessionId: session._id, requestId: args.requestId, message: "Approved the reviewed voice load using Save this load.", ...result });
    await recordAssistantUsage(ctx, scoped.user._id, Date.now(), "capture");
    return result.reply;
  },
});
