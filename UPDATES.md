# FleetCore agent MVP — 30 November 2026

Separated a minimal agent branch from production source f536505. Reused the
existing account/operator checks for the new knowledge reads, preserving shared
legacy API contracts and existing validated saves. No DieselTrack/FleetComply
migration, provider call or production deployment is included. See
docs/agent/MVP.md. Broader foundation work is preserved on its original branch.
All 1,350 tests / 90 files, type checks, focused lint, local backend acceptance
(eight groups) and optimized build pass. The preview now serves this MVP.
Production remains on f536505; publishing requires explicit approval.

# FleetCore — Project Scope & Updates

## 2026-11-30 - Restore mobile Gemini microphone and playback startup

Rowan reported an Android Chrome/installed-app call connecting with neither sound
nor microphone input. The audio context was created only after the microphone
permission promise resolved. Create and resume it synchronously during the Start
tap instead, before permission and worklet waits can lose browser user activation.
Detect suspended/interrupted contexts even when resume stays pending, and expose
an explicit Enable microphone and audio recovery button. Release the context if
permission or worklet setup fails. PWA cache advances to v104 for installed apps.

Four regression checks cover permission delays, blocked/pending resume and recovery,
permission refusal and worklet failure cleanup. All 1,343 tests / 88 files and
TypeScript pass. Production flags, keys, account permissions and backend code are
unchanged. Physical Android microphone/playback acceptance still requires Rowan's
retest after the update.

## 2026-11-30 - Prepare production Google Gemini voice

Rowan selected Gemini for the live site and still needs to create its production
Google project. Added the Gemini Live WebSocket/PCM transport, server-constrained
single-use credentials and Google disclosure. Real account/region checks, limits,
draft review and explicit Save reuse the released Capture Assistant rules. The
synthetic pilot key, account and hardcoded catalogue are excluded. Gemini selection
blocks OpenAI session creation rather than falling back to it.

Voice stays off until the owner supplies an approved project's server key and
explicitly approves company audio/data use and activation. The project-approval
flag is an administrator attestation, not automatic verification of billing.
Setup and acceptance steps are in docs/GEMINI_PRODUCTION_SETUP.md. PWA cache v103.
All 1,339 tests across 87 files pass, including Gemini gate/transport/review tests.
TypeScript, the optimized production build and full lint pass (0 errors; 62 existing warnings; ignored local release helpers excluded). The Convex dry run validates without deleting indexes. No real provider call or human microphone test has been performed for production.

## 2026-11-30 - Prepare Capture Assistant production release

Prepared the existing operator controls, account limits/usage, command assistant,
published-tariff capture and gated voice review flow for the live FleetCore site
and dependable-quail-107 backend. This isolated release preserves the source
working tree and excludes local migration settings, synthetic fixtures and the
separate Gemini Free Tier test key/context. Voice and assistant email activation
remain off pending the owner's requested production voice review. No paid model
request, account enablement or company-data transfer to a voice provider is part
of the release.

The administrator copy now describes account access without pilot wording, and
the PWA cache advances to v102. Production Convex dry run validates the existing
backend and adds compatible tables/indexes without deleting indexes. All 1,326
tests across 86 files, application/backend TypeScript, full lint (0 errors,
62 warnings) and optimized webpack build pass. Activation decisions, data scope,
provider requirements and rollback are in docs/CAPTURE_PRODUCTION_REVIEW.md.

## 2026-11-29 - Add live Voice AI with a separate load review

The owner clarified that browser dictation plus a rigid parser was not the
expected assistant, and selected live back-and-forth voice with review before
saving. Voice AI is now the default assistant mode. Native WebRTC carries audio
to/from OpenAI Realtime, with captions, interruption, mute, audio-playback
recovery and explicit end/cleanup. The earlier dictation/parser remains under
the clearly labelled Command entry mode.

The model receives bounded real fleet/customer/alias context and uses only
prepare_load and prepare_office_report tools. The load tool saves a structured
draft and validated review, never a Planner route. Only the separate Save this
load mutation can capture it, rechecking account/region, draft revision, current
tariff fingerprint and duplicates. Save retries are idempotent. Pending voice
corrections replace the review and invalidate stale approvals. Existing route
creation, rates, usage, reporting, correction/undo and Ceramic logic are reused.
No voice write tool can allocate, remove or email a record.

Server-only credentials mint short-lived browser credentials; provider calls
require FLEETCORE_VOICE_AI=1, OPENAI_API_KEY and FLEETCORE_REALTIME_MODEL plus an
enabled operator. Reconnects are throttled and count toward the existing monthly
instruction allowance. Connection duration is bounded in the client; this is
not a provider billing cap. No paid API activation or production release was
authorized or performed. The three voice environment variables are confirmed
unset on the development deployment, with all values hidden during inspection.

Convex bindings regenerated and the development backend accepted the endpoints
and compatible optional fields. Convex still reports team deployments disabled
for exceeding free-plan limits, so live service and model/audio verification
remain blocked. Mocked provider/transport tests cover captions, tool allowlists,
cleanup, provider gates, draft-only preparation, explicit approval, tariff
changes, access revocation and review rendering. See docs/CAPTURE_ASSISTANT.md
for the separate activation prerequisites and supported voice/legacy flows.

Validation: 1,326 tests across 86 files, application/Convex TypeScript, changed
voice-file lint and an isolated optimized webpack build pass. Realtime provider
calls/audio are mocked in the automated tests; no live model call was made.

## 2026-11-28 - Handle Convex plan suspension without a session crash

Convex disabled the team's deployments after the free-plan resource limit was
exceeded. The backend rejects `userSessions:getSessionUser` before application
code runs. The prior verification CLI had already warned about the plan limits;
reactivation requires the owner to review team Usage/Billing or contact Convex
support. No billing change, resource deletion or replacement deployment was made.

The session provider now uses the installed SDK's non-throwing query collection
with memoized requests. Query failure shows a clear paused-service notice and a
manual Retry connection action, retaining the saved token and cached drafts.
Authenticated children do not render against an unverified cached session when
the server explicitly rejects it. Existing pending/offline behavior is retained.
Sign-in action failures also return a friendly error instead of leaving the
sign-in form stuck in its busy state. No backend sync is needed for this fix.

Five regression tests cover suspension, generic errors without private error
disclosure, pending/resolved queries, error classification and rejected sign-in
actions. The localhost
browser displays the paused-service screen successfully. Live assistant use is
blocked until Convex re-enables the deployment; the earlier successful capture
and preview checks predate that suspension.

## 2026-11-28 - Integrate the Capture Assistant into the active localhost checkout

Ported the older checkout's `fleetcore-capture-assistant.patch` into
`C:\dev\Fleetcor` after `git apply --check` identified six conflicting files.
The initial working tree contained only the private untracked `output/` folder;
that work is retained. Current Ceramic extraction, restore choices, shared
assignment, town-based pickup charges, billing history, report workspaces and
customer notices are preserved.

Enabled operators receive a typed/dictated capture conversation with transcript
review, per-account/per-region saved drafts, cross-device resume, published
tariffs, duplicate protection, quantity correction and guarded undo. Assistant
access defaults off and is administered under Users → Capture Assistant
operators, with monthly limits and South African usage periods. Regional
sessions reuse the existing multi-region scope helpers. Published tariffs retain
the source agreement/revision and reuse the existing dated fuel and customer
notice arithmetic; captured prices remain snapshots with pricing audit events.

Office preview preparation reuses the current scoped QuickSend report and
transport email template. Recipients and exact load versions are saved for
review. Sending requires its separate explicit approval endpoint and an enabled
deployment flag; `FLEETCORE_ASSISTANT_EMAIL` is left disabled. Approval, frozen
payloads and provider idempotency are tested with a mock, without real email.
No paid model API is activated; instruction handling uses deterministic rules.

The CLI identified `quixotic-gopher-969` as Development before backend sync and
type generation. Real synthetic endpoint tests verified capture, correction,
undo, duplicates, second-device drafts and unsent previews. Current Ceramic
lookup, allocation, billing and reports were verified before enabling the
assistant's development-only Ceramics connection, followed by a live adapter
test. Billing retains its default chargeable tons rather than treating PDF
weight as a tonnage override; main loads remain TRANSVAAL and local legs remain
GEORGE → GEORGE in reports. Temporary Ceramic fixtures were removed.

Validation: 1,310 tests across 83 files, application and Convex TypeScript,
changed-file lint (zero errors, six pre-existing warnings), and an isolated
optimized webpack build pass. The final full suite uses
`npm test -- --maxWorkers=2`; two existing workbook tests hit their five-second
timeouts during a competing high-concurrency run, then passed without changing
their timeouts or assertions. Browser checks on localhost verify the pilot
bubble, saved draft, capture, correction, office preview, disabled send control,
operator management and microphone start/stop with no console errors. Actual
human speech recognition, a physical phone/PWA and real email delivery remain
unverified. No production deployment or commit is part of this task.

The synthetic account, rates, demo loads, draft and unsent previews remain for
manual testing. Private credentials/results are ignored under
`output/capture-assistant/`. See `docs/CAPTURE_ASSISTANT.md` for exact localhost
steps and `scripts/verify-capture-assistant.mjs` for the repeatable endpoint test.

## 2026-11-24 - Release Ceramic restore choices and town-based pickups

The owner authorized committing and deploying both tested changes. Restore as
unassigned is the default, with explicit recovery of the previous assignment
available. Additional pickups count towns once and charge only after the first
two towns. Legacy affected billing is flagged for review without automatic
repricing. Release the compatible optional schema fields and backend functions
before the frontend. PWA cache advances to fleetcore-v101. Private output files
remain outside the commit and no data migration is required.

Validation: 1,289 tests across 82 files, application/Convex type checks,
changed-file lint, optimized webpack build and real isolated backend flows pass.
Read-only production checks compare saved business records around deployment.
The complete interactive restore dialog check was limited by local browser
control timeouts; its rendered default/disabled controls and actual backend
restore/reassignment paths are covered separately.

## 2026-11-24 - Count additional Ceramic pickups by town

The owner corrected the commercial rule: pickup towns, not warehouses, determine
additional pickup charges. Each recognised town counts once across all orders
and deliveries. The first two towns are included; Babalegi/Babelegi,
Krugersdorp and Vereeniging therefore produce three pickups, one additional
pickup and R750 at the current configurable rate. Multiple warehouses in one
town count as one pickup and still qualify for single-town SP. Delivery drop
counts, local transport, tonnage and tariff selection keep their existing rules.

Web/mobile internal billing now labels pickup towns and explains the first-two
allowance. Affected confirmed warehouse-count snapshots are flagged for review
on read, retaining saved prices and immutable history. Explicit reconfirmation
updates the main Planner amount and reports using town counts. Mark for review
now always remains review-only, even when the new calculation has no missing
inputs; it does not replace Planner prices. Existing manual bills are retained.

Validation: 1,289 tests across 82 files, application/Convex type checks,
changed-file lint and the isolated optimized webpack build pass. Regressions
cover three towns across multiple warehouses, repeated orders, Babelegi aliases,
single-town SP, configurable prices, historical review flags and confirmation.
The real localhost Convex API confirms three towns, one R750 pickup charge,
matching Planner/report amounts and review-only price preservation. Previously
implemented restore options remain in the working tree. No production data,
commit or deployment was changed.

## 2026-11-24 - Choose how deleted Ceramic shipments return

The restore dialog now defaults to Restore as unassigned and offers Restore
previous assignment as an explicit alternative. The default clears active
driver, truck, planning date and assignment-day fields, retaining the source
PDFs, revisions and driver notes. The previous Planner route and report record
stay soft-deleted until a fresh assignment is saved.

Each restore records its selected mode and an immutable snapshot of the prior
assignment, including amounts. Fresh web/mobile assignment creates one new main
Planner route, retains the old deleted route for history and reuses one active
report record. Previous billing stays in the restoration audit; the new report
requires fresh billing review. Only the main load goes to Planner; George local
legs return in the separate report after assignment. The previous-assignment
option recovers its original route, amounts and assignment day. Repeated draft
restore/delete cycles, protected routes, stale requests and retries retain the
existing authorization and validation rules. No historical rows are erased.

Validation: all 1,286 tests across 82 files pass, along with application/Convex
type checks, changed-file lint and an isolated optimized webpack build. The
local Convex schema/function push and real API smoke confirm both options,
the backend's unassigned default, mobile classification, report exclusion until
assignment, retained PDF history and duplicate-free reassignment. UI render
tests check the selected default and disabled controls. The interactive browser
attempt hit local browser-control timeouts before the full dialog flow could
be verified. Changes are local and uncommitted; no production data or deployment
was changed.

## 2026-11-24 - Align Ceramic web dispatch with mobile

Web and mobile now share the truck banner, report shortcut, shipment cards,
Unassigned / Assigned / All filters and shipment-number search. Both Assigned
lists collapse by the day the assignment was saved in South African time.
Assigned means a saved driver and truck; it does not mean instructions or
billing are ready to send. Opening and filtering the web queue no longer
silently selects a different shipment.

Both surfaces share the three-step progress control: Assign truck & driver,
Arrange stops, Send. Web retains PDF upload/review, history, record permissions,
unsaved-change protection, billing checks and its wider detail workspace.
Saving an assignment continues into stop instructions and switches the queue
to Assigned. Shared mobile theme tokens support light and dark modes.
No backend, stored shipment, tariff, Planner or report data was changed.

Validation: 1,276 tests across 81 files, application type checking, changed-file
lint and the isolated optimized webpack build pass. Shared queue regressions
cover incomplete instructions remaining Assigned, assignment-save dates,
collapsed groups, search and report access. Browser verification confirms the
shared web/mobile layout, collapsed assignment days, day expansion and shipment
detail progress controls in the isolated localhost app. Screenshots are saved
in the separate review output folder. The owner authorized committing and
deploying this tested frontend release. PWA cache advances to fleetcore-v100;
the existing production backend and stored business data stay unchanged.

## 2026-11-24 - Ceramic town matching and unmatched delivery safeguards

Canonical delivery town matching recognises MOSSELBAY, MOSSEL BAY, MOSSELBAAI
and MBAAI, with controlled aliases for George, Plett, Port Elizabeth and Voorbaai.
Street-name mentions and similar partial words do not establish a town match.
Customer Rates now exposes Billing towns beneath each destination, allowing
explicit agreed coverage while retaining the printed tariff wording. Optional
coverage is validated, revision-checked and retained in tariff history; older
clients cannot silently erase existing mappings.

Billing shows each delivery's matched tariffs or Needs review and explains the
highest-rate selection. Every stop requires an effective tariff in the correct
pickup group and Standard/SP variant. Unmatched stops prevent confirmation;
flagging billing for review permits dispatch while preserving Planner prices.
Amounts remain estimates until coverage is complete. Existing confirmed Mossel
Bay snapshots from the old matching rule are flagged on read in billing and
reports, retaining their values and history until explicit reconfirmation.
No migration or automatic repricing is performed.

The owner explicitly instructed that Oudtshoorn remain unmatched until they
confirm its agreed rate. For SH00130726, Mossel Bay Standard is R1,260.01/t and
the current matched-rate estimate is R46,590.34; Oudtshoorn blocks confirmation.
No Oudtshoorn coverage or new tariff is inferred or written.

Validation: 1,272 tests across 80 files pass, including the shipment regression,
matching aliases, street-name false positives, coverage validation/history,
review-only saves and unchanged existing Planner billing. Application/Convex
type checks, changed-file lint and optimized webpack build pass. An isolated
localhost schema/function push and real endpoint smoke verify R1,260.01/t,
unmatched Oudtshoorn, blocked confirmation, report review status and preserved
Planner prices. Release backend before frontend; PWA advances to fleetcore-v99.

## 2026-11-24 - Make the customer agreement Save visible

Added Save agreement & rates beside the Customer agreement heading so long lane
lists no longer hide the action needed to enable customer-supplied updates.
Save status and errors now appear in the same top card. Both save controls use
the existing validated, revision-checked action; agreement, starting tariffs,
individual dates and notes continue saving together. Customer notices remain a
separate dated save after the agreement is enabled. PWA cache advances to v98.

Validation: 61 Customer Rates/backend tests, changed-file lint and application
type checking and optimized webpack build pass. The interactive browser retry
hit local browser/backend timeouts. This follow-up corrects the visibility issue
reported just
after the v97 production release; no backend or data migration is needed.

## 2026-11-24 - Release report workspace, customer notices and shipment recovery

The owner authorized committing and deploying the tested release. It includes
the Ceramic monthly/local report workspace, customer-supplied percentage and
exact tariff notices, and explicit recovery of deleted Ceramic shipments during
import. PWA cache advances to fleetcore-v97. Release the compatible Convex schema
and functions before the frontend. No existing customer is automatically moved
to the special agreement and no deleted shipment or historical bill is changed
as part of deployment. Private output files remain outside the commit.

Validation: 1,253 tests across 78 files, application/Convex type checks,
changed-file lint, optimized webpack build, and isolated backend/browser flows
pass. GitHub main is checked for conflicting commits before release.

## 2026-11-24 - Recover deleted Ceramic shipments during import

The disabled import for SH00130726 was caused by the existing deleted-shipment
check. Import review now explains the blocker and offers Restore shipment to
administrators and the TRANSVAAL region owner. Confirmation recovers the saved
shipment and only the assignment and planned main route removed in the same
deletion. It retains source PDF revisions, driver instructions, amounts, original
record IDs and assignment day. Reimport then follows the normal duplicate,
revision and version-conflict checks. Importing alone never undoes deletion.

Recovery validates the deletion timestamp, current version, all Planner links
and assignment scope before writing. Changed links and completed, locked or
invoiced routes require review. Previously removed historical routes remain
deleted. Restore retries are idempotent and every successful recovery appends an
audit record. Open unsaved shipment edits must be saved or discarded before
restoring another shipment. Ordinary Ceramic dispatch and financial permissions
are unchanged.

Validation: all 1,253 tests across 78 files, application and Convex type checks,
and changed-file lint pass. The isolated localhost backend accepts the schema
and functions; real endpoint tests verify restore/reimport retains the same
single Planner load and source snapshot. Browser verification confirms the
restore prompt, successful recovery, enabled import and continued dispatch.
The optimized webpack build passes. Existing uncommitted Customer Rates
and report-workspace changes are preserved. No production data changes, commit
or deployment are part of this fix.

## 2026-11-24 - Customer-supplied tariff adjustments

Added an explicit Customer-supplied adjustments agreement for any selected
customer. Normal fuel-linked and fixed agreements retain their existing rules.
The monthly workflow remains the company fuel update on the first Wednesday,
followed by dated customer notices for exceptions. A pending filter identifies
special customers awaiting that month's notice; their prior approved prices
remain available with a warning.

A notice accepts a percentage, exact lane prices, or both; exact prices take
precedence. Preview, Customer Rates monthly columns, printable rate sheets and
new Ceramic billing use the same dated calculation. Notices retain their
reference, author, effective date and revision in immutable history. A corrected
same-day notice replaces that day's calculation and preserves earlier versions.
Starting tariffs stay intact. Existing confirmed bills retain their snapshots;
reconfirmation remains explicit. Auth, lane ownership, amounts and concurrent
edits are validated on the backend. No existing customer was automatically
switched to the new method.

Validation: all 1,237 tests across 78 files pass, as do application and Convex
type checking, changed-file lint and the optimized webpack build. The isolated
localhost backend accepts the new schema/functions. Endpoint and browser tests with synthetic data verify
combined percentage/exact prices, retained correction history, unchanged normal
customers and baselines, and main-only Planner revenue with local transport in
reports. Existing report-workspace edits are preserved. No production data was
changed; this work is not committed or deployed.

## 2026-11-24 - Ceramic report table and full-screen workspace

Implemented the approved web report workspace in the existing theme. Monthly and
local reports default to populated-row tables with search, status filters,
sortable headings, frozen date/shipment identifiers and expandable shipment /
warehouse details. The bounded viewing area keeps horizontal controls above the
data and synchronizes them with the bottom scrollbar. Full-screen mode covers
app navigation, traps keyboard focus and supports Escape; changing full-screen
mode preserves an active edit. Original-sheet preview offers Fit width, Fit
whole sheet and percentage zoom. Screen scaling does not alter Excel geometry,
formulas, template filler rows or exports.

