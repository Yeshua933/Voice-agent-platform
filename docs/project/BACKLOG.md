---
aliases:
  - voice agent backlog
  - Go scoring worker
  - rewrite worker in Go
  - AI call scoring add-on
  - open-source scoring model
  - job queue or database
---

# Voice agent platform backlog

**One-line:** Work agreed but not scheduled: rewrite the scoring worker in Go on the existing Postgres job queue, and make AI call scoring a paid per-business add-on.

**Up:** [Active work](ACTIVE.md) · [Project map](README.md).

**Status (2026-12-12):** Both items are planned; nothing is started. Code facts below were checked on `origin/main` at commit `71070a5`. Review by 2027-01-15.

## Rewrite the scoring worker in Go

The scoring worker reviews each finished call and writes its score, the caller questions the agent could not answer, and follow-ups. Today it is TypeScript (`apps/worker`). Rewriting it in Go is planned for four reasons:

- It is self-contained, so the risk is low: live calls never depend on it.
- It is where data processing will grow: Knowledge topics, learning from calls and sector templates.
- It is a good first Go project for Yeshua.
- The job contract is plain SQL, so the Go worker can reuse it as is.

Steps:

1. Port claim, finish, retry, scoring and retention to Go against the same tables.
2. Run it in **shadow mode** beside the TypeScript worker: it reads the same calls and writes results to a side table, never to `call_scores`.
3. Compare outputs on the same calls (score, flags, unanswered questions, follow-ups) until they match.
4. Cut over, then retire the TypeScript worker.

Later, in this order: move the call agent to Go; add a Rust analytics service only once call volume justifies it. The portal stays TypeScript.

## Job queue decision: Postgres, not a separate queue

**Decision (2026-12-07):** keep Postgres as the job queue. Jobs are rows in a table, claimed with `SELECT … FOR UPDATE SKIP LOCKED`, and `LISTEN/NOTIFY` wakes the worker. The reasons:

- No new infrastructure to run or pay for.
- A job is queued in the same transaction as the call data, so a job is never lost or orphaned.
- Retries, failures and the backlog are visible with plain SQL.

Revisit a dedicated queue such as NATS or Redis Streams when there are several consumers, high volume, or one event must fan out to several services.

**How the current worker picks up jobs (checked in the code):** the agent inserts a row into `score_jobs` and sends `pg_notify` on the score-jobs channel (`apps/worker/src/queue.ts`). The worker listens on that channel and also polls every 30 seconds as a backstop (`apps/worker/src/worker.ts`). It claims one job at a time with `FOR UPDATE SKIP LOCKED`, takes back jobs left running for more than 10 minutes, and retries after 30 and then 60 seconds, marking a job failed after 3 attempts. The Go worker keeps this contract, so the decision above is already how the system works.

## Make AI call scoring a paid per-business add-on

Today a call is scored by code checks plus a rule-based stand-in: a phrase list that finds "I don't have that information" answers and rates every criterion 4 (`FakeReviewer` in `packages/scoring/src/reviewers.ts`). An AI reviewer is written but switched off until the owner picks a model (gate D4). AI scoring costs money on every call, so it becomes an add-on that each business turns on.

1. Pick the model (gate D4) after trying it on 10 to 20 test calls.
2. Use the existing feature switch `scoring.ai_reviewer` (already in the catalogue, off by default) and tie it to billing as an extra charge.
3. Record the AI cost of each call as its own `scoring` cost line.
4. Keep the phrase list as the fallback for businesses without the add-on.
5. During rollout, run both on the same calls and compare them before relying on the AI result.

## Evaluate open-source models for scoring

This is an investigation; no model is picked yet. Yeshua would like open-source models where they are good enough, since they can cost less than hosted ones.

- Make the reviewer provider-pluggable, so each business can be on an open-source or a hosted model. The OpenAI reviewer already accepts a custom API base URL, so an OpenAI-compatible server such as Ollama or vLLM may plug in with little change.
- Try Qwen, Llama or Mistral, self-hosted or on a cheap host, for scoring and for grouping questions into Knowledge topics. Mexican Spanish quality is the first test.
- Multilingual embeddings such as bge-m3 could group topics cheaply without a chat model.
- Compare each candidate with the hosted model and the phrase list on the same calls: agreement, cost per call and speed.
