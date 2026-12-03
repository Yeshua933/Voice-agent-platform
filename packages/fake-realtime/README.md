# Fake OpenAI Realtime

A stand-in for OpenAI Realtime that replays a recorded-style call, so whole calls can be tested without a phone or an OpenAI key. It serves the REST call endpoints (`POST /v1/realtime/calls/{id}/accept` and `/reject`, always 200) and the sideband WebSocket (`/v1/realtime?call_id=…`). It records what the agent sends.

**Status (2026-12-03):** used by `apps/agent/test/call-replay.test.ts` and the `fake-openai` development script. The fixtures are hand-written; a real call recording (gate H1), reviewed and anonymised by the owner, should be added when it exists.

## Fixtures

This table lists the fixtures in `fixtures/` and what each one checks.

| Fixture | What happens | What it checks |
|---|---|---|
| `qa` | Greeting, a price question the agent cannot answer, thanks, goodbye; usage on every event | Lines in order, costs (I5 hand calculation: $0.017180), call end, scoring |
| `tool-call` | The model calls `test_lookup` with a phone number, then a tool the business has not turned on | Tool log, masked arguments, results sent back, refusal |
| `hangup-mid-answer` | The caller hangs up while the agent is answering (only deltas, then `response.done` with status `cancelled`) | Only completed lines are saved; the call still ends |

A fixture is `{ name, description, steps }`. Each step is one of:
- `{ "after_ms": 700, "event": { … } }`: wait, then send a server event.
- `{ "wait": "function_call_output", "timeout_ms": 5000 }`: wait for the agent's reply to a tool call.
- `{ "after_ms": 700, "close": 1000 }`: close the socket (the call ends).

## Where the event names come from

Event names and fields were checked on **2026-12-03** against the type definitions of the `openai` npm package v6 (`resources/realtime/realtime.d.ts`, `calls.d.ts`), which are generated from OpenAI's API specification:

| Event | Fields used |
|---|---|
| `response.output_audio_transcript.done` | `item_id`, `transcript` |
| `response.output_audio_transcript.delta` | `item_id`, `delta` |
| `conversation.item.input_audio_transcription.completed` | `item_id`, `transcript`, `usage` (`type: "tokens"` or `"duration"`) |
| `response.done` | `response.status`, `response.usage` (`input_token_details`, `cached_tokens_details`, `output_token_details`) |
| `response.function_call_arguments.done` | `call_id`, `name`, `arguments` (JSON string) |

What the agent sends back: `response.create` (greeting), `conversation.item.create` with a `function_call_output` item, then `response.create`. Not yet confirmed against a real call (gate H1).

## Use

```ts
import { loadFixture, scaleFixture, sendIncomingCall, startFakeRealtime } from "@vap/fake-realtime";

const fake = await startFakeRealtime({ fixture: scaleFixture(loadFixture("qa"), 0.05) });
// Start the agent with OPENAI_API_BASE=fake.apiBase and OPENAI_REALTIME_URL=fake.realtimeUrl, then:
await sendIncomingCall("http://127.0.0.1:3197/webhooks/openai", "whsec_…", { callId: "rtc_1", to: "+16895881826", from: "+15555550123" });
await fake.finished("rtc_1");
```

Locally: `npm run fake-openai -w apps/agent` (fixture from `FAKE_OPENAI_FIXTURE`, default `qa`), then `npm run webhook:test -w apps/agent`.
