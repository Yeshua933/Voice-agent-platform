---
aliases: [Knowledge redesign, context page, learning loop, caller questions, sector templates, knowledge framework]
reviewed: 2026-12-07
---

# Knowledge framework plan

This plan turns the Knowledge page (`/context`) into a set of tabs that any business can turn on or off, learn from its calls with, and start from sector templates. It sits under [PROGRESS.md](PROGRESS.md) and follows the [billing and onboarding plan](billing-onboarding-plan.md) (B1–B15).

**Status (2026-12-07):** K1 to K3 are done (see the tracker below). K4 to K6 are planned and their designs may change.

## Goal

The owner said on 2026-12-07: make Knowledge a framework businesses plug into, opt in and out of, and learn from. What callers ask gets surfaced to the business, organized and improved over time, and sector templates help new businesses start well. The interface has to stay clean: grouped layouts, easy navigation and clear controls instead of walls of text.

## Layout: one area, six tabs

Knowledge stays one item in the sidebar. Inside it, a tab bar splits the work by what the owner wants to do. Every tab edits **one shared draft**, so changes on several tabs are saved and published together from one bar at the bottom of the area.

```mermaid
flowchart LR
    K[Knowledge] --> O[Overview]
    K --> B[Business info]
    K --> A[Answers]
    K --> Q[Caller questions]
    K --> G[Agent]
    K --> P[Review and publish]
    O -. "next steps link to" .-> B & A & Q & G
    Q -- "Answer it" --> A
    T[Sector templates] -. "K3: add questions" .-> A
```

*Takeaway: Overview says what to do next; every other tab is one job. Editable source: [diagrams/knowledge-tabs.mmd](diagrams/knowledge-tabs.mmd).*

This table lists each tab and what it holds.

| Tab | Holds | Built in |
|---|---|---|
| Overview | Live and draft version, a readiness checklist (hours, services, answers, privacy notice, language), open caller questions, links to each next step | K1 (counts), K4 (trends) |
| Business info | Name, phone, address, website, hours, services, sectors, in grouped cards | K1 |
| Answers | Common questions and their answers, searchable, grouped by category | K1 (list), K3 (categories, templates) |
| Caller questions | What callers asked that the agent could not answer, grouped by topic with status tabs | K1 (current list), K2 (topics) |
| Agent | Language and style, greeting and privacy notice, tools | K1 |
| Review and publish | What the agent gets, changes from the live version, version history | K1 |

## How learning works (K2 onward)

Today each unanswered question is a row, and rows group only when their words match. K2 groups them into **topics**, such as "Price of fumigation", each with a life cycle:

```mermaid
stateDiagram-v2
    [*] --> New: a call has an unanswered question
    New --> Answered: an answer is published
    New --> Dismissed: owner dismisses, with a reason
    Answered --> Confirmed: no repeat in the next 14 days
    Answered --> Reopened: callers still go unanswered
    Reopened --> Answered: a better answer is published
    Dismissed --> New: owner restores it
```

*Planned (K2 and K4). Editable source: [diagrams/topic-lifecycle.mmd](diagrams/topic-lifecycle.mmd).*

Every question also records **which detector found it** (the phrase list today, the AI reviewer once D4 picks a model) and its version, so detectors can be compared on the same calls.

## Opt in and opt out

These are the settings, one switch each under Settings, plus the platform's existing kill switch per feature.

