---
title: v3 guide
description: Upgrade from v2, configure the client, and map settings to the v3 API.
---

# v3 guide

Start with [Saving agents](./saved-agents.md) for the configuration, session and saved-agent workflow. This guide covers the upgrade from v2, the client setup and how settings map to the v3 API.

## Upgrade from v2

Install the new version with `npm install agora-agents`. The package name and import path stay the same. The [changelog](../../changelog.md) lists every breaking change.

The v3 API isn't available in mainland China yet. Stay on v2.21 if your client uses `Area.CN`.

This is a v2.21 agent:

```ts
import { Agent, AgoraClient, Area, MiniMaxTTS, OpenAI } from "agora-agents";

const client = new AgoraClient({ area: Area.US, appId: "app-id", appCertificate: "app-certificate" });

const agent = new Agent({ client })
  .withLlm(
    new OpenAI({
      model: "gpt-4o-mini",
      systemMessages: [{ role: "system", content: "Be concise." }],
      greetingMessage: "Hello!",
      failureMessage: "Please wait a moment.",
    }),
  )
  .withTts(new MiniMaxTTS({ model: "speech-2.6-turbo", voiceId: "English_captivating_female1" }))
  .withMaxHistory(20)
  .withLabels({ team: "support" })
  .withInterruption({ enable: true, mode: "keywords", keywords_config: { trigger_keywords: ["stop"] } })
  .withParameters({ silence_config: { timeout_ms: 10000, action: "speak", content: "Are you still there?" } });

export async function run(): Promise<void> {
  const session = agent.createSession({ channel: "room", agentUid: "1", remoteUids: ["*"] });
  await session.start();
  await session.say("One moment.", { priority: "APPEND", interruptable: false });
  await session.stop();
}
```

This is the same agent in v3:

```ts
import { Agent, AgoraClient, Area, MiniMaxTTS, OpenAI } from "agora-agents";

const client = new AgoraClient({ area: Area.US, appId: "app-id", appCertificate: "app-certificate" });

const agent = new Agent({ client })
  .withInstructions("Be concise.")
  .withGreeting("Hello!")
  .withLlm(new OpenAI({ model: "gpt-4o-mini", failureMessage: "Please wait a moment.", maxHistory: 20 }))
  .withTts(new MiniMaxTTS({ model: "speech-2.6-turbo", voiceId: "English_captivating_female1" }))
  .withTurnDetection({ interruption: { mode: "keywords", keywords: ["stop"] } })
  .withSilence({ timeoutMs: 10000, action: "speak", content: "Are you still there?" });

export async function run(): Promise<void> {
  const session = agent.createSession({
    channel: "room",
    agentUid: "1",
    remoteUids: ["1001"], // The UID your user joins with
    labels: { team: "support" },
  });
  await session.start();
  await session.say("One moment.", { ifBusy: "queue", interruption: "off" });
  await session.stop();
}
```

Prompts, the greeting and turn-taking belong to the agent. Model settings belong to the vendor. Labels and encryption belong to the session. Pass exactly one user UID, because wildcards are rejected.

The client exposes `client.agents`, `client.sessions`, `client.secrets`, `client.numbers`, `client.campaigns`. Use `agents` for saved configurations and `sessions` for individual runs.

Calling `createSession` on an inline agent now creates an ephemeral session. The same method on a saved agent starts a session by agent ID. Neither path falls back to v2. Choose one explicit RTC subscriber. Wildcards and multiple subscribers are unsupported.

For low-level clients, replace the join request with one of the following project endpoints.

| Endpoint | Request |
| --- | --- |
| POST /sessions/ephemeral | Inline `agent` plus `transport` |
| POST /sessions | Saved `agent_id` plus `transport` |

Move channel, token, agent UID and remote UIDs into RTC transport as `channel`, `token`, `uid` and `subscribe_uids`. Move provider settings into `agent.pipeline` and use milliseconds for `lifecycle.idle_timeout_ms`. Saved BYOK credentials require secret references. Inline agents can supply provider credentials directly.

