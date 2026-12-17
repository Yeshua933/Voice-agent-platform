---
aliases:
  - cost per client
  - unit economics
  - plan margin
  - pricing model
reviewed: 2026-12-15
---

# Voice agent pilot costs and unit economics

**One-line:** One Mexican client costs about MXN 1.28 per call minute plus MXN 125 for its number and a share of the server, so the placeholder Básico and Profesional plans make money once hosting is shared, but barely on a dedicated server.

**Up:** [Project map](../README.md).

**Status (2026-12-16):** Competitor and carrier prices added 2026-12-16. Recalculated with list prices checked 2026-12-15 and one measured call. Plan prices are the code's **placeholders** (gate G1, "not for sale"), not offers. Hosting is an assumption until the Lightsail sizing is done. Currency is USD unless marked MXN; exchange rate 1 USD = MXN 19.93 (XE mid-market, 2026-12-16 02:25 UTC).

## Prices behind the model

This table lists each cost input and where it comes from.

| Item | Rate | Source |
|---|---:|---|
| Twilio Mexico local number | $6.25/month | [Twilio Mexico voice](https://www.twilio.com/en-us/voice/pricing/mx), "current as of December 2026" |
| Twilio Mexico mobile number (for example 55) | $15.00/month | Same |
| Receive a call on a Mexican number (TwiML Bin route, used today) | $0.0100/min + $0.0040/min SIP leg to OpenAI = **$0.0140/min** | Same |
| Receive a call over an Elastic SIP trunk (cheaper, not set up) | **$0.0060/min** | [Twilio Mexico SIP trunking](https://www.twilio.com/en-us/sip-trunking/pricing/mx), October 2026 |
| OpenAI `gpt-realtime-2.1-mini` | Audio $10 in / $20 out per 1M tokens; cached audio in $0.30 | [OpenAI model page](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini), checked 2026-12-15 |
| Caller transcription `gpt-realtime-whisper` | $0.017/min of caller speech | [OpenAI model page](https://developers.openai.com/api/docs/models/gpt-realtime-whisper), checked 2026-12-15 |
| OpenAI per call minute, **measured** | about $0.025/min | First call, 54 s, $0.0217 confirmed on OpenAI's usage page (code repo `docs/costs.md`) |
| OpenAI per call minute, **planning** | $0.05/min | Estimate: longer calls re-read the instructions every turn; replace after 10–20 calls |
| Lightsail server, 2 GB (agent, portal, worker, Postgres) | $12/month | [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/), with public IPv4; size not decided |
| Stripe Mexico, domestic card | 3.6% + MXN 3 per charge, plus 16% IVA on the fee | [Stripe Mexico pricing](https://stripe.com/en-mx/pricing) |
| IVA on plan prices | 16%, included in the shown price | Plans are stored "tax included" in the code |

Planning rate per call minute: $0.014 + $0.05 = **$0.064 (MXN 1.28)** on today's route, or $0.056 (MXN 1.12) on an SIP trunk. With the measured AI rate it is $0.039 (MXN 0.78).

## Fumifaster pilot cost

Five calls a day of three minutes for 30 days is 450 minutes. On the free Piloto plan the platform pays all of it.

| Line | USD/month |
|---|---:|
| 450 min × $0.064 | $28.80 |
| Mexico local number | $6.25 |
| Server (whole $12, one client) | $12.00 |
| **Total** | **$47.05 (≈ MXN 938)** |

A mobile number instead of a local one makes it $55.80. This sits just under the platform budget default of USD 50 a month (gate G8), so raise that budget or expect alerts if calls run longer.

## Cost per client against the plans

The plans below are the placeholders seeded in the code (migration `0016_plans.sql`). Each is shown at full use of its included minutes, with a local number, the planning AI rate and today's TwiML route.

| | Básico | Profesional |
|---|---:|---:|
| Price shown to the client (IVA included) | MXN 799 | MXN 1,499 |
| Included minutes | 150 | 400 |
| Extra minute | MXN 4.00 | MXN 3.50 |
| Revenue after IVA and Stripe | MXN 652 | MXN 1,226 |
| Call minutes cost | MXN 191 | MXN 510 |
| Number | MXN 125 | MXN 125 |
| Server, one client on it | MXN 239 | MXN 239 |
| **Margin, one client per server** | **MXN 97 (15%)** | **MXN 352 (29%)** |
| Server shared by 10 clients (MXN 24 each) | MXN 312 (48%) | MXN 567 (46%) |
| Same, with a mobile number instead | MXN 138 (21%) | MXN 393 (32%) |

Takeaways:

- **Extra minutes are profitable:** MXN 4.00 is MXN 3.45 after IVA against MXN 1.28 of cost; MXN 3.50 is MXN 3.02.
- **The fixed costs decide the margin.** On its own server, a Básico client with a mobile number loses about MXN 77 a month. Use a local number and share one server across clients.
- **Break-even with a shared server:** Básico covers its cost up to about 395 minutes and Profesional up to about 845, so the included minutes leave room for higher AI cost than planned.
- **A trial costs about MXN 135** (60 minutes plus half a month of number) per business that does not convert.
- An SIP trunk saves MXN 0.16 per minute: about MXN 24 a month on Básico and MXN 64 on Profesional.

Not counted: partner commission or sales time, support labour, email provider, CFDI invoicing provider, the client's own carrier charge for forwarding, income tax and currency moves. The console's Margin page uses `USD_MXN_RATE`, which defaults to 17.50; set it to the current rate (about 19.93) for real figures.

## What competitors in Mexico charge

These are AI phone receptionists sold to Mexican businesses, from each provider's public page checked 2026-12-16 unless marked. They are marketing prices, not quotes, and some leave out whether IVA is included. "Per included minute" divides the monthly price, with IVA, by the included minutes.

| Service | Monthly price | Included minutes | Extra minute | Setup | Per included minute |
|---|---:|---:|---:|---:|---:|
| **Ours: Básico (placeholder)** | MXN 799 with IVA | 150 | MXN 4.00 | None | MXN 5.33 |
| **Ours: Profesional (placeholder)** | MXN 1,499 with IVA | 400 | MXN 3.50 | None | MXN 3.75 |
| [Voztro](https://www.voztro.com/) | MXN 299 + IVA for the +52 number | 0 (pay as you go) | MXN 4.50 + IVA | None | MXN 7.53 at 150 min |
| [Vokey](https://vokey.ai/) Starter | MXN 999 (IVA not stated) | 100, one number | Not stated | None | MXN 9.99 |
| Vokey Business | MXN 2,499 | 500, two numbers | Not stated | None | MXN 5.00 |
| Callbeat Basic IA (from [Kosmo's comparison](https://kosmo.com.mx/blog/mejores-agentes-de-voz-ia-mexico), July 2026) | MXN 1,290 with IVA | 200 | MXN 2.80 | Not stated | MXN 6.45 |
| Callbeat Starter IA (same source) | MXN 2,800 with IVA | 900 | MXN 2.60 | Not stated | MXN 3.11 |
| [+Digital MX](https://masdigitalmx.com/) Básico | MXN 3,800 + IVA | 200 | MXN 15 (MXN 1,500 per 100) | MXN 12,000 + IVA, 3-month minimum | MXN 22.04 |
| [Codify Business](https://codifybusiness.com/) Crecimiento | MXN 5,900 + IVA, plus voice minutes at cost | Not stated | At provider cost | MXN 5,000 + IVA | — |
| [Recepción IA](https://recepcionia.mx/) Pro (dental clinics) | MXN 8,900 + IVA | 300 | Not stated | MXN 9,500 | MXN 34.41 |

Not comparable, so left out of the table: [Recepcionistapp](https://recepcionistapp.com/) (MXN 349–749, WhatsApp only, no phone calls), [Bukkii](https://www.bukkii.ai/mx/blog/recepcionista-virtual) (answers in English only), and [TitanIA](https://titania.lat/recepcionista-virtual-ia), [Sinerg-IA](https://sinerg-ia.mx/servicios/agentes-de-ia) and Neural-IA, which quote per project (Sinerg-IA: MXN 20,000–60,000).

The alternatives to an AI receptionist are a person or a phone menu. A full-time receptionist costs about MXN 9,600 a month at the 2026 minimum wage before benefits ([Catalizadora](https://catalizadora.ai/blog/recepcionista-o-asistente-de-ia-cuanto-cuesta)), or MXN 12,000–18,000 with benefits ([EZContact](https://ezcontact.ai/es/blog/2026-06-06-recepcionista-virtual-ia-pequenas-empresas-guia-2026/), a vendor blog). [Convok](http://www.convok.net/recepcionista-virtual) sells a virtual switchboard from MXN 625 + IVA a month that routes 10 calls to a landline.

Takeaways:

- **Básico is the cheapest entry plan with included minutes.** Vokey starts at MXN 999 for 100 minutes and Callbeat at MXN 1,290 for 200. Voztro is cheaper only below about 60 minutes a month.
- **Per minute, both placeholders sit in the middle of the market.** Callbeat's bigger plans and overage (MXN 2.20–2.80) are the cheapest seen. Our cost is about MXN 1.28 a minute, so there is room to match them.
- **Nobody else is near a human's cost.** Even the most expensive voice plan (MXN 10,300 with IVA) costs about what one receptionist does.
- **Pricing room:** Básico could rise towards MXN 999 and stay level with Vokey's entry plan. That is a gate G1 decision for the partners, not a change made here.

## Other carriers for the Mexican number

Twilio charges $6.25 a month for a Mexican local number and $0.0100 a minute to receive calls (see above). This table compares two other carriers' public prices, checked 2026-12-16.

| Carrier | Mexican local number | Receiving calls | Notes |
|---|---:|---:|---|
| Twilio | $6.25/month | $0.0100/min ($0.0060 on an SIP trunk) | In use; works with OpenAI SIP today |
| [Zadarma](https://zadarma.com/en/tariffs/numbers/mexico/) | $3/month (Mexico City, Monterrey, Guadalajara); $7.50 in most other cities | Free | Needs documents; two simultaneous calls per number; routing to OpenAI not tested |
| Telnyx | From $5/month (search result; Telnyx's Mexico page did not load) | Mexican rate not published | US rate from $0.0032/min ([Telnyx](https://telnyx.com/pricing/elastic-sip)) |

A carrier with free inbound calls would save about MXN 0.20 a minute against Twilio's TwiML route. That is worth testing once there are several clients, not for the first pilot.

## Formula and scaling

Monthly cost per client = number + server share + minutes × (carrier rate + AI rate). Margin = price ÷ 1.16 − Stripe fee − cost.

This table uses the planning rate, a local number and a dedicated $12 server for one client.

| Calls a day (3 min) | Minutes/month | USD/month |
|---:|---:|---:|
| 5 | 450 | $47.05 |
| 10 | 900 | $75.85 |
| 30 | 2,700 | $191.05 |
| 100 | 9,000 | $594.25 |

## Commercial economics

Track actual cost per answered call, per qualified lead and per converted customer. Gross contribution = subscription + extra minutes − direct service costs. Price packages with included minutes and a per-minute charge for extras; never promise unlimited calls. Validate willingness to pay with Fumifaster before setting real prices (gate G1). Replace the planning AI rate with the average of the first 10–20 test calls.

Go-live steps and the number choice: [Fumifaster go-live](../operations/pilots/fumifaster/go-live.md). Server sizing, initial cash investment (inversion inicial), and Mexico launch budget: [Startup investment and server costs](startup-investment-and-server-costs.md).
