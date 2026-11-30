# Capture Assistant production release and voice activation review

Prepared 2026-11-30 for the user's explicit request to release Capture Assistant to the existing live FleetCore website and Convex Cloud backend. This release includes the operator controls, command assistant and gated live voice interface/endpoints. Activation of real conversational voice is a separate review step and has not been authorized.

## Verified targets and scope

- Website: https://fleetcore-mu.vercel.app
- Vercel project: fleetcore, prj_GFtGXcVIMXnllvGT5bO7F2Qjig2O, team_IjfKtEHUwJDiigejyTVdvmNB.
- Existing production backend: https://dependable-quail-107.convex.cloud, identified in the actual deployed frontend and checked with a read-only invalid-session request.
- Previous production deployment: dpl_DNNf5FA4ViAki4cSyM2jcmbH3SkJ, commit 815a1e1105ab36682881dee84582927ad63b3544.
- Isolated release branch: codex/capture-assistant-production. Original C:\dev\Fleetcor source and its uncommitted work remain separate. Local self-hosted URLs, migration probes, outbound guards and banners are excluded from this release.

Operator access defaults off for accounts without an existing policy. An administrator can enable named accounts and set monthly instruction limits in Users. Publishing this code does not copy development/test accounts, sessions, policies, synthetic loads, tariffs or data into production. Existing production email/push/crons are preserved. The separate assistant email feature is kept off.

## What the voice code does

The production interface now selects Google Gemini Live WebSockets. See [Gemini production setup](GEMINI_PRODUCTION_SETUP.md) for the current configuration and acceptance steps. The older OpenAI Realtime adapter is retained for compatibility and blocked when Gemini is selected. It requires an enabled operator and live account/region checks before minting a short-lived browser credential. The server key is never sent to the browser. The provider can prepare a load or office-report range; it cannot create a Planner route, allocate, delete or email a record. A separate Save this load button rechecks the draft revision, tariff fingerprint, account, region and duplicates.

The local Gemini Free Tier implementation remains a separate synthetic-data pilot. Its key, test-only account/context and provider flags are not transferred into production. Supporting that pilot does not constitute permission to send actual company data to Google's unpaid service.

## Decisions required before any live activation

1. Approve a production voice provider/project and its billing arrangement. No subscription, credit purchase or paid call is included in this release. The shipped interface uses Gemini Live; its production project and key still need to be created rather than copying the synthetic pilot key.
2. Approve sending microphone audio and the bounded FleetCore context to that provider. Context includes the selected region/date, real customer names/aliases, driver names, fleet numbers, current structured drafts/review and recent assistant messages. Do not approve based only on the fact that the synthetic pilot worked.
3. Review the provider project's access, data handling, retention and usage controls with the company. Google's current unpaid-service terms say not to submit sensitive, confidential or personal information, and describe use of submitted data/responses for improvement and possible human review. That makes the existing free synthetic pilot unsuitable for simply switching to live company context. Source: https://aistudio.google.com/docs/terms#data-use-unpaid
4. Choose an available speech model for the approved provider. No model or price is assumed by this document. Configure and monitor the provider project before enabling the production flag. Monthly instruction limits, reconnect throttling and the client five-minute timer are not a guaranteed monetary spending cap.
5. Have the owner install the provider key in the production Convex server environment, never in a NEXT_PUBLIC variable, repository, URL or chat. For Gemini, follow docs/GEMINI_PRODUCTION_SETUP.md. The provider and model may be selected now, while FLEETCORE_GEMINI_PROJECT_APPROVED and FLEETCORE_VOICE_AI remain 0. GEMINI_API_KEY must be installed securely by the owner after project creation.
6. Enable only approved production operators, perform a human microphone/audio test, prepare a synthetic review without saving, verify corrections/interruption/end/reconnect, then test the explicit save flow in an agreed controlled workflow. Automated transport/provider tests use mocks and do not establish real speech accuracy or latency.

Until these decisions and setup are complete, voice session creation fails before any provider request. Command entry and operator controls can be used independently. Assistant email approval/delivery remains under its own disabled flag and is not part of voice activation.

## Release procedure and rollback

Type-check/test/build the isolated release, preserve a safety backup, deploy the compatible Convex functions/schema first, then publish through the existing Git-to-Vercel production integration and verify the resulting deployment and endpoint mapping. Advance the PWA cache to v103 so installed clients refresh. No production data import, repair or destructive schema migration is included.

Frontend rollback target is the previous production deployment above. Backend additions use new tables and optional fields; rollback must retain any new assistant data and restore compatible functions, not delete the new tables or overwrite business records. Record final build/deployment IDs, checks and limitations in release evidence after execution.