Persist the returned `agent_session_id` separately from the saved agent ID. Read status after a restart with `await client.sessions.get({ agentSessionId: sessionId })`. Session updates replace the full messages or LLM parameters supplied. Include the initial system message to retain instructions.

RTC sessions support token authentication. For phone calls, numbers and campaigns configure Basic authentication with `appId, customerId, customerSecret` from the project and Agora Console RESTful API keys. The SDK enforces this policy before HTTP. Use a registered number ID for `from` and an E.164 destination for `to`. Omit RTC settings. Campaigns require a saved agent.

## Realtime sessions and preview access

Use `withMllm` with a single realtime vendor. AgentKit sets `pipeline.mode` to `realtime`, puts the provider under `pipeline.mllm`, and places realtime `turn_detection` and optional `silence_config` directly on `pipeline`. Leave out the separate speech recognition, LLM, TTS, and cascaded turn settings. Set instructions and initial messages on the agent. Configure realtime voice detection, `headers`, and `maxHistory` on the vendor.

`mllm.vendor` is an extensible string (for example `openai`, `azure`, `gemini`, `vertexai`, `openai_gpt_live`, `xai`, or early-access providers); Platform validates provider availability and entitlement. Supply a secret reference for a saved agent. An ephemeral session also accepts a direct provider credential. Vertex AI takes either an API key or an ADC credential string. Azure requires a `wss://` resource URL. Gemini and Vertex AI use provider-managed endpoints.

[Early access providers](./preview-endpoint.md), such as Gemini 4 Live, Rime Prism and Soniox Omnio, work in ephemeral RTC sessions with no extra configuration. For an assigned gateway, set `v3.baseUrl` on a separate client or set `AGORA_AGENTS_V3_BASE_URL` for the process. The client option takes precedence. Use an origin without a path. The SDK selects the API path for the origin. Selecting a model never changes the gateway.

Define function tools and MCP servers directly on the model. Remove the old advanced-feature and tool switches.

V3 checks function tools more strictly than v2, and rejects the agent or session if one doesn't pass:

- **Name:** letters and digits only, starting with a letter, up to 64 characters. Rename a tool such as `get_weather` to `getWeather`, and update any prompt that mentions the old name. A name can't start with `mcp`.
- **Description:** required.
- **Server URL:** must start with `https://`.

A session update can replace `agent.overrides.pipeline.mllm.messages` or `params`. Send the complete replacement for each field. To change model, credentials, endpoint, Vertex project or location, or translation settings, start a new session.

V3 has no preset or AI Studio pipeline IDs, and no replacement for `getTurns()`. Set the vendors on the agent, and read the conversation with `history()`.

### Provider changes since v2.21

Gradium supports ordered `speakers` in `pipeline.tts.params` (Full-Duplex TTS). Choose either a single voice or a speaker list. Speaker lists are in [early access](./preview-endpoint.md).

Rime Prism, Soniox Omnio, Fish Audio Realtime and Gemini Live Duplex are available in ephemeral sessions through [early access](./preview-endpoint.md).

The v2.21 setting `parameters.mllm_direct_audio` streams the caller’s audio straight to the speech-to-speech model for lower latency. V3 has no field for it yet, so stay on v2.21 if you need it.

## Move behavioral instructions to the agent

Use `withInstructions(text)` for both saved and ephemeral agents. Each call returns a new agent and replaces its full prompt. Compose shared rules and model-specific guidance into one string before calling it.

Move system entries from the old vendor `systemMessages` option and any realtime behavioral prompt into that string. Move user and assistant history from the model vendor to `withMessages(messages)` on the agent. Each call replaces the full list. An empty list clears it. Switching providers preserves it. The API receives `instructions` first, followed by `messages`. A running session’s message update replaces the entire history, so include the system message first to retain the instructions.

For example, `agent.withMessages([{ role: "user", content: "I need help." }])` returns a new agent. Saving it makes that history available to every new session using the saved agent. Keep private caller history on an ephemeral agent.

## Set the context limit on the LLM

Move `maxHistory` from the agent to the LLM vendor options. AgentKit sends it as `pipeline.llm.max_history`. The API accepts 1–1,024 recent messages and defaults to 32. Each user or assistant message counts separately. Agent instructions do not count.

