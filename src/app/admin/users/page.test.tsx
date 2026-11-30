import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import AdminUsersPage from "./page";

const mock = vi.hoisted(() => ({
  user: { role: "regional" } as { role: "admin" | "regional" } | null,
  token: "synthetic-browser-test" as string | null,
  query: vi.fn(),
}));
vi.mock("@/src/components/auth/AuthProvider", () => ({ useAuth: () => ({ user: mock.user, token: mock.token }) }));
vi.mock("@/src/components/common/Toast", () => ({ useToast: () => ({ addToast: vi.fn() }) }));
vi.mock("convex/react", () => ({
  useQuery: (_reference: unknown, args: unknown) => mock.query(args),
  useAction: () => vi.fn(), useMutation: () => vi.fn(),
}));
beforeEach(() => {
  mock.user = { role: "regional" }; mock.token = "synthetic-browser-test";
  mock.query.mockReset();
  mock.query.mockImplementation(args => {
    if (mock.user?.role !== "admin" && args !== "skip") throw new Error("Admin access required");
    return undefined;
  });
});
describe("user management access screen", () => {
  it("shows the existing access message without requesting restricted data for regional users", () => {
    const html = renderToStaticMarkup(<AdminUsersPage />);
    expect(html).toContain("Admins only");
    expect(html).toContain("User management is restricted to administrators.");
    expect(mock.query).toHaveBeenCalledWith("skip");
  });
  it("does not request user data while the identity is unresolved", () => {
    mock.user = null;
    expect(renderToStaticMarkup(<AdminUsersPage />)).toContain("Admins only");
    expect(mock.query).toHaveBeenCalledWith("skip");
  });
  it("preserves the authenticated administrator query", () => {
    mock.user = { role: "admin" };
    renderToStaticMarkup(<AdminUsersPage />);
    expect(mock.query).toHaveBeenCalledWith({ token: mock.token });
  });
  it("waits for a token even when an administrator identity is cached", () => {
    mock.user = { role: "admin" }; mock.token = null;
    renderToStaticMarkup(<AdminUsersPage />);
    expect(mock.query).toHaveBeenCalledWith("skip");
  });
});
