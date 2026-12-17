# Voice agent pilots

**One-line:** Fumifaster is the first customer pilot. The hotel chain is a separate fictional demonstration.

**Up:** [Operations](../README.md) · [Project map](../../README.md).

**Status (2026-12-17)** — The first sandbox call passed. [Fumifaster onboarding](fumifaster/go-live.md) is blocked before customer forwarding.

Open [Fumifaster pilot](fumifaster/README.md) for scope, context and tests. Keep each business's approved facts separate and do not place customer personal data in the vault.

## Hotel chain demonstration

**2026-12-17 (updated after PR #73–#76)** — [Hoteles Brisa Nopal · Demo](https://voice.whitetower.app/console/businesses/brisa-nopal-demo) is a private production workspace for client presentations. Production verification confirmed Setup, a complimentary Piloto subscription, one founder owner, a loaded **20-FAQ draft** (via `load-demo-draft`, covering MXN/USD reference rates, pools/beach/day pass, breakfast/room service, check-in/late check-out, cancellation, parking, pets, accessibility, groups/CFDI, and English-on-request), and a pre-configured **Hotel Demo Dashboard** with 4 quick-reference highlight cards. The [profile and walkthrough](https://github.com/Yeshua933/Voice-agent-platform/tree/main/docs/demos) contain only fictional business details. Next step for live phone demos: toggle `+1 689 588 1826` off on Fumifaster, assign it to `brisa-nopal-demo`, publish the draft, and run a Spanish + English test call.

| Hotel | Example question | Expected distinction |
|---|---|---|
| Mar · Cancún | Two adults and two children, ages seven and ten | Family room and breakfast included |
| Patio · Playa del Carmen | A quiet trip for two adults | Adults only, rooftop pool, breakfast extra |
| Ceiba · Mérida | Business travel with a small dog | Workspace, one dog up to 10 kg with advance approval |

Start in Mexican Spanish, then ask to continue in English. Knowledge → Agent and the setup wizard offer English on request for Spanish-first profiles. [Application PR #72](https://github.com/Yeshua933/Voice-agent-platform/pull/72) keeps the setting off by default. The draft enables it for this demo. Ask for a reservation and confirm that the assistant explains the lack of live inventory without accepting payment or collecting guest details.

Use the offline walkthrough and labeled, scripted clips for presentations. They contain no live callers or console footage. Do not show the customer list, sign-in links or private transcripts. No public demo line, booking integration, live bilingual audio test or social post is recorded. Before a real call, verify the notice, use a separate test destination, publish the approved version, restrict test callers and check switching, transcript quality and property-specific answers.
