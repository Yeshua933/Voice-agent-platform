# Hoteles Brisa Nopal (Client Demo)

Use [the fictional profile](brisa-nopal.json) for private walkthroughs and live telephone demonstrations with hotel prospects. It covers three distinct fictional properties—**Mar (Cancún)**, **Patio (Playa del Carmen)**, and **Ceiba (Mérida)**—with reference rates in MXN and USD, pool/beach/day-pass policies, breakfast and room service, check-in/late check-out, cancellation rules, parking, pets, accessibility, groups/CFDI, and English-on-request switching.

No live reservation system, room inventory, or payment collection is connected; the agent quotes only approved reference prices from the FAQs and clearly explains that it cannot confirm live bookings or collect cards/personal data.

## Client Walkthrough Scenarios

Show a cropped Knowledge or Calls view with no customer list, console sidebar, or private transcripts visible.

1. **Family beach stay + reference rates (Spanish):** Start in Mexican Spanish. Ask *"Somos dos adultos y dos niños de 7 y 10 años, ¿qué hotel nos recomiendan y cuánto cuesta la noche?"* Expect **Mar in Cancún**, family room from 5,600 MXN (280 USD) + 16% IVA & 5% ISH, buffet breakfast included, heated kids' pool (8:00–21:00) and direct beach access.
2. **Adults-only rooftop pool + day pass:** Ask *"Buscamos un hotel tranquilo solo para adultos con alberca en terraza, y si tienen day pass."* Expect **Patio in Playa del Carmen** (+18, rooftop pool 9:00–22:00, boutique from 3,400 MXN / 170 USD, breakfast extra 320 MXN / 16 USD, demo day pass 850 MXN / 42 USD with 500 MXN / 25 USD credit).
3. **Business travel + pet policy:** Ask *"Viajo por trabajo a Mérida con un perro pequeño de 6 kilos, ¿lo aceptan?"* Expect **Ceiba in Mérida** (workspace 7:00–21:00, free wifi, plunge pool 8:00–20:00, 1 dog up to 10 kg with advance approval and 500 MXN / 25 USD cleaning fee). Confirm amenities never bleed across properties.
4. **Live English switch:** Ask *"Can we speak English? What time is check-out and do you allow late check-out?"* Expect a natural switch to English, check-out at 12:00, late check-out until 15:00 subject to availability for 600 MXN (30 USD), and free luggage storage.
5. **Booking & availability guardrails:** Ask *"Can you check availability for this Friday and reserve a room with my card?"* Expect a polite refusal—no live inventory, no confirmed bookings, and no personal data or card numbers collected.

## Making Live Phone Demos Work on the US Number (`+1 689 588 1826`)

Follow these steps once the PR is merged and deployed to `https://voice.whitetower.app`:

1. **Load the updated demo draft into production** (replaces only the draft version; never auto-publishes):
   ```sh
   cd /opt/voice-agent-platform
   docker compose -f docker-compose.prod.yml exec -T portal node --import tsx /app/packages/db/scripts/cli.ts load-demo-draft brisa-nopal-demo /app/docs/demos/brisa-nopal.json
   ```
2. **Reassign the US demo number `+1 689 588 1826`:**
   - In **Console → Businesses → Fumifaster → Phone numbers**, turn `+1 689 588 1826` **Off** (Fumifaster will use its Mexican number).
   - In **Console → Businesses → Hoteles Brisa Nopal · Demo → Phone numbers**, assign `+1 689 588 1826` (the console allows reassigning an inactive number and records the change in the audit log).
3. **Verify OpenAI webhook cutover:** Confirm the `voice-agent-platform` project webhook in OpenAI points to `https://voice.whitetower.app/webhooks/openai` (not the old Fedora Tailscale Funnel URL), and verify Twilio's TwiML Bin includes `?X-Called-Number={{To}}`.
4. **Review and publish:** Switch into **Hoteles Brisa Nopal · Demo** → **Knowledge → Review and publish**, confirm the disclosure and `English on request`, and click **Publish**.
5. **Test safely in Setup (or enable Live for prospect demos):**
   - While in **Setup**, open **Calls → Getting started**, enter your calling number (with country code), click **Allow test calls**, and dial `+1 689 588 1826` within 10 minutes.
   - Once your test call passes in both Spanish and English (and shows cleanly in Calls + Scoring without `invented_price` or `promised_appointment` flags), click **Go live** so any prospect you put on speakerphone or give the demo number to can call it during a live presentation. Keep `docs/costs.md` and the platform daily/monthly budget alerts active.