Editable values open a row-contained review/editor using existing authenticated
Convex endpoints. Automated rates/totals remain protected; chargeable-ton and
legacy manual edits use their current validation and concurrency guards. Drafts
block period changes and prompt before navigating away; cancel discards only
unsaved edits. Search/filtering changes only the table. Excel still exports the
complete period, and export validation errors remain visible in full-screen
mode. Report pages progressively load through the existing paginated query with
the existing 10,000-shipment safety limit and show loading/completeness status.

Validation: all 1,221 tests (77 files), including 196 Ceramic tests, pass.
Application type checking, changed-file lint and the optimized webpack build pass.
Browser checks on isolated localhost synthetic data verify search, missing-value
filters, frozen columns, synchronized scrollbars, whole-sheet fit, both views,
full-screen draft preservation, automated save/cancel and legacy manual save.
No backend/schema changes, production data writes, commits or deployment are
part of this implementation. Existing private output files remain untouched.


## 2026-11-24 - Ceramic George locals and single-town SP corrections

Owner clarified that only Cashbuild and Italtile delivery branches in George
qualify for George-to-George local transport. Other towns and collection-only
references no longer create local delivery charges. SP uses distinct pickup
towns, so multiple warehouses in Babelegi still qualify for SP; additional
pickup charges continue to count warehouse visits. Both Babalegi and Babelegi
spellings, including the Hammanskraal address, display as BABELEGI in stop
ordering and driver instructions. Unknown towns require review instead of
being assumed to be one town.

Main freight plus extra pickup/drop charges continue to update the existing
single Daily Planner load. Locals remain reports-only. Affected confirmed
billing is flagged for review and export is blocked until reviewed; confirming
new billing preserves the prior snapshot in billing history. Tariff edits alone
do not trigger automatic historical repricing. Mobile shipment details and step
content now share a scroll area so the large header can move out of the way;
the existing dispatch actions stay accessible at the bottom. Existing theme and
report template are retained. The owner authorized committing and deploying this correction. Release the
backend before the frontend; PWA cache advances to fleetcore-v96. Existing
billing is reviewed and reconfirmed explicitly, with no automatic data migration.

Validation: 188 Ceramic tests and 1,213 full-suite tests pass; application and
Convex type checks and changed-file lint pass. Isolated localhost backend push
and synthetic main-only Planner/local-report billing smoke checks pass. Optimized
webpack build passes in the isolated checkout. A 390x844 browser check verifies
BABELEGI in the loading list and message, a scrolling shipment header and
accessible bottom actions. The supplied Naas example calculates SP at R883.72/t
after fuel adjustments: R30,046.48 freight + R750 extra drop, with no local charge.


## 2026-11-24 - Release Ceramic billing automation

The owner authorized proceeding with the tested billing implementation. Release
includes the existing web/mobile internal billing review, single-warehouse SP,
main-only Planner pricing, separate local transport charges, adjustable billing
periods/settings and immutable billing snapshots. Existing theme and template
remain in place. Backend is released before the frontend; existing records are
checked by bounded counts/checksums with no automatic billing migration. Private
release verification records the commit, deployment and live checks. Local PDFs
and mockup files are excluded from Git and deployment.


## 2026-11-23 - Ceramic billing automation in existing screens

Implemented the agreed calculation workflow in the current shipment send steps,
report page and workbook template. No mockup layout, theme, image or dashboard was
used. Single-warehouse collections use SP; multiple warehouses use standard
rates, including when warehouses share a town. The highest applicable tariff is
used across the whole main load. Matching respects loading groups, individual
lane dates, historical tariff snapshots and the planning-day fuel changes using
the existing composition/fixed-agreement arithmetic.

The internal billing review defaults to 34 chargeable tons with an editable
exception. Two pickups and two delivery destinations are included; additional
pickups/drops use the configurable R750 default. Local legs are separate report
transport charges: <=12 tons AND <=12 pallets costs R2700, otherwise R5400.
Missing local pallet data or tariffs flags billing for review without preventing
operational dispatch after that review is saved. Prices are not added to driver
messages or the anonymous mobile endpoints.

Authenticated confirmation recalculates on the server, checks source/assignment,
settings and price fingerprints plus billing edit timestamps, then atomically
updates the existing main Planner load and reporting assignment. Planner revenue
is main freight plus additional pickups/drops only, stored as one flat main load
with a billing breakdown in its existing notes. Locals never create Planner rows.
Manual load edits and removed/completed/locked/invoiced routes are protected.
Original PDFs, actual weights, existing amounts and Customer Rates calculations
are retained. Confirmed billing remains a stored historical snapshot; subsequent
tariff edits cannot rewrite it on read or prevent resending saved instructions.
Historical, completed or invoiced load screens show only stored prices and keep
operational instructions available without forcing a reprice.
Prior manual billing is archived before its first confirmed replacement.

Administrators can save effective-dated pricing rules and the Ceramic customer
binding in a native settings disclosure on the report page. Reports default to
25th-24th with adjustable dates and use the ending month as their name. Main/local
summaries are explicitly for loaded rows; exports still read every page. The
existing spreadsheet layout, warehouse allocation and original footer/external
link formulas are retained. Only rows with an explicit tonnage exception replace
that row's fixed *34 freight multiplier with the approved tonnage. Default and
historical manual rows keep their exact existing formulas.

Validation: 1,205 tests across 76 files pass, including actual XLSX formula checks,
SP and threshold cases, past/future tariff selection and protected transaction
cases. Backend and application TypeScript checks and full lint pass (zero errors;
64 existing warnings). Actual localhost imports, assignments and confirmations
verify standard/SP prices, 28-ton overrides, report-only local charges, no extra
Planner rows, no public billing exposure and unchanged unrelated report records.
Optimized build passed. The development backend is updated and all pre-existing
customer/rate/Planner/shipment/report counts and checksums are unchanged. Production
remains unchanged; no commit or production deployment requested for this
implementation. Build and development verification are recorded privately.
PWA cache advances to v95 for the next release.


## 2026-11-23 - Collapse web shipments by saved assignment day

The web shipment queue now uses the same South African assignment-save day groups
as mobile. Assigned rows start collapsed under dated headers with shipment counts,
newest day first, across Prepare, To send and All. Unassigned shipments remain
visible above the groups. Expanding a day retains the existing shipment selection,
assignment, instructions, WhatsApp and deletion controls. Web and mobile share the
legacy assignment-date fallback so older records group identically without a
migration or edits to source records. Missing dates stay explicitly undated.
144 Ceramic regression tests, TypeScript and targeted lint pass. Development
backend updated. The owner has authorized committing and deploying the combined
shipment deletion and web/mobile day-group release. The final full suite passes
1,169 tests across 74 files. Optimized build, TypeScript and lint checks pass;
private release verification records the live deployment and data checks.


## 2026-11-23 - Delete Ceramic shipments and collapse mobile assignments by save day

Web shows a visible Delete shipment action; mobile cards show the same confirmed
action for administrators and the TRANSVAAL region owner. Deletion soft-deletes
the shipment, linked planned main Planner routes and reporting assignment in one
transaction. Monthly/local tables and exports exclude deleted assignments through
new active-record indexes. Source PDFs, revisions, prices, instructions and fleet
records remain stored. Completed, locked or invoiced routes and stale confirmations
are protected. Anonymous users cannot delete. Deleted shipments cannot reappear
through PDF re-imports or stale assignments/instructions. No existing shipment was
deleted while implementing this feature.

Mobile Assigned groups by the date assignment was saved in Africa/Johannesburg
time, as selected by the owner. Days start collapsed with shipment counts. A
meaningful reassignment updates assignedAt; duplicate saves, instruction edits and
PDF imports keep it stable. Existing records read original assignment creation
timestamps without a data migration. Missing history has an explicit undated group.
Search includes collapsed groups.

All 1,168 tests across 74 files pass, including permissions, stale edits, preserved
history, protected route states, deleted re-imports, timezone/day grouping and
assignment timestamp stability. A synthetic localhost lifecycle verifies active
Planner/reports return to their initial state after deletion, the PDF remains
downloadable and unrelated records are unchanged. Optimized build, TypeScript and full lint pass
(zero errors; 64 existing warnings). Development backend updated. Production is
unchanged during implementation; release is now authorized. PWA cache advances to v94.



## 2026-11-23 - Accept blank SAP order numbers and show import review errors

The exact reported commitBatch request rejected SH00130611 delivery 1090001613
because its SAP PDF leaves Order No. blank. PDF.js correctly retained the numeric
delivery reference, 79 kg and one pallet; the backend incorrectly required an
order number. Order numbers now remain optional and blank as printed. Shared
client/server import validation still enforces shipment/version, numeric unique
delivery references, nonnegative finite quantities and valid dates. Invalid
reviewed values block import before upload, with field-specific guidance.

Expected import validation/storage/conflict failures use safe Convex application
errors. The UI formats those messages and clears the misleading saving progress
when a save fails. Revision history, original-PDF storage, assignment preservation
and repeat-import protection are retained. No existing shipment was overwritten.

The initial page no longer preloads the unused optional heading font or the
mobile-only splash image hidden by desktop CSS. Visible mobile artwork still
loads normally; the existing splash lifecycle and skip behaviour remain intact.
Framework script/style preloads remain in place. The PWA cache advances to v93.

The exact source PDF on the owner's Desktop was reproduced locally through the
same PDF.js line reconstruction, then imported into the isolated localhost backend:
version 3, 19 deliveries, blank source order number retained, one history row and
repeat import skipped as a duplicate. Existing reports were unchanged. The PDF
and extracted customer data remain outside Git and production was not used for
this test. All 1,159 tests across 74 files and TypeScript pass; full lint has
zero errors and the same 64 existing warnings. Exact-commit build and live
verification are recorded in the private release folder.


## 2026-11-23 - Shared Ceramic allocation, TRANSVAAL main loads and GEORGE locals

The production assignment failure was a region permission denial hidden behind
Convex's generic production error. The owner clarified that every signed-in user
may allocate Ceramic shipments across regions. Ceramic dispatch/import operates
under TRANSVAAL; normal Planner/region ownership and commercial report permissions
remain unchanged. Expected login/version/Planner protection errors are now safe
Convex application errors with readable client messages and support references
for unexpected failures. Shipments show their main dispatch region on mobile.

All main Ceramic Planner routes and monthly assignment records use TRANSVAAL.
The local template and local amount editor use fixed GEORGE -> GEORGE locations,
with saved local prices preserved. Local legs remain report-only and keep the
main driver. Spreadsheet layout, formulas, source destinations and weights are
retained. The owner explicitly requested moving existing Ceramic loads as well.

The internal `ceramicRegionMigration.preview/apply` pair performs bounded reads,
checks duplicate shipment numbers and Planner links, and requires the unchanged
preview fingerprint before applying. It moves shipment/version/assignment/linked
route classifications and normalizes saved local origins/destinations; it cannot
create/delete records or alter route contents, dates, statuses, drivers, amounts,
PDF storage IDs or billing source versions. Changing local location metadata
advances its edit timestamp so stale forms cannot overwrite it. Repeat runs are
no-ops. `dailyRoutes.by_ceramicShipmentId` supports the reviewed migration lookup.

Validation: 1,151 tests across 73 files, TypeScript, full lint (zero errors; 64
existing warnings) and optimized build pass. Synthetic localhost migration checks
and shared allocation calls from TRANSVAAL, KAAP and DURBAN accounts preserve
normal Planner scope, report prices, local-leg counts and main-load identities.
The PWA cache advances to fleetcore-v92 for the release. Existing customer PDFs
remain local and excluded from Git. Production migration/deployment results are
recorded in the private release verification files after the reviewed preview.

## 2026-11-23 - Release operating regions and exclusive multi-region ownership

The owner explicitly authorized committing and deploying the region work.
This release adds TRANSVAAL, KAAP and DURBAN, multiple assigned regions per
regional account, exclusive ownership checks and authorized region switching.
Existing assignments remain valid without a migration. Production backend/schema
must be updated before the frontend. The PWA cache advances to fleetcore-v91.
The local customer rate PDF is excluded from this release.


## 2026-11-23 - Allow multiple exclusively allocated regions per user

Regional users may manage several regions and switch between only those regions
in navigation, dashboards, Planner input and Ceramic shipments/reports. Admin
Users has explicit region checkboxes, owner labels and unavailable choices for
regions owned by someone else. Administrators retain global access and do not
reserve regions. Removing a region revokes its access on the next server request.

`users.regions` is optional and canonical when present; legacy `users.region` is
still accepted without a migration, and the first selected region remains in the
legacy field for compatibility. Internal create/update mutations validate exclusive
ownership against an indexed, bounded regional-user read in the same transaction
as the write. This covers concurrent claims and bypasses of the browser controls.
Admin authorization is rechecked inside those mutations. Role changes release
regional ownership; password-only changes preserve it. Existing self/last-admin
protections remain in place. Region-scoped documents and assignments validate
membership; Planner/import writes reject revoked target regions rather than
silently filing a queued save in another region. Drafts remain separate by user
and selected region. No production records or existing assignments were changed.

Validation: 1,138 tests pass across 71 files; TypeScript, optimized Webpack build
and lint pass (zero errors; 64 existing warnings). Synthetic localhost checks
confirmed second-region import/assignment with one main Planner load, one monthly
row and two local rows, foreign-region rejection, immediate access revocation,
revoked-target write rejection, and unchanged existing report amounts. Two
simultaneous claims for one free region produced exactly one success and one
rejection. Development `dev:quixotic-gopher-969` is updated; assignment counts match
the pre-change check (three users, one regional user owning Eastern Cape, no
conflicts). Production is unchanged. Work remains uncommitted on the existing
feature branch. Browser visual interaction was not reverified because the input
connection had timed out during the preceding region work.


## 2026-11-23 - Add TRANSVAAL, KAAP and DURBAN operating regions

Five regions are supported throughout user administration, navigation, dashboards,
Daily Planner input/edit/board/imports, offline queued routes, All Regions,
QuickSend and Ceramic import/assignment/monthly/local reports. Shared UI keys and
labels live in `src/lib/regions.ts`; `convex/regionFields.ts` supplies additive
validators for existing tables and functions. Mobile dispatch reads all five
indexed regions with the same limited projection and assignment login guard.
Existing region keys, stored records, permissions, tariffs and formulas are retained;
no backfill, user reassignment or data migration was run.

Validation: 1,127 tests pass across 70 files (two workers); the first fully parallel
run hit the existing monthly Excel test's 5-second timeout. TypeScript and the
optimized Webpack build pass. Full lint reports zero errors and the same 64 legacy
warnings. Synthetic localhost checks created regional users and imported/assigned
shipments in each new region: one main Planner load, one monthly row and two local
rows each; repeat saves, cross-region selector overrides, admin-only reassignment,
planning imports and dashboard reads were checked. Existing Garden Route report
rows and billing compare unchanged. Convex/React reviews found no changes to auth
semantics, query indexes, schema required fields or component hook order.

The development backend `dev:quixotic-gopher-969` is updated. Production is unchanged,
and this feature has not been committed or pushed. The isolated browser preview
opened, but browser input timed out before the visual interaction check; it is not
marked passed. The pre-existing local customer PDF remains excluded from Git.

## 2026-11-23 - Release approved Ceramic mobile styling and report spacing

The owner explicitly authorized commit and production deployment of the approved
Ceramic mobile design and the earlier driver-column spacing correction. This is
a frontend-only release: no backend/schema update or data migration is required.
The PWA cache is advanced to fleetcore-v90 so installed copies refresh their UI.
The customer rate PDF remains local and excluded from Git.

## 2026-11-23 - Integrate the approved Ceramic mobile design

The Ceramic mobile list and three-step shipment wizard use the approved truck,
landscape, route illustration and pale-blue/teal styling. Cards, progress steps,
fleet selection, delivery ordering and WhatsApp review have scoped styles with
light and dark palettes, readable driver names and a persistent bottom action.
The shared app navigation and desktop shipment workspace are retained.

The mobile send guard uses the existing saved workflow state, requiring another
instruction review after reassignment. Missing fleet choices and invalid WhatsApp
numbers remain blocked with visible guidance. Existing authenticated assignment
mutations, main-load-only Planner behavior and monthly/local reports are unchanged.

Validation: 1,114 tests pass, TypeScript and the optimized Webpack build pass,
and full lint has zero errors with 64 existing warnings. Synthetic browser checks
confirmed search/filtering, both themes, missing-driver blocking, planning-date
saving, saved delivery order and WhatsApp recipient links. The local data audit
still has two assignments/two routes with one main load each and preserved prices.
The browser connection stalled during the optional unsaved-confirmation check;
that check was not marked passed. No real records, backend source, GitHub refs or
production deployment were changed. The earlier driver-column spacing fix is
preserved in this working tree.

## 2026-11-23 - Give report driver names room on screen

Monthly Ceramic and local report previews use a wider driver-name column with
padding and wrapping. Long names expand their row instead of overlapping the
truck column. Spreadsheet export widths, formulas and stored data are unchanged.

## 2026-11-22 - Ceramic Planner, reports and guided driver handoff

Ceramic assignments now synchronize the main load to Daily Planner and retain
assignment snapshots for monthly and local reports. Detected Cashbuild and
George Italtile local deliveries use the main driver and stay out of Planner.
Monthly and local tables support saved editable amounts and template-based
spreadsheet exports. The supplied template layout and formulas are retained.
The main amount editor combines Stops/Drops and leaves local pricing to the
separate local report.

The web workspace guides users from PDF review through assignment, driver
instructions and Send to driver. Saving instructions keeps the same shipment
selected and opens an enabled WhatsApp handoff built from saved values. Users
can use a driver number, enter another number, choose a WhatsApp contact, or
copy the message. FleetCore opens a draft; the user sends it in WhatsApp.

Validation: all 1,114 tests across 69 files pass; TypeScript, targeted lint and
the optimized Webpack build pass. Synthetic browser and data checks verify
handoff, one main Planner load per assignment, report rows and preserved
amounts. See docs/CERAMIC_PLANNER_INTEGRATION.md for implementation details.
This commit does not publish to GitHub or deploy production. The generated
customer rate PDF remains local and is excluded from the commit.

## 2026-11-22 - Approve the merged main production release

The owner explicitly approved deploying the tested merged release after the
initial commit/merge-only approval boundary. The production Convex update is now
active on dependable-quail-107: optional agreement fields and the two tariff
history indexes were added without deleting indexes or rewriting records.
Before/after rate, fuel and Ceramic counts/checksums match. Development is also
updated. FleetCore main Git auto-deployment is restored for the frontend release.

Every remaining remote branch in FleetCore and Ageanalysis is an ancestor of
its repository's main. The combined FleetCore release passes 1,067 tests, types,
lint (0 errors, 64 existing warnings), and its 33-page build. Ageanalysis passes
20 tests, types and its 19-page build. Original Ageanalysis dashboard/build-info
edits remain byte-identical, and generated customer PDFs remain local.

## 2026-11-22 - Consolidate every remaining branch into main

Merged the Ceramic Tiles foundation, customer CSV transfer, Customer Rates Phase
1, the completed grouped PDF layout, and the guarded demo importer/docs. Both
Ceramic shipment tables and the additive tariff-history table are retained.
Ageanalysis's customer-export release is also being merged into its main branch;
its original checkout's dashboard and build-info edits remain untouched.

The integrated release fixes CRLF/CR multiline CSV addresses and passes 1,067
FleetCore tests in 63 files, TypeScript, lint (0 errors, 64 existing warnings),
and the 33-page production build. Ageanalysis's 16 export tests and four calendar
tests pass. Cache v89 refreshes FleetCore clients. Automatic mobile audits remain
read-only: the photo-upload audit requires a manual run and an explicit test URL.

Development backend activation adds rateSheetHistory and its two indexes.
Before/after counts and checksums match for live rates, fuel and Ceramic records
in both development and production. No existing records were migrated or rewritten.

Production deployment is pending explicit approval: automatic approval review
rejected the production backend deployment as outside the commit/merge request.
FleetCore's main Git auto-deployment is held in vercel.json so a new frontend
cannot be published against the old backend. Production remains on the previous
working release. A full production ZIP backup was also rejected; it was not run.
The authorized development backup is kept privately outside the repositories.

## 2026-11-22 - Group customer-rate PDF destinations by loading point

