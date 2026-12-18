---
aliases:
  - naming effort
  - brand name
  - domain name
  - visual theme
  - bilingual brand US Mexico
  - rebranding voice platform
---

# Brand naming, visual theme, and domain selection effort

**One-line:** Select one bilingual brand name, visual theme, and `.com` domain that works naturally in both Mexico and the United States so the product can move off the internal `voice.whitetower.app` hostname when launching commercially.

**Up:** [Design and brand](README.md) · [Project map](../README.md) · [Deploy plan](../technical/infrastructure/deploy-plan.md).

**Status (2026-12-17):** Effort opened; no commercial brand name or domain purchased yet. `voice.whitetower.app` remains the live technical hostname during the Fumifaster pilot. Domain availability and trademark checks are pending. Review by 2027-02-15.

## Naming requirements for US and Mexico

The commercial brand must sound credible to small business owners, hotels, and restaurants in Mexico while also working smoothly for US bilingual and English-speaking clients without needing a rename later.

- **Bilingual pronunciation:** Easy to pronounce and spell aloud over the phone in both Mexican Spanish and American English (avoid `th`, `j`/`h` ambiguity, `ll`, or awkward silent letters).
- **Short and memorable:** Ideally 1 word (5–9 letters) or 2 short words that fit cleanly on a mobile header, email sender (`hola@` / `hello@`), and Instagram handle.
- **No accidental slang or double meanings:** Check every finalist in Mexican Spanish, general Latin American Spanish, and US English.
- **Product headroom:** Does not trap the company only in "voice" if WhatsApp, SMS, or messaging channels are added later.
- **Domain and legal hygiene:** Clean `.com` (preferred) or `.ai` available at standard registrar pricing (~$12–$15/year for `.com` via Cloudflare Registrar), matching social handles, and clear of conflicting trademarks in Mexico (Instituto Mexicano de la Propiedad Industrial [IMPI]) and the United States (United States Patent and Trademark Office [USPTO]).

## Shortlist of bilingual name candidates

The table below organizes initial name candidates by positioning angle. Domain and trademark availability have not been verified yet.

| Angle | Candidate names | Domain patterns to check | Why it fits US + Mexico |
|---|---|---|---|
| **Voice and instant reception** | **Vozia**, **Atendia**, **Contesta**, **Aloa**, **Vozly** | `vozia.com`, `atendia.com`, `aloa.ai`, `usecontesta.com` | Immediately signals answering calls in Spanish; soft vowels pronounce easily in English |
| **Speed, clarity, and connection (voice + future chat)** | **Velora**, **Clarivo**, **Tonalia**, **Lineo**, **Nexora**, **Pulso** | `velora.ai`, `clarivo.com`, `tonalia.com`, `lineo.ai`, `getpulso.com` | Works equally well for Mexican hospitality/SMBs and US service businesses; not locked to voice only |
| **Warm hospitality and modern desk** | **Kora Desk**, **Solis Desk**, **Brisa Desk**, **Aurea** | `koradesk.com`, `solisdesk.com`, `aurea.ai` | Warm, trustworthy tone for hotels, clinics, restaurants, and local services |
| **Platform hub separation** | Keep `voice.whitetower.app` internal; launch commercial brand on new `.com` | `app.<brand>.com` (portal), `<brand>.com` (marketing site), `hola@<brand>.com` (Resend) | Keeps Yeshua's personal WhiteTower infrastructure brand clean and separate from the partner-operated commercial brand |

## Visual theme and brand direction

The deployed portal already ships a clean neutral light/dark theme (`Inter`, blue accent, Radix UI components) plus per-business logo and accent color settings (`Settings → Branding`, iteration P11). The commercial brand theme should build on that foundation rather than requiring a UI rewrite.

The table below defines the recommended visual theme direction for the marketing site, pitch decks, and portal defaults.

| Theme element | Recommended direction | Rationale |
|---|---|---|
| **Tone of voice** | Warm, practical, zero hype, transparent ("No inventa precios; tú tienes el control") | Small business owners in Mexico and the US distrust flashy AI promises; clarity and control close deals |
| **Color palette** | Deep navy/slate primary (`#0F172A` / `#1E293B`), crisp white/warm-gray surfaces, confident teal or cobalt accent (`#0D9488` or `#2563EB`), emerald for live/active status | High contrast on desktop and 375 px mobile; feels trustworthy for hotels, clinics, and service businesses (matches portal light/dark system) |
| **Typography** | `Inter` or `Plus Jakarta Sans` for headings and UI; clean tabular numerals for minutes, scores, and MXN/USD figures | Already used in the portal; legible in both Spanish (accents `á, é, í, ó, ú, ñ`) and English |
| **Photography and video style** | Real local environments (hotel front desk, busy restaurant, technician on a job) paired with clean cropped portal clips | Grounded, relatable storytelling rather than generic glowing robot illustrations |

## Execution checklist to select and launch the brand

Work through these steps together with both co-founders and the marketing & operations lead before printing marketing materials or buying a domain.

1. **Pick top 5 favorites:** Review the shortlist above (plus any family ideas) and narrow to 5 finalists that all three like saying out loud in Spanish and English.
2. **Check domains and handles:** Check `.com` (and optional `.mx` / `.ai`) availability on Cloudflare Registrar plus Instagram, TikTok, Facebook, and LinkedIn handle availability.
3. **Run basic trademark screening:** Search USPTO TESS (United States) and IMPI Marcanet (Mexico) in software/telecommunications classes (Class 9 and Class 42) to avoid obvious conflicts.
4. **Lock final name, logo, and palette:** Create a lightweight brand kit (SVG logo mark, dark/light wordmark, hex colors, favicon) in Figma or Canva.
5. **Buy domain and configure technical cutover:** Register the `.com` under Cloudflare, add the Traefik hostname for `app.<brand>.com` (keeping `voice.whitetower.app` or redirecting cleanly), verify `hola@<brand>.com` in Resend for production emails, and launch a 1-page bilingual marketing site with the Hoteles Brisa Nopal demo.
