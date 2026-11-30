# FleetCore agent MVP

This branch, codex/agent-mvp, starts from the existing production source f536505 and contains only the operational agent knowledge layer, existing voice integration updates, reviewed capture and local test safeguards. The broader codex/agent-foundation branch remains preserved. Production is unchanged.

The MVP resolves customers/aliases and fleet identities, reads a scoped Planner date, quotes existing published tariffs by effective date, and retrieves limited Ceramic shipment status. It reduces prompt context and reuses existing backend calculations. The existing review Save button controls load creation. Ceramic assignment/billing stays in Ceramics; reconciliation, fuel consumption, new write tools, Agent Management UI and cross-app migration are outside this MVP.

New reads require a live session, enabled operator, assigned region and matching configured backend identity through the existing pricingOperator/requireAssistantOperator functions. No database export, general SQL/table tool or model-selected backend is available. Existing shared userSessions, fleet, route, invoice, Planner mutation and consumer contracts are unchanged from f536505. The only schema addition is a nonbreaking read index. Existing legacy security limitations are not certified or repaired by this narrow MVP.

Use the existing synthetic-only instance at 127.0.0.1:3520 and frontend at 127.0.0.1:5181 for review. The local wrapper scripts pin that instance. Development disables provider calls, delivery and crons; encrypted fixtures remain ignored in .agent-dev. Run scripts/verify-agent-mvp.mjs for real synthetic acceptance. No new Google project or Gemini quota is needed for this work. Live voice/phone behavior is assumed at the owner's request and remains unverified.

Release requires an explicit, reviewed deployment approval and matching FLEETCORE_BACKEND_ID / NEXT_PUBLIC_FLEETCORE_BACKEND_ID values on the intended backend/frontend. Use the already configured production Gemini integration; never copy keys into chat or this repo. Do not deploy the broader foundation branch. Recheck the actual live revision before release. Separating this branch does not itself publish any feature or approve spending.

## Verified MVP candidate

All 1,350 tests across 90 files pass. Application and local Convex type checks,
focused lint, optimized webpack build, and eight real synthetic backend groups
pass. Those groups cover login/operator access, expired/foreign scope denial,
bounded identity lookup, published/effective-date quotes, compact context,
unsaved correction/stale review, concurrent reviewed-save deduplication and
operator revocation. The lower test count reflects omitted integration-hardening
tests, not failing or disabled tests. Live provider calls remain deferred.

Nine shared contracts (userSessions, fleet, dailyRoutes, routes, invoices,
planningLoads, users, assistantCapture and ceramicBilling) match f536505 exactly.
No integration endpoint, consumer patch, shared-API closure or cross-app migration
is included. Existing legacy security limitations remain outside this MVP.

The production website was checked read-only: fleetcore-mu.vercel.app remains on
f53650524d7f9b4ea4c38727745c521687ba2fdf, deployment
dpl_78G8caZGzAfHFaAdEmkymeac1P69 (READY). Nothing was pushed or deployed.

For explicit release approval: deploy only this MVP branch to the existing
FleetCore production backend and frontend, set the matching non-secret backend
identity fleetcore-production on FLEETCORE_BACKEND_ID and
NEXT_PUBLIC_FLEETCORE_BACKEND_ID, and retain the existing Gemini project/key and
all current business workflows. Use an additive backend/index release before
the frontend. Existing clients can continue because shared API contracts are
unchanged; refreshed clients get the new tools. Verify the live identity and
operator readiness without starting a paid provider call. Do not include the
broader foundation branch, publish tariffs, rewrite production records or alter
another app. Production publication still requires explicit owner approval.