The PDF now groups destinations under a shaded loading-point heading instead of
repeating the origin on every rate line. Ceramic's two divisions use the full
bold uppercase headings KRUGERSDORP + VEREENIGING and BABALEGI + KRUGERSDORP +
VEREENIGING. The heading repeats on continuation pages and always stays
with at least one destination. Other loading points use their full names, with
wrapping for long section headings. Destinations and SP labels wrap within their
column, and measured section/row heights keep the notes and footer fixed.

This also removes the old 30-character route truncation and the pagination bug
that drew only 20 of each 21-row slice. The revised Ceramic PDF is six pages and
contains all 105 destinations, including all 37 SP entries. All 315 rate amounts
match the stored calculations; the 300 amounts present in the supplied PDF are
preserved, and five formerly omitted routes are restored. Rendered pages and
geometry checks confirm readable headings, no clipped destination text, and no
orphan section headings.

Validation: 1,022 tests across 62 files, TypeScript, and targeted PDF lint pass.
This is a local frontend fix; no database records or production deployment were
changed.

## 2026-11-21 - Customer-transfer frontend release preparation

The owner explicitly authorized GitHub and production updates for the customer
CSV transfer. The release incorporates the existing live FleetCore source
228a674 (plus its production-release documentation) before applying the transfer
change, retaining Ceramic Tiles and the current calendar. Customer Rates Phase 1
remains separate and is not part of this release. No Convex schema/function or
backend dependency difference exists against the current live source.

The final release passes 1,019 tests in 62 files, TypeScript, repository lint
(0 errors, 64 existing warnings) and the local production build (33 pages).
Service-worker cache v88 refreshes installed clients. The production customer
import endpoint on dependable-quail-107 was verified to reject an invalid
session, without writing records. This release needs only a Vercel frontend
build using the project's existing production environment.

Ageanalysis's export release is based on its live 8eff71e source, preserving the
payment calendar. Its 16 exporter tests, four calendar tests, TypeScript, feature
lint and production build pass; cache v6 is released. Existing dashboard and
build-info edits in the original local checkout remain untouched. The production
Ageanalysis backend remains ardent-lyrebird-333. No real customer list is exported
or imported by release verification.


## 2026-11-21 - Customer list transfer from Ageanalysis

Ageanalysis Customers now exports its full customer master list as a dated,
17-column CSV compatible with FleetCore's existing admin importer. The file
includes blocked status, contact information, delivery/postal addresses, aliases,
COD and tax reference. It excludes balances, payments, credit limits and tariffs.
Search and filters in Ageanalysis do not restrict the export.

FleetCore's import dialog and transfer documentation now identify the exact
Customers -> Export CSV step. A synthetic fixture produced by the actual
Ageanalysis exporter verifies field mapping, quoted/multiline text, Unicode,
leading-zero identifiers, blocked-to-inactive mapping, existing-customer
preservation and repeat-import skipping. The importer remains add-only and
admin-only; no schema or backend function changes are needed.

This work is local only. No real customer list was transferred and no app or
backend was deployed. Existing Ageanalysis dashboard/build-info edits are
preserved. Customer Rates work remains on its separate feature branch/PR.

Verification: all 16 Ageanalysis exporter tests and 955 FleetCore tests pass.
Both TypeScript checks and production builds pass; Ageanalysis was built in an
isolated copy to preserve its tracked build-info file. Changed-file lint passes.
Real browser export with a search active still downloaded all three synthetic
customers; uploading that exact file imported two (one inactive), skipped the
existing customer, and a second selection offered no further imports. Both
consoles were clean. Final API audits confirm all source records, existing target
customers, Planner, fuel and tariffs remain unchanged.



## 2026-11-20 — Web shipment deletion released

The authenticated desktop Imported shipments table now has a red Delete action.
Confirmation names the shipment and explains permanent removal of all revisions,
archived PDFs and saved instructions from both web and mobile. Cancel receives
initial focus; Cancel/Escape perform no write. While deleting, controls cannot
submit twice or close the dialog. Failures stay visible in the confirmation;
success removes the row through the reactive query and clears its local drafts.

ceramicTiles.remove requires a valid Operations session and server-resolved
region. Anonymous mobile access still has only the original four dispatch APIs.
The version and updatedAt captured when confirmation opens must match, preventing
deletion after a newer import or another dispatch edit. The atomic mutation uses
bounded indexed revision reads (max 500), deletes those revisions and the active
record, and deletes each distinct PDF only when no other shipment references it.
The new by_storage index supports that check. Shared fleet records are untouched.
An operator can import the shipment again after removal; old history is not restored.

Verified development target quixotic-gopher-969 remotely before sync. API/schema
sync passed, including the new storage-reference index. The full suite passed:
1017 tests / 62 files, including 62 Ceramic Tiles tests and 9 deletion boundary
cases. TypeScript, lint and local production build (33 pages) passed. Synthetic
Chrome verified Cancel/Escape, safe focus, errors, locked loading, exact stale
version/timestamp arguments and target-only removal, with no browser errors.
The actual development endpoint rejects missing arguments. No real shipment was
deleted in testing. After explicit owner approval, the remotely verified
production backend dependable-quail-107 was updated with the new mutation/index,
and source 228a67496c49f5e42c198981c02a82a8da9543aa was released to fleetcore.
Deployment dpl_3sCv4wKpbj3q4NG5j5HTtmZ3cfkW is READY and serves
https://fleetcore-mu.vercel.app. Signed-out Chrome verified the live deletion
bundle/expectedUpdatedAt guard, cache v87, public mobile dispatch (no Delete),
and protected Operations/desktop login gates, with no browser errors. HTTP
anonymous/missing-token deletion attempts were rejected; authenticated diagnostics
confirmed the handler's invalid-session denial (production HTTP hides details).
The release runtime scan found no error/fatal Vercel logs. Live verification
performed no successful record writes or real deletions. Actual deletion with a
valid operator login was exercised only against synthetic services/handler tests;
no destructive live acceptance check was performed. Main remains unmerged.

## 2026-11-20 — Release explicitly public mobile Ceramic Tiles access

The owner explicitly selected open access: anyone with the app link may view
Ceramic Tiles shipments and change dispatch assignments/instructions without an
Operations account. This is a scoped exception to the regional signed-in mobile
flow, not an authentication bypass for general Operations.

Added ceramicTilesMobile with exactly four public functions: list, fleetChoices,
assign and saveDriverInstructions. Reads cover the existing two regions with
bounded indexed shipment queries. The dispatch projection excludes file hashes,
creation/import metadata and original-PDF/archive links; fleet results contain
only assignment/contact fields. Writes can change only Ceramic Tiles assignment
or notes/order, require the expected current version, validate existing fleet IDs
and complete stop permutations, limit notes and record public:ceramic-mobile as
the server-owned actor. No public import, delete, history or fleet-edit APIs exist.
Existing token/region checks on authenticated Ceramic Tiles and other modules
are unchanged. The exact mobile Ceramic Tiles route is public; the desktop
importer and other Operations routes still require sign-in. The mobile wizard
uses the new public endpoints for guests and signed-in users alike, across both
regions, without client role/session/region claims. Cache v86 is live.

Development target was remotely verified before sync/codegen and the functions
are active there. Public anonymous development reads succeed; the returned field
projection is checked and unexpected role arguments/old protected reads are
rejected. The full suite passes: 1008 tests in 61 files, including 53 Ceramic
Tiles tests and 11 public handler/validator boundary tests. TypeScript, targeted
lint, repository lint (0 errors, 64 existing warnings) and local production build
pass. Synthetic real-shell guest browser checks cover no-login entry, both
regions, token-free assignment/instruction calls, failures, version review,
ordering/persistence, recipients, short/narrow scrolling and desktop login gates.

The owner then explicitly approved production release. After remote target
verification, production Convex dependable-quail-107 was updated and source commit
5ec5dfe007669512874680d971c0d27d702b558e was published to the fleetcore project.
Deployment dpl_9vPMzHVafJXQWLmB37LXJzGfRiSe is READY and serves
https://fleetcore-mu.vercel.app. Signed-out Chrome verified mobile tile entry,
shipment/fleet reads and assignment selectors, no horizontal overflow, protected
Operations and desktop importer login gates, and live cache v86. Anonymous API
checks verified the dispatch projection and rejection of unexpected role claims
and invalid-session protected import previews. No browser errors or production
error/fatal runtime logs were found in the release verification window. No real
shipment records were edited and no messages were sent. GitHub Actions remains
unverified because jobs fail before runner assignment; local gates and the
Vercel production build passed. The branch is not merged into main.

## 2026-11-20 — Implement the guided mobile dispatch workflow

Replaced the single long mobile shipment page with Truck & driver, Stops, and
Review & send steps. Existing assignments appear in a compact summary with
Change controls; Next saves an edited assignment before advancing. Stops uses
Loading/Deliveries tabs, compact draggable rows, on-demand Move menus and
expandable delivery addresses. Next saves ordering and the reviewed version.
Back preserves draft values and the selected stop tab. Failed saves stay on the
current step with an error; navigation and sending are gated while saving.

A bounded step-content area owns scrolling while the action footer stays visible
inside the real Operations layout. The review step shows an assignment/route
summary, expandable readable message and safety/extra notes, and inline system
or manual WhatsApp recipient fields. Notes edited during review must be saved
using the footer before WhatsApp becomes available. Saved text matches the server
trim so trailing spaces do not leave the send action blocked; a desktop edit made
during an in-flight save is preserved. No automatic sending occurs.
A newer shipment version resets the wizard and requires another saved review.
Leaving with unsaved edits asks before abandoning them. Mobile manual recipients
remain per draft and do not change driver records.

Shared useCeramicInstructions retains the desktop/mobile message/save/version
contract; shared recipient fields and a tested pure URL helper retain the existing
desktop recipient dialog. No backend schema/function or deployment change is
needed. The desktop PDF importer and calendar are unchanged. Cache v85 refreshes
installed apps for the new flow.

Validation: 997 tests in 60 files (42 Ceramic Tiles tests), TypeScript and repository
lint pass (0 errors, 64 pre-existing warnings); the local Next.js production build
passes. Actual-AppShell/Operations Chrome checks cover sign-in return, filters,
assignment/save failures, compact tabs/detail disclosure, Move controls and touch
dragging, Back/draft preservation, exact Copy/WhatsApp text, recipient choices,
notes-save gating, reopen/persistence, new-version reset/review, regional saves
and the retained desktop uploader. Pinned actions, long unknown-town/warehouse
and six long deliveries, wheel and finger scrolling, and 320/390/430px widths are
verified. Light/dark screenshots reviewed. Existing desktop drag/cancel/order
and recipient dialog checks pass. Synthetic services only; no real shipment,
contact or WhatsApp message was changed by verification. Release status is on PR #1.

## 2026-11-20 — Choose a WhatsApp recipient before dispatch

Open WhatsApp now asks the dispatcher whether to use the driver's system number
or choose manually. Manual mode accepts another WhatsApp number for this draft,
or can stay blank to select a contact inside WhatsApp. A missing/invalid driver
number no longer prevents manual handoff. The system number is displayed clearly;
manual choices do not update it or persist to a driver or shipment record.

The shared web/mobile picker is a native modal with focus handling, Escape and
Cancel, an opaque themed surface, 44px controls and bounded phone scrolling.
Every opening resets the recipient choice. Existing assignment/save/version
review gates and the exact instruction message remain intact. Only a draft is
opened; the operator must review and press Send in WhatsApp. Service-worker
cache v83 refreshes installed apps. No backend change is needed.

Validation: 35 feature tests, targeted ESLint and TypeScript pass. Chrome covers
saved/local/international/manual-contact recipients, invalid numbers, missing or
invalid system numbers, reset/cancel/Escape, 320px modal scrolling and dark/desktop
views. It checks exact draft text and that no contact or shipment writes occur.
Existing real Operations-shell scrolling, mouse/touch/keyboard ordering and
save/reopen regressions also pass with synthetic services. No real message was
sent. WhatsApp's documented message-only link supplies its native contact chooser:
https://faq.whatsapp.com/5913398998672934/.
The production build and release status are recorded on the PR.

## 2026-11-20 — Fix mobile stop-card text alignment

Long pickup town, warehouse and destination names were squeezed beside the
Up/Down controls, wrapping into very narrow vertical columns. On phone widths,
stop cards now reserve a full label row and put the controls beneath it. At
larger widths the controls remain inline. Labels use 14px text with 20px line
height, top alignment and normal word wrapping; drag handles and phone move
buttons have 44px touch targets. Service-worker cache v82 refreshes installed
apps for this follow-up production update. Shipment ordering and message
content are unchanged; no backend deployment is needed.

Validation: 35 Ceramic Tiles tests and targeted ESLint pass. Chrome checks with
long unknown-town/warehouse and delivery labels at 320, 390 and 430px verify
wide text, controls below labels, 44px grips and no horizontal overflow. Light
and dark screenshots reviewed. Mouse/touch dragging, invalid cross-town drops,
Escape cancellation, keyboard buttons and save/reopen still pass. The actual
Operations shell scroll/dispatch regression also passes with synthetic data.
The production Vercel build and post-release result are recorded on the PR.

## 2026-11-20 — Authorize the live Ceramic Tiles release

The user explicitly requested the production update. The live fleetcore Vercel
project and domain were verified; its production NEXT_PUBLIC_CONVEX_URL points
to dependable-quail-107, independently confirmed by the authenticated Convex
management API as the default production deployment of fleet-backend. Development
remains on quixotic-gopher-969. The previous production Vercel deployment was
recorded for rollback. The release adds the Ceramic Tiles backend/schema there
and builds this reviewed commit using the existing production environment.

Bumped the service-worker cache to fleetcore-v81 so installed mobile apps detect
the release and replace older cached assets. The existing worker update flow
reloads open clients after clearing an older cache. No shipment records are
copied from development into production; import PDFs through the live web app.
The release uses the fleetcore project only. Its separately linked fleet-core
project and the live photo-upload audit are excluded from this release path.
See the PR release status for the actual deployment and post-release results.

## 2026-11-20 — Prepare Ceramic Tiles feature branch for review and release

Prepared the accumulated PDF-reader, compact WhatsApp, persistent drag ordering,
mobile dispatch and preserved calendar workspace changes for a feature-branch
commit and GitHub push. Expanded feature CI to cover all source/backend paths,
the full regression suite, repository lint, TypeScript and a production build.
CI compilation uses a non-live placeholder Convex URL and performs no deployment.
Updated Next.js and its ESLint config from 16.1.7 to 16.4.6 after the
registry audit identified critical advisories. Updated SheetJS from the stale
npm version to the vendor-published 0.20.3 tarball and applied compatible
lockfile security patches (no forced upgrades). The React hooks ESLint plugin
is pinned to the existing 7.0.1 baseline, preserving the locked legacy lint
behavior rather than introducing new rules across planner/admin screens.
The post-fix runtime audit reports 0 critical, 0 high and 2 moderate findings
(UUID/ExcelJS). ExcelJS uses UUID v4; the advisory covers v3/v5/v6 with supplied
buffers. No major downgrade or API override was forced. The remaining findings
stay recorded for release review; CI rejects high/critical runtime advisories.
SheetJS round-trip verification
against the actual template retains five sheets and all 14,029 formulas while
writing synthetic rows and metadata. See vendor guidance:
https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw
and https://docs.sheetjs.com/docs/getting-started/installation/nodejs/.
No customer PDF, environment file, credentials or local QA fixtures are included.
Original calendar backups and stashes remain available locally.

Release verification: 990 tests in 59 files pass; repository lint exits 0 with
64 pre-existing warnings; the local production build including TypeScript and
all 33 pages succeeds. Existing synthetic browser checks cover the real mobile
shell's scrolling, region-free screen, touch ordering, assignment, version
review, protected login return and manual WhatsApp draft. Real authenticated
import/history/archive flows and a physical-phone pass remain release gates.
The live-site audit is deliberately not run because it edits driver photos.

This prepares the feature branch and existing draft PR, not a production release.
Before a production rollout, verify the actual live frontend/backend mapping:
the old mobile-audit notes describe the live site using a development Convex
backend. Require scoped release permission and complete real workflow checks
before changing live deployment settings, syncing production, or merging main.

## 2026-11-20 — Fix clipped mobile Ceramic Tiles scrolling and remove region selectors

The Operations route layout wraps its content in a bounded overflow-hidden
container. Reproduced the reported failure with the real OperationsLayout and
Navigation: the dispatch page expanded to its content height while its parent
clipped it, so native wheel scrolling left both main elements at scrollTop 0.
The earlier isolated mobile harness omitted that route wrapper and missed this.

MobileCeramicTiles now owns a bounded, full-height overflow-y-auto scroll area
with min-height 0. Opening a shipment or receiving a newer version resets this
scroll area itself. Removed the page region selector and hid the global mobile
header region selector only on Ceramic Tiles. Admins combine the existing two
server-authorized regional shipment queries without a selector; regional users
continue to query their own server-enforced scope. Assignment/instruction saves
use the selected shipment's actual region. Other modules' region controls and
the desktop importer remain unchanged; no backend deployment was needed.

Validation: native mouse-wheel and finger-swipe scrolling reach the lower Save
instructions/WhatsApp area inside the real AppShell + OperationsLayout + actual
Navigation. The same Chrome harness verifies no page/header region selectors,
admin access to both authorized regions, correct scope for an Eastern Cape
assignment, regional-user restriction, touch drag ordering, save/reopen,
WhatsApp text, live version review, protected sign-in return, 320px layout and
retained desktop upload. Synthetic records only; no external requests or real
shipment edits. Screenshots reviewed. All 990 tests, changed-file ESLint,
TypeScript and local Next.js build pass. Local changes remain uncommitted;
production was not modified. Refresh the localhost side preview to retest.

## 2026-11-20 — Mobile Ceramic Tiles dispatch integration

Added a dedicated Ceramic Tiles tile between Operations and QuickSend on
/start. Phones use a dispatch-only view of the same authenticated, region-scoped
shipment/fleet queries used by the web importer. PDF upload remains on the
web/desktop view; no separate mobile shipment or fleet copies are created.
Mobile cards default to Unassigned (including partially assigned shipments),
with Assigned/All tabs and shipment-number search. Cards show shipment/version,
pallets, driver and truck. Select a card, choose the existing truck/driver,
save the assignment, drag pickup/offload order, save instructions, and review
Copy/Open WhatsApp. The existing shared ordering/message components are reused.

Ceramic Tiles is mobile-allowed but remains protected. Opening the tile as a
guest returns to it after the existing sign-in. The redirect destination is
captured before authentication and constrained to the known internal route.
A newer shipment version is flagged for review; mobile requires an explicit
instruction save before opening WhatsApp. The optional reviewedVersion marker
records the reviewed version. expectedVersion is checked by the authenticated
save mutation, rejecting stale saves before any write. Older clients preserve
the marker without marking an unseen revision reviewed. A version change
reopens the latest dispatch data at the top of the phone screen.

Validation: 990 tests across 59 files, including 35 Ceramic Tiles tests;
changed-file ESLint, TypeScript and local Next.js build pass. An isolated Chrome
flow uses actual AppShell, start/login pages and the responsive Ceramic Tiles
page with synthetic services and blocked external requests. It checks tile
order, protected sign-in return, no mobile uploader, shared reactive records,
assignment gating, touch ordering inside the app shell, save/reopen, exact
Copy/WhatsApp text, live version review, newly web-imported records appearing,
admin/regional region behavior, 320px layout and retained desktop uploader.
Phone screenshots were visually reviewed. No real shipment was changed or
WhatsApp message sent. The small optional review schema/mutation synced to the
remotely verified development deployment, with expectedVersion visible in remote
metadata and invalid sessions denied. Post-sync TypeScript passes.

All existing local calendar, PDF and dispatch edits remain preserved, with a
pre-sync backup under .git/codex-backups. Changes are uncommitted and not pushed.
No production deployment or Vercel publishing was performed. Installed apps
pointing at production need a separately authorized release; a physical-phone
check against the chosen development environment is still recommended.

## 2026-11-20 — Drag-and-drop Ceramic Tiles stop ordering

Added grip handles to pickup towns, warehouses and delivery stops using the
existing @dnd-kit/core dependency. Drag a grip with a mouse or touch to move a
stop directly to another position. A floating label follows the drag and valid
drop targets are highlighted. Warehouses stay within their town; towns and
offloads have separate drop zones. Dropping updates the numbered message
preview; Save instructions uses the existing persistent order contract.
Escape cancels without changing order. Up/Down buttons remain for keyboard
access and Reset to PDF order remains available. Touch dragging is confined
to the grip so the rest of the editor can still scroll normally.

