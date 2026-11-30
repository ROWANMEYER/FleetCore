# Capture Assistant pilot

The integration lives in `C:\dev\Fleetcor`, the checkout serving
http://localhost:3000. It uses the existing Convex session, region, Planner,
Customer Rates, transport report and Ceramic functions. **Voice AI** now uses a
provider-native live speech-to-speech connection, with follow-up questions and
a separate load review before saving. **Command entry** retains the earlier
deterministic commands and browser dictation. No paid voice API is activated.

**Current service blocker (2026-11-28):** Convex subsequently disabled the team's
deployments for exceeding the free-plan limits. The owner must review the team's
Usage/Billing in the Convex dashboard or contact support to restore service.
The app now displays a paused-backend notice while retaining the saved session
and drafts. Click Retry connection after Convex re-enables the backend. The
successful end-to-end results below were recorded before the suspension.

## Open and test on localhost

### Live conversational Voice AI

This is the requested live back-and-forth experience. It does not feed browser
dictation into the command parser. OpenAI hears the audio, replies with audio,
and receives FleetCore's current date, real names/aliases and pending draft.
Ambiguous names should be clarified with the operator; the server still requires
unique real fleet/customer matches and published tariffs.

Live activation is blocked by two prerequisites: Convex must restore the paused
development deployment, and the owner must authorize/configure voice API use.
The checked development environment has none of `OPENAI_API_KEY`,
`FLEETCORE_REALTIME_MODEL` or `FLEETCORE_VOICE_AI` set. Keep the API key in
**Convex server environment variables**, never a `NEXT_PUBLIC_` variable or chat.
Select a supported Realtime speech model for `FLEETCORE_REALTIME_MODEL` using the
provider's current model catalog. Set `FLEETCORE_VOICE_AI=1` only after the owner
authorizes billable voice use; this task leaves it unset. No account/billing
upgrade or paid provider request was made.

After service and voice activation are authorized:

1. Sign into an enabled account, open the bubble, choose the capture region and
   select **Voice AI** (the default).
2. Press **Start voice conversation** and allow microphone access. Say a whole
   sentence, for example “Yesterday truck 110 took a full load for Shaveco to
   Cape Town. Johan was driving.” The assistant should reply and ask for missing
   or unclear details. You can interrupt or use Mute/Unmute.
3. The AI can only call **prepare_load** or **prepare_office_report**. It has no
   save, delete, allocation or email-send tool. A complete load creates a saved
   draft/review card, with no Planner write. Correct details conversationally.
4. Check the date, truck, customer, driver, lane, quantity and published total in
   **Review load before saving**, then press **Save this load**. Spoken “yes” or
   “save” does not bypass that button. Saving revalidates the review, rates,
   duplicates, region and account access and is idempotent across retries.
5. Ask for an office report to get the date-range preparation shortcut. Choose
   recipients and review the email using the existing office report controls.
   Actual email delivery remains disabled by its separate flag.
6. **End conversation**, leaving the panel, hiding the browser tab or the
   five-minute client timer stops the microphone and connection. If autoplay is
   blocked, use **Enable audio**. FleetCore does not save audio files; captions
   are local to the open panel, while structured drafts/reviews resume across
   devices. Saved-load corrections/undo and Ceramic assignments continue through
   the existing Command entry/Planner/Ceramic workflows.

The five-minute client timer and monthly instruction allowance are usage
guardrails, not a guaranteed provider billing cap. Configure and monitor the
provider project separately before activation.

