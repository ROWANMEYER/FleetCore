import { describe, expect, it, vi } from "vitest";
import { queryKnowledge } from "./queryKnowledge";
import type { ConvexReactClient } from "convex/react";
import type { VoiceTool } from "../voice/toolNames";
const scope = { token: "operator-session", backendId: "customer-a", region: "garden_route" as const };
describe("knowledge dispatch boundary", () => {
  it("never accepts model-supplied tokens, scopes or backend addresses", async () => {
    const query = vi.fn().mockResolvedValue({ candidates: [] });
    await queryKnowledge({ query } as unknown as ConvexReactClient, scope, "find_customers", { search: "Test", token: "attacker", backendId: "customer-b", region: "transvaal", url: "https://other.invalid" });
    expect(query.mock.calls[0][1]).toEqual({ ...scope, search: "Test" });
  });
  it("rejects write tools and invalid inputs before any backend call", () => {
    const query = vi.fn();
    for (const name of ["send_email", "delete_load", "save_load"])
      expect(() => queryKnowledge({ query } as unknown as ConvexReactClient, scope, name as VoiceTool, {})).toThrow();
    expect(() => queryKnowledge({ query } as unknown as ConvexReactClient, scope, "find_fleet", { kind: "users", search: "Test" })).toThrow();
    expect(query).not.toHaveBeenCalled();
  });
});