Validation: 982 tests across 57 files, including 29 Ceramic Tiles tests, pass;
changed-file ESLint and the local Next.js build pass. Chrome tests perform real
mouse dragging for all three lists, reject cross-town warehouse drops, cancel
with Escape, reorder using keyboard buttons and drag with actual emulated touch
events on mobile. Synthetic saves survive reopening, the WhatsApp draft matches,
reset persists, and desktop/mobile screenshots were reviewed without browser
errors or horizontal overflow. No real shipment was reordered or message sent.
No dependency changes or backend/production deployment was needed. Previous
calendar, PDF-reader, message-format and saved-order changes remain intact.

## 2026-11-20 — Editable Ceramic Tiles loading and offloading order

Added a Loading & offloading order editor at the top of Driver instructions.
Use Up/Down to reorder pickup towns, warehouses within a town, and individual
offloads. The numbered WhatsApp preview follows each change immediately.
Reset to PDF order restores source ordering; Save instructions persists the
chosen order for that shipment and enables the saved WhatsApp draft.
Same-name delivery stops show address detail and remain separate.

Saved order is an optional driverInstructions.stopOrder field, using stable
collection labels and delivery references rather than array positions. Existing
shipments default to PDF order. Revised PDFs keep surviving preferences, remove
stale stops and append new ones. Older clients saving notes preserve the order.
The authenticated mutation validates complete permutations and denies missing,
duplicate or foreign stops and out-of-scope access. No snapshot, PDF history,
vehicle assignment or reporting behavior changes. Optional schema/functions
synced successfully to the remotely verified development deployment only.

Validation: 981 tests across 57 files, including 28 Ceramic Tiles tests, pass.
Tests exercise the actual save handler with a mocked database, permissions,
invalid permutations and backward compatibility. TypeScript, changed-file lint
and local Next.js build pass. Isolated Chrome tests with synthetic data cover
all three move controls, live preview, save/reopen, matching WhatsApp text,
reset persistence and mobile/desktop layouts; screenshots were reviewed with
no horizontal overflow or browser errors. Remote metadata confirms the saved
order arguments; an invalid request is rejected. No real shipment was reordered
or message sent during verification. Existing local work is preserved; nothing
was pushed to GitHub or deployed to production.

## 2026-11-20 — Compact Ceramic Tiles driver message

Replaced the report-style WhatsApp draft with dispatch's requested format:
uppercase driver name, actual truck registration, truck fleet number (no
trailer information), shipment number and pallet total, four specified SOS
notices, town-grouped numbered collections, numbered offloads and the closing
PLEASE TRAVEL SAFELY message. Collection warehouses are deduplicated within
each town; offload order and distinct shipment stops remain in source order.
Known warehouse labels are shortened without fabricating unknown locations.
Order details, weight totals, delivery references and dates remain in the
shipment record but are omitted from the compact draft. Custom extra notes
remain included. The previous unedited standard notices refresh to the new
four notices; custom saved safety text is preserved. Refresh/reopen instructions
and save if prompted before opening the WhatsApp draft.

The authenticated fleetChoices response now includes truck registration with
an explicit return validator, truck fleet-number fallback and bounded fleet
reads. No vehicle assignments, trailers or database schema were changed.
Synced to the remotely verified quixotic-gopher-969 development deployment.
Remote metadata confirms registration in the return contract and an invalid
session still fails authorization. Production was not targeted.

Validation: 973 tests across 56 files, including 20 Ceramic Tiles tests;
TypeScript, changed-file ESLint and local Next.js build pass. An isolated Chrome
check of the actual instructions panel verifies the new header, old-default
migration, preserved dispatch notes, saving, Copy and matching WhatsApp link
text with synthetic data and external requests blocked. No real records were
edited and no messages were sent by verification. All changes remain local
and uncommitted; existing calendar work and PDF-reader fix remain intact.

## 2026-11-20 — Fix PDF reading in Webpack development

A selected PDF failed before review with Object.defineProperty called on
non-object. Reproduced using a generated, redacted shipment PDF in Chrome
against Next.js 16.1.7 Webpack. The unminified PDF.js webpack entry triggers an
upstream Webpack runtime collision. The reader now lazy-loads the equivalent
pinned minified PDF.js entry and creates its matching bundled module worker.
Document extraction stays on the device; there is no CDN or backend change.
Updated the TypeScript module declaration to match the new import.

The same actual PDF/worker browser check now extracts shipment SH00123456 v5,
two orders and 2.75 pallets, including repeated reads with the shared worker.
TypeScript, changed-file lint and all 968 existing Vitest tests pass. Local
build verification also passes. The user's original PDF was not available in
this test; retry that PDF after refreshing and removing its failed batch entry.
No import confirmation, record write, message sending or deployment occurred.

## 2026-11-20 — Activate Ceramic Tiles in verified development

With explicit permission for development only, verified the local Convex URL
against the authenticated management API: quixotic-gopher-969 is a development
deployment in fleet-backend. Ran activateCeramicDev.ps1 with
-SkipNpmInstall -DeployToDevelopment after backing up and stashing the calendar
work. The script passed 15 Ceramic Tiles tests, TypeScript, targeted ESLint and
a local Next.js build, then synced the development functions/schema and added
the three Ceramic Tiles indexes. Code generation and post-sync TypeScript pass.

Remote metadata confirms all eight Ceramic Tiles public functions, including
list and fleetChoices. Read-only calls to both queries with an invalid token
reach the deployed handlers and correctly deny access. The missing-function
error is resolved at the connected development backend. No import, assignment,
PDF upload or WhatsApp message was performed during verification; authenticated
end-to-end feature testing remains outstanding. Production was not targeted.
All six calendar files were restored and compared with their pre-sync backups.
Original and reconciled stashes remain retained. No GitHub push was performed.

## 2026-11-20 — Reconcile saved calendar workspace with Ceramic Tiles branch

Restored the four saved calendar edits on the Ceramic Tiles feature branch.
The birthday page opens the saved Timeline workspace, with desktop search,
today/7-day/30-day summaries, weekday and turning-age details, and the existing
mobile pagination. A Timeline/Calendar switch retains the branch's month grid,
metrics dashboard and CSV export. Only the selected view mounts and subscribes
to its existing birthday queries. No backend functions or configuration changed.

The restored timeline lives in BirthdayTimelineWorkspace.tsx with its own
scoped stylesheet; the branch calendar and metrics remain in page.tsx. The
shared birthday helper retains the optional birthYear field. Desktop results
render in full, with readable card heights and scrolling rather than a fixed
99-record limit. The original stash and byte-for-byte backups remain intact.

Validation: TypeScript, changed-file ESLint, all 968 Vitest tests and a local
Next.js build pass. An isolated Chrome harness using synthetic data verifies
105 desktop records, search/clear, filters, month navigation, age details,
mobile pagination reaching all 105 records, breakpoint changes, short-screen
overflow, switching views, metrics, CSV export and loading state. Screenshots
were visually reviewed; no browser errors or external requests occurred.
This is local UI verification, not an authenticated backend integration test.
Changes remain uncommitted; nothing pushed or deployed.

## 2026-10-29 — Desktop birthday workspace

The `/calendar` screen now has a two-column desktop workspace at 768px and
wider: summary tiles for today, the next 7 days and the next 30 days, search by
driver name, a persistent filter rail, and a responsive card grid that shows the
whole selected period without pagination. Cards also show the weekday and the
age the driver turns. The existing mobile timeline, pagination and layout are
unchanged.

Validation: TypeScript, changed-file lint, the production Next.js build and the
full Vitest suite (53 files, 953 tests) pass.

## 2026-11-21 - Customer Rates Phase 1 acceptance verification

Verified against an isolated anonymous Convex backend on local ports 3218/3219,
using a temporary source copy and synthetic data only. Deployed the pre-feature
schema, seeded a legacy tariff plus Planner/fuel sentinel records, then applied
Phase 1. The schema upgrade and final preservation audit left those records
exactly unchanged. No existing cloud deployment or real business data was used.

Eleven integration checks pass: default/customer/fixed agreements, session and
admin checks, persisted lane dates, stale/no-op/invalid rejection, runtime return
validators, indexed history pagination, retained history after synthetic card
removal/recreation, and browser-save persistence. Real desktop-browser checks
cover login gates, 45% defaults, 60% customization, individual dates, save/reopen,
zero/invalid composition, fixed rates, legacy 50% calculations, older history and
concurrent editing. A downloaded fixed-rate PDF was extracted and visually
rendered: all three monthly tariffs remain R 1 000,00. Only the two deliberately
triggered stale-save errors appeared in the browser console.

Browser verification found that stale-save messages included Convex's request
wrapper/stack. The backend now sends that expected error as a ConvexError, and
the editor displays its data message. A regression test covers the message.

Final checks: 995 tests across 54 files, TypeScript and the local production
build pass. Repository lint has 0 errors and 64 existing warnings. The isolated
acceptance services were stopped after verification. Feature-branch automatic
Vercel deployments are disabled in vercel.json for this code-only GitHub handoff. Production remains unchanged;
no cloud Convex sync, real-record mutation, migration or release was performed.

## 2026-11-21 — Customer Rates automation Phase 1 (local only)

New customer rate sheets default to a 45% fuel-linked agreement. Admins can set
a customer-specific composition from 0 to 100%, or choose a fixed-rate agreement
that ignores fuel movements. The existing signed percentage, chronological
compounding and cent-rounding helpers are unchanged. Existing sheets without an
agreement keep their original recorded fuel composition and sheet-date baseline
until an admin explicitly selects a new agreement; there is no data backfill.

Fuel-linked and fixed agreements support an individual effective date per lane,
with a blank date falling back to the customer effective date. The editor retains
stored lane dates on save. Screen and PDF use the same lane-aware calculation;
changes on the baseline day are already included, and earlier months stay blank.
Fixed rates can be calculated without fuel history.

Each rate save or default-unit change atomically preserves an immutable tariff
snapshot with its effective dates, lanes, starting amounts, unit, agreement,
composition, notes, revision and actor. The first edit also records the previous
card, including legacy data. These are historical starting tariffs, not a second
set of recalculating monthly totals. Removing/recreating a live card retains the
history, available through an admin-only, indexed, paginated read-only panel.
No-op and rejected saves add no history. The new editor sends its accepted
revision on save/delete to reject stale edits; legacy callers remain compatible.

Schema additions are optional on existing cards and introduce a separate history
table. Daily Planner routes, fuel records, customer data and region enforcement
are unchanged. This work is local on feature/customer-rates-phase1; no Git push,
Convex sync, migration, data write or production deployment was performed.

Validation with the branch lockfile dependencies: all 994 tests in 54 files pass
(953 baseline tests plus 41 regressions); TypeScript and the local Next.js 16.1.7
production build pass (32 pages). Changed-file lint is clean. Repository lint
passes with 0 errors and the same 64 existing warnings. Git diff --check passes.
No live-backend or browser interaction test was run. The checkout was clean
before switching; the separate attached checkout and its edits were untouched.


## 2026-10-29 — Mobile install button and clearer driver phone validation

Mobile now has a dedicated **Download FleetCore** action in the top bar and on
`/start`, with a custom install dialog for Android/Chrome, iOS Safari and
in-app browsers. `beforeinstallprompt` is captured before hydration so the
native install prompt can be deferred to the button. The PWA cache advances from
v79 to v80.

Adding or editing a driver's additional phone numbers is now validated in the
admin form before the mutation runs. Duplicate numbers are reported inline and
name the conflicting number or primary number (for example, local `082…` and
international `+27 82…` entries are treated as the same number). The Convex-side
validation is unchanged.

Validation: TypeScript, changed-file lint and the full Vitest suite (53 files,
953 tests) pass. GitHub push and production deployment are part of this handoff.

## 2026-10-28 — Production release: desktop layouts and comma amount entry

Both fixes below are live at https://fleetcore-mu.vercel.app. Vercel deployment
`dpl_5BSwoCDufAsPyq3BUeDr7id5cSnQ` is READY and assigned to that production domain.
The installed-app cache advances from v78 to v79.

Release validation: 210 combined regression tests and the complete local and
Vercel builds pass. Live-bundle browser checks verify desktop QuickSend, restored
Fuel history/chart, all five mobile QuickSend styles, the mobile date picker,
decimal-comma entry and simulated route-save payloads. Real backend traffic was
blocked during interaction tests; no records were created or changed. The
existing production Convex deployment remains connected, with no backend push.
The initial deployment runtime error/fatal-log scan returned no entries.

Published the reviewed local source through the connected Vercel integration.
The base Git commit remains `70e4809`; release changes are still uncommitted in
the local working tree and have not been pushed to GitHub. Preserve and commit
these changes during the next requested GitHub handoff.

## 2026-10-28 — Preserve decimal commas in the Sheets new-route Amount cell

The new-row Amount input now keeps its raw text while typing instead of
rewriting every keystroke from a rounded numeric total. Decimal commas, points,
trailing zeros and pasted ZAR amounts remain editable. Existing amount-to-rate
conversion and save payloads are unchanged. Changing quantity, rate or rate type
returns the cell to its calculated total; save, Clear and Escape reset its text.

Validation: 43 sheet/helper tests, TypeScript and changed-file lint pass. An
isolated browser check verifies incremental comma entry, backspace, trailing
zeros, formatted ZAR paste, quantity/rate edits, simulated Enter-save payloads,
and clearing after save/Escape. All backend traffic was intercepted; no real
routes were created. Deployed in the production release above; not pushed to GitHub.

## 2026-10-28 — Separate desktop QuickSend and Fuel layouts from mobile

The Fuel Composition desktop tab again renders the existing full overview,
trend chart, monthly comparison and price history from the management screen,
including its existing admin access requirement. Mobile keeps the public
recorded-date comparison and its date picker. Both management entry points use
the same existing component; backend calculations and saved records are unchanged.

QuickSend now has a desktop workspace with fleet selections, inline week fields
and notes beside the preview and share actions. It follows the web theme and
uses the available width. The five saved phone styles and fixed-height mobile
workspace apply only to mobile. Both layouts retain the same message state,
formatting, fleet queries and sharing behavior.

Validation: 167 focused tests pass, including desktop/mobile regression cases;
TypeScript, changed-file lint and a local production build pass. Isolated Chrome
checks with synthetic query responses verify fleet selection, generated messages,
week fields, notes, desktop history, all five phone styles and the mobile date
picker without browser errors or backend writes. Local changes only; not pushed
or deployed at initial implementation; now deployed in the production release above.

## 2026-10-26 — Mobile visual release

Release includes Performance dashboard, Sheets timeline, opaque Operations menu
and the road/map splash with tap to skip. Service worker cache advances to v78.
All 933 tests pass across 51 files. No backend functions or stored data change.

## 2026-10-26 — Mobile Sheets timeline

Implemented the selected timeline concept with fleet-number markers connected
within each date group. Route cards show driver, computed status, client, journey,
revenue and existing load/trailer/km metadata. Existing filters, sorting, region
control and detail/edit panel remain connected. No illustrative times are added.
Long names and registrations wrap on narrow phones. Local only; not deployed.

## 2026-10-26 — Performance dashboard mobile layout

Implemented option 4 with completion ring, revenue summary, three compact fleet
metrics and daily revenue bars. Uses existing scoped dashboard queries and date
filters; summary buttons retain route drill-downs. KPIs tab is now Overview.
Desktop layout and other dashboard sections remain available. Empty chart states
and keyboard focus are supported. TypeScript and changed-file lint pass.
Local only; not pushed or deployed.

## 2026-10-26 — Opaque Operations menu

The mobile Operations menu covers the underlying screen with a solid theme
background. Its panel and bottom navigation are opaque too, so the birthday
timeline cannot show through. Operations is highlighted while the menu is open;
closing it restores the current screen tab. Changed-component lint passes.
Local only; not pushed or deployed.

## 2026-10-26 — Tap to skip splash

The splash now has a full-screen tap/click action and a subtle Tap anywhere to
continue hint. The action is keyboard accessible through a native button. Skip
dismisses immediately, cancels pending timers and completes only once; normal
readiness dismissal and timeout recovery remain. Ten focused splash tests pass.
Local only; not pushed or deployed.

## 2026-10-26 — Road and route-map mobile splash

Implemented the approved combined truck photograph and South Africa route-map
splash. Background-only artwork is optimized to a 109 KB WebP; logo, FleetCore
wordmark, tagline and rotating loading ring are live markup. Map nodes pulse
subtly; reduced-motion settings disable decorative motion. Portrait and short/
landscape layouts have responsive branding placement. Desktop skips the overlay.

Removed the previous eight-second animation and dynamic splash-loading gate.
The app now mounts behind an inert, accessible overlay and starts its queries in
parallel. The splash fades after artwork settles and auth is ready, with no
minimum hold. A fallback forces dismissal within roughly 3.3 seconds even if
auth or the image stalls. Artwork errors, duplicate completion and unmount timer
cleanup are covered by regression tests.

Validation: 931 tests across 51 files pass; production build, TypeScript and
changed-file lint pass. Verified the actual 390×844 mobile splash in the browser,
then its transition to sign-in with no browser errors. Follow-up remains local;
not pushed or deployed.

## 2026-10-26 — Fixed-screen mobile release

Release includes fixed-screen QuickSend across all five styles, the custom
FleetCore fuel-date picker, and the paginated birthday timeline. Phone cache
version advances to v77. No backend functions or stored records change in this
release. Validation: 923 tests across 49 files, TypeScript and changed-file lint.
Local logs, connection settings and reference documents stay out of Git.

## 2026-10-25 — Fixed-screen birthday timeline

Replaced the calendar grid and disabled Tasks tab with the chosen Birthday
Timeline. Today, Upcoming (next 30 days, including today), and This month filters
use existing birthday queries. Month browsing remains in the month view. Dated
cards highlight today's birthdays and open existing WhatsApp wish drafts; missing
phone numbers have a clear non-action state. Available photos are retained.

The main screen does not scroll. Page controls keep every birthday reachable,
with three cards per page or two below 560px available height. Query-result
changes clamp the visible page. Dates use Africa/Johannesburg and refresh after
midnight or app focus. No backend or saved record changes.

Validation: 19 birthday/helper tests pass, including month/year boundaries,
same-day birthdays and complete pagination. TypeScript and changed-file lint
pass. This follow-up remains local; nothing pushed or deployed.

## 2026-10-25 — Fuel recorded-date picker

Replaced the browser-native date dropdowns with FleetCore-styled modal pickers.
Each recorded date is a rounded row with the exact price per litre; the selected
row has a teal highlight and checkmark. The panel follows the app theme, scrolls
its own date list, supports Escape/Close and uses native dialog focus management.
Date comparison and composition reset behavior are unchanged. Validation: nine
page/calculation tests, TypeScript and changed-file lint pass. Local only.

## 2026-10-25 — Fixed-screen QuickSend

QuickSend now fits its main workspace to the available viewport in all five
styles. Fleet selectors stay compact; notes and Week Format fields open in
native modal editing panels, retaining their parent form state. The message
preview uses the remaining space and scrolls internally for long messages,
while Copy, WhatsApp and Clear remain in the main workspace. Guided Steps now
shows readiness indicators on the single screen rather than separate pages.
Message First still prioritises the preview above the message-detail controls.
Container-height rules compact the layout for smaller phone windows.

Validation: 14 QuickSend tests pass; TypeScript and changed-file lint pass.
Existing message formatting, backend queries and style preference are unchanged.
This follow-up is local and has not been pushed or deployed.

## 2026-10-25 — FleetCore mobile release

Release combines subcontractor trip details, grouped Operations navigation,
QuickSend's five selectable designs, the exact-date Fuel comparison and preserved
fuel management screen. The installed app's service-worker cache is now v76.
Validation: 915 tests across 48 files and TypeScript pass. Local logs, environment
files and reference PDFs are excluded from the release.

## 2026-10-25 — Fixed Fuel comparison by recorded dates

The Fuel landing page now follows the approved date-focused mockup: exact
recorded From/To dates and per-litre prices, swap action, rand and percentage
differences, editable composition, and estimated rate impact. The main page has
no chart/history or page scrolling. Container-height rules compact the layout
on smaller phone viewports. The Fuel tab label remains short.

