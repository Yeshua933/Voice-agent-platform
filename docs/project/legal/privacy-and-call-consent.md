---
aliases:
  - aviso de privacidad
  - LFPDPPP voice agent
  - call recording disclosure
  - Twilio Mexico regulatory bundle
---

# Privacy, call consent, and telephony compliance

**One-line:** Require an upfront spoken AI and privacy disclosure on every live call, collect only minimum callback details, and complete Mexican telecom registration and legal review before paid scale.

**Up:** [Legal and compliance](README.md) · [Project map](../README.md).

**Status (2026-12-17):** Operational checklist prepared for the Fumifaster pilot and early hotel demos; this is an operational guide, not formal legal advice. Have Mexican counsel review the *Aviso de Privacidad* and client MSA before charging external customers. Review by 2027-02-15.

## Spoken disclosure on live calls (Gate H2)

Every live business line must state clearly in the opening greeting (in Spanish, and in English when switched) that:

1. An automated AI assistant is answering on behalf of the business.
2. The call may be transcribed or logged so the business can follow up accurately.
3. Callers should not share sensitive personal data (payment card numbers, CURP/RFC, ID numbers, or medical details) over the phone.

Do not activate live forwarding on any client business until the client owner approves the exact spoken disclosure in the Setup wizard ([Client onboarding SOP](../operations/client-onboarding-sop.md)).

## Mexico privacy and telecom checklist

The table below summarizes the key compliance areas for operating AI phone receptionists in Mexico (and bilingual US/Mexico demos).

| Area | Operational requirement | Current status |
|---|---|---|
| **Mexican LFPDPPP (*Aviso de Privacidad*)** | Each client business acts as data controller for its callers; publish a clear privacy notice covering call transcripts and callback contact details. | Open — draft and have counsel review before paid launch |
| **Data minimization** | Store only caller name, callback number, and short inquiry summary needed for follow-up. Never copy raw transcripts or caller PII into this Vault. | Enforced operationally; keep Vault free of caller PII |
| **Sensitive verticals (clinics/medical)** | Keep healthcare/clinical workflows out of Phase 1 until privacy and regulatory controls are verified. | Out of scope for Phase 1 ([Business model](../business/README.md)) |
| **Twilio Mexican local number** | Purchasing a Mexican local number requires an approved Twilio Regulatory Bundle (business identity + Mexican address proof). | Pending joint co-founder sign-off ([Fumifaster go-live](../operations/pilots/fumifaster/go-live.md#get-the-mexican-number)) |
| **Client agreement and CFDI billing** | Define service scope, uptime expectations, overage billing, and Mexican CFDI / Stripe invoicing before charging paid clients (Gate G2). | Open — required before first paid customer ([Roadmap](../ROADMAP.md)) |

## Related

- [Client onboarding SOP](../operations/client-onboarding-sop.md)
- [Production readiness](../technical/production-readiness.md)
- [Roadmap](../ROADMAP.md)
