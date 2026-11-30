# FleetCore Google Gemini voice setup

Prepared 30 November 2026. Rowan selected Google Gemini for the existing live
FleetCore website and Convex Cloud backend. Rowan still needs to create the Google
project. Voice remains disabled pending project setup and activation approval.

## Rowan's next steps

1. Open [Google AI Studio API keys](https://aistudio.google.com/apikey) using the
   approved company Google account. Create/select a company Google Cloud project,
   for example `FleetCore Production`. If it already exists, import it under
   Dashboard → Projects, then create its API key under API Keys.
2. Arrange company-approved billing for that exact API project. Review its data
   handling and access, and configure usage monitoring/quotas. Billing setup may
   incur charges and must be completed by the owner. Google's unpaid API terms
   prohibit submitting confidential or personal information; do not use the local
   synthetic pilot's Free Tier key for real FleetCore data. See
   [Google's API terms](https://aistudio.google.com/docs/terms#data-use-unpaid).
3. In the [production Convex dashboard](https://dashboard.convex.dev/d/dependable-quail-107),
   open Settings → Environment Variables and add `GEMINI_API_KEY` with the new key.
   Paste it directly there, never into chat, Git, a URL or a `NEXT_PUBLIC_` variable.
   This is the cloud production backend, not the local self-hosted dashboard.
4. Tell Codex the project name/ID and that its billing, company audio/data use and
   activation are approved. Do not send the key. Until then, keep the two approval
   and activation flags below at `0`.
5. After approval, verify Live API access for the chosen model, enable only the
   intended operator, and perform a supervised microphone test. Check natural
   speech, interruptions, mute/end, correction, draft review and explicit Save.
   Existing mocked tests do not prove real audio quality or project access.

[Google's key setup guide](https://aistudio.google.com/docs/api-key) describes
project import, key creation and required permissions. New AI Studio keys are
authorization keys restricted to the Gemini API by default; do not weaken those
restrictions to make a failed request work.

## Production server settings

Target: `dependable-quail-107`, website https://fleetcore-mu.vercel.app.

| Variable | Prepared value / activation requirement |
|---|---|
| `FLEETCORE_VOICE_PROVIDER` | `gemini` |
| `FLEETCORE_GEMINI_MODEL` | `gemini-3.8-live`; verify availability in the approved project |
| `GEMINI_API_KEY` | Owner supplies the new production key securely in Convex |
| `FLEETCORE_GEMINI_PROJECT_APPROVED` | `0` until owner approves the exact project, billing and company audio/data use; then `1` |
| `FLEETCORE_VOICE_AI` | `0` until explicitly approved for activation; then `1` |

The project approval flag records an administrator's review; the application does
not independently verify Google's billing status. No billing account, key, account
permission or voice activation is created by deploying the code.

## Connection and review behavior

The production interface uses Gemini Live WebSockets and PCM microphone/playback.
The server checks the existing FleetCore session, assistant account permission,
regional scope, monthly instruction limit and reconnect throttle. It then obtains
a single-use token, valid for starting a connection for 60 seconds with a six-minute
server expiry. The browser ends calls after five minutes or leaving the screen.
The long-lived Google key remains on the server. The token locks the model,
instructions, bounded FleetCore context and tool definitions on Google's server.
References: [ephemeral tokens](https://aistudio.google.com/docs/live-api/ephemeral-tokens),
[raw token fields](https://aistudio.google.com/api-reference/live#AuthToken),
[Gemini 3.8 Live](https://aistudio.google.com/docs/models/gemini-3.8-live).

Starting a call shares microphone audio, the selected region/date, real customer
names and aliases, driver names, fleet numbers, the current draft/review and up to
eight recent assistant turns with Google Gemini. Catalogue reads are bounded by
the existing FleetCore context query. They happen only after all Gemini gates pass.
No production database export or file download is involved.

The only tools are `prepare_load` and `prepare_office_report`. Saving still requires
the separate review button and server revalidation; email still requires its
existing approval flow. Model speech alone cannot save or send. Selecting Gemini
also blocks the old OpenAI token endpoint, with no automatic provider fallback.
Assistant email activation is unchanged and remains off.

Monthly instruction limits count connection reservations and assistant commands;
they do not cap voice seconds or guarantee a maximum bill. Use Google's project
usage controls and monitoring as part of the activation review.

## Deployment and rollback

This release changes provider code and advances the PWA cache to `fleetcore-v103`.
It makes no schema change or business-data migration. The prior production commit
is `34c36e4c3f7faeb0db966d337fa3222c24a2fe38`, Vercel deployment
`dpl_J996KEZECtGRaGoMuJL12NqjkCkx`. A provider-side Convex snapshot should be completed
before the backend release, staying inside the existing Convex account.

To stop new calls, set `FLEETCORE_VOICE_AI=0`; an existing call can continue until
the browser ends it or its token expires. Keep provider `gemini` selected during
rollback unless a separate provider switch is explicitly approved. Preserve all
assistant tables, existing records and unrelated email/push configuration.