Comparison keys are record IDs, so prices on different dates in the same month
remain independently selectable. Defaults use the latest two recorded dates;
one record compares against itself. Missing/deleted selections remain unknown
rather than silently switching records. Composition starts from the To record
and is a local comparison input only; changing or swapping To resets it to that
record's saved composition. Invalid or absent composition never displays a false
zero impact. Calculation uses unrounded endpoint values, not cumulative changes.

The previous full price-management UI is preserved at /operations/fuel/manage,
with a desktop Manage prices link and an empty-state entry point. Existing
admin access checks, backend queries, saved prices and management actions remain.

Validation: 153 Fuel tests pass, including same-month exact-date, reversed,
identical, invalid/missing-record and composition cases, plus page rendering.
TypeScript and changed-file lint pass. Nothing pushed or deployed.

## 2026-10-25 — Fuel phone layout

Shortened the phone tab to Fuel while retaining the full Fuel composition
accessible label. Added a FleetCore teal header treatment and a compact phone
summary: latest price full-width, price change and rate impact side by side.
Month selectors, comparison values and differences now sit beside each other
on phones, with a narrower fallback below 360px. Scoped styling follows the
existing light/dark theme and gives composition inputs normal form affordances.

Below 768px, price history uses expandable date/price cards with the movement
visible when closed. Expansion retains rand/percentage changes, composition,
carried impact, notes and the same existing remove confirmation flow. Desktop
and full-screen views retain the complete history table. No calculation,
query, authorization, record or sort logic changed.

Validation: 144 Fuel tests pass, including three new mobile-history rendering
regressions. TypeScript and changed-file lint pass. Changes remain local.

## 2026-10-25 — Five switchable QuickSend designs

QuickSend now offers Clean Cards, Dark Fleet, Guided Steps, Compact Dispatch and
Message First in the Style selector. All five reuse the same form state, so
switching does not clear fleet IDs, template, week details or notes. Only the
appearance preference is stored on the device; server rendering defaults to
Clean Cards and hydrates the saved choice without a mismatch. Missing/invalid
preferences recover to Clean Cards, and the layout stays usable if storage is
blocked. Existing message formatting and WhatsApp handoff remain shared.

Single selection cards open native modal dialogs with search, current-selection
indicators, empty results, Escape dismissal and browser-managed focus. Guided
Steps requires fleet details before Message and a valid template before Share.
Dark Fleet uses local navy tokens; other styles follow the app's theme. Layout
styles are scoped to QuickSend and respect reduced motion.

Validation: 14 focused layout, preference and message tests pass. TypeScript and
changed-file lint pass. The signed-in browser exposes the new Style control and
Dark Fleet layout. Full interactive browser checks were limited by screenshot
capture failure and ongoing user input; no messages were sent. Nothing pushed
or deployed.

## 2026-10-25 — QuickSend main phone tab

QuickSend is now a direct main phone tab beside Operations, Fuel Composition and
Birthdays, and is removed from the Operations chooser. Its route highlights only
QuickSend. Fuel Composition wraps its label to fit narrow phone screens.

## 2026-10-25 — QuickSend APK message builder in FleetCore

Rebuilt ROWANMEYER/Quicksend's Standard and Week Format message workflows at
/operations/quick-message. Operations on phones now includes QuickSend; desktop
Operations distinguishes it from the existing Transport Reports email page.
Driver, truck and trailer selections use existing FleetCore queries, with search
and a last-known offline cache scoped to the signed-in user. Registrations are
matched by trailer length rather than array order; messages use the personal ID
field, never an internal database ID. Week/load validation, notes, ETA, preview,
clipboard copy, WhatsApp handoff and clearing selections are supported. WhatsApp
requires the user to choose the recipient and send. No backend writes or new
backend functions were introduced. Selection persistence, APK zoom/compact
preferences and native haptics were not ported in this first web implementation.

Validation: six message-format tests pass, changed files pass lint, TypeScript
passes, and the local route returns HTTP 200. No real WhatsApp message was sent.
Changes remain local; nothing was pushed or deployed.

## 2026-10-25 — Three main phone sections

The main phone bar now has Operations, Fuel Composition and Birthdays. Operations
opens a compact chooser for Dashboard, Input, Admin and Sheets; Admin remains
admin-only. Selecting a screen closes the chooser. It can also be dismissed by
tapping outside, the close control or Escape. Existing screens and routes remain.

## 2026-10-25 — Phone Fuel Composition and Birthdays navigation

Phone navigation retains Dashboard, Input, Admin (admin only), and Sheets, and
adds Fuel (Fuel Composition) and Birthdays. The existing fuel page is now allowed
by the mobile route guard; Birthdays opens the existing calendar. Compact tab
padding keeps the six admin tabs usable on narrow phones. Desktop navigation and
backend permissions are unchanged.

## 2026-10-25 — Subcontractor trip details

Subcontractor mode in trip input and route editing now accepts a manually entered
truck registration and driver name, stored on each route using the existing text
fields. Trailer selection is hidden and omitted from subcontractor saves. Changing
between fleet and subcontractor mode clears the vehicle/driver selection to avoid
carrying owned-fleet details into a subcontracted trip. A subcontractor must be
selected before saving. Existing routes and fleet master records are not migrated.

Subcontractor admin cards no longer show linked fleet trucks/trailers. Automatic
subcontractor notes use the trip's entered registration and driver name without
looking up owned-fleet truck registrations or driver phone numbers.

Validation: all 889 tests across 42 files pass, including subcontractor form,
notes, and draft-restoration regressions. TypeScript passes. Changed files have
no lint errors; repository-wide lint still reports existing errors elsewhere.
The production build compiles and typechecks, then stops during prerendering
because this checkout has no NEXT_PUBLIC_CONVEX_URL. Backend and browser save
verification require the deployment connection; nothing was pushed or deployed.

## 2026-10-01 — Sidebar rework and Excel-style sheet entry

The desktop sidebar now carries the truck artwork as a real background layer
(`public/images/branding/alr-truck-sidebar.png`) fading in behind the nav, with
the words *People / Freight / Solutions / Always Further* rendered as markup
anchored to the sidebar floor instead of baked into the photograph, so the
branding holds its position at any viewport height and the truck can be framed
for the truck. Account, region, theme and logout collapse into one icon-only
control cluster with hover tooltips; the account email/role and the region
`<select>` move into popovers portalled to `<body>` (the rail's
`backdrop-filter` makes it a containing block for `position: fixed`).

Sheets gains a manual entry row pinned under the data, aligned to the table's
own columns: type a truck, client, from, to and amount and press Enter to create
a real daily route, with the row re-armed for the next one. Load fields with no
column of their own (qty, unit, rate type, km) sit in a **+ Details** strip, and
the Amount cell back-solves the rate from the quantity. A trailing gutter adds a
per-row delete. Entering Month mode now snaps the displayed month to the selected
single date, so a route added under a specific date is always visible.

## 2026-10-01 — Clients CSV export

Admin → Clients now has an **Export CSV** button next to the importer. It writes
the clients currently shown by the search box and status filter to
`fleetcore-clients_<date>.csv` in the same Age Analysis column layout the importer
reads, so an exported file can be selected again in **Import Age Analysis CSV**
without editing it first.

The export writes `Rekno`, `Name`, `Blocked`, `Contact`, `Email`, `Telephone`,
`Delivery Address 1`, `Tax Reference` and `Note`. Inactive clients export as
`Blocked = Yes`; a full multi-line address goes into a single quoted
`Delivery Address 1` cell; and the customer's own note text is written verbatim to
`Note`. The importer now prefers a non-empty `Note` column over folding the Age
Analysis label columns (Aliases, COD, Mobile, Fax, postal address), which makes
export → import lossless for notes. Existing Age Analysis files are unaffected.

Customers without an account number export with a blank `Rekno` and are reported
in a toast, because the importer skips rows without one. Export changes no data;
importing the file again into the same Fleetcore account skips every existing
customer, as the importer is add-only.

## 2026-09-27 — Automatic monthly customer rates

Customer rates retain their stored starting rates and sheet date. The editor and
PDF subscribe to fuel history and apply each later composition effect in date
order, rounding each step to cents. Saving or correcting a fuel price therefore
updates all customer calculations without a per-customer adjustment or repeatedly
mutating the baseline. The manual diesel-ratio adjustment button is removed.

The PDF always shows three calendar months ending at the latest recorded fuel
month; cells before the starting month remain blank. All earlier applicable
changes still compound even when they are outside that display window. Missing
composition or preceding prices block export rather than inventing a rate.
Long sheets continue on another page instead of silently omitting lanes. The
fuel movement caption now comes from fuel history and correctly labels decreases.

## 2026-09-27 — Development startup uses Webpack

`npm run dev` now runs `next dev --webpack`. Turbopack repeatedly stopped at
`Compiling / ...`; the Webpack development server successfully served `/`.
This is a development workaround; the production build command is unchanged.
On Windows, start from the actual directory casing (`C:\dev\Fleetcore`) to
avoid duplicate-module warnings caused by mixing `Fleetcore` and `fleetcore`.

## 2026-09-27 — Customer rate sheets print as a PDF

The rate sheet editor could show rates on screen only. The rate system's
original scope note said sending a sheet to a customer was "one page of work
once it is actually needed" — it was needed.

A **View PDF** button on the editor opens the printable sheet in a modal:
A4 portrait, one page, bilingual in the same Afrikaans/English convention as
the tax invoice. Fixed zones per the PDF module rules: title and company
header, the customer with their account number, the diesel line the rates are
priced against (dashes for prices never recorded, because R 0,00 claims free
fuel), the lane table with loading point → destination, unit and rate in strict
ZAR format, up to 25 rows with an overflow note, up to three lines of notes,
and the banking footer. The VAT-exclusive convention is printed on the sheet.

The PDF prints **what is on screen**, not what is stored: the reader can lay
out a change — adjust lanes to the newest diesel price, move the date — then
look at the printable sheet before committing anything with Save rates. The
button is disabled while any lane is unfinished or the date is missing.

Split per the module's three layers: `rateSheetBuilder.ts` (data, raw numbers
only, tested), `rateSheetTemplate.ts` (view, absolute positioning, fixed
Y-zones), and the shared `formatters.ts` for every formatted figure. 6 new
builder tests; 811 pass; TypeScript and targeted lint pass.

## 2026-09-27 — Customer rates read the diesel price from the fuel history

The rate sheet's diesel baseline (old → new price per litre) was a dead pair
of columns: saved with the sheet, printed on nothing, maintained by nobody.
The fuel composition page meanwhile records what a litre actually cost on each
effective date. Nothing joined them, so re-pricing a customer after a fuel
move meant dividing every lane rate by hand in a calculator.

They are connected now. The rate sheet editor reads the fuel history and
anchors the baseline to the price in effect on the sheet's lane date (the
newest price dated on or before it), shows the newest recorded price next to
it with the movement since (percent and rand), and offers one button —
**Adjust lanes to R x,xx** — that re-prices every lane by the ratio of the two
prices. The baseline figures save with the rates in the same single write, so
the sheet, its lanes and the diesel they are priced against can never drift
apart. Nothing is written until **Save rates** is pressed; the adjust button
is a preview.

The arithmetic lives in `src/lib/fuel/adjust.ts` as pure functions shared with
`convex/fuelPriceFields`'s `percentChange`, so both pages derive a movement
the same way. A baseline of zero (a sheet never given a price) refuses to
adjust rather than dividing by zero, a rate that is not a readable number is
left untouched for the lane checks to flag, and a zero rate stays zero. 21 new
unit tests; 805 pass; TypeScript and targeted lint pass.

## 2026-09-27 — The date a rate sheet was added can be corrected

The "Date added" on a rate sheet was claimed on the first save and then locked:
`lockAddedDate` refused any later change outright and the editor swapped the
field for read-only text. That protected the date from accidents, but it also
meant a typo on day one — or a customer whose rates were actually agreed a week
earlier — was permanent. The only way out was deleting the whole sheet and
typing every lane again.

The date is now adjustable: the field stays editable for the life of the sheet,
and changing it and saving re-dates every lane on the sheet in the same single
write that saves the rates. `lockAddedDate` is replaced by `settleAddedDate`,
which validates the incoming date like a first claim every time and keeps the
stored one when a save arrives without a date, so omission can never wipe the
field. The one-date-per-sheet design is unchanged — no lane carries a date of
its own, and moving the date moves them all at once.

In the editor the saved date fills the card: it prints large in the same style
as the fuel page's stat cards, with an **Adjust date** button that opens the
field for editing (and a Cancel that puts it back untouched). A sheet with no
date yet goes straight to the field.

The guard-rail that remains is the same one the fuel page uses: a date must be
a real calendar day, and the editor tracks the stored value so changing nothing
is still not a save. Backend date tests rewritten for the new rule; 784 tests
pass; TypeScript and targeted lint pass.

## 2026-09-27 — The rate system is one table and one screen

The rate master had grown to nine tables, a draft, a review screen, an approval
click, a change log, a revert and a PDF delivery flow before anyone could edit a
rate. Only one person does this work and there is no second pair of eyes to sign
anything off, so all of it was ceremony. It is gone.

A **rate sheet** (`rateSheets`) is one document per customer: its lanes with their
rates, notes, effective date and the diesel the rates are priced against. There is
no lane row, no version, no working copy and no change log. Adding a lane,
renaming one, removing one, changing the unit, moving the diesel figure and
editing the notes are all one write, so there is nothing that can drift out of
sync with a snapshot, and the rates are live the moment they are saved.

The page is now one screen: the customer list, and the lane editor it opens.
The Adjust fuel bulk screen, the Send sheets PDF flow, the migrate screen, the
history and revert controls are all removed, along with `rateChanges` and the
nine legacy tables. The nine tables are gone, not left as a fallback - and that
turned out to be safe, because the migration had already run: the 22 and 13
lanes for the two live customers were copied into `rateSheets` before they were
dropped. No rate was retyped or lost.

Three decisions worth keeping:

- **Lane ids are generated on the server, not in the browser.** They used to be
  minted with `crypto.randomUUID()` on page load, which throws in an insecure
  context, so an ordinary `http://` visit lost its whole lane list on every
  refresh. The editor now reads the real ids from the sheet.
- **`contacts` and `revision` stay on the table, unused for now.** Both existing
  sheets already carry them, and Convex rejects a schema change that would drop a
  field from existing documents. They are the landing spots for the PDF and email
  when that is rebuilt, so keeping them costs nothing and avoids rewriting
  documents that hold live rates.
- **A save that changes nothing does not write.** The editor tracks what it
  loaded and keeps Save disabled until something actually differs, so a stray
  click cannot touch `updatedAt` and a PDF generated seconds earlier.

`convex/rateSheets.ts` is the whole feature: get, list, create, save lanes, set
default unit. 23 backend tests plus the editor's validation tests; 511 pass;
TypeScript, targeted lint and production build pass. Sending a rate sheet to a
customer is deliberately **not** built yet - it is one page of work once it is
actually needed, and it will key off the same lane ids.

## 2026-09-26 — A rate version can no longer contradict its own fuel change

Reported fault: a rate version was created with the correct new diesel price,
but printing the PDF showed every rate unchanged from the previous version while
the diesel movement was right. Two causes, both now closed.

The first-time rate editor pre-fills **Old diesel price** from the version being
copied. For a customer whose rates were first set up without a diesel figure
that pre-fill is `R 0.00`, and the *Apply diesel adjustment to all lanes* button
divides by the old price, so it threw and the rates were never recalculated. The
second cause is the one that mattered: nothing anywhere checked that the saved
rates agreed with the recorded diesel movement, so the version saved cleanly,
approved cleanly, and the PDF faithfully printed a version claiming a fuel
change it did not contain. A customer would have received it.

`saveDraft` now refuses a zero diesel price — zero means unknown, and every
calculation in the system treats it as unusable — and refuses a save where the
diesel price moved but *every* active lane rate is identical to the current
approved snapshot. Per-lane overrides are still allowed, and a version that
re-states the same diesel price with unchanged rates is still allowed, because
correcting a baseline is a legitimate reason to save. In the editor, a zero
baseline is now called out on screen instead of failing cryptically, changing a
diesel price after applying warns that the rates are stale, and saving over
stale rates asks for confirmation. 3 new handler tests; all 546 tests pass;
TypeScript, lint and production build pass.

## 2026-09-26 — Fuel adjustment is now one step

Applying a diesel change to every customer was a four-step flow with a hidden
prerequisite, and it blocked the most common real case: a customer whose rates
were first set up without a diesel figure recorded diesel at R 0.00, so the batch
refused to touch them with *"Current rates use diesel at R 0.00"*, and the fix
required hand-editing that customer's rate version first. That was a
prerequisite leaking out of the arithmetic — `adjustedRate` only uses the ratio
between the old and new diesel price, so the stored per-customer baseline is
never needed to compute anything.

Two changes. The baseline is now a **flag, not a block**: a customer whose last
approved version recorded a different diesel price is still adjusted, with a
note in the preview saying what it was recorded at. And `applyAdjustment` creates
*and* approves each customer's new version in one mutation, so the whole
adjustment is a single confirmed step — no draft to review, no second approval
click. The confirmation now states the resulting percentage, the customer count,
the lane count and the total extra per load, because that confirmation is the
approval gate for permanently locked rates. The two-step `createDrafts` and
`approveDrafts` mutations remain as the review-first API path but are no longer
exposed in the UI. 7 new handler tests including the R 0.00 case; all 543 tests
pass; TypeScript, lint and production build pass.

## 2026-09-26 — Rate card delivery across all customers

The last manual loop is gone: a fuel increase no longer need 40 separate
open-customer-generate-open-tick-send cycles. A new **Rate card delivery** table
on the customer rates page shows every customer that has a rate master, with its
delivery state, current effective date, PDF link, last send outcome and saved
recipients, and offers per-row or batch **Generate**, **Reviewed** and **Send**.
`customerRateDocuments.delivery` is a single admin query for that state, and it
derives "ready to send" from exactly the condition `prepareSend` enforces — not
outdated, and master revision, rate version and notes version all matching — so
the screen can never offer a send the server will reject. The batch runner
reuses the existing hardened `generatePdf` and `sendEmail` actions through a
three-wide pool, so a failure on one customer neither stops the rest nor rolls
back the ones the provider already accepted, and every outcome is reported by
name. Three limits are deliberate: batch generate and batch send each require an
explicit confirmation that names the customers and addresses, a PDF must be
ticked as reviewed before it can be sent, and the tick is keyed to the document
id so regenerating a PDF silently clears an earlier review. Rows with no saved
recipient are excluded and named in the dialog rather than guessed at, and
nothing is generated or sent in the background. 7 new handler tests; all 536
tests pass; TypeScript, lint and production build pass.

## 2026-09-26 — Bulk approval of rate drafts

A fuel adjustment no longer stops at "created N drafts". The batch results screen
can now approve the drafts it just created, one customer or the whole selection,
so a 40-customer increase is one confirmation instead of 40 open-review-approve
cycles. `customerRateBulk.approveDrafts` shares one set of approval rules with the
single-customer path through the new `approvalBlock` and `approveVersionHandler` in
`customerRates.ts`, so bulk approval cannot drift from what the customer screen
allows. A draft that is not ready is reported and skipped instead of failing the
batch, with the reason shown per customer: deleted, already approved, master
changed since the draft was saved, lanes changed, or an email in flight. Every
draft is validated before any approval is written, so a blocked customer cannot
leave a half-applied batch, and retrying is safe because already-approved drafts
return as skipped. Cross-customer version IDs, duplicates within a batch, empty
selections and batches over 100 are rejected. Approving still sends nothing and
still marks earlier PDFs outdated. 7 new handler tests; all 529 tests pass;
TypeScript and lint pass.

## 2026-09-26 — Customer rate card layout

Rebuilt the Customer Rates PDF as a quotation-style rate card. The table now
measures each row from the text it holds, so a long destination grows its row and
the rows below shift down instead of overprinting it: zebra banding, rules, unit
and every rate stay inside their own row. Loading point, destination, unit and up
to three rate versions sit in fixed columns; rate columns are spread evenly and
hug the right margin, dates run left to right oldest to newest, and the current
version is bold with a `CURRENT` tag. Rows are one line each unless the name
genuinely needs more, a lane name that cannot fit three lines is refused with a
clear message instead of being cut off, and more rate versions than the page can
hold side by side is refused rather than drawn on top of each other. The header
auto-fits the customer name across up to three lines, notes get their own pages
under a `NOTES AND SPECIAL CHARGES` heading, and the header band, footer and
page numbers repeat on every page. Notes and lane names are measured at the size
they are drawn, not at whatever font was last set. New `rateColumnEdges()` export
documents the column geometry. All 522 tests pass (14 new layout tests that
assert the drawn PDF geometry); feature lint and TypeScript pass.