| Setting | Default | Effect |
|---|---|---|
| Learn from calls | On | Caller questions tab and the after-call detection (today's `knowledge_gaps` feature) |
| Template suggestions | On | Answers tab suggests questions from the business's sector (K3) |
| Share anonymized questions | Off | The question text, with no caller or call details, helps the platform improve sector templates (K5) |

## Phases

This table lists the build phases in order. Each phase is one PR closed with `npm run verify` and a smoke check.

| ID | Phase | What ships |
|---|---|---|
| K1 | Tabs and shared draft | The six tabs, one draft with a sticky save and publish bar, the Overview readiness checklist. No data changes |
| K2 | Caller-question topics | `knowledge_topics` table; each question gets a topic, a detector and a detector version; status tabs; merge, split, dismiss with reason, restore |
| K3 | Sector templates | Platform-managed template library per sector (questions with suggested answers); the Answers tab adds them; answer categories |
| K4 | Learning checks and settings | Worker confirms or reopens answered topics; the three switches above; Overview trends; weekly summary in the bell and email |
| K5 | Platform insights | Console page across businesses that opted in: top topics per sector, promote one to a template |
| K6 | Test batch | Automated tests for K1–K5 |

## Open questions

- Which sectors get templates first. The default is pest control, then plumbing and cleaning, from the businesses onboarded so far.
- Whether the AI reviewer (gate D4) is turned on before K2. Topics work with the phrase list but group better with the AI.

## Tracker

This table records each phase's status, pull request and what its smoke check showed.

| ID | Status | PR | Updated | Notes |
|---|---|---|---|---|
| K1 | done | [PR 59](https://github.com/Yeshua933/Voice-agent-platform/pull/59) | 2026-12-07 | `/context` is now a layout route with six child routes (`/context`, `/business`, `/answers`, `/questions`, `/agent`, `/publish`) sharing one TanStack Form draft (`components/knowledge/editor.tsx`) and one sticky save and publish bar. Overview: readiness checklist with links, status, greeting, top open questions. Answers: search, count, icon actions. Caller questions: "Answer it" adds the row and opens Answers. Caller questions tab hidden when `knowledge_gaps` is off. Smoke on vap_test: unsaved edits survive tab changes, answer from a caller question then publish resolves it, 375 px layout; e2e updated for the tabs, 43 pass. Mermaid sources added; not rendered to SVG in this PR |
| K2 | done | [PR 60](https://github.com/Yeshua933/Voice-agent-platform/pull/60) | 2026-12-07 | Migration 0028: `knowledge_topics` (RLS; key, kind, label, status new/answered/confirmed/reopened/dismissed, dismiss reason, answered-by version, first and last seen, merged-into) and `unanswered_questions.topic_id`, `detector`, `detector_version`. `@vap/db` topics: word rules in Spanish and English put questions into 7 kinds (prices, hours, location, service area, appointments, payment, safety), others keep their own wording; the worker records the reviewer model and rubric version as the detector and assigns topics; older questions get topics when the page loads. Publishing an answer resolves all the topic's open questions and marks it answered by that version; a new open question reopens it ("Asked again"). Caller questions tab: filters (needs an answer, answered, dismissed, all) with counts, topic cards, rename, merge, dismiss with preset or written reason, restore, move a question to its own topic, which detector found each question. Retention also clears topic names made from caller words. Smoke on vap_test: 6 questions became 5 topics (two price wordings grouped), merge, dismiss, answer and publish, a new price question reopened it. "Confirmed" is set in K4 |
| K3 | done | [PR 61](https://github.com/Yeshua933/Voice-agent-platform/pull/61) | 2026-12-07 | Migration 0029: platform table `knowledge_templates` (type of business, language, question, suggested answer, topic kind, order, shown), seeded with 39 templates for pest control, plumbing and cleaning in es-MX and en-US, and feature `knowledge_templates` (on by default, kill switch). Business info: **Type of business** (`profile.industry`, not sent to the agent). Answers: **Suggested for …** card in the agent's language, Add and Add all, already-added ones hidden, badges for template rows and for text in [brackets]; drafts may keep brackets, publishing refuses them. Console → **Answer templates** (`tenants:create`, audited): filter by type and language, add and edit, hide, new types. Smoke on vap_test: owner chose pest control, saw 8 suggestions, added 2, publish refused until the brackets were replaced, then published; console lists 8 rows. Not yet: the onboarding wizard does not ask the type of business; the refusal message is English only |