Provider protocol references: [WebRTC](https://developers.openai.com/api/docs/guides/realtime-webrtc),
[Realtime conversations](https://developers.openai.com/api/docs/guides/realtime-conversations).
Automated checks use mocked voice credentials/audio transport and verify review,
concurrency, revocation and provider gating. Real speech/model recognition and
voice latency remain unverified until activation and a human microphone test.

### Existing Command entry smoke test

1. If the app is not already running, open PowerShell in `C:\dev\Fleetcor` and
   run `npm run dev`. Open http://localhost:3000/login.
2. Sign in with the synthetic development pilot. Its email and generated password
   are in `C:\dev\Fleetcor\output\capture-assistant\pilot.json`. This private
   file is ignored by Git. The email is `capture-pilot@example.invalid`.
3. Click the chat bubble at the bottom right on desktop (top right on mobile).
   Choose **Garden Route** in **Capture region**, then **Command entry**. The
   pilot is already enabled. This mode uses fixed commands and can save a
   complete command immediately; use Voice AI for the reviewed conversation.
4. Send `2026-11-29`, then send
   `Truck CAPTURE-PILOT, Capture Pilot Test Customer, 400 bags to Cape Town, driver Capture Pilot Driver`.
   The published synthetic tariff is R10 per bag: the reply should confirm R4000.
   If that exact synthetic load was already tested, choose another date on or
   after 2026-11-01 or another quantity.
5. Send `Actually, change that to 410 bags`. Expect R4100. Send `Undo` to restore
   400 bags. Send `Undo` again only if you want to remove that last test capture.
6. Send the same complete load again. Expect a duplicate warning. Use
   `Discard draft 1` (or the number shown in the draft list) to remove that
   unresolved duplicate draft.
7. Click **Office reports**, keep the capture date, select **Capture Pilot Office
   (preview only)**, and click **Prepare preview**. Review the saved email.
   **Approve and send** is disabled in this pilot; the backend also rejects sends.
8. For dictation, click **Back to conversation**, then **Microphone**, speak one
   instruction, and stop. Review/edit the transcript in **Capture instruction**
   before clicking **Send**. Recognition support, microphone permission and the
   browser's speech service are required. Starting/stopping the microphone was
   checked; actual speech recognition still needs a human voice test.
9. For resume, submit an incomplete load such as
   `Truck CAPTURE-PILOT, Capture Pilot Test Customer, full load to Unmatched Pilot Town, driver Capture Pilot Driver`.
   Sign in on another device using the same account and choose Garden Route.
   Expand the draft list, select the numbered draft, supply its missing details,
   and use **Retry draft**. Submitted drafts and conversation history are saved
   per account and region. Text that has not been submitted stays on that screen.

## Enable real pilot operators

An administrator opens **Admin → Users → Capture Assistant operators**, enables
an account, optionally sets its monthly instruction limit, and saves. Existing
accounts start disabled. Disabling an account removes access on all its devices.
Only assigned regions are available to regional users; administrators must
choose a region. Monthly usage uses South African dates.

Under **Customer Rates**, open the customer, save its agreement and lanes, and
use **Daily Planner pricing → Publish to Planner** with an effective date.
**Save defaults** records customer aliases, the default pickup and an explicit
full-load quantity/unit. Published versions retain their source agreement and
revision; quotes use the existing dated fuel/customer-notice calculations.
Saved load prices and pricing audit events retain the capture snapshot.
There is no automatic publication or historical repricing of existing data.

## Supported instructions

- `Yesterday`, `Today`, `Last Friday`, or an exact `YYYY-MM-DD`.
- `Truck 110, Customer Name, 350 bags from George to Cape Town, driver Full Name`.
- `Customer Exact Name`, `Driver Full Name`, `From George`, `To Cape Town`
  complete an active unresolved draft. `Full load` uses an explicitly saved
  customer quantity and unit, or a published flat/full tariff.
- `New load`, `Show drafts`, `Resume draft 1`, `Retry draft`, `Discard draft 1`.
- `Change that to 460 bags`, `Undo`. Corrections operate on the last saved
  assistant load; changed, locked, invoiced and Board-linked records are guarded.
- `Prepare yesterday's loads for the office`, `What was my revenue yesterday?`,
  `Which loads have not been communicated yesterday?`. Reporting reuses the
  existing scoped QuickSend data. Send history covers assistant deliveries only.
- `Show shipment SH00130726`, `Which shipments are unassigned?`,
  `Allocate shipment SH00130726 to truck 110 and driver Full Name`.

Shipment commands use the existing recent 200-shipment queue, require a unique
match, and never replace an existing partial/full assignment. Ceramic dispatch
is shared across signed-in users and creates one main TRANSVAAL Planner load.
Billing uses the current preview's chargeable-ton default, highest applicable
tariff, town-based pickups, destination checks and concurrency guards. Missing
or protected billing stays for review in Ceramics. GEORGE local legs remain in
the separate report. Ordinary Operations/report region restrictions still apply.

## Development verification and limits

The verified backend is `dev:quixotic-gopher-969`, at
https://quixotic-gopher-969.convex.cloud. The CLI independently identified it as
**Development** before sync. `FLEETCORE_ASSISTANT_CERAMICS=1` was enabled there
after testing the current Ceramic lookup, allocation, billing and reports.
`FLEETCORE_ASSISTANT_EMAIL` is not enabled: approval and delivery both fail
closed unless it is explicitly set to `1` in a separately authorized rollout.
The existing QuickSend email workflow is unchanged.

Run `node scripts/verify-capture-assistant.mjs` for the real endpoint smoke test.
Add `--assistant-ceramics` after the Ceramic connection is enabled to test the
adapter as well. The script rejects other deployment configurations, creates
only named synthetic fixtures, and cleans up its temporary Ceramic records.
The synthetic account, rates, routes, unresolved draft and unsent report
previews remain for manual testing. Internal fixture functions reject every
deployment except the named development URL; they are not public client APIs.

Local endpoint results and credentials are in `output/capture-assistant/`.
Validation passed all 1,310 tests across 83 files with
`npm test -- --maxWorkers=2`, application/Convex TypeScript, changed-file lint
(zero errors, six existing warnings), and an isolated optimized webpack build.
Production deployment, paid APIs and real email delivery are outside this task.
Live dictation accuracy, a physical phone/PWA and actual email provider delivery
remain unverified. Report approval/provider idempotency are tested with a mock.