Switching models keeps the initial messages set by `withMessages()`. The new model uses its own history limit or the API default.

## Configure the fallback on the LLM

Move the failure message from the agent to the LLM vendor’s `failureMessage` option. AgentKit sends it as `pipeline.llm.failure_message`. If the model fails to respond, the TTS stage speaks that text. When switching providers, set the fallback on the new vendor to keep it.

## Control speech boundaries manually

Choose `semantic`, `vad`, or `manual` independently for each boundary. For push-to-talk, use this v3 `pipeline.turn_detection` value.

```json
{
  "start_of_speech": {"type": "manual"},
  "end_of_speech": {"type": "manual"}
}
```

In AgentKit, remove the v2 `mode` and `config` wrapper. Give each boundary a `type` and put timing settings directly alongside it. Omit either boundary to use semantic detection for that boundary.

```ts
const pushToTalk = agent.withTurnDetection({
  startOfSpeech: { type: "manual" },
  endOfSpeech: { type: "manual" },
})
```

The platform enables RTM automatically. Omit the v2 fields `advanced_features.enable_rtm` and `parameters.data_channel`. The client still sends `manualSOS` on press and `manualEOS` on release through the client toolkit over RTM. Send only the signal for each boundary configured as manual.

## Migrating agent parameters

Remove `withParameters()` and the agent-level `parameters` object. V3 manages the data channel automatically. The current contract has no equivalent for `speak.batch`, `enable_metrics`, or `enable_error_message`. Configure graceful stop, retention and RTC audio when creating a session. Configure silence handling on the agent.

Keep provider-specific `params` on the ASR, LLM and TTS stages. Function tools still use `parameters` for their JSON Schema.

## Graceful stop

Replace the v2 agent parameter `farewell_config` with `gracefulStop` on each AgentKit session or outbound call. Convert timeout values from seconds to milliseconds. This example lets the agent finish speaking for up to 10 seconds after a stop request or idle timeout.

```ts
const session = agent.createSession({
  channel: "room", remoteUids: ["2"],
  gracefulStop: { timeout_ms: 10000 },
});
```

Omit the option to leave graceful stop off. An empty options object enables it with the platform timeout of 30 seconds. For an explicit override, use `gracefulStop: { enabled: false }`. Graceful stop never adds a farewell message or extends the maximum session duration.

This convenience applies to saved and ephemeral agents in AgentKit. When using the low-level API directly, set `lifecycle.graceful_stop.enabled` explicitly to enable it.

## Data retention

The platform keeps conversation data for **30 days by default**. Omit `dataPolicy` to keep that default. To migrate a v2 agent that used `parameters.opt_out` with a value of `true`, set retention to `none` on every RTC session or outbound call. This also disables variable extraction, and `session.history()` returns `403 HistoryDisabled`.

```ts
const session = agent.createSession({
  channel: "room", remoteUids: ["2"],
  dataPolicy: { retention: "none" },
});
```

The option works the same way for saved and ephemeral agents. Set it at session start. For campaigns, set `data_policy` on the campaign creation request to apply the policy to every call.

## RTC session geofencing

**Not supported by the v3 API yet.** A session start that sets `geofence` fails with an API error. Stay on v2.21 if you need geofencing.

V3 moves the setting from `withGeofence()` to the `geofence` option of `createSession()`, for saved and ephemeral agents. The region constants are now lowercase: `global`, `north_america`, `europe`, `asia`, `india` and `japan`. Only `global` accepts an excluded region. Phone calls reject the option.

## RTC media encryption

Replace `withRtc()` with the encryption option on each RTC session. Use the same session options for saved and ephemeral agents. The SDK sends these values in `transport.encryption` and rejects them on phone calls.

```ts
const session = agent.createSession({
  channel: "room",
  remoteUids: ["2"],
  encryption: { mode: "aes_256_gcm2", key: encryptionKey, salt: encryptionSalt },
});
```

