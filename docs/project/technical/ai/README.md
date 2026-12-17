# AI voice model and provider options

**One-line:** Start with direct OpenAI Realtime SIP integration; evaluate other voice stacks on Mexican Spanish quality, correctness, latency and actual cost.

**Up:** [Technical reference](../README.md) · [Project map](../../README.md).

**Status (2026-12-01):** Proposed shortlist, not benchmarked.

## Provider choices

The table distinguishes integrated models from managed orchestration platforms. No provider is assumed to be best without testing.

| Option | Architecture | Trade-off |
|---|---|---|
| [OpenAI Realtime](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) | Speech-to-speech with tools and SIP | Baseline; direct control, own backend |
| [Gemini Live](https://ai.google.dev/gemini-api/docs/live) | Realtime multimodal API | Evaluate telephony bridge and Spanish quality |
| [Amazon Nova Sonic](https://aws.amazon.com/nova/) | Speech-to-speech through Bedrock | Evaluate AWS integration and telephony requirements |
| [Vapi](https://vapi.ai/) | Managed voice-agent orchestration | Faster integrations, platform fees |
| [Retell](https://www.retellai.com/) | Managed phone agent | Compare transfers, analytics and all-in cost |
| [ElevenLabs Agents](https://elevenlabs.io/agents) | Managed conversational voice | Compare language quality, tools and pricing |
| Deepgram + text model + speech synthesis | Cascaded speech-to-text, reasoning and text-to-speech | More component control, more integration and latency risk |

## Pilot model and benchmarking

Default configuration: gpt-realtime-2.1-mini; model selection stays in environment configuration. Compare against gpt-realtime-2.1 using identical synthetic Spanish scripts; include accents, interruptions, background noise, unknown prices and adversarial prompts. Measure response latency, factual accuracy, false promises, completion and cost. Provider rates and region availability must be checked before switching.

The business profile is injected into session instructions, not model training. Future dynamic pricing or lead creation will use tool calls whose validated execution stays in our backend.

Sources for baseline: [OpenAI model reference](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) and [pricing](https://developers.openai.com/api/docs/pricing), accessed 2026-12-01. Alternative vendor links are evaluation entry points, not verified quotes.
