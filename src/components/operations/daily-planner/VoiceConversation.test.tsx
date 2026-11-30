import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";
import { api } from "@/convex/_generated/api";
import { VoiceConversation } from "./VoiceConversation";

const mock = vi.hoisted(() => ({ enabled: false, action: vi.fn(), mutation: vi.fn() }));
vi.mock("convex/react", () => ({ useQueries: () => ({ status: { enabled: mock.enabled, message: mock.enabled ? "Live voice conversation is available." : "Google Gemini voice needs server setup." } }),
  useAction: () => mock.action, useConvex: () => ({ query: vi.fn() }), useMutation: () => mock.mutation }));
type Session = NonNullable<FunctionReturnType<typeof api.assistantCapture.get>>;
const session: Session = { date: "2026-11-28", region: "garden_route", revision: 1, drafts: [], turns: [], activeDraft: undefined, voiceReview: undefined };
const render = (patch: Partial<Session> = {}) => renderToStaticMarkup(<VoiceConversation token="synthetic" session={{ ...session, ...patch }} onActiveChange={vi.fn()} onOpenReport={vi.fn()} />);
beforeEach(() => { mock.enabled = false; vi.clearAllMocks(); });

describe("live voice review interface", () => {
  it("clearly labels live AI setup, disables connection without activation and never falls back to dictation", () => {
    const html = render();
    expect(html).toContain("Talk to FleetCore");
    expect(html).toContain("Google Gemini voice needs server setup");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Start voice conversation/);
    expect(html).not.toContain("Read replies");
    expect(html).toContain("Audio is shared with Google Gemini");
    expect(html).not.toContain("OpenAI");
    expect(mock.action).not.toHaveBeenCalled();
    expect(mock.mutation).not.toHaveBeenCalled();
  });

  it("restores the validated load review with a separate Save action, without saving on render", () => {
    const html = render({ voiceReview: { draftKey: "draft", fingerprint: "review", preview: {
      date: "2026-11-28", truck: "110", client: "Shaveco", driver: "Johan Smit", origin: "George", destination: "Cape Town", quantity: "490", quantityType: "bags",
      amount: 4900, rate: 10, rateType: "per_unit", tariffVersionId: "tariff" as Id<"tariffVersions">, tariffLaneId: "lane",
    } } });
    expect(html).toContain("Review load before saving"); expect(html).toContain("Save this load");
    expect(html).toContain("Johan Smit"); expect(html).toContain("R 4 900,00");
    expect(html).toContain("Nothing is saved until you press the button");
    expect(mock.mutation).not.toHaveBeenCalled();
  });
});