Use a named mode in place of the v2 numeric code. For example, mode `8` becomes `aes_256_gcm2`. Both GCM2 modes require a Base64-encoded salt that decodes to 32 bytes. Supply the key and salt for the channel each time you start an encrypted session. Retrieving a saved agent never returns them.

## RTC audio scenario

Move the audio scenario from the agent builder to `audioScenario` when creating a saved or ephemeral RTC session. Omit it to use the platform default (`aiserver`), or select `chorus` for ultra-low latency. The SDK rejects this option on phone calls.

```ts
const session = agent.createSession({ channel: "room", remoteUids: ["2"], audioScenario: "chorus" });
```

## Session labels

Move labels from the agent builder to each RTC session or outbound phone call. Saved and ephemeral agents accept the same string pairs. Reuse a map to apply the same labels across sessions.

```ts
const labels = { team: "support" };
const rtc = agent.createSession({ channel: "room", remoteUids: ["2"], labels });
const phone = agent.call({ from: numberId, to: "+12025550123", labels });
```

The platform returns labels in session details and notification payloads. It reserves `_direction` and names starting with `v3_studio_`. Campaigns, contacts and phone numbers have no custom labels field.

## Filler words

While the agent waits for the LLM, it can play a short phrase. This example waits 1.5 seconds and shuffles the phrases.

```ts
const support = agent.withFillerWords({
  trigger: { responseWaitMs: 1500 },
  content: { mode: "static", phrases: ["Let me check.", "One moment."] },
})
```

AgentKit enables filler words when configured. Set `enabled: false` alongside the trigger and content to disable playback while keeping those settings. If you supply a trigger, its mode defaults to `fixed_time` and `responseWaitMs` must be an integer from 100 to 10,000. Omit the whole configuration to leave filler words off on a new agent.

Use `static` with 1–100 phrases and a selection rule of `shuffle` (default) or `round_robin`. For `generated` content, supply nonblank instructions directly on the content object. The agent uses its own BYOK OpenAI, Groq, or xAI LLM with OpenAI style, a model, and no custom headers.

The REST field is `filler_words.enabled`. Move timing out of `fixed_time_config` and place phrases or instructions directly under `content`.

## Prompt after silence

Move `parameters.silence_config` to `withSilence`. This sets `pipeline.silence_config.enabled` to `true` for both saved and ephemeral agents. Omit the call to inherit the platform default.

```ts
const support = agent.withSilence({
  timeoutMs: 5000,
  action: "speak",
  content: "Are you still there?",
})
```

Choose an integer timeout from 0 to 60,000 milliseconds. Use `speak` to read the text aloud or `think` to give the model an instruction. To end a phone call after silence, set `call_policy.max_silence_duration_ms` separately.

## Configure interruptions

Move the policy from `withInterruption()` into the same turn detection configuration as the speech boundaries. Each builder call replaces the whole turn detection configuration.

```ts
const support = agent.withTurnDetection({
  startOfSpeech: { type: "vad" },
  interruption: { mode: "keywords", keywords: ["stop", "wait"] },
})
```

The default mode, `start_of_speech`, allows any speech to interrupt. Use `keywords` for specific phrases or `off` to prevent interruptions. In `off` mode, set `whenOff` to `append` (the default) to process speech after the reply or `ignore` to discard it. Saved and ephemeral agents send this policy under `pipeline.turn_detection.interruption`.

## Configure the greeting

Use `agent.withGreeting("Hello {{name}}!", { on: "first_join", delayMs: 500 })` on a builder that declares the `name` variable. For fixed text, pass only the message. Omit the greeting to stay silent. This setting belongs to the agent and survives changes to the model provider.

The default is `each_join` with no delay. Choose `first_join` for a single greeting. The delay accepts 0–5000 milliseconds. The greeting uses text playback only.

## Save and retrieve an agent

With a configured client, save once and store the returned agent ID. A later process can use that ID with a client for the same project. Neither operation starts a session.

```ts
const saved = await new Agent({ client }).save({ name: "Support" });
const loaded = await SavedAgent.get(client, saved.id);
console.log(loaded.id, loaded.name, loaded.etag);
```

Read the configuration returned by the server from the handle, for example `loaded.data.instructions`. The snapshot stays in memory and reading it sends no request. Objects and arrays are recursively frozen. Write-only credentials are omitted.