## 2026-09-26 — Delete a rate version

Added **Delete** to Customer Rates → Version history, so test versions can be
cleared. Deletion is a soft delete: the version and its lines, generated PDFs and
sent emails are retained, and the version leaves the working list, stops counting
as a draft and is excluded from future PDF comparison columns. Deleting the
current version clears the current pointer, so the customer shows no approved
rates until another version is approved. A deleted version can be brought back
from **Deleted versions**, but is never silently re-approved or re-pointed.
Approved snapshots require typing the version number to confirm; drafts use the
standard confirmation. Deletion is rejected for another customer's version, an
already deleted version, and while an email is in flight. New `deletedAt`,
`deletedBy` and `deletedByEmail` fields on `customerRateVersions` are already
deployed. All 510 tests pass; feature lint and TypeScript pass.

## 2026-09-26 — Idempotency keys on insecure origins

Fixed `crypto.randomUUID is not a function` when the app is opened over plain
HTTP on a LAN address (for example a phone testing the PWA), which is not a
secure context. Bulk diesel adjustment, rate-PDF email sends, session tokens and
planner load ids now use one shared `newRequestKey()` helper that falls back to
32 hex characters from `crypto.getRandomValues`, and always satisfies the server
`requestKey` contract. All 502 tests pass; feature lint and TypeScript pass.

## 2026-09-26 — Customer contact validation

Fixed failed `saveContacts` calls in Customer Rates. Contact emails are now
validated per row before the mutation runs, so the Contacts form cannot submit
a blank, malformed, comma-separated or duplicated address, and reports the exact
row ("Contact 2: …") instead of a generic server error. Selecting, deactivating
or removing a contact always leaves exactly one active primary. New shared rules
in `customerRateRules` back both the form and the mutation. All 498 tests pass;
feature lint and TypeScript pass.

## 2026-09-26 — Age Analysis customer CSV import

Added **Import Age Analysis CSV** to Admin → Clients. Previews existing-field
mapping, active/inactive status and row-level skip reasons; imports new customers
in batches of 100 with progress and retry-safe account/name checks. Existing
customers are never overwritten or reactivated. Blocked export accounts become
inactive. Duplicate names/accounts and missing-description rows are skipped for
manual resolution. No schema or dependency changes. Tested against the supplied
2,337-row export; all 490 tests, feature lint and TypeScript pass.

## 2026-09-26 — Bulk customer diesel adjustment

Added a single diesel-change preview across active customers, with selectable
customer drafts and per-lane before/after amounts. Uses approved starting rates,
flags missing or mismatched diesel baselines, retains manual approval/email, and
creates full snapshots atomically with revision checks and retry deduplication.
New `customerRateBatches` table, `customerRateBulk` API and bulk UI. All 479 tests
pass; feature lint and TypeScript pass. See the Customer Rate Master guide.

## 2026-09-26 — Customer Rate Master Phase 1

Added the admin Customer Rates screen, full immutable rate snapshots, pointer restore,
lane/unit management, notes/contact history, stored rate PDFs and Resend send history.
Reuses existing customers, sessions, Convex storage and QuickSend transport. No load
matching integration. See `docs/CUSTOMER_RATE_MASTER.md` for schema/API inventory,
validation, defaults requiring confirmation and rollout notes.

> **For AI agents.** This file is the single entry point for understanding the
> complete scope of the FleetCore project and what has changed recently.
> Read it before making any change, then consult the deeper docs it links to.
>
> **Last updated:** 2026-08-09
>
> **Related docs:**
> - `README.md` — project philosophy & locked-baseline statement
> - `PROJECT_CONTEXT.md` — full architecture reference (schema, modules, routes)
> - `ARCHITECTURE_LOCK.md` — frozen architectural decisions (do not casually refactor)
> - `AGENTS.md` — agent instructions (tech stack, commands, theme quick-reference)
> - `LINT_FREEZE.md` — lint exemption policy for legacy files
> - `CEO_DASHBOARD_GUIDE.md` — CEO dashboard documentation
> - `docs/THEME_TOKENS.md` — all CSS design tokens & utility classes
> - `docs/APP_STRUCTURE.md` — detailed application structure
> - `src/pdf/README.md` — PDF invoice layout rules
> - `convex/__analysis__/trailerSwapAnalysis.md` — trailer-swap source-of-truth audit

---

## 1. Project Snapshot

| | |
|---|---|
| **Project** | FleetCore — production fleet operations system |
| **Status** | Locked baseline (as of 2026-01-23); feature-driven work since |
| **Stack** | Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind v4 · Convex |
| **Convex deployment** | `dev:quixotic-gopher-969` |
| **Auth** | Custom email + password (bcryptjs), session-token based, admin/regional roles |
| **Audience** | Desktop web app + mobile PWA (Android "app" via TWA-style shell) |

FleetCore is a **production fleet operations system**: daily route planning,
load management, fleet master data (trucks/trailers/drivers), subcontractors,
invoices (PDF), email reporting, expiry/renewal tracking, multi-region
scoping, driver birthdays, and a CEO analytics dashboard.

---

## 2. Complete Project Scope

### 2.1 Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Framework | Next.js 16.1.7 | App Router only, Turbopack |
| Language | TypeScript 5 (strict) | `@/*` path alias → project root |
| Frontend | React 19.2.3 | React Compiler enabled (`babel-plugin-react-compiler`) |
| Styling | Tailwind CSS v4 | CSS-first config via `@theme inline` in `src/app/globals.css` |
| Backend/DB | Convex ^1.31.7 | Queries/mutations/actions, schema in `convex/schema.ts` |
| State | Convex only | No Redux/Zustand; local state = React `useState` |
| Auth | bcryptjs 3 | Custom session tokens (30-day, multi-device) |
| PDF | jsPDF 4 + jspdf-autotable 5 | Absolute positioning only (see `src/pdf/README.md`) |
| Email | Resend 6.8 | Via Convex actions (`convex/emails.ts`) |
| Spreadsheets | exceljs 4.4, xlsx 0.18 | Imports & exports |
| Charts | recharts 3.7 | Dashboard |
| Theme | next-themes 0.4.6 | Default dark; `.dark` class on `<html>` |
| Icons | lucide-react, @heroicons/react | |
| PWA | Custom `public/sw.js` | Versioned cache (`fleetcore-vN`), push via `web-push` |
| Tests | vitest 4 | `npm test` (e.g. `convex/birthdays.test.ts`, `convex/utils.test.ts`) |

### 2.2 Repository Layout

```
fleetcor/
├── convex/                 # Backend — schema, queries, mutations, actions
│   ├── _generated/         # Auto-generated Convex types (npx convex codegen)
│   ├── __analysis__/       # Architecture audits (trailerSwapAnalysis.md)
│   ├── templates/          # Email templates (TransportReport.ts)
│   ├── schema.ts           # Database schema — single source of truth
│   ├── utils.ts            # Shared helpers (calculateLoadAmount)
│   └── *.ts                # One module per domain (see §2.5)
├── src/
│   ├── app/                # Next.js App Router pages (§2.3)
│   ├── components/         # React components (§2.6)
│   ├── lib/exports/        # exportCSV / exportExcelWithTemplate / exportJSON / exportPDF
│   ├── pdf/                # Invoice PDF builder (invoiceBuilder, invoiceTemplate, formatters)
│   ├── types/              # Shared TS types (sheetExport.ts)
│   └── hooks/              # useIsMobile, useBirthdays, useKpiFilter, design-tokens
├── scripts/                # PowerShell / Python / mjs dev utilities
├── docs/                   # APP_STRUCTURE.md, THEME_TOKENS.md
├── public/                 # sw.js, manifest.webmanifest, templates/, icons
├── AGENTS.md / ARCHITECTURE_LOCK.md / LINT_FREEZE.md / PROJECT_CONTEXT.md / UPDATES.md
└── package.json
```

### 2.3 Routing Map

| Route | Purpose |
|---|---|
| `/` | Redirects to `/dashboard` |
| `/login` | Sign-in screen (email + password) |
| `/dashboard` | CEO analytics dashboard (KPIs, revenue, loads, drill-down panels) |
| `/all-regions` | Admin cross-region table (Region column, date selector, R/KM aggregate) |
| `/calendar` | Driver birthday calendar (WhatsApp wishes) |
| `/operations` | Redirects to `/operations/daily-planner/input` |
| `/operations/daily-planner/input` | Route creation wizard (canonical route form) |
| `/operations/daily-planner/sheets` | Sheets view (collapsed summary rows + chevron expansion; loads imported via an `ImportLoadsModal` — not a separate route) |
| `/operations/daily-planner/edit/[routeId]` | Route edit page |
| `/operations/combinations` | Truck–trailer combination management |
| `/operations/fuel` | Fuel composition — the diesel price history, one row per effective date, with the change and percentage derived from the previous price and an optional manually entered composition percentage |
| `/operations/quicksend` | QuickSend email report |
| `/operations/swaps/history` | Trailer swap history |
| `/operations/swaps/trailers` | Current trailer assignments |
| `/admin` | Admin dashboard (link grid) |
| `/admin/trucks` · `/admin/trailers` · `/admin/drivers` | Fleet master-data CRUD |
| `/admin/subcontractors` | Subcontractor CRUD |
| `/admin/users` | User management (admin-only) |
| `/admin/fleet-import` | Fleet bulk import |
| `/settings` | App settings (incl. change password, push, sessions) |
| `/import` | JSON import page (drivers/trucks/trailers) |
| `/planner`, `/sheets` | Declared legacy by `ARCHITECTURE_LOCK` (must not be reintroduced as new canonical routes) — **no such route files exist in the current codebase** |

**Mobile (PWA) restriction:** On phones (<768px) the app is limited to
Dashboard, Input, Edit, Sheets, Admin (admins only), and Calendar — the
Swaps history/trailers screens stay reachable by URL but no longer have a tab
(`MOBILE_ALLOWED_PATHS` in `src/components/auth/AppShell.tsx`); every other
route redirects to Dashboard.

### 2.4 Database Schema (convex/schema.ts)

Full field-by-field reference in `PROJECT_CONTEXT.md` §5. Highlights:

- **`dailyRoutes`** — core table. `routeDate` (YYYY-MM-DD), `region`
  (`"garden_route"` | `"eastern_cape"`), `loads[]` (client, from/to locations,
  quantity/quantityType, rate/rateType, subcontractor rates), `kilometers`,
  `status` (planned/completed/locked), string fleet references
  (`truckFleetNoStr`, `trailerFleetNoStr`), optional `subcontractorId`, `legs[]`.
  Indexes: `by_routeDate`, `by_routeDate_truckFleetNoStr`.
- **`trucks`** — `truckFleetNo`, `currentTrailerId` (**source of truth** for the
  current truck–trailer combo), license/service expiry fields, `subcontractorId`,
  `subStatus`.
- **`trailers`** — `trailerFleetNoStr`, `type`, `trailers[]` array of physical
  units (⚠ confusing name — one doc = one fleet number).
- **`drivers`** — `driverName`, `idNumber` (SA ID — used to derive birthdays),
  `licenseExpiryDate`, `pdpExpiryDate`, `subcontractorId`, `subStatus`.
- **Financial** — `invoices`, `invoiceCounter`.
- **Master data** — `customers`, `subcontractors`.
- **Auth/sessions** — `users` (email, bcrypt hash, role `admin`/`regional`,
  region), `sessions` (one per device, 30-day expiry, max 5 per user).
- **Ops** — `dailyAvailability`, `damageLogs`, `tasks` (+ resolutions/snoozes),
  `attachments`, `fleetSetupBaseline`, `fleetSetupStatus`, `myDaySelections`.
- **Renewals/PDP** — `truckRenewals`/`Logs`, `trailerRenewals`/`Logs`,
  `trailerSwaps` (historical events only), `pdpApplications`, `pdpApplicationLogs`.
- **PWA/birthdays** — `webPushSubscriptions`,
  `dismissedBirthdayAlerts` (per user/driver/year).
- **Settings** — `adminSettings` (legacy PIN; superseded by `users`),
  `appSettings`, `clientDisplaySettings`, `recipients`.

> Removed in earlier revisions (do not write code against): `payments`,
> `paymentAllocations`, `ageSnapshots`, `ageSnapshotRows`, `notifications`.

### 2.5 Convex Backend Modules

| Module | Responsibility |
|---|---|
| `dailyRoutes.ts` | Core route CRUD, auto-complete logic, KM calc, region scoping, bulk create, sheets + QuickSend + email queries |
| `dashboard.ts` | CEO analytics queries (executive summary, revenue over time/by truck, customer analytics, fleet performance) |
| `fleet.ts` | Admin CRUD for trucks/trailers/drivers with subcontractor filtering |
| `subcontractors.ts` | Subcontractor CRUD + stats |
| `customers.ts` | Customer CRUD + search + duplicate detection |
| `users.ts` | Login action, user management (admin-only), change password, seedAdmin |
| `userSessions.ts` | Sessions CRUD, `resolveUserScope`, `resolveEffectiveRegion`, `scopedRegion` (shared by route queries) |
| `birthdays.ts` | Upcoming birthdays from SA ID numbers, dismiss/restore (pure helpers unit-tested) |
| `webPush.ts` + `webPushSubscriptions.ts` | PWA push subscriptions + daily dispatch |
| `notifications.ts` + `crons.ts` | PDP stage/expiry reminders, daily web-push dispatch |
| `invoices.ts` | Invoice generation (PDF + storage) |
| `emails.ts` / `emailTemplates.ts` / `recipients.ts` / `templates/TransportReport.ts` | Resend email delivery |
| `trucks.ts` / `trailers.ts` / `drivers.ts` | Trailer assignment, trailer queries, expiry queries |
| `trailerSwaps.ts` | Swap history CRUD |
| `truckRenewals.ts` / `trailerRenewals.ts` | Renewal workflows + audit logs |
| `pdp.ts` / `pdpReport.ts` | PDP application lifecycle + report |
| `dailyAvailability.ts` / `dailyOps.ts` | Availability CRUD / daily ops snapshot |
| `damageLogs.ts` / `tasks.ts` / `attachments.ts` | Damage, tasks, file uploads |
| `dataImport.ts` / `fleetImport.ts` | Bulk import mutations (drivers/trucks/trailers) |
| `settings.ts` / `adminSettings.ts` / `displaySettings.ts` | App + admin + per-client settings |
| `myDay.ts` | My Day selection tracking |
| `health.ts` / `http.ts` | Health check + HTTP actions |
| `migrations.ts` / `seed.ts` / `backfillStatus.ts` / `backfillRegion.ts` / `resetFlags.ts` / `cleanup_*.ts` | Ops utilities |
| `ai.ts` | Ollama-based AI analysis (Strategic Insights) |

### 2.6 Frontend Components

- **`src/components/common/`** — `Toast`, `ConfirmDialog`, `ModalShell` (+
  `SlideInPanel`), `EmptyState`, `Pagination`, `Skeleton`, `WarningIcon`,
  `useKeyboardShortcut`.
- **`src/components/auth/`** — `AuthProvider` (session token in localStorage,
  `useRegionArg` helper), `AppShell` (route guard + mobile path restriction).
- **`src/components/dashboard/`** — `BirthdaysCard` (all other dashboard
  widgets render inline in `src/app/dashboard/page.tsx`; the old
  `DashboardCard.tsx`, `ceo/TrendIcon.tsx`, and `operations/*` files were
  removed as dead code 2026-08-08).
- **`src/components/operations/daily-planner/`** — `EditRouteForm`,
  `MobileSheetsView`, `SpreadsheetDataTable` (resizable/sortable/persisted
  layout, includes **R / KM** column), `WizardRouteHeader`.
- **`src/components/operations/invoice/`** — `InvoiceDeliveryPanel` +
  `invoiceEscape.ts` (unit-tested escape logic).
- **Misc** — `Navigation` (sidebar), `MobileTabBar`, `PwaInstaller`,
  `PushNotificationSettings`, `BirthdayBell`, `SwapsViewToggle`, `RouteForm`
  (legacy), `EmailReportModal`, `WorkspaceSplit`, providers, `AmbientBackground`.

---

## 3. Auth & Multi-Region System (important!)

The app moved from a single PIN gate to **full user accounts with region scoping**.

- **Login flow:** `users.login` action (bcrypt compare) creates a `sessions` row;
  token stored in `localStorage` (`fleetcore-session-token`); `AuthProvider` →
  `userSessions.getSessionUser` restores the user.
- **Roles:** `admin` (sees everything, can override region via switcher) and
  `regional` (hard-locked to their own region — **never** trusted from client).
- **Server-side enforcement:** dailyRoutes reads resolve scope via
  `resolveUserScope(ctx, token)` / `resolveEffectiveRegion(...)`; a regional
  user's queries are filtered server-side, and new routes are stamped with the
  user's region.
- **Multi-device sessions:** each login appends a session (max 5 per user);
  logout is per-device. Admin Users page lists users + live-session count;
  Settings shows "My devices" with remote sign-out.
- **Guards:** cannot demote/delete the last admin; cannot change your own role;
  own password changes go through Settings (`users.changePassword`).

---

## 4. PWA / Mobile

- `public/sw.js` with versioned cache `fleetcore-vN` (currently v35); on update,
  open app windows are force-reloaded. Bump the `CACHE_NAME` on every deploy
  that changes bundles.
- `public/manifest.webmanifest` (no forced orientation — respects auto-rotate).
- `PwaInstaller` (install prompt), `PushNotificationSettings`, `web-push`
  subscriptions with daily dispatch cron.
- Mobile UI: bottom tab bar (`MobileTabBar` — Dashboard/Input/Admin/Sheets;
  Admin is admin-only and highlights on every `/admin/*` subpage), compact
  sheets cards (`MobileSheetsView`), solid backgrounds for panels/modals on
  phones.

---

## 5. Key Conventions & Locked Decisions

1. **Sheets table**: collapsed summary rows + chevron expansion (locked).
2. **Status + Risk**: computed pure functions, never user-entered. Priority:
   Incomplete > Missing KM > Multi-drop > Multi-pick > Finalized > Clean.
3. **Backend queries separated by consumer intent** (UI / reporting / email /
   QuickSend) — do not merge into god queries.
4. **Trailer swaps**: current combo lives in `trucks.currentTrailerId`;
   `trailerSwaps` stores history only.
5. **Theme tokens**: use CSS vars (`--foreground`, `--card-bg`,
   `--card-border`, `--nav-text-color`) — **never** `text-gray-*`, `bg-white`,
   `dark:bg-*` etc. Semantic status badges stay hardcoded. See
   `docs/THEME_TOKENS.md`.
6. **PDF**: absolute positioning only, fixed Y zones, ZAR currency
   (`R 1 234,56`) via `src/pdf/formatters.ts` — never `toLocaleString()`.
7. **Lint freeze**: legacy Convex/Planner files may carry `eslint-disable`;
   **new code must be strict and lint-free**.
8. **Currency math**: load amount = `calculateLoadAmount(qty, rate, rateType)`
   from `convex/utils.ts` (flat/full → rate, else qty × rate). R/KM =
   route revenue ÷ kilometres (route-level rate when route has no loads).
9. **Suspense**: localized only, `fallback={null}` unless required.
10. **Mobile**: 44px touch targets, `useIsMobile`/`md:` breakpoint (767px),
    phone panels use `bg-[var(--background)]` (solid, not translucent).

---

## 6. Commands & Environment

```bash
npm run dev            # Next.js dev server
npm run build          # Production build
npm run lint           # ESLint only (no typecheck script)
npm test               # Vitest unit tests
npm run update-backend # convex codegen + snapshot script (PowerShell)
npx convex push        # Push Convex functions to deployment
npx convex codegen     # Regenerate convex/_generated/ types
```

- Env vars (`.env.local`, not committed): `NEXT_PUBLIC_CONVEX_URL`,
  `RESEND_API_KEY`.
- Convex deployment: `dev:quixotic-gopher-969`.
- Seed/audit scripts in `scripts/` (`seed-admin.mjs`, `seed-regional.mjs`,
  `check-*.mjs`, `verify-mobile.mjs`, etc.).

