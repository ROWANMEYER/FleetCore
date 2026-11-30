"use client";

/** Convex rejects calls before application functions run when a deployment is disabled. */
export function isConvexUsageLimit(error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  return /exceeded (?:the )?free plan limits|deployments? (?:have|has) been disabled|exceeded (?:a )?usage limit/i.test(message);
}

export function backendFailureMessage(error: unknown): string {
  return isConvexUsageLimit(error)
    ? "Convex has paused the backend because the team's plan limits were exceeded. A FleetCore administrator must review Convex usage and restore service."
    : "FleetCore could not connect to its backend. Try again, or contact your administrator if this continues.";
}

export function BackendUnavailable({ error }: { error: Error }) {
  return <main className="flex min-h-dvh items-center justify-center bg-[var(--background)] p-6 text-[var(--foreground)]">
    <section className="glass-card-premium w-full max-w-lg space-y-4 rounded-2xl p-6" aria-labelledby="backend-unavailable-title">
      <h1 id="backend-unavailable-title" className="text-xl font-semibold">
        {isConvexUsageLimit(error) ? "FleetCore backend is paused" : "FleetCore is temporarily unavailable"}
      </h1>
      <p role="alert" className="text-sm">{backendFailureMessage(error)}</p>
      <p className="text-sm text-[var(--nav-text-color)]">Your saved session and drafts have not been cleared. Retry after service is restored.</p>
      <button type="button" className="min-h-11 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white"
        onClick={() => window.location.reload()}>Retry connection</button>
    </section>
  </main>;
}
