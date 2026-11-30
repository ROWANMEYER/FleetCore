import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AuthProvider, useAuth } from "./AuthProvider";
import { backendFailureMessage, isConvexUsageLimit } from "./BackendUnavailable";

const mock = vi.hoisted(() => ({ session: undefined as unknown, login: vi.fn() }));
vi.mock("convex/react", () => ({
  useQueries: () => ({ session: mock.session }),
  useAction: () => mock.login,
  useMutation: () => vi.fn(),
}));
const render = () => renderToStaticMarkup(<AuthProvider><div>Authenticated application</div></AuthProvider>);
beforeEach(() => { mock.session = undefined; mock.login.mockReset(); });

describe("session backend failures", () => {
  it("shows a plan-limit recovery message instead of rendering authenticated children", () => {
    mock.session = new Error("[CONVEX Q(userSessions:getSessionUser)] Server Error\nYou have exceeded the free plan limits, so your deployments have been disabled.");
    const html = render();
    expect(html).toContain("FleetCore backend is paused");
    expect(html).toContain("administrator must review Convex usage");
    expect(html).toContain("Retry connection");
    expect(html).toContain("session and drafts have not been cleared");
    expect(html).not.toContain("Authenticated application");
  });

  it("handles other session errors without exposing private error details", () => {
    mock.session = new Error("Internal error: secret-token=example");
    const html = render();
    expect(html).toContain("FleetCore is temporarily unavailable");
    expect(html).not.toContain("secret-token");
    expect(html).not.toContain("Authenticated application");
  });

  it("retains normal rendering for pending and resolved session queries", () => {
    expect(render()).toContain("Authenticated application");
    mock.session = { user: null };
    expect(render()).toContain("Authenticated application");
    expect(render()).not.toContain("Retry connection");
  });

  it("only classifies explicit usage failures as a plan suspension", () => {
    expect(isConvexUsageLimit(new Error("deployment has been disabled"))).toBe(true);
    expect(isConvexUsageLimit(new Error("exceeded a usage limit"))).toBe(true);
    expect(isConvexUsageLimit(new Error("Invalid password"))).toBe(false);
    expect(isConvexUsageLimit(null)).toBe(false);
    expect(backendFailureMessage(new Error("request failed"))).toContain("could not connect");
  });

  it("returns a sign-in failure when Convex rejects the action, allowing the form to leave its busy state", async () => {
    const capture = vi.fn<(login: ReturnType<typeof useAuth>["login"]) => void>();
    function CaptureLogin() { capture(useAuth().login); return null; }
    renderToStaticMarkup(<AuthProvider><CaptureLogin /></AuthProvider>);
    mock.login.mockRejectedValue(new Error("You have exceeded the free plan limits, so your deployments have been disabled."));
    const login = capture.mock.calls.at(-1)?.[0];
    if (!login) throw new Error("The auth context was not rendered.");
    await expect(login("synthetic@example.invalid", "synthetic-test")).resolves.toMatchObject({
      ok: false, error: expect.stringContaining("paused the backend"),
    });
  });
});