Saving, loading and updating each return a new handle. Earlier snapshots stay unchanged. Call `await SavedAgent.get(client, saved.id)` to fetch the latest version.

## Retrieve an existing session

After a process restart, use a client for the same project and the saved `agent_session_id`. The lookup makes a single GET request. It works for RTC and phone sessions, including sessions started with inline configuration.

```ts
const session = await AgentSession.get(client, sessionId);
if (session.status === "running") {
    await session.update({ messages: [{ role: "system", content: "Help with billing." }] });
}
```

Use `await session.getInfo()` to refresh status and `await session.stop()` to request a stop.

## Read the conversation

`await session.history()` reads the conversation of a running session (`GET /sessions/{agent_session_id}/history`). It returns user and assistant messages, oldest first, including the greeting, voice turns, `say()` lines and `inject()` messages. Replace your previous view on each read. The runtime can merge entries and omit older turns.

```ts
const { status, items } = await session.history();
for (const message of items) console.log(`${message.role}: ${message.content}`);
```

`items` is empty before the first committed message. Timing fields such as `speech_started_ms` and `audio_processing_delay_ms` appear only when measured. A session started with `dataPolicy: { retention: "none" }` returns `403 HistoryDisabled`, and a session that is no longer running returns `409 TaskNotRunning`. Both throw `V3Error` with `reason`, `detail` and `requestId`. The low-level equivalent is `client.sessions.history({ agentSessionId })`.

A retrieved handle controls only that run. It cannot start another session or reconstruct the original agent configuration. Stopped and failed sessions are read-only while the service retains them. If the service returns 404, the lookup propagates the API error.

## 1. Configure client

```ts
import { Agent, AgoraClient, Area, OpenAI, OpenAITTS, SavedAgent, PreconditionFailedError, secretRef } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: process.env.AGORA_APP_ID!,
  appCertificate: process.env.AGORA_APP_CERTIFICATE!,
});
```

The default is `https://agents.api.agora.io/v1/projects/{appid}`. The SDK supplies the path and project. Optional `v3.baseUrl` or `AGORA_AGENTS_V3_BASE_URL` changes the origin; the explicit option wins. A blank or whitespace-only value counts as unset, and surrounding whitespace is ignored.

Use app credentials for fresh ConvoAI REST tokens, supply `authToken`, or configure `customerId` and `customerSecret` for HTTP Basic authentication. Basic credentials and an explicit `authToken` are mutually exclusive; an optional App Certificate still enables RTC token signing. Do not supply internal gateway headers or `X-Studio-Region`; they are rejected before network calls. Normal custom headers, timeout, cancellation, and custom fetch remain available. The v3 API isn't available in mainland China yet, so use SDK v2.21 for the CN region.

## 2. Session routing