---

## 7. Recent Updates (changelog)

> Chronological, most recent first. Also see `git log --oneline`.

### 2026-08 (current work — some uncommitted)
- **Transport email subject includes the report region** — the QuickSend
  "Send Report" subject is prefilled as
  `Transport Report: <region> – <start> to <end>` so recipients see the
  report's scope at a glance. Admins see their selected filter (or "All
  Regions"); regional users see their own region. Subject stays editable
  in the modal before sending.
- **QuickSend now sends the per-load notes edited in the sheets table** —
  the transport report (preview, PDF and email) previously read only the
  route-level `route.notes`, so Notes edited on individual rows of the
  sheets table never reached the report. `getQuickSendReport` now reports
  each load's own note (`loads[].notes`) with the route-level note as
  fallback, matching how the sheets table displays them. Requires a
  backend push (`npx convex push`).
- **Offline route entry: save routes with no signal, sync on reconnect** — the
  Input page now works fully offline. The session user and the fleet
  truck/trailer/driver/subcontractor lists are cached to localStorage, so the
  app shell renders and the selects stay populated without a connection.
  Saving a new route while offline (or when a save's response is lost
  mid-flight) stores the full payload in a persistent queue
  (`fleetcor_offline_route_queue`), shows an amber "saved offline" banner with
  per-item discard + retry, and auto-replays the queue when the connection
  returns. Each save carries a client-generated `offlineKey`; `createDailyRoute`
  is now idempotent on it (a replayed or re-sent payload returns the existing
  route instead of inserting a duplicate). New headless audit
  `scripts/verify-offline-route-queue.mjs` emulates offline via CDP, proves
  cache-fallback selects / queued save / auto-sync / no-duplicate replay, then
  deletes the audited route. Unit tests for the queue in
  `src/lib/offline/routeQueue.test.ts`. `sw.js` → `fleetcore-v74`.
- **Notes in the sheets/all-regions tables are now per-load, not synced** —
  notes previously lived only at route level, so every load row of a route
  showed (and edited) the same `route.notes`: copy a note from one row to
  another and editing the original silently changed the copy. Notes now
  live on each load (`loads[].notes`, optional schema field); editing a
  row's Notes cell writes only that load, leaving the other rows of the
  route untouched. Rows without their own note still fall back to the
  route-level note (the one edited by the route forms/imports), and routes
  with no loads still edit the route document directly. Requires a schema
  push (`npx convex push`) before the mutation can persist per-load notes.
- **Swaps history: Apply button now commits the date filter** — the From/To
  inputs edit draft dates and the swap list stays put while you browse;
  clicking **Apply** commits the drafts into the live filter (which ANDs
  with the Today/Week/Month quick filter), and a new **Clear** button
  resets both the drafts and the applied filter. New headless audit
  `scripts/verify-swaps-apply.mjs` seeds a today-dated swap via
  `pairTruckAndTrailer` on an unpaired truck, proves draft-no-filter /
  apply-filters / clear-resets against real cards, then restores the truck
  via `unpairByTruck`. `sw.js` → `fleetcore-v73`.
- **Commit-on-select date pickers across the app** — the sheets fix is now
  the shared `CommitDateInput` (moved to `src/components/common/`),
  applied to the dashboard filter (Day + Range From/To), the all-regions
  table (Day + Range From/To) and the swaps history filter (From/To). On
  every one of those screens, browsing months in the native calendar no
  longer re-runs the query — the filter only applies when a day is actually
  picked. Inputs carry `ariaLabel`s for screen readers, and new headless
  audit `scripts/verify-date-commit-all.mjs` proves browse-doesn't-commit /
  real-selection-commits on all three screens including the closure-
  sensitive Range To input. `sw.js` → `fleetcore-v72`.
- **Sheets date range: no more mid-browse refetching** — the date pickers
  (single day + range From/To, web compact header, full header and mobile
  view) now only commit a date once you actually pick one. Browsing months
  with the native calendar arrows used to fire intermediate `input` events
  that re-ran the query and re-filtered the table on every arrow click
  (with a visible delay); a new `CommitDateInput` keeps a local draft and
  commits to the parent only from the browser's native `change` event (the
  real picker commit), reverting stray drafts on blur when no day was
  chosen. New headless audit `scripts/verify-date-commit.mjs` proves
  month-browsing leaves the committed filter untouched while a real
  selection updates it (and persists). `sw.js` → `fleetcore-v71`.
- **Sheets table: inline Amount + Notes editing (web)** — the spreadsheet
  now lets you click-to-edit Amount and Notes alongside the existing
  Origin / Dest / Client cells. Amount is a derived value (qty × rate), so
  `updateLoadFields` converts the typed amount back into the load's stored
  rate using its own rateType + quantity (flat/full = the amount; per-unit
  = amount ÷ qty; 0-qty loads fall back to storing the amount as-is).
  Notes live at route level, so a Notes edit patches the route document
  directly regardless of which load row you clicked. No-loads routes
  (single row per route) now also show their route-level origin/destination
  so those cells edit the route scalars coherently, and a double-save guard
  stops Enter + blur from firing the same mutation twice. New headless
  audit `scripts/verify-sheets-inline-edit.mjs` (seeds a unique-truck
  sandbox route, edits Amount/Notes/Origin, reload persistence check,
  Convex read-back, cleanup). Convex functions pushed to the dev
  deployment.
- **Driver photos: crop on upload + pinch-zoom lightbox** — picking a
  driver photo now opens a square (1:1) crop editor before anything is
  uploaded: pan by dragging, zoom via two-finger pinch / mouse-wheel /
  + − buttons / double-tap, rule-of-thirds grid, corner brackets and a
  live circular preview that matches the card avatar exactly. Confirm
  stores BOTH the cropped square (photoUrl) and the untouched original
  (photoOriginalUrl, downscaled to 2× the crop edge) — both are rendered
  from the single already-decoded modal image, so a 23MB camera photo
  crops+uploads in ~2s instead of re-decoding (which could hang for
  minutes). The long-press lightbox gained pinch-zoom / pan /
  double-tap and now shows the FULL original instead of the crop by
  default (lightboxSrc prop), everywhere photos render (admin cards,
  calendar, mobile sheets, spreadsheet table). Corrupt/fake files now
  surface the friendly toast from the crop modal's onError instead of
  silently opening a broken editor. New pure crop math in
  `src/lib/photoCrop.ts` (cover scale, offset clamp, zoom-at-focus,
  visible source rect — unit-tested) and `src/components/common/
  CropPhotoModal.tsx`. Backend: `uploadDriverPhoto` accepts
  `originalImage`, `drivers.photoOriginalUrl` plumbed through
  `getDrivers`, birthdays, and the sheets name→photo map. New headless
  `scripts/verify-driver-crop.mjs` (crop editor → zoom → confirm → both
  stored); `verify-longpress-photo.mjs` now also asserts the lightbox
  shows the original + pinch-zoom works; `verify-driver-upload.mjs`
  drives the crop-confirm step (HEIC + 23MB JPEG + fake-image paths all
  pass, desktop + mobile). All audits scope to a seeded sandbox driver
  so real driver data is never touched. tsc clean, eslint 0 errors, 62
  tests pass.
- **Driver photos: long-press to view full-size** — holding a driver photo
  for ~550ms (touch or mouse) opens a full-screen lightbox showing the full,
  uncropped image centered on a dark blurred backdrop — tap anywhere, the ✕,
  or Escape to close (body scroll locked while open). New reusable
  `src/components/common/LongPressPhoto.tsx` wired into `DriverAvatar`
  (banner + avatar variants) and `DriverThumb`, so it works everywhere
  driver photos render: the Admin → Drivers image-first cards, the Calendar
  birthday badges, mobile sheets route cards and the desktop spreadsheet
  table. The release-click after a long-press is swallowed at document
  level (capture phase, disarmed on the next pointerdown/unmount), so the
  gesture never flips a card, opens route details, or follows the WhatsApp
  link; a quick tap behaves exactly as before (probe verifies the card still
  flips). Pointer capture retargets the release even if the finger slides;
  touch pointers' immediate pointerleave is ignored (touch has no hover
  state); the overlay is portaled to `<body>` so 3D flip transforms can't
  clip it. Keyboard: the trigger is focusable (role=button, Enter/Space
  opens) and focus moves to the close button on open. New
  `scripts/verify-longpress-photo.mjs` headless audit (desktop + mobile):
  long-press opens the lightbox with the full image + blurred backdrop,
  doesn't flip the card, Escape closes, quick tap still flips, and a
  calendar long-press doesn't navigate the WhatsApp link — zero console
  errors; fixtures auto-cleaned. tsc clean, eslint 0 errors, 48 tests pass.
  `public/sw.js` → `fleetcore-v68`.
- **Driver photos in the email reports** — the sheets summary email (Send
  Email on the mobile Route Summary sheet) now renders the driver photo
  too: `handleSendSummaryEmail` attaches `driverPhotoUrl` (from the photo
  map) to the export rows it passes to `sendSummaryEmail`, whose schema and
  load-mapping now accept it. The QuickSend email already flowed photos via
  `getQuickSendReport` — both emails share `renderTransportReport`. While
  in there, the transport report's driver cell now HTML-escapes `&` (so
  names like "J&J TRANSPORT" and signed storage URLs keep their ampersands)
  instead of stripping it, and `sendSummaryEmail` passes the driver name
  through unescaped (the template sanitizes it — double-escaping mangled
  `&`). Export rows stay photo-free so Convex storage URLs never leak into
  CSV/Excel/JSON/PDF (the JSON/CSV exporters serialize whole row objects).
  New unit tests in `convex/templates/TransportReport.test.ts` cover the
  photo cell, its absence, query-string preservation, name ampersands and
  tag-breakout stripping. Verified headless: the QuickSend iframe (same
  renderer both emails use) embeds the round photo img with zero console
  errors; fixtures cleaned up. tsc clean, eslint 0 errors, 48 tests pass.
  Convex functions pushed to the dev deployment. `public/sw.js` →
  `fleetcore-v67`.
- **Driver photos across sheets, QuickSend and Calendar** — a driver's
  uploaded photo (`drivers.photoUrl`) now follows them everywhere their
  name appears. New tiny `DriverThumb` (photo, or deterministic initials on
  a gradient; read-only, no upload buttons) in `DriverAvatar.tsx`,
  rendered in: the calendar birthday badges (with the photo ring),
  `MobileSheetsView` route cards, the desktop `SpreadsheetDataTable` driver
  cell, and the QuickSend/email transport-report driver column (round
  `<img>` with graceful degradation for email clients that block remote
  images). Data plumbing: `getBirthdaysForMonth` returns `photoUrl`;
  `getQuickSendReport` + `getLoadsForEmailReport` attach `driverPhotoUrl`
  via a shared `buildDriverPhotoByName` helper (routes store driverName,
  not id — matched by lowercased name, only truthy photos recorded so a
  photo-less namesake never shadows a driver who has one); the sheets page
  decorates both filtered-route choke points with `driverPhotoUrl` from a
  photo-by-name map. `getDrivers` gained an `includeAll` mode so the sheets
  map also covers subcontractor and inactive drivers (the default fleet
  mode silently dropped them). Exports map explicit fields, so storage URLs
  never leak into CSV/Excel/PDF. Verified headless (desktop + mobile):
  calendar badge, mobile route card, desktop table cell, and the QuickSend
  report all render the photo `<img>` with zero console errors. Convex
  functions pushed to the dev deployment; `public/sw.js` →
  `fleetcore-v66`.
- **Drivers: photo picker inside the edit form** — the Edit card on Admin
  → Drivers now shows the driver photo chip (reuses the `DriverAvatar`
  avatar variant: camera to change, trash to remove, saved immediately)
  with a hint line. The chip reads `photoUrl` from the live query, so a
  fresh upload appears in the form without saving first. Verified
  headless on a 375px viewport: chip + camera render in the form, Cancel
  closes cleanly, no card flips, zero console errors.
- **CI: mobile camera + flip audits wired into the Mobile audit workflow**
  — `.github/workflows/mobile-audit.yml` now runs
  `verify-driver-flip.mjs` and `verify-driver-upload.mjs` in
  `AUDIT_MOBILE=1` mode against the live site on every push to main (and
  the daily cron), so the camera-affordance / no-flip / upload-regression
  checks fail the build instead of reaching phones. The upload audit's
  fixture tests (HEIC, 23MB JPEG) now skip cleanly when their heavy,
  repo-external fixtures are absent (CI generates only the cheap fake
  image); local runs keep full coverage.
- **Fix: tapping the driver camera no longer flips the card** — the camera
  button's onClick stopped its own click from bubbling, but it then calls
  `input.click()` on the hidden file input, which fires a FRESH click event
  that bubbled to the flip-card root's onClick and spun the card 180° on
  phones. `DriverAvatar` now opens the picker via a one-time native
  `stopPropagation` listener on the input (the chooser still opens —
  stopPropagation never cancels the default action). Verified headless on a
  375x812 phone viewport: tapping the camera leaves the card on the front
  face, the native chooser opens, and the upload still renders — zero
  console errors. `verify-driver-upload.mjs` gained a `cardStayedFront`
  assertion in its mobile camera section so this regression is caught in
  CI. Both flip audits pass; tsc clean, eslint 0 errors, 43 tests pass.
  `public/sw.js` → `fleetcore-v65`.
- **Fix: driver camera button invisible on mobile PWA** — the Admin →
  Drivers photo panel collapsed on phones: its inner wrapper used
  `height: 100%` inside a `flex-1` image area, which doesn't resolve on
  mobile, so the panel shrank to nothing and the camera button (absolute,
  `bottom-2`) floated ~40px above the card, clipped out of view by the
  card's `overflow-hidden`. Users on the phone PWA saw no way to add a
  photo (desktop worked because the flex chain resolves there). The
  `DriverAvatar` banner variant now fills its parent with `absolute
  inset-0` (same pattern as `AssetImage`), so the photo/initials panel and
  the camera + remove buttons sit correctly inside the card on every
  viewport. Verified headless on a 375x812 phone viewport: camera inside
  card bounds and hit-testable, trusted tap opens the native file chooser,
  upload renders the photo, zero console errors. Both flip audits still
  pass; tsc clean, eslint 0 errors, 43 tests pass. `public/sw.js` →
  `fleetcore-v64`. `scripts/verify-driver-upload.mjs` gained a mobile-only
  camera-affordance section (`AUDIT_MOBILE=1`): asserts the camera button
  is visible, inside the card, the tap-target at its centre, that a
  trusted tap opens the native file chooser, and that a chooser-set image
  uploads and renders — so this exact regression is caught in CI.
- **Dashboard KPI cards: hover tilt for consistency** — the cursor-tracking
  tilt from the admin flip cards is now a shared `src/hooks/useTilt.ts`
  hook and applies to every KPI card in the app: the dashboard's five
  main period KPIs (Revenue / Routes / Loads / Total KM / Completion,
  `KpiCard` in `src/app/dashboard/page.tsx`) and the shared
  `AnalyticsKpiCard` (dashboard analytics panel + sheets route-analytics
  panel — same component, so the tilt follows everywhere it appears). Same
  6° face-toward-cursor tilt, 200ms ease, prefers-reduced-motion and
  coarse-pointer guards (desktop-only), `data-tilt` marker on all three
  consumers (flip-card root, KpiCard, AnalyticsKpiCard) for audits.
  `FlipCard` now reuses the hook — behavior unchanged.
  `public/sw.js` → `fleetcore-v63`. Backend (incl. the trailer maintenance
  fields in `convex/fleet.ts`) deployed to the **production** deployment
  `dependable-quail-107` (2026-08-12, `npx convex deploy`); additive only —
  no indexes deleted, two new `sessions` indexes added.
- **Flip cards: hover 3D tilt** — every admin card now tilts a few degrees
  toward the cursor on hover (max 6°, tracking mouse position) as a subtle
  "tap me" affordance that invites the flip. The tilt lives on its own
  wrapper in `src/components/common/FlipCard.tsx` with a snappy 200ms
  transition, so it never fights the 500ms flip spin; it's zeroed while
  the card is flipped, skipped when `prefers-reduced-motion` is set, and
  touch devices are unaffected (no hover). Desktop-only by nature.
  `public/sw.js` → `fleetcore-v62`.
- **Flip hint is a one-time discoverability affordance** — the "Tap to
  flip" pill on every admin card now disappears once the user has flipped
  any card: `FlipCard` marks a shared `fleetcore-flip-hint-dismissed`
  localStorage flag on the first toggle, every mounted hint fades out over
  500ms (custom `fleetcore:flip-hint-dismissed` event), and the pill never
  renders again on that browser (all pages share one flag — no repeat
  hints on trucks/trailers/drivers/subs/users). New
  `src/lib/flipHint.ts` (localStorage helpers + `useFlipHint` hook);
  `FlipHint` renders nothing once dismissed. `public/sw.js` →
  `fleetcore-v61`.
- **Flip hints + audits for all admin cards** — Subcontractors and Users
  cards now carry the same `data-face="front"` / `data-face="back"`
  markers and a "Tap to flip" hint as the Trucks/Trailers/Drivers cards:
  `FlipHint` gained an `inline` variant (static chip) for text-based cards
  — Subcontractors show it in the top row beside the actions, Users rows
  swap their lone flip icon for the full pill. `verify-fleet-flip.mjs` now
  covers all four pages: the PAGES table gained per-page flags
  (frontEdit/frontActivate/frontDelete — Users keeps its actions on the
  back face, so those checks are skipped there) and a `backActions` suite
  that verifies the back-panel buttons (Edit user / Reset password /
  Delete user) exist and that opening the Reset-password modal doesn't
  unflip the card. `public/sw.js` → `fleetcore-v60`.
- **Flip hint on image-first cards** — a small "Tap to flip" pill (flip
  icon + label, `pointer-events-none`) now sits in the top-left corner of
  every Trucks / Trailers / Drivers card image area so users discover the
  Licence & Service / details back panel. Reusable
  `src/components/admin/FlipHint.tsx`, rendered inside `AssetImage`
  (trucks + trailers) and over the `DriverAvatar` banner (drivers); it
  never intercepts clicks, so tapping anywhere on the card still flips.
  `public/sw.js` → `fleetcore-v59`.
