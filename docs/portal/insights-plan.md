---
aliases: [Knowledge insights, console insights, platform learning, opportunities, customer insights]
reviewed: 2026-12-07
---

# Knowledge insights plan (platform console)

This plan adds a platform-side **Insights** area to the admin console. It learns from Knowledge data across customers, shows where agents fall short, and turns that into optimizations and insights we can sell. It complements the business-side [Knowledge framework plan](knowledge-plan.md).

**Status (2026-12-07):** C1 is done. C2 to C5 are planned. The business-side K4 is paused on branch `claude/knowledge-k4-wip`; C2 brings in its share switch and confirm job.

## Goal

The owner said on 2026-12-07: work on the admin and developer side, not the business clients, to build a platform that learns from the data, iterates, and sells optimizations and insights to customers. Same bar for the interface: grouped, tabbed, not text-heavy.

## Layout

Console → Businesses → **Knowledge insights**, with a 7, 30 or 90 day range shared by every tab (`?days=`).

This table lists the tabs and the phase that builds each.

| Tab | Shows | Phase |
|---|---|---|
| Overview | Calls, share with an unanswered question, open and answered topics, days to answer; calls per week; split by type of business | C1 |
| Topics | For one type of business: each topic kind's share of calls, customers asking and answering, a template-candidate signal | C1 |
| Customers | Each customer's opportunity score (0–100), the signals behind it and a suggested pitch | C1 |
| Answers | Published answers that reduced the question, and ones callers keep asking about | C2 |
| Detectors | Phrase list compared with the AI reviewer on the same calls | C2 |

## Privacy

Views across customers use topic kinds and counts only, never callers' words. Exact wording is shown only inside one customer's own (audited) view, or from customers who turned on "Share anonymized questions" (K4 switch, arriving with C2).

## Phases

This table lists the phases in order, one PR each.

| ID | Phase | What ships |
|---|---|---|
| C1 | Read-only insights | Overview, Topics and Customers tabs from existing data |
| C2 | Answer effectiveness and detectors | Answers and Detectors tabs; the share switch and topic confirmation from K4 |
| C3 | Act on insights | Promote a topic to a template; an opportunity pipeline per customer (new, pitched, won, dismissed) with notes and owner |
| C4 | Customer insight reports | A monthly report per customer we can send or sell |
| C5 | Test batch | Automated tests for C1–C4 |

## Tracker

This table records each phase's status, pull request and smoke check.

| ID | Status | PR | Updated | Notes |
|---|---|---|---|---|
| C1 | done | [PR 62](https://github.com/Yeshua933/Voice-agent-platform/pull/62) | 2026-12-07 | `server/insights.ts` (one admin query set, `tenants:read`), `/console/insights` layout with range and three tabs. Opportunity score: unanswered share of calls (up to 40), open topics (up to 25), reopened answers (10), fewer than 3 answers (10), no privacy notice (5), type of business not set (5), unused templates (5); pitches follow from the signals. Calls per week drawn as bars with no chart library. Smoke on vap_test with 22 planted calls: overview 55% unanswered, prices 41% of pest-control calls flagged as a template candidate, both customers scored 65 with pitches; 375 px layout |