Saved configuration IDs and running session IDs are distinct. Never send a new session ID to an old running-agent endpoint. The session adapter handles start, stop, get-info, and runtime updates; unsupported conversation controls fail locally. See [session options](./saved-agents.md#session-options-and-status).

## 3. Credentials and configuration

```ts
await client.secrets.create({ name: 'support', secrets: { openai: process.env.OPENAI_API_KEY! } });
const config = new Agent({ client }).withInstructions('Help {{customer}} resolve their issue.').withLlm(new OpenAI({
  apiKey: secretRef('support', 'openai'),
  model: 'gpt-4o-mini',
  url: 'https://api.openai.com/v1/chat/completions',
})).withTts(new OpenAITTS({ voice: 'alloy' }))
  .withVariable('customer', { type: 'str', required: true });
const saved = await config.save({ name: 'Support' });
```

A cascaded agent needs both an LLM and a TTS vendor. Managed modules omit both top-level and nested provider URLs. The server chooses managed endpoints; BYOK endpoints are preserved. This does not promise availability of every model.

Saved BYOK credentials require explicit secret references; ephemeral input accepts inline credentials. The SDK does not create secret sets automatically. Secret set names and newly written keys use 1–64 ASCII letters, digits, or underscores. Secret values are write-only. `secretRef(set,key)` creates a validated reference string without a request. Direct conversion to the old inline wire format still rejects references, while `createSession()` uses ephemeral startup. Variables are definitions; runtime values belong to session `values`. `extract:true` requires a description. `dataPolicy.retention:'none'` disables post-call extraction.

Secret creation accepts an optional `idempotencyKey` (`Idempotency-Key` header). Number creation does not accept idempotency keys. Existing keys can be rotated through `secrets.setKey`; conditional set and key operations use their respective ETags.

## 4. Update and handle conflicts

```ts
const updated = await saved.update(config);
const loaded = await SavedAgent.get(client, updated.id);
try {
  await loaded.update(config);
} catch (error) {
  if (error instanceof PreconditionFailedError) console.log(await error.latest());
  else throw error;
}
```

`PreconditionFailedError` is a `V3Error`, and every v3 failure is an `AgoraV3Error` with a `category` of `validation`, `configuration`, `connection` (including `V3TimeoutError`), or `api` (non-2xx responses, and 2xx responses that violate the API contract). Branch on these classes instead of parsing messages or checking for status `0`. See [errors](../reference/v3.md#responses-errors-and-retries).

Names are not unique. `save()` without an ID creates another agent; persist the ID and use `saved.update(config)`. Updates preserve the handle's name unless overridden, require the same client instance, fetch the current ETag, and make one conditional PATCH. The builder remains unchanged.

An update is a merge patch. The SDK sets the optional settings you removed to null and sends credentials again. GET hides write-only settings, so the adapter cannot guarantee removal of every stale hidden field. Use a deliberate low-level patch or create a new agent when exact removal is required. Do not search by name as an upsert key.

## Mapping supported by deployment

| Configuration | Stored representation |
|---|---|
| ASR/LLM/TTS vendors | Cascaded pipeline |
| Provider credentials / secret references | Vendor-specific `credential.fields`; saved writes require references, ephemeral input permits inline values |
| Provider without a key | Managed credential; omit URLs |
| Agent instructions and initial history | Separate top-level `instructions` and `messages` |
| Greeting, modern turn boundaries, interruption | Structured greeting and turn detection |
| Static/generated filler | Nested trigger and content |
| Supported avatars | Akool, LiveAvatar, Anam, SenseTime, Spatius, Generic |

ASR interaction language follows existing builder precedence and remains separate from provider `params.language`. AssemblyAI, Google, Microsoft, Sarvam, and Speechmatics retain their vendor language in `params.language` as required by the Platform, including when turn detection overrides the block-level language. Sarvam TTS sends `model: "bulbul:v3"` by default; `model` or `additionalParams.model` can override it. Unknown or unrepresentable settings produce `UnsupportedFieldError.fields` before transport; the SDK never silently drops them.

For semantic and VAD starts, use `interruptDurationMs` and `speakingInterruptDurationMs` (120–1200 ms) and `prefixPaddingMs` (0–5000 ms). Semantic ends accept `maxWaitMs` (500–10000 ms or -1 to wait indefinitely) and `pauseStateEnabled`.

SAL/voiceprint is deferred. RTM/data-channel and metrics/error-message switches are unsupported. RTC accepts matching numeric/string UID types and omitted UID or UID `0` for auto-selection, with exactly one nonzero, non-wildcard subscriber. The SDK sends numeric UIDs as decimal strings, such as `"1002"`, which keeps them numeric. A non-numeric UID switches the session to string user accounts.

## Source contract and maintenance

The [OpenAPI handoff](../../openapi.yaml) and [JSON generation snapshot](../../src/v3/openapi.json) describe the same corrected contract, including cascaded pipelines and 24-hour idempotency. `python3 scripts/generate-v3-preview.py` regenerates wire types, resource methods, and mapping validators from that single JSON snapshot; run the repository formatter afterward. The handwritten session adapter preserves lifecycle normalization and survives regeneration. This remains a custom generator, not Fern; `.fernignore` protects the source and handoff.

See the [36-operation reference](../reference/v3.md). Tests are mocked and examples are compiled; no live endpoint verification is claimed.
