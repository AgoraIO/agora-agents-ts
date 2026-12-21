---
sidebar_position: 10
title: Early access providers
description: Use Rime Prism, Soniox Omnio, Fish Audio Realtime, Gemini preview models and Gradium Full-Duplex TTS in ephemeral sessions.
---

# Early access providers

Some providers and models are in early access. They work in ephemeral sessions, on the same v3 endpoint as every other provider. There is nothing to configure: the SDK detects them in the start request and adds the `agora-feature` header that enables them.

```typescript
import { Agent, RimePrism } from "agora-agents";

const session = new Agent({ client })
    .withInstructions("You are a helpful voice assistant.")
    .withGreeting("Hi, how can I help?")
    .withMllm(new RimePrism({ apiKey: process.env.RIME_API_KEY! }))
    .createSession({ channel: "demo", agentUid: "1", remoteUids: ["100"] });

const sessionId = await session.start();
```

## Providers

| Provider | Builder | Detected from | `agora-feature` |
| --- | --- | --- | --- |
| Gemini ASR preview models | `GeminiSTT` | `asr.vendor` is `gemini` and the model is `gemini-transcribe-live-1` or `gemini-transcribe-1` | `gemini` |
| Gemini Live preview models | `GeminiLive` | `mllm.vendor` is `gemini` and the model is `gemini-4-live`, `gemini-4-live-translate` or `models/gemini-live-1` | `gemini` |
| Gemini Live Duplex | `GeminiLiveDuplex` | `mllm.vendor` is `gemini_duplex` | `gemini` |
| Fish Audio Realtime-1 Mini | `FishAudioRealtime` | `mllm.vendor` is `openai`, the URL is `wss://api.fish.audio/v1/realtime` and the model is `realtime-1-mini` | `fish-audio` |
| Rime Prism | `RimePrism` | `mllm.vendor` is `rime` | `avatar-actions` |
| Soniox Omnio | `SonioxOmnio` | `mllm.vendor` is `soniox` | `avatar-actions` |
| Gradium Full-Duplex TTS (multi-speaker) | `GradiumTTS` with `speakers` | `tts.vendor` is `gradium` and `params.speakers` is not empty | `avatar-actions` |

Matches are exact. Other models from the same providers, `RimeTTS` and single-voice Gradium are in production and need no header. An agent that uses several early access providers sends every feature it needs, for example `gemini,avatar-actions`.

Use these providers in RTC sessions. Phone calls with them are not verified.

See the [vendor reference](../reference/vendors.md) for the options of each builder.

## Ephemeral sessions only

`agent.save()` and `savedAgent.update()` throw a `V3ValidationError` before sending a request when the configuration uses an early access provider:

```text
Rime Prism is currently available for ephemeral sessions only. Use agent.createSession() to start a session without saving the agent.
```

After an ephemeral session starts, `say()`, `inject()`, `interrupt()`, `update()`, `getInfo()`, `history()` and `stop()` work as they do for any other session.

## The routing header

The header is added to `POST /sessions/ephemeral` only, whether you use AgentKit or call `client.sessions.startEphemeral()` with your own body. If you set `agora-feature` yourself, the SDK keeps your values and adds the ones it detects. `requiredPreviewFeatures(pipeline)` returns the features that a pipeline needs.

This header goes to Agora. The `headers` option on a model or TTS vendor is different: it is sent to the provider. Never put `agora-feature` there.

## Moving from v2.21

- Set instructions, messages and the greeting on the agent with `withInstructions()`, `withMessages()` and `withGreeting()`, not on the vendor.
- `parameters.mllm_direct_audio`, which streams the caller's audio straight to the speech-to-speech model for lower latency, has no v3 setting yet.
- `createPreviewRoute`, `previewRequestHeaders`, `applyPreviewShape`, `PreviewRoute` and `PREVIEW_API_BASE_URL` are removed. Early access sessions no longer use a separate host.
- Imports from `agentkit/preview` still work and refer to the same classes as the package root.

## For contributors

The rules are in one table, `RULES` in `src/v3/preview-features.ts`.

- To add a provider, add its builder and one rule, then cover it in `tests/unit/agentkit/early-access.test.ts`.
- To move a provider to production, remove its rule. The header and the save restriction go away together.
