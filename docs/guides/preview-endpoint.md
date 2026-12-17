---
sidebar_position: 10
title: Preview Endpoint
description: Preview routing for Gradium two-voice TTS, Rime Prism, Soniox Omnio, Fish Audio Realtime-1 Mini, Gemini Live, and Gemini ASR.
---

# Preview Endpoint

Gemini TTS, Gemini 3.8 MLLMs, OpenAI GPT Live, and the Gemini 3.5 and 3.7 transcription models are served by the production Conversational AI gateway.
The [Gemini Live preview models](#gemini-live-preview-models) are the exception.
Existing integrations require no routing changes: `AgentSession` sends them through the client's configured
regional endpoint without a preview feature header.

The preview endpoint also serves [Gemini ASR preview models](#gemini-asr-preview-models), [Fish Audio Realtime-1 Mini](#fish-audio-realtime-1-mini), [Soniox Omnio](#soniox-omnio), [Rime Prism](#rime-prism), and [Gradium two-voice TTS](#gradium-two-voice-tts).

```typescript
import { Agent, GeminiLive, GeminiLiveModels } from "agora-agents";

const session = new Agent({ client })
    .withMllm(
        new GeminiLive({
            apiKey: process.env.GOOGLE_API_KEY!,
            model: GeminiLiveModels.Live38ExtendedThinking,
            thinkingLevel: "medium",
        }),
    )
    .createSession({ channel: "demo", agentUid: "1", remoteUids: ["100"] });

const agentId = await session.start();
```

The low-latency `models/gemini-3.8-live` model is the default. `thinkingLevel` is sent only for
`models/gemini-3.8-live-extended-thinking` and the preview `gemini-4-live` and `models/gemini-live-1` models. Gemini sessions keep the Google credential at top-level
`mllm.api_key`, never at `mllm.params.api_key`, and use the production `mllm.greeting_message` field.

## Gemini Live preview models

`gemini-4-live`, `gemini-4-live-translate` and `models/gemini-live-1` run on the preview endpoint behind `agora-feature: gemini`. `AgentSession` detects them from `mllm.params.model` in the resolved body, so `GeminiLive` and hand-written configs route the same way. Model IDs are sent exactly as written; `gemini-4-live` and `gemini-4-live-translate` have no `models/` prefix, and `models/gemini-live-1` has one.

| Model | Constant | Notes |
| ----- | -------- | ----- |
| `gemini-4-live` | `GeminiLiveModels.Live4` | Voice model. Accepts `thinkingLevel` (`low`, `medium`, `high`). |
| `gemini-4-live-translate` | `GeminiLiveModels.Live4Translate` | Live Translate: speech in, translated speech out. Use `translateTo` and `echoTargetLanguage`. |
| `models/gemini-live-1` | `GeminiLiveModels.Live1` | Gemini Live 1 preview voice model. Accepts `thinkingLevel` (`low`, `medium`, `high`). |

Gemini Live Duplex 1 runs through a separate vendor, see [Gemini Live Duplex](#gemini-live-duplex).

```typescript
new GeminiLive({
    apiKey: process.env.GOOGLE_API_KEY!,
    model: GeminiLiveModels.Live4,
    thinkingLevel: "medium",
});

new GeminiLive({
    apiKey: process.env.GOOGLE_API_KEY!,
    model: GeminiLiveModels.Live4Translate,
    translateTo: "es",
    echoTargetLanguage: false,
});
```

`thinkingLevel` on `gemini-4-live` works exactly as on `models/gemini-3.8-live-extended-thinking`: it is sent as
`mllm.params.thinking_level`, and the field is omitted when no level is set. The service default applies in that case.
`gemini-4-live-translate` never sends `thinking_level`.

These models follow the GA Gemini 3.8 path exactly. The start body is the one `models/gemini-3.8-live` sends, except for
`mllm.params.model`: `advanced_features.enable_mllm: true` (never `mllm.enable`), the `https://generativelanguage.googleapis.com` URL, the `Puck` voice, the SDK
default `parameters.audio_scenario`, the Google credential at top-level `mllm.api_key`, and the production
`mllm.greeting_message` field. Only the route differs. Set `voice` or `url` to override the defaults as on GA; `Fola` is
an accepted voice.

`translateTo` and `echoTargetLanguage` send `params.translate_to` and `params.echo_target_language` whenever you set them.
Only `gemini-4-live-translate` uses them.

### Model table

Routing is chosen by model name only. `GEMINI_LIVE_MODEL_TABLE` in `src/agentkit/vendors/mllm.ts` maps each model ID to
`{ preview }`. The same table selects the Gemini 3.8 builder path, the production greeting normalization, and the
preview route, and `GEMINI_PREVIEW_MLLM_MODELS` is derived from it. A model missing from the table uses the legacy Gemini
path and the production route.

```typescript
[GeminiLiveModels.Live4]: { preview: true, extendedThinking: true },
[GeminiLiveModels.Live4Translate]: { preview: true },
[GeminiLiveModels.Live1]: { preview: true, extendedThinking: true },
```

`extendedThinking` lets a model accept `thinkingLevel`. The table also supports alias rows,
`{ aliasOf: "<model>", deprecated: true }`, which take their target's routing and builder path. The SDK sends the model
ID the caller wrote unchanged.

`translate_to` codes are a vendor allow-list, not a format, and the SDK does not validate them. `es`, `fr`, `ja`,
`pt`, `zh`, `ko`, `hi`, `ar`, `de`, `pt-BR`, `pt-PT`, `zh-CN`, `zh-Hans`, and `cmn` work. `es-ES`, `en-US`, `ja-JP`,
`de-DE`, `ko-KR`, `es-MX`, and `spa` do not. A rejected code closes the socket mid-stream with an opaque `1007`, which
looks like a transport fault rather than a bad argument.

A translating session also closes with `1007` if it receives `system_instruction`, `tools`, or `media_resolution`.
The Agora extension omits all three while translating, so instructions and tools configured on a translating session
have no effect.

### Start body

A minimal preview session sends exactly the GA body:

```json
{
  "channel": "<channel>",
  "token": "<rtc token>",
  "agent_rtc_uid": "<uid>",
  "remote_rtc_uids": ["<uid>"],
  "parameters": { "audio_scenario": "default" },
  "advanced_features": { "enable_mllm": true },
  "mllm": {
    "vendor": "gemini",
    "url": "https://generativelanguage.googleapis.com",
    "api_key": "<google api key>",
    "params": { "model": "gemini-4-live", "voice": "Puck" }
  }
}
```

The preview host accepts this body for both models. Omitting `mllm.url` returns `500`, so the SDK always sends it.

MLLM is enabled with `advanced_features.enable_mllm`, not `mllm.enable`. This applies to every MLLM vendor, GA and
preview. If `mllm.enable` is in the body, alone or together with `enable_mllm`, RTM `message.metrics` (ttfb) never
arrive, on production and on the preview host alike. Audio and transcripts still work, so nothing else shows the
problem. The SDK never sends `mllm.enable` and drops it from custom or hand-written vendor configs. `enable_mllm` is
merged with your other advanced features, so an RTM session sends
`"advanced_features": { "enable_rtm": true, "enable_mllm": true }`.

This is currently a known Conversational AI API bug: the presence of `mllm.enable` suppresses RTM metrics. It has been
reported to the API team. Until it is fixed, `advanced_features.enable_mllm` is the only setting that keeps metrics
working, and the SDK may switch back to `mllm.enable` once the API is fixed. Only Gemini Live was verified; other MLLM
vendors were not tested, and the SDK uses `enable_mllm` for them too.

## Gemini ASR preview models

The `GeminiSTT` constructor accepts these exact model IDs for preview routing.

- `gemini-transcribe-live-1`
- `gemini-transcribe-1`

`AgentSession` checks `asr.vendor` and `asr.params.model` in the resolved start request. When the vendor is `gemini`
and the model matches either ID, the SDK uses the preview endpoint with `agora-feature: gemini` for the entire
session. This works with `GeminiSTT` and with hand-written ASR configurations passed through the session builder. All
other Gemini ASR model IDs use the client's configured regional production endpoint, including the
`gemini-3.5-transcribe-live` default and `gemini-3.7-transcribe-live`.

The example configures ASR on an existing cascading agent with an LLM and TTS.

<!-- snippet: fragment -->

```typescript
import { GeminiSTT, GeminiSTTModels } from "agora-agents";

const previewAgent = agent.withStt(
    new GeminiSTT({
        apiKey: process.env.GOOGLE_API_KEY!,
        model: GeminiSTTModels.TranscribeLive1,
    }),
);
```

### Stopping a Gemini ASR preview agent by ID

Use `session.stop()` when you have the session. Once the session starts, requests through `session.raw` also use its
preview route. The shared `client.agents` and `client.stopAgent()` use the configured regional production endpoint.

If you only have the agent ID, create a preview route with `PreviewFeatures.Gemini`. The route reuses Basic Auth or
a prebuilt token configured on the client. In App Credentials mode, pass a valid ConvoAI REST token in the per-request
`Authorization` header using the form `agora token=<token>`.

<!-- snippet: fragment -->

```typescript
import { createPreviewRoute, PreviewFeatures } from "agora-agents";

const route = createPreviewRoute(client, [PreviewFeatures.Gemini]);
const headers = client.authMode === "app-credentials"
    ? { Authorization: `agora token=${convoAiRestToken}` }
    : undefined;
await route.agents.stop({ appid: client.appId, agentId }, { headers });
```

## Fish Audio Realtime-1 Mini

Fish Realtime-1 Mini is a speech-to-speech model that speaks the OpenAI Realtime protocol. Use `FishAudioRealtime` with your Fish API key and voice ID. It sends `mllm.vendor: "openai"` underneath, so the request body is unchanged. `new OpenAIRealtime({ apiKey, url: "wss://api.fish.audio/v1/realtime", model: "realtime-1-mini", voice, inputAudioTranscription: {} })` is equivalent and keeps working.

`FishAudioRealtime` defaults `url` to `wss://api.fish.audio/v1/realtime` (`FISH_AUDIO_REALTIME_URL`) and `model` to `realtime-1-mini` (`FishAudioRealtimeModels.Mini`). Caller transcripts are on by default. Fish transcribes with its own model, and caller transcripts arrive once per completed turn. `apiKey` and `voice` are required.

`AgentSession` selects the preview endpoint with `agora-feature: fish-audio` when the resolved request has `mllm.vendor` set to `openai`, `mllm.url` set to `wss://api.fish.audio/v1/realtime`, and `mllm.params.model` set to `realtime-1-mini`. Routing is based on the request body, so a custom `url` uses production. This applies to hand-written MLLM configurations as well. The example enables RTM to receive transcript events.

<!-- snippet: fragment -->

```typescript
import { Agent, FishAudioRealtime } from "agora-agents";

const session = new Agent({ client })
    .withMllm(
        new FishAudioRealtime({
            apiKey: process.env.FISH_AUDIO_API_KEY!,
            voice: process.env.FISH_AUDIO_VOICE_ID!,
        }),
    )
    .withAdvancedFeatures({ enable_rtm: true })
    .createSession({ channel: "demo", agentUid: "1", remoteUids: ["100"] });

const agentId = await session.start();
```

Use `session.stop()` to stop the agent through its preview route. If you have only the agent ID, select `PreviewFeatures.FishAudio` in `createPreviewRoute`. The route reuses Basic Auth or a prebuilt token configured on the client. A client configured with App Credentials needs a valid ConvoAI REST token in the request's `Authorization` header.

<!-- snippet: fragment -->

```typescript
import { createPreviewRoute, PreviewFeatures } from "agora-agents";

const route = createPreviewRoute(client, [PreviewFeatures.FishAudio]);
const headers = client.authMode === "app-credentials"
    ? { Authorization: `agora token=${convoAiRestToken}` }
    : undefined;
await route.agents.stop({ appid: client.appId, agentId }, { headers });
```

## Gemini Live Duplex

Gemini Live Duplex 1 is a preview full-duplex voice model. It only works through the Gemini Interactions API, so it does not run on `GeminiLive` (`new GeminiLive({ model: "models/gemini-live-duplex-1" })` throws). Use `GeminiLiveDuplex`, which sends `mllm.vendor: "gemini_duplex"`.

Limits: English (en-US) only, server VAD only, no conversation history or text input, prebuilt voices only.

| Option | Wire field | Notes |
| ------ | ---------- | ----- |
| `apiKey` | `mllm.api_key` | Required. |
| `url` | `mllm.url` | Defaults to `GEMINI_LIVE_DUPLEX_URL` (`wss://generativelanguage.googleapis.com/v1beta/interactions/live`). Always sent; the engine fails without it. |
| `model` | `mllm.params.model` | Defaults to `models/gemini-live-duplex-1` (`GeminiLiveDuplexModels.LiveDuplex1`). Any string is accepted. |
| `voice`, `language`, `instructions` | `mllm.params.voice`, `language`, `instructions` | Optional. Prebuilt voices only. |
| `thinkingLevel` | `mllm.params.thinking_level` | `low`, `medium`, or `high`. Omitted when unset. |
| `googleSearch` | `mllm.params.google_search` | Omitted when unset. |
| `turnDetection` | `mllm.turn_detection` | Always sent as `{ mode: "server_vad" }`. Any other mode throws. |
| `greetingMessage`, `failureMessage` | `mllm.greeting_message`, `mllm.failure_message` | Optional. |

`AgentSession` routes every session whose `mllm.vendor` is `gemini_duplex` to the preview host with `agora-feature: gemini`, for start, stop, and all other calls.

```typescript
import { Agent, GeminiLiveDuplex } from "agora-agents";

const agent = new Agent({ client }).withMllm(
    new GeminiLiveDuplex({
        apiKey: process.env.GOOGLE_API_KEY!,
        instructions: "You are a helpful voice assistant.",
        googleSearch: true,
    }),
);
```

A default `new GeminiLiveDuplex({ apiKey })` sends:

```json
"mllm": {
    "vendor": "gemini_duplex",
    "url": "wss://generativelanguage.googleapis.com/v1beta/interactions/live",
    "api_key": "<google-api-key>",
    "params": { "model": "models/gemini-live-duplex-1" },
    "turn_detection": { "mode": "server_vad" }
}
```

## Soniox Omnio

Soniox Omnio is a speech-to-speech model, served through Agora's preview endpoint. Use `SonioxOmnio` with your Soniox API key. It sends `mllm.vendor: "soniox"`.

`SonioxOmnio` defaults `url` to `wss://interactions-rt.soniox.com/v1/interactions-websocket` (`SONIOX_OMNIO_URL`), `model` to `omnio-v1` (`SonioxOmnioModels.V1`), and `voice` to `Emma`. An empty or whitespace-only `voice`, `model`, or `url` uses the default. `apiKey` is required; a missing, empty, or whitespace-only key throws. `instructions` is optional. Omnio decides the end of each turn itself and transcribes the caller with its own model, so `SonioxOmnio` has no `turnDetection` or `inputAudioTranscription` option and never sends `turn_detection` or `input_audio_transcription`. Setting `params.turn_detection` or `params.input_audio_transcription` throws.

| Option | Wire field | Notes |
| ------ | ---------- | ----- |
| `apiKey` | `mllm.api_key` | Required. |
| `voice` | `mllm.params.voice` | Defaults to `Emma`. |
| `model` | `mllm.params.model` | Defaults to `omnio-v1`. |
| `url` | `mllm.url` | Defaults to `SONIOX_OMNIO_URL`. Always sent. |
| `instructions` | `mllm.messages` | Optional. Sent as the first message, with role `system`. |
| `messages` | `mllm.messages` | Sent after `instructions`. |
| `greetingMessage` | `mllm.greeting_message` | |
| `failureMessage` | `mllm.failure_message` | |
| `singleLanguage` | `mllm.params.single_language` | Keeps the whole call in the initial language. |
| `initialLanguage` | `mllm.params.initial_language` | Language code the call starts in, for example `en`. |
| `languageHints` | `mllm.params.language_hints` | Language codes the caller is likely to speak. |
| `speed` | `mllm.params.speed` | Speech speed, from `0.7` to `1.3`. Soniox rejects other values; the SDK does not check the range. |
| `params` | `mllm.params` | Other Soniox Omnio session fields, sent unchanged. Typed options win on conflict. |
| `tools`, `mcpServers` | `mllm.tools`, `mllm.mcp_servers` | Call `agent.withTools()` to enable invocation. |

Other Soniox Omnio session fields, for example `timezone`, `recognition_context`, `max_duration_ms`, and `voice_isolation_enabled`, can be set through `params`. They are sent in `mllm.params` unchanged. Soniox ignores fields it doesn't recognise, so check the spelling against the [Soniox Omnio configuration reference](https://docs.soniox.com/omnio/configuration).

`AgentSession` selects the preview endpoint with `agora-feature: avatar-actions` (`PreviewFeatures.SonioxOmnio`) whenever the resolved request has `mllm.vendor` set to `soniox`, whatever the model. This applies to hand-written MLLM configurations as well. The example enables RTM to receive transcript events.

<!-- snippet: fragment -->

```typescript
import { Agent, SonioxOmnio } from "agora-agents";

const session = new Agent({ client })
    .withMllm(
        new SonioxOmnio({
            apiKey: process.env.SONIOX_API_KEY!,
            instructions: "You are a friendly voice assistant.",
            greetingMessage: "Hi, I'm Emma. How can I help?",
        }),
    )
    .withAdvancedFeatures({ enable_rtm: true })
    .createSession({ channel: "demo", agentUid: "1", remoteUids: ["100"] });

const agentId = await session.start();
```

The session sends `POST https://us-west-1-preview.ai.agora.io/api/conversational-ai-agent/v2/projects/{appId}/join` with `agora-feature: avatar-actions` and this `advanced_features` and `mllm`:

```json
{
  "advanced_features": { "enable_rtm": true, "enable_mllm": true },
  "mllm": {
    "vendor": "soniox",
    "url": "wss://interactions-rt.soniox.com/v1/interactions-websocket",
    "api_key": "<soniox-api-key>",
    "greeting_message": "Hi, I'm Emma. How can I help?",
    "messages": [{ "role": "system", "content": "You are a friendly voice assistant." }],
    "params": { "model": "omnio-v1", "voice": "Emma" }
  }
}
```

Use `session.stop()` to stop the agent through its preview route. If you have only the agent ID, select `PreviewFeatures.SonioxOmnio` in `createPreviewRoute`, as shown for Fish above.

## Rime Prism

Rime Prism is a speech-to-speech model, served through Agora's preview endpoint. Use `RimePrism` with your Rime API key. It sends `mllm.vendor: "rime"`. Only the MLLM routes to preview: a session that uses `RimeTTS` (`tts.vendor: "rime"`) stays on the production endpoint.

`RimePrism` defaults `url` to `wss://prism.api.rime.ai/v1/realtime` (`RIME_PRISM_URL`), `voice` to `aurora`, and `turnDetection` to `{ mode: "server_vad" }`. `apiKey` is required; a missing, empty, or whitespace-only key throws. Prism waits for the caller to finish speaking. Backchannels such as "mm-hm" don't cut its reply; an interruption such as "wait, stop" does.

Each Rime API key supports one concurrent Prism session. Stop a session before you start another with the same key, or use a separate key for each concurrent session.

| Option | Wire field | Notes |
| ------ | ---------- | ----- |
| `apiKey` | `mllm.api_key` | Required. |
| `url` | `mllm.url` | Defaults to `RIME_PRISM_URL`. Always sent. |
| `voice` | `mllm.params.voice` | Defaults to `aurora` when neither `voice` nor `params.voice` is set. Always sent. |
| `instructions` | `mllm.messages` | Optional. Sent as the first message, with role `system`. |
| `messages` | `mllm.messages` | Sent after `instructions`. |
| `greetingMessage` | `mllm.greeting_message` | |
| `failureMessage` | `mllm.failure_message` | |
| `turnDetection` | `mllm.turn_detection` | Defaults to `{ mode: "server_vad" }`. |
| `params` | `mllm.params` | Other Rime Prism session fields. Typed options win on conflict. |
| `tools`, `mcpServers` | `mllm.tools`, `mllm.mcp_servers` | Call `agent.withTools()` to enable invocation. |

`mllm_direct_audio` is a session parameter, not an MLLM option. Set it with `withParameters({ mllm_direct_audio: true })` to send caller audio straight to Prism. The time from end of speech to first audio is then about 0.35 to 0.5 seconds, against 0.75 to 1.4 seconds without it. It only applies with `turn_detection.mode` set to `server_vad`, mono audio, SAL off, and no SIP. It is fixed when the agent joins; an update cannot change it. The SDK never sets it for you.

`AgentSession` selects the preview endpoint with `agora-feature: avatar-actions` (`PreviewFeatures.RimePrism`) whenever the resolved request has `mllm.vendor` set to `rime`. This applies to hand-written MLLM configurations as well. The example enables RTM to receive transcript events.

<!-- snippet: fragment -->

```typescript
import { Agent, RimePrism } from "agora-agents";

const session = new Agent({ client })
    .withMllm(
        new RimePrism({
            apiKey: process.env.RIME_API_KEY!,
            instructions: "You are a friendly voice assistant.",
            greetingMessage: "Hi, I'm Emma. How can I help?",
        }),
    )
    .withAdvancedFeatures({ enable_rtm: true })
    .withParameters({ data_channel: "rtm", mllm_direct_audio: true })
    .createSession({ channel: "demo", agentUid: "1", remoteUids: ["100"] });

const agentId = await session.start();
```

The session sends `POST https://us-west-1-preview.ai.agora.io/api/conversational-ai-agent/v2/projects/{appId}/join` with `agora-feature: avatar-actions` and these `parameters`, `advanced_features`, and `mllm`:

```json
{
  "parameters": { "data_channel": "rtm", "mllm_direct_audio": true },
  "advanced_features": { "enable_rtm": true, "enable_mllm": true },
  "mllm": {
    "vendor": "rime",
    "url": "wss://prism.api.rime.ai/v1/realtime",
    "api_key": "<rime-api-key>",
    "greeting_message": "Hi, I'm Emma. How can I help?",
    "messages": [{ "role": "system", "content": "You are a friendly voice assistant." }],
    "params": { "voice": "aurora" },
    "turn_detection": { "mode": "server_vad" }
  }
}
```

Use `session.stop()` to stop the agent through its preview route. If you have only the agent ID, select `PreviewFeatures.RimePrism` in `createPreviewRoute`, as shown for Fish above.

## Gradium two-voice TTS

`GradiumTTS` can speak with two voices in one reply. Pass `speakers`, a list of `{ name, voiceId }`, and tell the LLM to write the speaker name in braces before each speaker's words: `{Harper} Hi! {Nolan} Hello.` A tag sets the voice until the next tag, and each reply starts with the first speaker. The list is sent in order as `tts.params.speakers`.

Speakers must be a non-empty list. Each `name` and `voiceId` must be non-blank, names must be unique (case-sensitive), and names must not contain `{` or `}`. Setting both `voiceId` and `speakers` throws. Typed `speakers` win over `additionalParams.speakers`.

`AgentSession` selects the preview endpoint with `agora-feature: avatar-actions` (`PreviewFeatures.GradiumSpeakers`) whenever the resolved request has `tts.vendor` set to `gradium` and a non-empty `tts.params.speakers` list. This applies to hand-written TTS configurations as well. Single-voice Gradium (no `speakers`) stays on the production endpoint with no feature header.

<!-- snippet: fragment -->

```typescript
import { Agent, DeepgramSTT, GradiumTTS, OpenAI } from "agora-agents";

const session = new Agent({ client })
    .withStt(new DeepgramSTT({ apiKey: process.env.DEEPGRAM_API_KEY! }))
    .withLlm(
        new OpenAI({
            apiKey: process.env.OPENAI_API_KEY!,
            url: "https://api.openai.com/v1/chat/completions",
            model: "gpt-5-mini",
            systemMessages: [
                {
                    role: "system",
                    content:
                        "You are two podcast hosts, Harper and Nolan. Before each host's words, write the host's name in braces, for example: {Harper} Welcome back! {Nolan} Great to be here.",
                },
            ],
        }),
    )
    .withTts(
        new GradiumTTS({
            apiKey: process.env.GRADIUM_API_KEY!,
            speakers: [
                { name: "Harper", voiceId: "<harper-voice-id>" },
                { name: "Nolan", voiceId: "<nolan-voice-id>" },
            ],
        }),
    )
    .createSession({ channel: "demo", agentUid: "1", remoteUids: ["100"] });

const agentId = await session.start();
```

The session sends `POST https://us-west-1-preview.ai.agora.io/api/conversational-ai-agent/v2/projects/{appId}/join` with `agora-feature: avatar-actions` and this `tts`:

```json
{
  "tts": {
    "vendor": "gradium",
    "params": {
      "api_key": "<gradium-api-key>",
      "speakers": [
        { "name": "Harper", "voice_id": "<harper-voice-id>" },
        { "name": "Nolan", "voice_id": "<nolan-voice-id>" }
      ]
    }
  }
}
```

Use `session.stop()` to stop the agent through its preview route. If you have only the agent ID, select `PreviewFeatures.GradiumSpeakers` in `createPreviewRoute`, as shown for Fish above.

## Base URL

```
https://us-west-1-preview.ai.agora.io/api/conversational-ai-agent
```

This is the preview environment. Request paths append to it exactly as they do in production, for example
`POST {base}/v2/projects/{appId}/join`. Unlike the legacy host, the base has no `/preview` segment: the service path is
`/api/conversational-ai-agent`, the same as production. `{host}/preview/api/conversational-ai-agent`,
`{host}/conversational-ai-agent`, and the bare host all return `404 NotFound`.

`https://partner.ai.agora.io/preview/api/conversational-ai-agent` is the deprecated legacy preview environment and will
be retired. It does not serve `agora-feature: gemini`; `join` there returns `503`.

## Compatibility

Historical `agentkit/preview` imports for Gemini model constants and types, `GeminiSTT`, `GeminiSTTModels`,
`GeminiTTS`, `GeminiTTSModels`, and `OpenAIGPTLive` remain available as aliases to production implementations.
The `agentkit/preview/gemini-tts` module re-exports the production TTS class, model constants, and config/options types. The old
`GEMINI_PREVIEW_MLLM_URL` constant remains as an alias to `GEMINI_MLLM_URL`. These exports do not enable preview
routing. A hand-written Gemini 3.8 config using the old `mllm.greeting` field is normalized to
`mllm.greeting_message` before the production request is sent.

The `agentkit/preview` paths are internal source modules. Consumers of the npm package import the public vendor
classes, types, and preview routing helpers from `agora-agents`.

## Adding a preview provider

Preview detection uses the fully resolved request body, so hand-written configurations follow the same route as
vendor class instances. Add the vendor detection, feature constant, routing tests, and resolved request-body tests
together. Generated request types describe the GA API; historical preview imports
remain as aliases after a provider is promoted.

## Gemini 3.8 Flash TTS production migration

`GeminiTTS` emits `tts.vendor = "gemini"` with `api_key`, `model`, `voice`,
and optional `style` inside `tts.params`. It defaults to `gemini-3.8-flash-tts`
and `Puck`. Model names are sent unchanged; there is no automatic fallback or
model rewriting.
Model strings remain open for future model IDs. Blank keys are rejected.

Existing v2.11.0 calls now use the client's configured regional production
endpoint throughout the session lifecycle. Handwritten Gemini TTS configs follow
the same route, and no preview feature header is added. `GeminiTTS`, its model
constants, options, and config types now live in `agentkit/vendors/tts`; package-root
and preview imports remain compatible. `additionalParams` is merged into
`tts.params`, with named options taking precedence. `skipPatterns` maps to the generated
top-level `tts.skip_patterns` field. The provider does not expose a configurable sample rate.

```typescript
import { GeminiTTS, GeminiTTSModels } from "agora-agents";

agent.withTts(new GeminiTTS({
  apiKey: process.env.GOOGLE_API_KEY!,
  model: GeminiTTSModels.Flash38,
  voice: "Puck",
  style: "warm and reassuring",
}));
```

Greeting audio for `gemini-3.8-flash-tts` was verified in the Next.js, Python,
and Go demos on 2026-09-22. A successful start response alone does not
establish that synthesis works; verify audio delivery when testing.