- **Admin cards: image-first redesign** — the Trucks, Trailers and Drivers
  cards are now image-dominant: a big photo/vehicle panel (flex-fills the
  card, so it's "as big as the card allows") sits on top, and the bottom
  row carries fleet number (or driver name/phone) + owner/status badges +
  the Edit / Activate-Deactivate / Delete buttons (all stopPropagation).
  Trucks and Trailers use a new shared `src/components/admin/AssetImage.tsx`
  — a large vehicle icon (Truck / Container) on a themed gradient with a
  caption overlay (registration · make/model, or type · unit count); it
  already accepts a `photoUrl` so a real vehicle photo can slot in later
  without a layout change. Drivers use a new `banner` variant of
  `DriverAvatar` that fills the card: photo (or huge initials) with the
  `#driverId` caption and the camera/remove overlay on the panel
  (buttons now stopPropagation so they never flip the card). The trailer
  card keeps its per-unit component strip (length/registration + per-unit
  Edit/Delete) under the image. Card faces now carry `data-face="front"` /
  `data-face="back"`, and both flip audits
  (`verify-driver-flip.mjs`, `verify-fleet-flip.mjs`) assert the visible
  face via `elementFromPoint` + `data-face` instead of text heuristics
  (icon/photo centres have no text). `FlipCard`'s inner wrapper is now
  `h-full` so cards in a grid row stretch to equal height and the image
  absorbs the difference. `public/sw.js` → `fleetcore-v58`.
- **Fleet flip-card audit script** — new `scripts/verify-fleet-flip.mjs` runs
  the same headless-Chrome checks as `verify-driver-flip.mjs` against both
  Admin → Trucks and Admin → Trailers: flip to back (Licence & Service
  panel topmost), flip back to front, only-one-card-flipped-at-a-time,
  Edit/Delete open the form/dialog without flipping, keyboard Enter on an
  inner button doesn't flip, and zero console errors. Page-specific strings
  (back-panel markers, delete-dialog text) are parameterized in a `PAGES`
  table. Usage: `node scripts/verify-fleet-flip.mjs [url]` (supports
  `AUDIT_URL` / `AUDIT_MOBILE=1`; exits non-zero on failure for CI).
- **Admin flip cards everywhere** — the 3D rotate animation from Admin →
  Drivers is now on every card in the admin area. Trucks: front shows
  fleet no/registration/make/model/badges, back shows "Licence & Service"
  (licence expiry, service due with Expired/Due-soon badges, current KM,
  last renewal, member since). Trailers: same back panel (licence expiry,
  service due, current KM, last renewal) via new maintenance fields added
  to `convex/fleet.ts getTrailers` flat rows; component Edit/Delete buttons
  stopPropagation. Subcontractors: front keeps identity/contact/badges and
  the expandable vehicles list, back shows the per-sub Financial Summary
  (routes, customer revenue, sub cost, margin, member since); the expand
  toggle no longer flips the card. Users: rows now flip — front is
  identity/role/region/signed-in status, back reveals the account actions
  (Edit, Reset password, Delete) so admins tap to flip before acting.
  All action buttons call stopPropagation so they never trigger the flip.
  `public/sw.js` → `fleetcore-v57`; Convex functions pushed to the dev
  deployment.
- **Drivers: 3D flip cards** — tapping an Admin → Drivers card spins it
  180° (perspective 3D, 500ms) to reveal a back panel with the driver's
  licence expiry, PDP expiry (red "Expired"/amber "Due soon" badges when
  relevant), birthday derived from the SA ID number, and member-since
  date; tapping again spins back to the front. Only one card is flipped
  at a time, and the Edit / Deactivate / Delete buttons no longer trigger
  the flip (stopPropagation). New reusable
  `src/components/common/FlipCard.tsx` + client-safe
  `getBirthdayFromSAID` in `src/lib/birthdays.ts`. New
  `scripts/verify-driver-flip.mjs` headless audit (12 checks, passed:
  flip to back, back on top, flip to front, single-flip, edit/delete
  don't flip, zero console errors). `public/sw.js` → `fleetcore-v56`.
- **Photo upload: HEIC/HEIF support + 50MB cap** — iPhone/Android
  "high efficiency" photos are now converted client-side (on-demand
  `heic2any` WASM, only loaded when needed) and upload like any JPEG;
  decoding uses `createImageBitmap` so EXIF orientation is respected
  automatically. The pre-downscale sanity cap is raised 15MB → 50MB
  (photos are re-encoded to ≤900px JPEG before hitting the backend, so
  payloads stay ~100KB), and the image-type check no longer rejects
  empty-MIME HEIC picks (some pickers report them with no type).
  Unsupported formats get a clear "please save it as a JPEG or PNG"
  toast instead of a generic failure. New
  `scripts/verify-driver-upload.mjs` (headless end-to-end: a real HEIC
  converts + uploads, a 23MB JPEG uploads past the old 15MB cap, and a
  fake image surfaces the friendly error toast). `public/sw.js` bumped
  to `fleetcore-v55` so installed PWA clients pick up the new bundle.
  Verified in browser: zero console errors; stored images are 900px max.
- **Photo upload: stale 5MB limit fixed everywhere** — the client-side
  downscaling fix was merged, but the PWA service worker cache still served
  the old bundle (`fleetcore-v53`), so installed clients kept hitting the
  old "max 5MB" check. Bumped `public/sw.js` to `fleetcore-v54` (per the
  repo's bump-on-every-bundle-deploy rule) and raised the backend safety
  net in `fleet.uploadDriverPhoto` from 5MB to 10MB (downscaled uploads are
  ~100KB, so it never fires for the new client).
- **Drivers: photo placeholder + upload/remove** — each Admin → Drivers card
  now shows a round driver avatar: the driver's photo when `drivers.photoUrl`
  is set, otherwise a deterministic initials placeholder (stable gradient per
  driver). A camera button on the avatar opens a file picker and uploads via
  the `fleet.uploadDriverPhoto` action (base64 → Convex storage, image-type
  check); once a photo is set a trash button calls `fleet.removeDriverPhoto`.
  New `src/components/admin/DriverAvatar.tsx`.
- **Drivers: photo upload fix (client-side downscaling)** — real camera
  photos (multi-MB) previously failed with "Could not read the file":
  `readAsDataURL` on a huge file hits memory limits on phones, and the full
  base64 also blows past Convex's action-arg size cap. The upload now
  decodes via object URL + canvas and re-encodes to a ≤900px JPEG (q0.85)
  on a white backdrop (no black boxes for transparent PNGs), so any photo
  uploads as a small payload. Sanity cap 15MB before downscaling;
  non-decodable formats (e.g. HEIC on some browsers) get a clear "use a
  JPEG or PNG" toast instead of a generic failure. Verified with an 11.6MB
  4000x3000 JPEG: uploads fine, stored at 900x675.
- **Admin: hamburger bar removed + compact single-row KPIs** — the admin
  section-nav header (with the mobile hamburger + dropdown) is now
  desktop-only (`hidden md:block` in `src/app/admin/layout.tsx`); on phones
  admins navigate via the /admin hub cards and the bottom Admin tab. The
  Total / Active / Inactive KPI cards on the trucks, trailers, drivers,
  subcontractors and fleet-import pages are now one compact row
  (`grid grid-cols-3 max-w-sm`, smaller padding, `text-xl` numbers, truncated
  labels) instead of wrapping.
  New `scripts/verify-admin-mobile.mjs` audit covers this.
- **Mobile: refresh page button** — the mobile top bar gains a refresh
  button (RefreshCw icon, next to the region switcher / theme toggle). PWA
  users have no browser refresh, so tapping it spins the icon briefly for
  feedback, then does a full `window.location.reload()` so every screen
  re-fetches fresh data. Mobile top bar only, per request.
- **Mobile: Swaps tab replaced with an admin-only Admin tab** — the mobile
  bottom tab bar drops the Swaps tab and gains an Admin tab (`/admin`, Shield
  icon) that stays highlighted on every `/admin/*` subpage. Regional users see
  the three core tabs (Dashboard/Input/Sheets); admins get the fourth Admin
  tab. `/admin` joins `MOBILE_ALLOWED_PATHS` in `AppShell.tsx` so the admin
  screens are reachable on phones; the Swaps history/trailers screens remain
  URL-reachable but are no longer tabbed on mobile.
  `scripts/verify-mobile.mjs` updated (tab expectations now Dashboard/Input/
  Admin/Sheets; `/admin/trucks` is now an allowed mobile page).
- **Mobile input: banner removed + subcontractor summary** — the sticky
  "New Route / Create and manage your fleet routes" header is hidden below the
  `lg` breakpoint so the mobile form starts right under the app top bar.
  The mobile "Route details" collapse bar now shows the selected
  subcontractor's company name in its summary line when in subcontractor mode
  (instead of the meaningless truck number): collapsed shows
  `POOL VERVOER · Driver · Date`, expanded shows `Date · Sub: NAME · Driver`.
  Anti-overlap hardening: the collapse-bar title truncates (`truncate min-w-0`)
  and the "● fields missing" badge is `shrink-0`, so a long subcontractor name
  or the badge can never wrap or push into the Edit/Collapse control (bar
  height stays 78px; previously the badge could wrap and stretch it to 98px).
  In subcontractor mode the missing-fields badge now keys off the subcontractor
  selection instead of the truck.
- **Modal focus fix (ModalShell / SlideInPanel)** — modals no longer steal
  focus from inputs on every keystroke. The effect that focuses the modal
  container on open depended on `[open, onClose]`, and parent pages pass a
  fresh `onClose` closure on each render — so typing one character re-rendered
  the parent, re-ran the effect, and yanked the caret out of the field (the
  admin Reset password modal needed a re-click per character). `onClose` now
  lives in a ref (kept fresh in a no-deps effect) and the focus effect depends
  only on `open`.
- **Import loads: duplicate detection** — exact-load duplicates (same date +
  truck + trailer + client + amount, normalized) are detected and skipped. The
  import preview flags duplicate rows with an amber badge + row tint, adds a
  Duplicates summary card and a warning banner, and excludes them from the
  valid count/import. `createBulkDailyRoutes` is the authoritative guard: it
  fingerprints existing loads per imported date (and fresh rows within the
  same paste) and skips collisions, returning `{ created, skipped }`; the
  success toast reports "Imported X, skipped Y duplicate(s)". Shared
  `loadFingerprint` helper in `convex/utils.ts` keeps preview and backend in
  sync.
- **All Regions: month stepper + clickable KPI filters** — the native month
  input becomes a ‹ label › stepper (same as the dashboard; UTC-safe month
  arithmetic so Dec→Jan wrap and month-length shifts never corrupt the key).
  The Garden Route / Eastern Cape KPI pills are now toggle filters: click to
  focus one region in the table (teal ring + ✕ when active), click again to
  clear; Total resets to all regions. A "No routes in this region" empty state
  covers zero-result filters.
- **Sheets: restore pill portaled to body** — the table-only floating restore
  pill now renders via createPortal to document.body. The sheets pane is
  .glass-card-premium (backdrop-filter), which creates a containing block for
  position:fixed descendants in real browsers — the pill could anchor to the
  pane instead of the viewport and vanish when the pointer left the window.
  Portaling keeps it viewport-fixed.
- **Mobile sheets: region filter in the filter bottom sheet** — the filter
  sheet gained a Region section (All / Garden Route / Eastern Cape segmented
  buttons with region dots) so an admin on "All Regions" can focus one region.
  Purely client-side: regional users are server-locked to their own region, so
  the filter is a no-op for them. Shared state persists via SHEETS_UI_KEY, and
  the desktop active-filter pills show a Region pill too.
- **Mobile sheets: region badge on route cards** — each route card now shows a
  region pill in its meta row (Garden Route teal / Eastern Cape purple, plain
  em-dash for unassigned), matching the desktop sheets Region column colors so
  a route reads identically across web and phone. The loads/trailer/km summary
  truncates on narrow phones so the badge + Details stay on one line.
- **Sheets (desktop): month stepper arrows + Region column** — the two native
  `<input type="month">` controls (compact header + expanded header) were
  replaced with a `‹ label ›` stepper like the dashboard's month filter, using
  UTC month arithmetic on the persisted `selectedMonth` so December/January
  wrap correctly. The spreadsheet table also gained a display-only **Region**
  column (colored badge: Garden Route teal / Eastern Cape purple, em-dash for
  unassigned) via the existing `SpreadsheetDataTable` `extraColumn` prop — it
  sits right after Date, is sortable, and participates in resize/visibility/
  layout profiles like any built-in column. Desktop only (mobile sheets uses
  its own card view).
- **Mobile dashboard: one seamless page, no sideways scroll** — the dashboard's
  own inner scroller (the `flex-1 overflow-y-auto` root) now sets
  `overflow-x-hidden` explicitly (before, `overflow-y:auto` alone computed
  `overflow-x` to `auto`, which is how the phone could still scroll left-right
  even after `main` was guarded). The root's `bg-[var(--card-bg)]` was dropped
  on mobile so there's no container edge floating above the tab bar, and the
  section containers (Revenue/Clients/Compare/Birthdays) switched to a new
  `.glass-card-lg` class that is fully transparent below `lg` and only shows
  the glass panel on desktop — on the phone the sections now read as one
  continuous page. The KPI tab stretches (`flex-1` + `auto-rows-fr`) so cards
  fill the viewport, and `main`'s bottom padding matches the tab bar exactly
  (`pb-[calc(4rem+env(safe-area-inset-bottom))]` instead of `pb-24`) — the gap
  between data and the bottom tab bar shrank from ~227px to ~35px. Nested
  scrollers on Calendar, Swaps, and the sheets detail panel also got
  `overflow-x-hidden` so nothing can scroll sideways. Desktop dashboard is
  unchanged (glass sections, header, region filter all intact).
- **No more sideways scrolling** — the app's main scroller is now
  `overflow-x-hidden` (vertical-only scrolling everywhere), and the sheets /
  input page roots got `overflow-x-clip` so their full-bleed `-mx-4` sticky
  headers no longer inflate `scrollWidth` (that 16px overhang was what let the
  page scroll left-right). Tables that need it keep their own internal
  horizontal scroll.
- **Bell replaces the dashboard region select** — on mobile the Dashboard's
  region dropdown is gone (the region select now lives only in the top bar);
  the compact birthday bell sits in the Dashboard filter row instead.
- **Mobile top bar trimmed** — now only the app logo/name, the region select
  and the day/night toggle (the bell moved to the Dashboard).
- **Mobile dashboard: header removed + compact filters** — the Dashboard title
  row no longer renders on phones (desktop keeps its header). The region
  selector and the Day/Month/Range tabs now share a single compact row, the
  region pill drops its label and shrinks (MapPin + select only), and the
  month arrows / date inputs are tighter — the whole filter area is now two
  slim rows instead of three, freeing vertical space for the KPIs.
- **Admin page: Users card** — the admin landing page now includes a Users
  card (alongside Trucks, Drivers, Trailers, Subcontractors and Fleet Import)
  linking to `/admin/users` for managing who can sign in and which region
  they see.
- **All Regions: edit region from the table** — the Region column badge is now
  an inline dropdown (Garden Route / Eastern Cape / Unassigned). Clicking a
  badge opens a fixed-position menu (flips above the row near the bottom of
  the screen) and saves instantly via a new admin-only `updateRouteRegion`
  mutation; failures surface as a toast. Routes show as "— assign" until a
  region is set, and the region-split pills update live.
- **Mobile sheets minimize view** — new Minimize button on the mobile sheets
  screen collapses the sort/filter toolbar, the FleetCore top bar and the
  bottom tab bar so only the route cards remain; a floating Restore pill
  brings them back, and the state resets automatically when leaving the screen.
- **Floating restore pill** — the sheets minimize Restore button is now
  draggable so the user can place it anywhere on screen; position persists in
  localStorage and is re-clamped on resize/rotation.
- **Pull-to-refresh disabled** — dragging down at the top of a screen used
  to reload the page and reset every drill-down/filter/panel the user had
  open (they had to navigate back down to their data). `overscroll-behavior:
  none` on html/body + `overscroll-y-contain` on the app scroller kill it in
  Chrome; a document-level touch guard (scrollable-ancestor check, cached per
  gesture) covers the rest. Scrolling itself is unaffected.
- **Mobile dashboard layout** — sections reordered on phones so the period KPIs
  come first and Birthdays move to the bottom (KPIs → Revenue by Day → Top
  Clients → Month comparison → Birthdays); tighter mobile spacing, compact
  filter-bar tabs, smaller mobile title, and the Completion KPI card now spans
  the full row instead of dangling at half width. Desktop layout unchanged.
- **Mobile dashboard: no more scrolling** — replaced the stacked, scrollable
  phone layout with a top tab bar (KPIs | Revenue | Clients | Compare |
  Birthdays) that shows one section at a time, so the whole dashboard fits the
  viewport without scrolling. Each section was compacted on mobile (KPI cards,
  collapsible headers, filter tabs, revenue rows, Top Clients capped at 5,
  month selectors + metric cards + a shorter 115px chart). The Revenue list
  keeps an internal `max-h` so a full month of days can't push the page to
  scroll. Desktop (lg+) renders all sections stacked exactly as before.
- **Dashboard tab bar icons** — each tab now shows a lucide icon above its label
  (KPIs `LayoutGrid`, Revenue `TrendingUp`, Clients `Users`, Compare
  `GitCompareArrows`, Birthdays `Cake`), matching the app's bottom-tab-bar style;
  still fits the 375px viewport with zero scroll on every tab.
- **Sheets: table-only mode** — replaced the fullscreen "Focus Mode" feature
  with a table-only toggle. The header icon button (and the toolbar's "Table
  only" button) hide the filter/sort chrome (sticky header, toolbar, filter
  pills, KPI summary, clear-filters bar) so only the spreadsheet table is
  visible. A floating teal **Restore** pill brings the controls back — it is
  draggable anywhere on the screen and its position persists in localStorage
  (`fleetcore-sheets-restore-pos`), matching the mobile sheets minimize/restore
  UX. `Esc` also restores. Fullscreen mode (fixed viewport overlay, Focus Mode
  title/badge, exit bar) was removed entirely.
- **Mobile input: route details open by default** — the "Route details"
  section on the New Route / Edit Route screen (mobile) no longer starts
  collapsed; the truck/driver/date fields are visible immediately (the collapse
  toggle is still available).
- **SW cache** bumped to `fleetcore-v30`.
- **Dead dashboard components removed** — `src/components/dashboard/DashboardCard.tsx`,
  `operations/*` (`DrillDownPanel`, `EditRouteModal`, `KpiCard`, `LoadsTab`,
  `RevenueTab`), and `ceo/TrendIcon.tsx` had zero imports (the dashboard page
  renders all widgets inline) and were deleted; docs updated.
- **R / KM column** added to the sheets `SpreadsheetDataTable` (with persisted
  column-order merge + one-time "new column" onboarding hint), mobile route
  cards show an R/KM badge, and the `/all-regions` page gained a weighted R/KM
  summary stat. Route revenue now falls back to the route-level `rate` when a
  route has no loads (matching across desktop, mobile, and all-regions).
- **Daily planner split-pane resizer** switched from mouse to pointer events
  with capture + blur/visibility safety nets (drag can no longer stick).
- **Invoice PDF button** shows "Generating…" disabled state while building.
- **Solid modal/panel backgrounds** (`bg-[var(--background)]` instead of
  translucent `--card-bg`) across sheets detail panel, confirm dialogs, import
  modal, drill-down/edit-route panels, ModalShell, RevenueTab confirm.
- **Mobile compaction** — dashboard collapsible sections + compact drilldown
  KPIs, swaps history/trailers cards, input load cards, h-11 form fields,
  compact sheets route cards, h-9 toolbar, icon-only filter/sort on phones.
- **SW cache** bumped to `fleetcore-v22`.

### Earlier 2026
- **Region scoping (Stages 3–5):** server-enforced regional locks on all
  `dailyRoutes` reads + `region` on route forms; admin region switcher;
  `/all-regions` admin page; region-aware load imports (All Regions blocked);
  email report region scoping.
- **Auth system:** user management page (create/edit/reset/delete, admin-only),
  change-password in Settings, multi-device sessions table, session-expiry
  enforcement, admin seed password rotation.
- **Driver birthdays:** birthdate derived from SA ID (`getBirthdayFromSAID`,
  unit-tested), notification bell + dismissible dashboard card (per-user, per
  year, restorable), `/calendar` page with WhatsApp wishes, ages shown.
- **PWA hardening:** versioned SW cache, force-reload on update, no forced
  orientation, mobile 4-screen app (Dashboard/Input/Swaps/Sheets + Calendar),
  web-push daily dispatch cron.
- **QuickSend:** empty/inverted date-range guards.
- **Mobile redesigns:** sheets day-grouped cards + search/filters + date nav +
  tappable route detail/edit; route-detail panel restructure (fade-in, stacked
  mobile actions, compact gauge/invoice cards); input screen save-bar pinned on
  mobile.
- **Sheets polish:** compact route cards, client+route merged line, slimmer
  meta bar.

### Baseline (locked 2026-01-23)
- See `README.md` + `PROJECT_CONTEXT.md` §15 for the pre-lock history
  (skeletons, empty states, keyboard shortcuts, modals, toasts, pagination,
  subcontractors Phase 1, etc.).

---

## 8. Working-Tree State (uncommitted as of this writing)

If `git status` shows modified/untracked files, they are typically the current
feature batch (see "2026-08 current work" above). New untracked files include
`src/components/operations/invoice/invoiceEscape.ts` (+ its vitest test).
Always check `git status`/`git diff` before assuming the repo matches this
document.

---

## 9. AI Agent Checklist (before making changes)

1. Read `AGENTS.md` + `ARCHITECTURE_LOCK.md` — respect the locks.
2. Confirm current state with `git status` / `git diff`.
3. For UI: use theme tokens from `docs/THEME_TOKENS.md`, glass utilities, teal
   accent patterns. New code must be lint-clean (no `any`).
4. For routes data: respect region scoping (`resolveEffectiveRegion`) and keep
   queries consumer-intent-separated.
5. For currency: `calculateLoadAmount` + ZAR formatters; never `toLocaleString()`.
6. For PDF: absolute positioning only, fixed zones (see `src/pdf/README.md`).
7. After changes: `npm run lint`, `npm test`, and `npm run build`.
8. Update this file's changelog + snapshot date when you land a meaningful change.
