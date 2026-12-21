# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/).

## [v3.0.0] — 2026-12-21

Version 3 moves the SDK to the v3 Conversational AI API, with agents that you can save, reuse and call by phone. Follow the [upgrade guide](docs/guides/v3-preview.md#upgrade-from-v2) to move from v2.21.

3.0.0 is published under the npm `next` tag, and `latest` stays on 2.x for now. Install it with `agora-agents@3`.

### Breaking changes

**Client and API**

- `Area.US`, `Area.EU` and `Area.AP` all use `https://agents.api.agora.io`. The domain pool methods, such as `nextRegion()`, no longer affect requests.
- **Global regions only:** v3 doesn't support `Area.CN` or the CN vendors yet, so `Area.CN` requests throw `V3ConfigurationError`. Stay on v2.21 if you use them, or set a v3 base URL.
- `AGORA_AGENTS_API_BASE_URL` → `AGORA_AGENTS_V3_BASE_URL` or the `v3.baseUrl` option.
- `client.agents` now manages saved agents. Use `client.sessions` to start, list, read and stop running agents.
- `client.telephony` → `agent.call()`, `saved.call()` and `client.sessions`.
- `client.phoneNumbers` → `client.numbers`.
- `client.agentManagement.agentThink()` → `session.inject()`.
- Phone calls, numbers and campaigns need `customerId` and `customerSecret`. An App Certificate or token alone throws `V3ConfigurationError`.
- `client.appCertificate` can be `undefined`.
- The SDK retries only `GET` requests. In v2 it also retried writes, such as starting a session. Set `idempotencyKey` to retry a start safely.
- API errors are `V3Error` instead of `AgoraError`. Network failures are `V3ConnectionError`, timeouts are `V3TimeoutError` instead of `AgoraTimeoutError`, and rejected input is `V3ValidationError`. All extend `AgoraV3Error`.

**Agent settings**

- LLM `systemMessages`, and the realtime vendors' `instructions` and `messages` → `agent.withInstructions()` and `agent.withMessages()`.
- Vendor `greetingMessage` (`greeting` on `OpenAIGPTLive`) → `agent.withGreeting(text, { on, delayMs })`. `greetingAudioUrl`, `greetingConfigs` and `withGreetingConfigs()` are removed.
- `agent.withFailureMessage()` and `withMaxHistory()` → `failureMessage` and `maxHistory` on the model vendor.
- `withInterruption()` → `withTurnDetection({ interruption: { mode, keywords, whenOff } })`.
- `turnDetection.config.start_of_speech` and `end_of_speech` → `startOfSpeech` and `endOfSpeech`. Each takes a `type` with camelCase settings beside it, instead of `mode` and a nested config.
- `parameters.silence_config` → `agent.withSilence({ timeoutMs, action, content })`.
- `fillerWords` uses `enabled`, `trigger.responseWaitMs` and `content.phrases` or `content.instructions`. Generated filler words use the agent's own LLM instead of `llm_provider`.
- LLM `templateVariables` → `agent.withVariable()` for the definition and `values` on the session.
- `withAdvancedFeatures()` and `withTools()` are removed. Set `tools` or `mcpServers` on the model vendor. RTM is always on, so `data_channel` is gone too.
- Function tool names now allow only letters and digits (`get_weather` → `getWeather`), and each function tool needs a description and an `https://` URL.
- `withParameters()` is removed. `enable_metrics`, `enable_error_message` and `speak` have no replacement.
- `parameters.mllm_direct_audio`, which streams the caller's audio straight to the speech-to-speech model, has no v3 setting yet. Stay on v2.21 if you need it.
- `pipelineId`, `preset`, `withSal()` and `skipPatterns` throw when you create a session. V3 has no equivalent.

**Sessions**

- `remoteUids` takes exactly one user UID. `"*"` and lists of several UIDs throw.
- User IDs are sent as decimal strings. A non-numeric ID selects string user accounts, so `enableStringUid` is removed.
- `agent.withLabels()` → `labels` on `createSession()` or `call()`.
- `agent.withRtc()` → `encryption: { mode, key, salt }` on `createSession()`, with a named mode instead of a number.
- `agent.withAudioScenario()` → `audioScenario` on `createSession()`. `AudioScenario.Default` is removed. Omit the option instead.
- `parameters.farewell_config` → `gracefulStop: { timeout_ms }` on `createSession()`, in milliseconds.
- `parameters.opt_out: true` → `dataPolicy: { retention: "none" }` on `createSession()`.
- `agent.withGeofence()` → `geofence` on `createSession()`, with lowercase regions. The v3 API does not support geofencing yet, so a session start that sets it fails. Stay on v2.21 if you need it.
- `session.start()` can resolve while the status is still `starting`, and `session.stop()` usually resolves with status `stopping`. Call `getInfo()` to check progress.
- `session.status` can hold a status this SDK version doesn't know. Use `isKnownAgentSessionStatus()` before an exhaustive `switch`.
- `start()` on a handle whose previous session is still active throws. Create a new session handle instead.
- `say()` options `priority` and `interruptable` → `ifBusy` and `interruption`. `say()` and `interrupt()` return a receipt.
- `session.update()` accepts `messages`, `llm.params`, `mllm` and `token`. Each value replaces the current one.
- `session.think()` → `inject()`, and `getHistory()` → `history()`. `getTurns()` and `getAllTurns()` have no replacement. The old methods throw.
- `session.getInfo()` returns `agent_session_id` instead of `agent_id` for the session, and lowercase statuses. `agent_id` is now the saved agent.
- `session.raw` is `client.sessions`, and `session.rawAgentManagement` is removed.

**Vendors and types**

- Agora-managed MiniMax TTS models `speech_2_6_turbo` and `speech_2_8_turbo` → `speech-2.6-turbo` and `speech-2.8-turbo`. The v3 API rejects the underscore spelling.
- Early access providers, such as `RimePrism` and `SonioxOmnio`, work only in ephemeral sessions. Saving an agent that uses one throws.
- Early access sessions no longer use a separate host. `requiredPreviewFeatures()` takes a v3 pipeline, and `createPreviewRoute()`, `previewRequestHeaders()`, `PreviewRoute` and `PREVIEW_API_BASE_URL` are removed.
- Type names for removed settings are gone, including `AdvancedFeatures`, `SessionParams`, `InterruptionConfig`, `RtcConfig`, `GeofenceConfig`, `TurnDetectionNestedConfig`, `LlmGreetingConfigs` and their constants. `SonioxTts`, `SpekoAsr`, `SpekoTts`, `StepfunAsr` and `MinimaxDuplexTts` are also no longer exported.
- `SessionStatus`, `GeofenceArea` and `GeofenceExcludeArea` values are lowercase.

### Added

- Save an agent with `agent.save()`, load it with `SavedAgent.get()`, and run it with `saved.createSession()`. `saved.update()` clears the optional settings you removed, including provider `headers`. It keeps the saved LLM or TTS if you leave it out. `agent.createSession()` still runs a configuration without saving it.
- `area` is optional on `AgoraClient` and defaults to `Area.US`.
- Make outbound calls with `agent.call()` and `saved.call()`. Assign phone numbers with `saved.assignNumber()`.
- Store provider keys with `client.secrets` and use them through `secretRef()`. Saved agents require secret references.
- Run outbound call campaigns with `client.campaigns`.
- Read the conversation of a running session with `session.history()`.
- Send a user message to the model with `session.inject()`.
- Recover a session after a restart with `AgentSession.get(client, sessionId)`.
- Set `maxDuration` and `idempotencyKey` on a session.
- Set `interruptDurationMs` and `prefixPaddingMs` on semantic start-of-speech detection.
- Every list resource has `listAll()`, which reads all pages.
- Early access providers need no setup. The SDK detects them in an ephemeral session and adds the `agora-feature` header. See [early access providers](docs/guides/preview-endpoint.md) for the list.
- `VertexAI` and `AmazonBedrock` accept an API key, and `OpenAIRealtime`, `GeminiLive` and `VertexAI` accept `headers`.
- The package includes an MIT license.

### Changed

- The SDK checks a configuration against the API contract before sending it, and names the fields that are wrong.
- `stop()` and `client.stopAgent()` succeed when the session has already ended or is already stopping.
- **Debug output:** `debug: true` prints each API call a session makes, not only the start request. It masks all provider credentials, secrets and custom headers.

### Fixed

- A failed `stop()` keeps the session ID, so you can call it again.
- Canceling a request with `abortSignal` also ends the wait before a retry.
- Request timeouts on Node 22 are reported as timeouts.

## [v3.0.0-alpha.4] — 2026-11-06

- Add `generateClientToken` for front-end token routes. It grants RTC and RTM only, with no ConvoAI service, so client tokens cannot authenticate ConvoAI REST calls. It accepts a numeric UID or a string user account.
- `generateConvoAIToken` accepts a string user account as well as a numeric UID. String-UID agents on Platform sessions now get an RTC + RTM + ConvoAI transport token instead of an RTC-only one, so they can log in to RTM, the session's data channel.
- Treat a blank or whitespace-only `v3.baseUrl` option or `AGORA_AGENTS_V3_BASE_URL` value as unset, so the client uses the next configured origin or the public default instead of throwing, and ignore surrounding whitespace. This matches the Go and Python SDKs.

- Add a structured v3 error taxonomy shared with the Go and Python SDKs. Every error from `client.v3.*` and the AgentKit paths that call it extends the new `AgoraV3Error` and has a `category`: `V3ValidationError` (input rejected before any request), `V3ConfigurationError` (invalid `v3.baseUrl` or missing or conflicting credentials, thrown by the `AgoraClient` constructor), `V3ConnectionError` with its `V3TimeoutError` subtype (the request could not complete), or `V3Error` (non-2xx responses, and 2xx responses that violate the API contract). `V3Error` adds `headers`, `detail`, and `reason`, and keeps `statusCode`, `body`, `rawResponse`, and `requestId`. `PreconditionFailedError` still extends `V3Error`. `UnsupportedFieldError`, `SecretRefNotSupportedError`, `NumberNotFoundError`, and `UnsupportedSessionOperationError` keep their names and now extend `V3ValidationError`. Wrapped errors are available as `error.cause`, and `instanceof` holds across the CommonJS and ESM builds. All classes and the `AnyV3Error`, `V3ErrorCategory`, `V3ErrorOptions`, and `V3ApiErrorOptions` types are exported from the package root. Messages are unchanged and every class is still an `Error`, so existing `catch` blocks keep working. Legacy (non-v3) resource errors are unchanged.
- **Preview behavior change:** network failures, aborted requests, and timeouts on v3 requests no longer throw `V3Error` with `statusCode` `0` (`499` for timeouts and aborts) and message `v3 request failed (0)`. They throw `V3ConnectionError`, or `V3TimeoutError` for timeouts, with the runtime's error as `cause`. Migration: replace `error instanceof V3Error && error.statusCode === 0` (or `=== 499`) with `error instanceof V3ConnectionError`, and use `error instanceof V3TimeoutError` to detect timeouts. `instanceof V3Error` now always means the server sent a response.
- An error response whose body cannot be decoded now throws `V3Error` with its real status and the response text as `body`; before, it threw `V3Error` with status `0`. A 2xx response that violates the API contract now throws `V3Error` with its 2xx status and request ID. Before, a non-empty body that was not valid JSON resolved as an internal `{ ok: false, error: { reason: "non-json" } }` object, and a response missing required data (an ETag, a valid session start body, a usable pagination cursor) threw a plain `Error`. Empty 2xx bodies are still successful.

## [v3.0.0-alpha.3] — 2026-10-30

- Support existing Customer ID/Secret HTTP Basic authentication alongside token007 for Platform and legacy requests. Optional App Certificates continue to sign RTC tokens without changing Basic REST authentication.

- Generate Platform authorization with the official ConvoAI service, using agora-token 2.0.7 while preserving RTC and RTM expiration behavior.
- Retain required provider language parameters for AssemblyAI, Google, Microsoft, Sarvam, and Speechmatics ASR. Default Sarvam TTS to bulbul:v3 without overriding explicit models.

## [v3.0.0-alpha.2] — 2026-10-29

- Fix Platform provider defaults, Gemini/Bedrock credentials, ASR keywords/language/endpoints, and generic/HeyGen avatar mapping. Add typed MiniMax voice/audio controls.
- Add explicit ephemeral and outbound-call session helpers, fixed-UID RTC token generation, full inbound call policy, optional extraction/secret metadata response types, and token-only client typing.
- Make source builds portable and build Git installs through prepare. Keep compatibility CI tarball capture independent of prepare output. Correct saved-agent examples. Model availability for managed OpenAI is validated by the service.
- Preserve Gemini credentials during endpoint normalization and capture RTC signing identity per session. Retain generated RTC tokens across failed-start retries, refresh them for new unkeyed session lifecycles, and leave unsupported UIDs to server provisioning. Reject mixed telephony and RTC options before normalization.

## [v3.0.0-alpha.1] — 2026-10-28

- Saved agents, ephemeral and saved-agent sessions, project secrets/numbers, and campaign resources are available in the preview checkout. See [Saving agents](docs/guides/saved-agents.md).
- Aligned the preview with the bundled [OpenAPI contract](openapi.yaml): vendor-specific `credential.fields`, explicit secret references for saved credentials, optional session UID, session runtime PATCH, 50,000-contact/10 MiB campaigns, and current number/call-policy fields. Session and campaign create/action idempotency lasts 24 hours; writes do not retry automatically. Removed public campaign retry fields and advertised session analysis results.
- The current preview service rollout is US-only. Regional availability may expand independently of SDK releases; this rollout note does not introduce a new SDK region restriction.

- Saved-agent and ephemeral-session preview APIs support cascaded pipelines only. Removed realtime/MLLM from the preview contract and reject unsupported MLLM requests before HTTP. Existing inline MLLM sessions remain supported.

## [v2.21.0] — 2026-12-17

### Added

- **Rime Prism speech-to-speech** — Added `RimePrism` speech-to-speech MLLM (Rime Prism), served through Agora's preview endpoint. It sends `mllm.vendor: "rime"` and requires `apiKey`, throwing if it is missing, empty, or whitespace-only. It defaults `voice` to `aurora`, `url` to the Rime Prism realtime endpoint `wss://prism.api.rime.ai/v1/realtime` (`RIME_PRISM_URL`), and `turnDetection` to `{ mode: "server_vad" }`. `instructions` is optional and is sent as the first `mllm.messages` entry with role `system`, ahead of any `messages`. Optional fields: `messages`, `greetingMessage`, `failureMessage`, `params` (other Rime Prism session fields; typed options win), `tools`, and `mcpServers`. Prism waits for the caller to finish speaking: short backchannels such as "mm-hm" do not cut its reply, while an explicit interruption does. Each Rime API key supports one concurrent session.
- **Rime Prism routing** — A session uses the preview endpoint with `agora-feature: avatar-actions` whenever the resolved request has `mllm.vendor` set to `rime`, so no extra setup is needed. This applies to the whole session lifecycle and to hand-written configs. `RimeTTS` (`tts.vendor: "rime"`) stays on production.
- **`mllm_direct_audio` session parameter** — `withParameters({ mllm_direct_audio: true })` streams caller audio straight to the speech-to-speech model for lower latency (about 250–300 ms lower in our measurements). It applies only with server VAD (`turn_detection.mode: "server_vad"`), mono audio, SAL off, and no SIP. It is set when the agent joins; an update cannot change it. The SDK never sets it automatically.
- **Gradium two-voice TTS** — `GradiumTTS` accepts `speakers`, a list of `GradiumSpeaker` (`{ name, voiceId }`), sent in order as `tts.params.speakers`. The LLM tags each turn with the speaker's name in braces, for example `{Harper} Hi! {Nolan} Hello.`; a tag sets the voice until the next tag, and each reply starts with the first speaker. The constructor throws when `speakers` is empty, when a `name` or `voiceId` is blank, when two names match (case-sensitive), when a name contains `{` or `}`, or when `voiceId` is also set.
- **Gradium two-voice routing** — A session uses the preview endpoint with `agora-feature: avatar-actions` whenever the resolved request has `tts.vendor` set to `gradium` and a non-empty `tts.params.speakers` list, so no extra setup is needed. This applies to the whole session lifecycle and to hand-written configs. Single-voice Gradium stays on production with no feature header.
- **New public identifiers** — `RimePrism`, `RimePrismOptions`, `RIME_PRISM_URL`, `GradiumSpeaker`, `PreviewFeatures.RimePrism` (`avatar-actions`), and `PreviewFeatures.GradiumSpeakers` (`avatar-actions`). `MllmVendor` now includes `rime`, and `SessionParamsInput` includes `mllm_direct_audio`.

## [v2.20.0] — 2026-12-16

### Added

- **Gemini Live 1 preview model** — `GeminiLive` now supports `models/gemini-live-1` (`GeminiLiveModels.Live1`, Gemini Live 1). It is a preview model: it routes to the preview endpoint with `agora-feature: gemini` and accepts `thinkingLevel` (`low`, `medium`, `high`), sent as `mllm.params.thinking_level` and omitted when unset.
- **Gemini Live Duplex 1 preview model** — New `GeminiLiveDuplex` MLLM vendor for the Gemini Live Duplex 1 full-duplex voice model, which only works through the Gemini Interactions API and so does not run on `GeminiLive`. It sends `mllm.vendor: "gemini_duplex"`, `mllm.url` (default `wss://generativelanguage.googleapis.com/v1beta/interactions/live`), and `mllm.params.model` (default `models/gemini-live-duplex-1`, `GeminiLiveDuplexModels.LiveDuplex1`). Options: `apiKey`, `model`, `url`, `voice`, `language`, `instructions`, `thinkingLevel`, `googleSearch` (sent as `params.google_search`, omitted when unset), `greetingMessage`, `failureMessage`, `additionalParams`, `turnDetection`, `mcpServers`, `tools`. `mllm.turn_detection` is always `{ mode: "server_vad" }`, and any other `turnDetection` mode throws. Limits: English (en-US) only, server VAD only, no conversation history or text input, prebuilt voices only. Sessions route to the preview endpoint with `agora-feature: gemini` for every call. `new GeminiLive({ model: "models/gemini-live-duplex-1" })` throws and points to `GeminiLiveDuplex`.
- **New public identifiers** — `GeminiLiveDuplex`, `GeminiLiveDuplexOptions`, `GeminiLiveDuplexModel`, `GeminiLiveDuplexModels`, `GEMINI_LIVE_DUPLEX_URL`. `MllmVendor` now includes `gemini_duplex`.

## [v2.19.0] — 2026-12-16

### Added

- **Speko ASR and TTS** — Global AgentKit helpers `SpekoSTT` and `SpekoTTS` support Speko credentials and additional provider parameters. ASR language follows the agent's turn detection. TTS takes an output sample rate and supports skip patterns.
- **Speko LLM** — The global `SpekoLLM` helper uses Speko's OpenAI-compatible endpoint and defaults to model `auto` with reasoning effort `none`. The endpoint, model, and reasoning effort can be overridden.

## [v2.18.0] — 2026-12-15

### Added

- **Soniox Omnio** — Added `SonioxOmnio` speech-to-speech MLLM (Soniox Omnio), served through Agora's preview endpoint. It sends `mllm.vendor: "soniox"` and requires `apiKey`, throwing if it is missing, empty, or whitespace-only. It defaults `url` to `wss://interactions-rt.soniox.com/v1/interactions-websocket`, `model` to `omnio-v1`, and `voice` to `Emma`; an empty or whitespace-only value uses the default. Optional fields: `instructions` (sent as the first `mllm.messages` entry with role `system`), `messages`, `greetingMessage`, `failureMessage`, `singleLanguage`, `initialLanguage`, `languageHints`, `speed` (0.7–1.3; Soniox rejects other values), `params` (other Soniox Omnio session fields, sent unchanged), `tools`, and `mcpServers`. Omnio decides the end of turn itself, so there is no `turnDetection` or `inputAudioTranscription` option, neither field is sent, and setting either in `params` throws.
- **Soniox preview routing** — A session uses the preview endpoint with `agora-feature: avatar-actions` whenever the resolved request has `mllm.vendor` set to `soniox`, whatever the model. This applies to the whole session lifecycle and to hand-written configs.
- **New public identifiers** — `SonioxOmnio`, `SonioxOmnioOptions`, `SonioxOmnioModel`, `SONIOX_OMNIO_URL`, `SonioxOmnioModels` (`V1: 'omnio-v1'`), and `PreviewFeatures.SonioxOmnio` (`avatar-actions`). `MllmVendor` now includes `soniox`.

## [v2.17.0] — 2026-12-14

### Added

- **Fish Audio Realtime-1 Mini (preview)** — New `FishAudioRealtime` MLLM vendor class. It requires `apiKey` and `voice` (a Fish voice ID) and throws if either is missing or empty. It defaults `url` to `wss://api.fish.audio/v1/realtime` and `model` to `realtime-1-mini`. Caller transcripts are on by default; Fish transcribes with its own model, and caller transcripts arrive once per completed turn. It also accepts the optional fields `OpenAIRealtime` supports (`instructions`, `greetingMessage`, `failureMessage`, `messages`, `params`, `inputModalities`, `outputModalities`, `tools`, `mcpServers`, `turnDetection`).
- **Fish sends `vendor: openai`** — Fish speaks the OpenAI Realtime protocol, so `FishAudioRealtime` delegates to `OpenAIRealtime` and the REST body is unchanged: `mllm.vendor` is `openai`, with top-level `api_key`, `url`, and `params` containing `model`, `voice`, and `input_audio_transcription`. `new OpenAIRealtime({ url: 'wss://api.fish.audio/v1/realtime', model: 'realtime-1-mini', ... })` is equivalent and keeps working.
- **Fish preview routing** — A session uses the preview endpoint with `agora-feature: fish-audio` when the resolved request has `mllm.vendor` set to `openai`, `mllm.url` set to exactly `wss://api.fish.audio/v1/realtime`, and `mllm.params.model` set to `realtime-1-mini`. Routing is based on the request body, so a custom `url` or another model stays on production.
- **Gemini ASR preview models** — `GeminiSTT` models `gemini-transcribe-live-1` and `gemini-transcribe-1` (available as `GeminiSTTModels.TranscribeLive1` and `GeminiSTTModels.Transcribe1`) route to the preview endpoint with `agora-feature: gemini`. The default `gemini-3.5-transcribe-live` and all other model IDs stay on production.
- **Whole-lifecycle routing** — Preview routing applies for the whole session lifecycle (start, say, interrupt, history, stop) and to hand-written configs.
- **New public identifiers** — `FishAudioRealtime`, `FishAudioRealtimeOptions`, `FISH_AUDIO_REALTIME_URL`, `FishAudioRealtimeModels` (`Mini: 'realtime-1-mini'`), `PreviewFeatures.FishAudio` (`fish-audio`), `GeminiSTTModels.TranscribeLive1`, and `GeminiSTTModels.Transcribe1`.

### Known limitations

- **`client.stopAgent()` targets production only** — It does not reach agents started on the preview endpoint. Stop preview agents with `session.stop()`, or with `createPreviewRoute(client, [PreviewFeatures.FishAudio]).agents.stop(...)` when you only have the agent ID.

## [v2.16.1] — 2026-12-03

### Fixed

- **ConvoAI tokens expired after 1 second with agora-token 2.0.7** — `agora-token` 2.0.7 changed `ConvoAITokenBuilder.buildToken` to `(appId, appCertificate, channelName, account, tokenExpire, privilegeExpire)`. `generateConvoAIToken` still passed the older role argument, so fresh installs signed tokens with `tokenExpire = 1` and ConvoAI REST calls failed with `401 TokenExpired`. The SDK now requires `agora-token` `^2.0.7` and uses the new signature.

## [v2.16.0] — 2026-12-03

### Added

- **Gemini Live preview models** — `GeminiLive` now supports `gemini-4-live` (`GeminiLiveModels.Live4`) and `gemini-4-live-translate` (`GeminiLiveModels.Live4Translate`). Model IDs are sent as written, without a `models/` prefix. They follow the GA Gemini 3.8 path exactly and send the same start body as `models/gemini-3.8-live` apart from the model, including `advanced_features.enable_mllm`, the default URL and `Puck` voice, and the SDK default `parameters.audio_scenario`. `Fola` is an accepted voice.
- **`gemini-4-live` thinking level** — `gemini-4-live` accepts `thinkingLevel` (`low`, `medium`, `high`), sent as `mllm.params.thinking_level` exactly as for `models/gemini-3.8-live-extended-thinking`. Without a level the field is omitted.
- **Gemini preview routing** — Routing is chosen by model name only. Sessions using these models, including hand-written configs, use the preview endpoint with `agora-feature: gemini` for the full session lifecycle. Other Gemini Live models keep production routing.
- `GEMINI_LIVE_MODEL_TABLE` maps each Gemini Live model to `{ preview, extendedThinking? }` and supports alias rows. It drives the Gemini 3.8 builder path, preview routing, and `GEMINI_PREVIEW_MLLM_MODELS`.
- `translateTo` and `echoTargetLanguage` send `params.translate_to` and `params.echo_target_language` whenever set. `gemini-4-live-translate` uses them.

### Changed

- The earlier Gemini Live preview code-name model IDs are removed with no aliases. Use `gemini-4-live` or `gemini-4-live-translate`.
- Preview routing now targets `https://us-west-1-preview.ai.agora.io/api/conversational-ai-agent`. The legacy `https://partner.ai.agora.io/preview/api/conversational-ai-agent` preview environment is deprecated.

### Fixed

- **MLLM metrics over RTM** — Every MLLM session (Gemini Live GA and preview models, OpenAI Realtime, GPT Live, Azure OpenAI Realtime, Vertex AI, xAI Grok, Qwen Omni) now enables MLLM with `advanced_features.enable_mllm: true` and no longer sends `mllm.enable`. When `mllm.enable` was present in the start body, alone or together with `advanced_features.enable_mllm`, the backend never delivered RTM `message.metrics` (ttfb); audio and transcripts were unaffected, so the loss was silent. `enable_mllm` is merged with any caller `advanced_features` such as `enable_rtm` or `enable_tools`, and overrides a caller `enable_mllm: false` for MLLM sessions. A `mllm.enable` set by a custom vendor or hand-written config is dropped. Cascading ASR + LLM + TTS sessions never get `enable_mllm`. This is currently a known Conversational AI API bug, reported to the API team; the SDK may return to `mllm.enable` once it is fixed. Only Gemini Live was verified.

## [v2.15.0] — 2026-11-19

### Breaking Changes

- **Hume TTS support removed** — Hume retired its legacy TTS API on 2026-11-13. As a result, Agents SDK removes support for Hume TTS in AgentKit. Applications using Hume TTS must migrate to another supported TTS provider.

### Added

- **ElevenLabs ASR** — Added the global `ElevenLabsSTT` provider with typed API keys and additional parameters for Engine v2.16.
- **Fish Audio ASR** — Added the global `FishAudioSTT` provider with typed API keys and additional parameters.
- **Qwen ASR** — Added the mainland China `QwenSTT` provider with typed options and regional scope checks. Generated ASR types and public exports support all three providers. Recognition language follows the agent's turn-detection configuration.

### Fixed

- **Multi-language turn detection** — `turnDetection.language` rejected multiple languages, although the API supports them. It now accepts one language or a non-empty list, such as `["en-US", "es-ES"]`. AgentKit sends a list to `asr.language` and `turn_detection.language` as a comma-separated string, without duplicates. When the list has more than one language and `config.end_of_speech.mode` is unset, AgentKit sends `end_of_speech.mode: "vad"`. New exported types: `TurnDetectionLanguages` and `SemanticEndOfSpeechLanguage`.
- **Semantic end-of-speech languages** — Semantic end of speech supports one English or Chinese language only (`en-US`, `en-IN`, `zh-CN`, `zh-HK`, `zh-TW`). With a list or any other language, the service silently used VAD instead, so the setting had no effect. TypeScript now reports these configs as compile errors, and AgentKit throws at runtime. Use one English or Chinese language, or set `end_of_speech.mode: "vad"`.

## [v2.14.0] — 2026-11-11

### Added

- **Soniox TTS** — Added the global `SonioxTTS` AgentKit provider with typed streaming speech options, speed validation, additional parameters, and skip patterns. Only `apiKey` is required; omitted options use provider defaults.
- **MiniMax Duplex TTS** — Added the mainland China `MiniMaxDuplexTTS` provider with typed voice, audio, pronunciation, and voice modification settings. BYOK credentials, a model, and `voiceSetting.voice_id` are required; fractional voice multipliers and explicit `false` values are preserved.
- **StepFun ASR** — Added the mainland China `StepFunSTT` provider with `apiKey` and additional parameters. Generated ASR/TTS types and public exports support all three new providers.

### Changed

- **Avatar sample-rate validation** — MiniMax Duplex sessions now validate the nested `audio_setting.sample_rate` against avatar requirements.

## [v2.13.1] — 2026-11-06

### Added

- `generateClientToken`, exported from the package root, for front-end token routes. It grants RTC and RTM only, with no ConvoAI service, so client tokens cannot authenticate ConvoAI REST calls. `uid` accepts a numeric UID or a string user account.
- `generateConvoAIToken` accepts a string user account as `uid` as well as a numeric UID.

## [v2.13.0] — 2026-10-29

### Added

- Added the global `RTZRSTT` AgentKit vendor and typed RTZR ASR aliases.
- Added `SpeakConfig` and `withParameters()` support for the new `parameters.speak.batch` setting.
- Added Sarvam TTS preprocessing, model, speech sample-rate options, and the `SarvamTTSLanguage` enum.

### Changed

- **Turn end playback metadata** — Turn analytics now expose optional `intended_playback_duration_ms` for interrupted turns. `playback_duration_ms` reports actual playback for both normal and interrupted turns. Session documentation, type assertions, and regression tests cover missing values, zero durations, and pagination.
 - Updated Deepgram STT credentials to serialize as `api_key` and Sarvam TTS sample rate to serialize as `speech_sample_rate`, matching the v2.14 generated API contract.

- **Gemini TTS production routing** — `GeminiTTS` and raw `tts.vendor = "gemini"` configurations now use the configured regional production endpoint without the `gemini-live` preview gate for the full session lifecycle. The implementation and types live in the production TTS vendor module; package-root and historical preview exports alias the same implementation, with v2.11.0 options, defaults, validation, optional `style`, and `tts.params` wire fields preserved.
- **Gemini TTS generated schema support** — The production vendor now uses the generated Gemini TTS shape and accepts `additionalParams` and `skipPatterns` while keeping preview-era calls compatible.

- Tavus, Protoface, and LemonSlice now wrap GenericAvatar with provider endpoint defaults. Explicit endpoint overrides, generic wire serialization, and session/token handling remain supported.
- LemonSlice defaults `avatarId` to the vendor-recommended fixed value `lemonslice`; explicit overrides remain supported. Typed `agentId`, `agentImageUrl`, `agentImageBase64`, and `aspectRatio` serialize directly as snake_case avatar parameters. Exactly one nonempty string selector is required in effective merged parameters; malformed selectors and invalid aspect ratios are rejected. Typed fields override additional parameters without mutating caller inputs. Ratios are `2x3`, `9x16`, or `1x1`; omitted ratios use the provider default `2x3`.
- Source compatibility caveat: branded constructors are no longer exact aliases of GenericAvatar, and LemonSlice selector validation is now mandatory, including for existing additionalParams usage.

## [v2.12.0] — 2026-10-07

### Added

- **Tavus, Protoface, and LemonSlice avatars** — Added AgentKit `Tavus`, `Protoface`, and `LemonSlice` aliases of `GenericAvatar`, with `TavusOptions`, `ProtofaceOptions`, and `LemonSliceOptions` available from AgentKit and the package root. All share the generic constructor, validation, session field and token auto-fill behavior, and serialize with `vendor: "generic"`.
- **Avatar guide examples** — Documented all three branded aliases, including the Tavus Agora conversation endpoint.

## [v2.11.0] — 2026-09-23

### Added

- **Gemini TTS preview** — Added the Agent Kit Gemini TTS provider with the `gemini-3.8-flash-tts` model, default `Puck` voice, and optional natural-language `style`. Credentials serialize inside `tts.params`.
- **Session-scoped TTS routing** — Gemini TTS selects the preview endpoint with `agora-feature: gemini-live` for the full session lifecycle, including raw TTS configs, without changing the shared client's production route. Gemini ASR, Gemini Live, and OpenAI GPT Live retain their production routing.

- **Preview config types** — Exported `GeminiTTSConfig`, model constants, and constructor options from Agent Kit. Generated production TTS schemas remain unchanged.

## [v2.10.0] — 2026-09-18

### Added

- **Smallest AI streaming vendors** — Added global `SmallestAISTT` and `SmallestAITTS` AgentKit vendors with typed provider options, generated parameter types, and passthrough support.
- **LLM tools and MCP servers** — Global and Chinese mainland LLM/MLLM helpers now accept typed inline REST `tools` and `mcpServers`, serialize them at the top level of the request, and default an omitted MCP transport to `streamable_http`.

### Changed

- **OpenAI GPT Live production routing** — Existing `OpenAIGPTLive` integrations now use the configured regional production endpoint without the preview `agora-feature: live-models` gate. The implementation now lives with the production MLLM vendors, while constructor options, request serialization, and legacy preview aliases remain compatible.
- **Gemini 3.8 Live production routing** — `models/gemini-3.8-live` and `models/gemini-3.8-live-extended-thinking` now use the configured regional production endpoint without the preview `agora-feature: gemini-live` gate. Gemini model constants, types, and serialization now live with the production MLLM vendors; historical preview imports and preview-shaped greetings remain compatible.
- **Production and preview compatibility** — Historical preview imports and routing helpers remain available as compatibility aliases, while GPT Live and Gemini 3.8 sessions no longer require preview feature headers.

## [v2.9.0] — 2026-09-15

### Added

- **Gemini 3.8 Live MLLM** — `GeminiLive` now supports `models/gemini-3.8-live` and `models/gemini-3.8-live-extended-thinking`. The standard Live model is the default; Extended Thinking accepts `low`, `medium`, or `high` through `thinkingLevel`.

### Changed

- **Gemini Live routing and credentials** — Gemini 3.8 sessions use the preview gateway with `agora-feature: gemini-live`, send the Google credential as top-level `mllm.api_key`, and keep older Gemini Live model IDs on the production route.
- **Gemini Live documentation** — The vendor reference and MLLM guide document the existing `GeminiLive` API for both 3.8 models and the Extended Thinking level.

## [v2.8.1] — 2026-09-11

### Changed

- **OpenAI GPT Live defaults** — `OpenAIGPTLive` now defaults to the shortened `gpt-live-1` model name and omits the alpha selector. Explicit `model` and `alphaSelector` options remain available for future preview contracts.

## [v2.8.0] — 2026-09-10

### Added

- **Inline REST tools for text LLMs** — All global and Chinese mainland LLM vendor helpers now accept typed `tools: LlmTool[]` definitions and serialize them to `llm.tools`. AgentKit exports `LlmTool`, `LlmToolFunction`, `LlmToolServer`, and `LlmToolExecution`; call `Agent.withTools(true)` to enable invocation for inline REST tools or MCP servers.
- **Generated filler words** — `FillerWordsConfig` now supports `content.mode: "generated"` with an optional OpenAI-compatible `llm_provider` (`url`, `api_key`, and request `params`), custom `prompt`, and `fallback_strategy`. AgentKit also exports `FillerWordsContentGeneratedConfig` and `FillerWordsGeneratedLlmProvider` aliases.
- **Gemini ASR** — `GeminiSTT` is now a global production vendor backed by the Fern-generated schema while retaining the preview API's `languageCodes`, `customVocabulary`, `sampleRate`, default model, and validation behavior. The production API's optional `language` parameter is also available.
- **OpenAI GPT Live v3** — Added the preview `OpenAIGPTLive` MLLM vendor with typed session, audio, tool-delegation, endpoint, MCP, and passthrough options. It defaults to the `gpt-live-1-diamond-alpha` model and required `quicksilver=v3` contract selector.

### Changed

- **Gemini ASR routing** — Gemini ASR now uses the production endpoint without requiring callers to migrate preview-era constructor options.
- **Gemini ASR language mapping** — `languageCodes` now serializes as `params.language_hints`, which the Gemini ASR extension converts to the Google API's `language_codes` field.
- **ASR hotwords** — `keywords` on `AresSTT` and `FengmingSTT` now serialize as top-level `asr.keywords`, matching the current OpenAPI schema. Vendor-specific `additionalParams` remain under `asr.params`; nested `additionalParams.keywords` is rejected to prevent ambiguous requests.

### Removed

- **Gemini preview routing** — Removed automatic preview endpoint and `agora-feature` gate routing. Deprecated preview routing exports remain available for source compatibility, while Gemini STT options are also available from AgentKit's standard vendor exports. Generic `debug: true` request logging and credential redaction remain available.

### Fixed

- **GPT Live v3 contract selection** — `OpenAIGPTLive` now serializes `params.alpha_selector: "quicksilver=v3"` by default so preview workers consistently send the required OpenAI alpha header. Callers can still override the selector explicitly.

## [v2.7.0] — 2026-08-26

### Added

- **Preview endpoint support** — `AgoraClient` detects preview vendors from the resolved session body and routes only that session to the preview gateway with a pinned `agora-feature` header.
- **Gemini preview ASR** — `GeminiSTT` (`gemini-3.5-transcribe-live`), a cascading ASR stage served only by the preview gateway.
- **Gemini ASR language selection** — `languageCodes` serializes to `params.language_codes`, replacing the singular `params.language` this vendor previously sent. Omitted from the request when unset, which is how the provider spells auto-detect. `GeminiSTT` has no `language` option: the top-level `asr.language` comes from `turnDetection.language`, as it does for every STT vendor.
- **Gemini ASR custom vocabulary** — `customVocabulary` biases recognition toward supplied words and phrases via `params.custom_vocabulary`. Omitted from the request when unset.
- **Session-scoped routing** — GA sessions and direct client calls, including `stopAgent()`, remain on regional production endpoints.
- **Debug redaction** — `redactSecrets` and `redactHeadersForDebug` replace vendor API keys, RTC tokens, and the App ID with `[REDACTED]` in `debug: true` output. Empty strings stay visible so an unset environment variable remains diagnosable. Neither mutates its input.
- **Gemini ASR typing** — `SttConfig` accepts `vendor: "gemini"`; the generated `Asr` union models production vendors only.

### Fixed

- **Gemini ASR parameter compatibility** — `wordTimestamp` is now omitted unless explicitly set. Enabling it together with `customVocabulary` fails locally instead of sending a combination Gemini does not support.
- **Malformed credentials no longer produce an empty token** — `agora-token` returns `""` rather than throwing when `appId` or `appCertificate` is not exactly 32 characters, so a value with a trailing newline or a truncated paste was sent as `token: ""` and failed at the gateway with an error naming neither field. The token builders now throw locally and say which field is the wrong length. Credential values are never included in the message.

### Documentation

- Added [Preview Endpoint](docs/guides/preview-endpoint.md), covering the gate header, intake-node failure signatures, and how to add a future preview family.
- Documented every field `Agent.toProperties` injects into a vendor config, and why a preview provider must be verified against the resolved request body rather than the vendor class output — a value written under a spelling the route ignores fails silently.

## [v2.6.1] — 2026-08-19

### Fixed

- **Speechmatics credential field** — `SpeechmaticsSTT` now emits the REST-compatible `asr.params.key`. The `key` option is preferred; deprecated `apiKey` remains supported and is normalized to `key`.

## [v2.6.0] — 2026-08-10

### Added

- **Azure OpenAI Realtime MLLM** — `AzureOpenAIRealtime` emits `mllm.vendor: "azure"` and supports `maxHistory`, serialized as the new `max_history` field on the MLLM config.
- **Qwen Omni Realtime MLLM (Chinese mainland)** — `QwenOmni` emits `mllm.vendor: "qwen_omni"`, alongside the new `BaseCNMLLM` base class and `GlobalMllmVendor` / `CNMllmVendor` region types. `Agent.withMllm()` now accepts `GlobalMllmVendor | CNMllmVendor` instead of `BaseMLLM`, so region mismatches are caught at compile time.
- **Typecast TTS** — `TypecastTTS` vendor taking `apiKey`, `voiceId`, and `model`, with generated `TypecastTts` / `TypecastTtsParams` core types.
- **Configurable API base URL** — setting `AGORA_AGENTS_API_BASE_URL` pins `AgoraClient` to that host (with the area-appropriate API path appended) and opts the client out of regional failover.

### Changed

- **AssemblyAI STT WebSocket URL** — `AssemblyAISTTOptions.uri` is renamed to `ws_url` and now serializes as `asr.params.ws_url`. This is a breaking rename; callers passing `uri` must update the option name.
- **Qwen Omni options** — `url` is required and `turnDetection` is optional on `QwenOmniOptions`.
- **Generated core refresh** — regenerated from the latest API schema (`fern-typescript-node-sdk` 3.31.1), typing `FengmingAsr.params` and `AresAsrParams` instead of leaving them as open records.


## [v2.2.0] — 2026-06-05

### Added

- **Expanded provider surface** — Added generated API support for the latest Conversational AI vendors and configuration types, including Dify LLM and Generic Avatar.
- **Interaction language handling** — AgentKit now consistently derives REST `asr.language` from `turnDetection.language` while keeping provider-specific STT language values under `asr.params`.
- **Deepgram keyterm** — Added `keyterm` support on `DeepgramSTT`, serialized as `asr.params.keyterm`.

### Changed

- **MiniMax managed presets** — MiniMax preset-backed TTS now keeps the preset model as an internal hint while sending only supported partial TTS settings such as `voice_setting.voice_id`.
- **Vertex AI LLM routing** — `VertexAILLM` now keeps project and location in the generated endpoint URL instead of duplicating them in `llm.params`.

### Fixed

- **Provider wire keys** — Corrected alias-sensitive TTS payloads so Google TTS emits `VoiceSelectionParams` and `AudioConfig`, Rime TTS emits `modelId`, and Murf TTS preserves `voiceId`.
- **AgentKit request validation** — Start request validation preserves generated wire keys while still allowing preset and pipeline-backed partial configs.
- **Request body coverage** — Added regression tests for BYOK, preset-backed, mixed preset/BYOK, and pipeline override request shapes across provider configurations.
- **TTS vendor tests** — Removed duplicate TTS vendor assertions and added Microsoft TTS coverage to the vendor helper test matrix.

## [v2.1.0] — 2026-06-02

### Added

- **Turn detection language** — AgentKit now manages Agora interaction language through `turnDetection.language`, validates it against the supported BCP-47 language list, and sends the default `en-US` when no language is provided.
- **Provider parameter parity** — ASR, LLM, MLLM, TTS, and avatar wrappers expose typed provider parameters plus passthrough fields where the generated core supports additional properties.

### Changed

- **Generated core refresh** — Regenerated core types from the v2.1 API schema.
- **Deepgram TTS passthrough** — `DeepgramTTS` now uses `additionalParams` for passthrough fields and flattens them into `tts.params`; the removed nested `params.params` shape is no longer documented or emitted.
- **OpenAI TTS** — Docs and tests now reflect the generated core shape, including `instructions` and `speed` under `tts.params`.
- **TTS provider docs** — Updated TTS provider reference tables to match implemented wrapper fields and generated core params.

### Fixed

- **Managed-provider validation** — AgentKit validation now distinguishes preset-backed providers from BYOK providers so required provider fields are only required when credentials are caller-supplied.
- **Language placement** — Provider-specific STT language values remain under `asr.params`; the REST `asr.language` field is populated from `turn_detection.language`.

## [v2.0.0] — 2026-05-21

### Added

- **Type aliases** — `AsrConfig` (= `SttConfig`), think value constants (`ThinkOnListeningActionInject`, etc.).
- **Agent-level greeting configs** — `Agent.withGreetingConfigs()` maps directly to `llm.greeting_configs`, including v2.7 `interruptable`.
- **v2.7 value constants** — Exported discoverable constants for Think actions, interruption modes, speak priorities, and MLLM turn detection modes.
- **`XaiGrok`** — New MLLM vendor wrapper for xAI Grok Realtime API (`vendor: "xai"`), including voice, language, sample rate, modalities, messages, greeting/failure, and MLLM turn detection support.
- **`GenericAvatar`** — New generic avatar provider wrapper with typed options for `apiKey`, `apiBaseUrl`, `avatarId`, and `agoraUid`.
- **Avatar token automation** — AgentKit now fills generic avatar `agora_appid` / `agora_channel` from the session and auto-generates `avatar.params.agora_token` for vendors that publish a separate RTC video identity (`HeyGenAvatar`, `LiveAvatarAvatar`, `GenericAvatar`) when `agoraToken` is omitted. Avatar tokens use the same ConvoAI token format as agent tokens, scoped to the avatar `agora_uid`. `AkoolAvatar` and `AnamAvatar` never receive an auto-generated token (matching the Go and Python SDKs).
- **`isAvatarTokenManaged()`** — Type guard exported from AgentKit that returns `true` when AgentKit manages the avatar's RTC publisher identity.
- **`AgentSession.getTurns(options)` and `AgentSession.getAllTurns()`** — High-level support for paginated turn analytics.
- **`AudioScenario` constants and `Agent.withAudioScenario()`** — Discoverable AgentKit API for `parameters.audio_scenario`.
- **Parity coverage** — Added AgentKit regression tests covering v2.5-v2.7 behavior, including presets, MLLM shapes, avatar enrichment, paginated turns, interruption, tools, and pause-state detection.

### Changed

- **ConvoAI token options** — `generateConvoAIToken()` now accepts an integer `uid` and handles the internal token string conversion for users, agents, and avatars.
- **Avatar token generation** — Removed the dedicated `generateAvatarRtcToken()` wrapper; avatar RTC tokens use the existing ConvoAI token helper.
- **`AgentSession.think()` typing** — `ThinkOptions.on_listening_action` now includes `"interrupt"` to match the v2.7 API. The server default changed from `"inject"` to `"interrupt"`; pass `"inject"` explicitly to preserve prior behavior.
- **MLLM + avatar guard** — `Agent.toProperties()` and `AgentSession.start()` now throw a clear error when an MLLM vendor is combined with an enabled avatar. Avatars currently require the cascading ASR + LLM + TTS pipeline; the guard prevents an opaque backend failure (matches Go and Python SDKs).
- **MLLM message shape** — `GeminiLive` and `VertexAI` now emit `messages` at the top level of `mllm`, matching the generated v2.7 core type.
- **MLLM core parity** — AgentKit no longer exposes or emits non-core `mllm.max_history` or `mllm.predefined_tools` fields. Use supported top-level MLLM fields from the generated TypeScript core SDK.
- **Session warning logger typing** — `SessionOptions.warn` is now part of the public type, matching the existing runtime behavior.
- **Generic avatar validation** — `validateAvatarConfig()` now accepts pre-start Generic avatar configs where session-derived fields are intentionally omitted. Post-enrichment validation still requires `agora_appid`, `agora_channel`, and `agora_token`.
- **Docs refreshed for v2.7** — Vendor, avatar, session, pagination, and error-handling docs now cover xAI Grok, Generic Avatar, avatar token automation, paginated turns, and updated error `reason` values.
- **npm distribution rename** — The published package name is now `agora-agents` (formerly `agora-agent-server-sdk`). The public API is unchanged; update your install and import path to `agora-agents`.

### Fixed

- **ESM release output** — Includes the v1.4.1 packaging hotfix: multiline relative exports are rewritten from `.js` to `.mjs`, `dist/esm` is verified during `build:esm`, and build helper scripts are protected from Fern regeneration.

### Deprecated

- **`HeyGenAvatar`** — Use `LiveAvatarAvatar` (`vendor: "liveavatar"`). The legacy wrapper remains available for backward compatibility and emits `@deprecated` JSDoc.

### Migration notes

- **npm package rename** — Install `agora-agents` instead of `agora-agent-server-sdk` (`npm install agora-agents`, `pnpm add agora-agents`, or `yarn add agora-agents`). The legacy npm package name remains available as a compatibility shim that re-exports the public API from `agora-agents`.

## [v1.4.1] — 2026-05-21

### Fixed

- **ESM release output** — Multiline relative exports are now rewritten from `.js` to `.mjs`, and the ESM build fails if relative `.js` imports remain in `dist/esm`.

## [v1.4.0] — 2026-05-13

### Added

- **`DeepgramTTS`** — New TTS vendor wrapper for Deepgram (Beta). Accepts `apiKey`, `model`, `baseUrl`, `sampleRate`, `additionalParams`, and `skipPatterns`.
- **`Agent.withTools(enabled = true)`** — Dedicated builder method to enable MCP tool invocation (`advancedFeatures.enable_tools`). Replaces the raw `.withAdvancedFeatures({ enable_tools: true })` call.
- **LLM vendors: `headers` option** — All four LLM vendors (`OpenAI`, `AzureOpenAI`, `Anthropic`, `Gemini`) now accept an optional `headers: Record<string, string>` option. Use this to pass custom HTTP headers to the LLM provider.
- **`AgentSession.think()`** — Send a custom instruction to a running agent through the `agentManagement` API.
- **`Agent.withInterruption()`** — Configure the new top-level `interruption` object for unified interruption control.
- **MLLM turn detection** — `OpenAIRealtime`, `GeminiLive`, and `VertexAI` now accept `turnDetection`, which maps to `mllm.turn_detection` and overrides top-level turn detection for MLLM sessions.
- **`audioScenario` AgentKit support** — Session params and AgentKit request construction now expose the top-level `parameters.audio_scenario` field.

### Fixed

- **MiniMax TTS preset stripping** — When a MiniMax reseller preset is inferred (`minimax_speech_2_6_turbo` or `minimax_speech_2_8_turbo`), the `group_id` and `url` fields are now correctly stripped from `tts.params` alongside `key` and `model`. Previously they were forwarded to the API, causing request failures.
- **MLLM enable flag** — `Agent.withMllm()` now sets `mllm.enable = true` and removes the deprecated `advancedFeatures.enable_mllm` flag from generated requests.
- **MLLM wrapper shape** — MLLM vendors no longer emit removed fields such as `style`; docs and tests now reflect the v2.6 MLLM contract.
- **Preset-backed OpenAI TTS** — `OpenAITTS` no longer requires `apiKey` when a reseller preset supplies credentials server-side.
- **AgentKit parity coverage** — Added regression coverage for interruption, MLLM turn detection, Deepgram TTS, LLM headers, and deprecated MLLM flag cleanup.

## [v1.3.2] — 2026-04-10

### Fixed

- **`GeminiLive` and `VertexAI` were missing the `url` parameter.** The optional WebSocket URL override supported by `OpenAIRealtime` was not exposed on the other two MLLM vendors, making it impossible to point them at a custom endpoint. Both constructors now accept an optional `url` field that is passed through to the API request.

- **`withMllm()` is now self-contained.** Previously, calling `agent.withMllm(vendor)` still required a separate `.withAdvancedFeatures({ enable_mllm: true })` call to bypass the STT/LLM/TTS required-field guards. Omitting it produced a misleading `"TTS configuration is required"` error. `withMllm()` now automatically sets `enable_mllm: true` — no extra configuration needed.

## [v1.3.1] — 2026-04-06

### Fixed

- ESM release output now rewrites multiline re-exports/imports correctly during `.js` -> `.mjs` conversion, including the top-level AgentKit re-export path.
- Added `scripts/verify-esm-imports.js` and wired it into `build:esm` to fail builds when `dist/esm/**/*.mjs` contains broken relative `.js` specifiers that should resolve to `.mjs`.
- ESM token generation path now imports `agora-token` through CJS interop (`default` import) instead of fragile named ESM imports, preventing runtime import failures in strict ESM environments.
- Build now clears `dist/cjs` and `dist/esm` before compilation to avoid stale artifacts being published, and build configs exclude `src/**/__tests__/**`.
- Packaging no longer references a non-existent `LICENSE` file.

## [v1.3.0] — 2026-04-02

### Added

- `AgentSession.getTurns()` for high-level turn analytics access without dropping to `session.raw`.
- Session-level `preset` and `pipelineId` support with automatic reseller preset inference for supported Deepgram, OpenAI, and MiniMax models.
- AgentKit preset constants for discoverable session preset composition.

### Changed

- `AgentSession.start()` now normalizes preset input and resolves inferred presets before sending the request to the low-level SDK.
- AgentKit MLLM wrappers now mirror the generated low-level MLLM contract and no longer expose unsupported wrapper-only fields.
- AgentKit TTS wrappers now mirror the generated low-level TTS contract and no longer expose unsupported wrapper-only fields.
- README and vendor reference docs now describe the low-level SDK as a 1:1 match for the Agora REST API and link to the current CI and coverage badges.

### Fixed

- Preset stripping now uses a single structured inference pass instead of re-deriving presets inside the transform step.
- OpenAI, Deepgram, and MiniMax preset-backed session paths now preserve BYOK behavior while inferring reseller presets only when credentials are omitted.

## [v1.2.0] — 2026-03-27

### Fixed

- **`AresSTT`** — Removed redundant `language` key from the `params` dict. Ares only selects the provider; AgentKit populates REST `asr.language` from `turnDetection.language`. `params` is only included when `additionalParams` is provided.
- **`OpenAIRealtime` / `VertexAI` (MLLM)** — Agent-level `greeting` and `failureMessage` overrides are now correctly applied when the agent is in MLLM mode. Previously these values were silently dropped.
- **`VertexAI` (MLLM)** — Message handling was updated for the MLLM wrapper. As of v2.0.0, `messages` is emitted at top-level `mllm.messages` to match the generated v2.7 core type.

### Changed

- **`OpenAITTS`** — Renamed constructor option `key` → `apiKey` to match the Agora server API expectation. ⚠️ **Breaking change.**
- **`CartesiaTTS`** — Renamed constructor option `key` → `apiKey`. Voice is now serialized as `{"mode": "id", "id": "<voiceId>"}` instead of a flat `voice_id` string. ⚠️ **Breaking change.**
- **`HeyGenAvatar`** — Removed legacy options `avatarName`, `voiceId`, `language`, `version`. Added `agoraToken`, `avatarId`, `enable`, `disableIdleTimeout`, `activityIdleTimeout`. The config now includes a top-level `enable` field (defaults `true`). ⚠️ **Breaking change.**

### Added

- **`OpenAITTS`** — New optional parameters: `instructions` (string) and `speed` (number).
- **`CartesiaTTS`** — `voiceId` user-facing option is preserved; voice is serialized to the required nested object format automatically.
- **`RimeTTS`** — New optional parameters: `lang` (string), `samplingRate` (number, serialized as `samplingRate`), `speedAlpha` (number, serialized as `speedAlpha`).
- **`OpenAIRealtime`** — New optional parameter: `failureMessage` (string).
- **`VertexAI` (MLLM)** — New optional parameter: `failureMessage` (string).
- **`HeyGenAvatar`** — New options: `agoraToken` (string), `avatarId` (string), `enable` (boolean, default `true`), `disableIdleTimeout` (boolean), `activityIdleTimeout` (number).

## [v1.1.0] — 2026-03-17

### Fixed

- `ElevenLabsTTS`: added missing voice tuning params — `optimizeStreamingLatency`, `stability`, `similarityBoost`, `style`, `useSpeakerBoost`
- `Gemini` LLM: `toConfig()` now serializes `temperature`, `topP`, `topK`, and `maxOutputTokens` (fields existed on the interface but were silently dropped)
- `AzureOpenAI` LLM: corrected default `apiVersion` from `2023-05-15` to `2024-08-01-preview`
- `SpeechmaticsSTT`, `SarvamSTT`: added optional `model` field

## [v1.0.0] — 2026-03-11

Initial stable release of the Agora Conversational AI TypeScript SDK.

### Added

- `Agent` builder with fluent API (`.withLlm()`, `.withTts()`, `.withStt()`, `.withMllm()`, `.withAvatar()`)
- `AgentSession` for session lifecycle management (`start()`, `stop()`)
- Automatic token generation — pass `appId` + `appCertificate` and tokens are handled internally
- Token utilities: `generateRtcToken`, `generateConvoAIToken`, `ExpiresIn.hours()`, `ExpiresIn.minutes()`
- Turn detection configuration via `TurnDetectionConfig` with nested `StartOfSpeechConfig` and `EndOfSpeechConfig`
- SAL (Selective Attention Locking) via `SalConfig` with `SalMode`
- Filler words support: `FillerWordsConfig`, `FillerWordsTrigger`, `FillerWordsContent`
- Session parameters: `SessionParams`, `SilenceConfig`, `FarewellConfig`, `ParametersDataChannel`
- Geofencing via `GeofenceConfig`
- Advanced features (MLLM mode) via `AdvancedFeatures`
- Type-safe constants: `DataChannel`, `SilenceActionValues`, `SalModeValues`, `Geofence`, `FillerWordsSelectionRule`, `TurnDetectionTypeValues`
- Vendor integrations:
  - **LLM**: `OpenAI`, `AzureOpenAI`, `Anthropic`, `Gemini`, `VertexAI`
  - **MLLM**: `OpenAIRealtime`
  - **TTS**: `ElevenLabsTTS`, `MicrosoftTTS`, `OpenAITTS`, `CartesiaTTS`, `GoogleTTS`, `AmazonTTS`, `HumeAITTS`, `RimeTTS`, `FishAudioTTS`, `MiniMaxTTS`, `SarvamTTS`
  - **STT**: `DeepgramSTT`, `MicrosoftSTT`, `OpenAISTT`, `GoogleSTT`, `AmazonSTT`, `AssemblyAISTT`, `AresSTT`, `SarvamSTT`, `SpeechmaticsSTT`
  - **Avatar**: `HeyGenAvatar`, `AkoolAvatar`
