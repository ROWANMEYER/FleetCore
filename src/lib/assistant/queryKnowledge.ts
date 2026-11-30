import type { ConvexReactClient } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Region } from "../regions";
import type { VoiceTool } from "../voice/toolNames";

export type KnowledgeScope = { token: string; backendId: string; region: Region };
function text(args: Record<string, unknown>, name: string, optional = false): string {
  const value = args[name];
  if (optional && (value === undefined || value === null)) return "";
  if (typeof value !== "string" || (!optional && !value.trim()) || value.length > 160) throw new Error(`Clarify ${name} before looking it up.`);
  return value.trim();
}
/** Fixed dispatch: model-supplied credentials, backend addresses and unknown fields are ignored. */
export function queryKnowledge(client: Pick<ConvexReactClient, "query">, scope: KnowledgeScope, name: VoiceTool, args: Record<string, unknown>): Promise<unknown> {
  if (name === "find_customers") return client.query(api.assistantKnowledge.customers, { ...scope, search: text(args, "search") });
  if (name === "find_fleet") {
    if (args.kind !== "truck" && args.kind !== "driver") throw new Error("Choose truck or driver.");
    return client.query(api.assistantKnowledge.fleet, { ...scope, kind: args.kind, search: text(args, "search") });
  }
  if (name === "get_planner_loads") return client.query(api.assistantKnowledge.planner, { ...scope, date: text(args, "date"), truck: text(args, "truck", true) || undefined });
  if (name === "get_ceramic_shipment") return client.query(api.assistantKnowledge.ceramic, { ...scope, shipmentNumber: text(args, "shipmentNumber") });
  if (name === "quote_load") {
    if (args.fullLoad !== undefined && typeof args.fullLoad !== "boolean") throw new Error("Clarify whether this is a full load.");
    return client.query(api.assistantKnowledge.quote, { ...scope, date: text(args, "date"), client: text(args, "client"), origin: text(args, "origin"), destination: text(args, "destination"), quantity: text(args, "quantity", true), quantityType: text(args, "quantityType", true), fullLoad: args.fullLoad as boolean | undefined });
  }
  throw new Error("This is not an approved read-only knowledge capability.");
}
