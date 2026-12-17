---
sidebar_position: 4
title: Vendor Reference
description: Constructor options for all LLM, TTS, STT, MLLM, and Avatar vendor classes.
---

# Vendor Reference

All vendor classes are imported from `agora-agents`.

## Vendor classes

Import any supported vendor class and pass it to `.withStt()`, `.withLlm()`, and `.withTts()`. `client.area` does not restrict explicit provider choice, and it also determines the default ASR vendor when `.withStt()` is omitted:

- `Area.CN` defaults to `FengmingSTT`
- all other areas default to `AresSTT`

| Global-oriented classes | CN-oriented classes |
|---|---|
| `DeepgramSTT`, `OpenAI`, `MiniMaxTTS`, `ElevenLabsTTS`, `GenericTTS`, `XAiSTT`, `XAiTTS`, … | `FengmingSTT`, `AliyunLLM`, `MiniMaxCNTTS`, `TencentTTS`, `GenericTTS`, `SensetimeAvatar`, `SpatiusAvatar`, … |

`GenericTTS` is shared by the Global and CN AgentKit surfaces and is included in both `GlobalTtsVendor` and `CNTtsVendor`.

Global example:

```typescript
import { AgoraClient, Area, DeepgramSTT, MiniMaxTTS, OpenAI } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: process.env.AGORA_APP_ID!,
  appCertificate: process.env.AGORA_APP_CERTIFICATE!,
});

const agent = new Agent({ client })
  .withStt(new DeepgramSTT({ model: 'nova-3', language: 'en-US' }))
  .withLlm(new OpenAI({ model: 'gpt-4o-mini' }))
  .withTts(new MiniMaxTTS({
    model: 'speech_2_6_turbo',
    voiceId: 'English_captivating_female1',
  }));

const session = agent.createSession({
  name: `conversation-${Date.now()}`,
  channel: `demo-channel-${Date.now()}`,
  agentUid: '1',
  remoteUids: ['100'],
});
```

CN example:

```typescript
import { AgoraClient, Area, AliyunLLM, FengmingSTT, MiniMaxCNTTS } from 'agora-agents';

const client = new AgoraClient({
  area: Area.CN,
  appId: process.env.AGORA_APP_ID!,
  appCertificate: process.env.AGORA_APP_CERTIFICATE!,
});

const agent = new Agent({ client })
  .withStt(new FengmingSTT())
  .withLlm(new AliyunLLM({
    url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    model: 'qwen-plus',
  }))
  .withTts(new MiniMaxCNTTS({
    key: process.env.MINIMAX_API_KEY!,
    model: 'speech-01-turbo',
    voiceSetting: { voice_id: 'female-shaonv' },
  }));

const session = agent.createSession({
  name: `conversation-${Date.now()}`,
  channel: `demo-channel-${Date.now()}`,
  agentUid: '1',
  remoteUids: ['100'],
});
```

## LLM vendors


### OpenAI

<!-- snippet: fragment -->
```typescript
new OpenAI(options: OpenAIOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | BYOK only | OpenAI API key. Optional for supported Agora-managed OpenAI models. |
| `model` | `string` | Yes | Model name (e.g., `'gpt-4o-mini'`, `'gpt-4'`) |
| `url` | `string` | BYOK only | API endpoint URL. Required when `apiKey` is set. |
| `maxHistory` | `number` | No | Max conversation history to cache |
| `systemMessages` | `Record<string, unknown>[]` | No | System messages for context |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message when LLM call fails |
| `inputModalities` | `string[]` | No | Input modalities (default: `["text"]`) |
| `outputModalities` | `string[]` | No | Output modalities |
| `params` | `Record<string, unknown>` | No | Additional LLM parameters (overrides `model` in params) |
| `headers` | `Record<string, string>` | No | Custom HTTP headers forwarded to the LLM provider |
| `greetingAudioUrl` | `string` | No | Publicly accessible greeting audio URL |
| `greetingConfigs` | `LlmGreetingConfigs` | No | Greeting playback configuration |
| `templateVariables` | `Record<string, string>` | No | Template variables for messages |
| `tools` | `LlmTool[]` | No | Inline synchronous REST function-calling tools; requires `agent.withTools(true)` |

For supported Agora-managed models, `apiKey` is optional:

- `gpt-4o-mini`
- `gpt-4.1-mini`
- `gpt-5-nano`
- `gpt-5-mini`

For those models, omit `apiKey` to use Agora-managed credentials. This option is only available with the default OpenAI endpoint and without a custom vendor hint. If `apiKey` is provided, AgentKit uses BYOK instead.

### AzureOpenAI

<!-- snippet: fragment -->
```typescript
new AzureOpenAI(options: AzureOpenAIOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Azure OpenAI API key |
| `model` | `string` | Yes | Model/deployment name |
| `resourceName` | `string` | Yes | Azure resource name |
| `deploymentName` | `string` | Yes | Deployment name in Azure |
| `apiVersion` | `string` | No | Azure API version (default: `'2024-08-01-preview'`) |
| `maxHistory` | `number` | No | Max conversation history to cache |
| `systemMessages` | `Record<string, unknown>[]` | No | System messages |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message when LLM call fails |
| `inputModalities` | `string[]` | No | Input modalities (default: `["text"]`) |
| `outputModalities` | `string[]` | No | Output modalities |
| `params` | `Record<string, unknown>` | No | Additional LLM parameters |
| `headers` | `Record<string, string>` | No | Custom HTTP headers forwarded to the LLM provider |
| `greetingAudioUrl` | `string` | No | Publicly accessible greeting audio URL |
| `greetingConfigs` | `LlmGreetingConfigs` | No | Greeting playback configuration |
| `templateVariables` | `Record<string, string>` | No | Template variables for messages |

### Anthropic

<!-- snippet: fragment -->
```typescript
new Anthropic(options: AnthropicOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Anthropic API key |
| `model` | `string` | Yes | Model name (e.g., `'claude-3-5-sonnet-20241022'`) |
| `url` | `string` | Yes | API endpoint URL (for example, `https://api.anthropic.com/v1/messages`) |
| `maxHistory` | `number` | No | Max conversation history to cache |
| `maxTokens` | `number` | Yes | Maximum tokens to generate |
| `headers` | `Record<string, string>` | Yes | Custom HTTP headers forwarded to the LLM provider, including Anthropic API version |
| `systemMessages` | `Record<string, unknown>[]` | No | System messages |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message when LLM call fails |
| `inputModalities` | `string[]` | No | Input modalities (default: `["text"]`) |
| `outputModalities` | `string[]` | No | Output modalities |
| `params` | `Record<string, unknown>` | No | Additional LLM parameters |
| `greetingAudioUrl` | `string` | No | Publicly accessible greeting audio URL |
| `greetingConfigs` | `LlmGreetingConfigs` | No | Greeting playback configuration |
| `templateVariables` | `Record<string, string>` | No | Template variables for messages |

### Gemini

<!-- snippet: fragment -->
```typescript
new Gemini(options: GeminiOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Google API key |
| `model` | `string` | Yes | Model name (e.g., `'gemini-pro'`) |
| `url` | `string` | No | Optional full Gemini stream endpoint URL override. By default, AgentKit builds the official Gemini URL from `model` and `apiKey` |
| `maxHistory` | `number` | No | Max conversation history to cache |
| `systemMessages` | `Record<string, unknown>[]` | No | System messages |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message when LLM call fails |
| `inputModalities` | `string[]` | No | Input modalities (default: `["text"]`) |
| `outputModalities` | `string[]` | No | Output modalities |
| `params` | `Record<string, unknown>` | No | Additional LLM parameters |
| `headers` | `Record<string, string>` | No | Custom HTTP headers forwarded to the LLM provider |
| `greetingAudioUrl` | `string` | No | Publicly accessible greeting audio URL |
| `greetingConfigs` | `LlmGreetingConfigs` | No | Greeting playback configuration |
| `templateVariables` | `Record<string, string>` | No | Template variables for messages |

### Other LLM vendors

The SDK also includes named helpers for the remaining Agora-supported LLM providers. These helpers choose the correct request format internally.

| Class | Provider | Key options |
|---|---|---|
| `Groq` | Groq | `apiKey`, `model`, `url` |
| `SpekoLLM` | Speko (global) | `apiKey`, `model?`, `url?`, `reasoningEffort?`, `params?` |
| `VertexAILLM` | Google Vertex AI | `apiKey`, `model`, `projectId`, `location`, `url?` |
| `AmazonBedrock` | Amazon Bedrock | `accessKey`, `secretKey`, `region`, `model` |
| `Dify` | Dify | `apiKey`, `url`, `model`, `user?`, `conversationId?` |
| `CustomLLM` | OpenAI-compatible LLM | `apiKey`, `model`, `url` |

`SpekoLLM` sends `llm.vendor: "custom"` and `llm.style: "openai"`. It defaults to `https://router.speko.dev/v1/chat/completions`, model `"auto"`, and reasoning effort `"none"`. Pass `reasoningEffort` or `params.reasoning_effort` to override the reasoning default. The named `reasoningEffort` takes precedence. As with `CustomLLM`, `params.model` takes precedence over `model`.

---

## TTS vendors

### ElevenLabsTTS

<!-- snippet: fragment -->
```typescript
new ElevenLabsTTS<SR extends ElevenLabsSampleRate>(options: ElevenLabsTTSOptions<SR>)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `key` | `string` | Yes | ElevenLabs API key |
| `modelId` | `string` | Yes | Model ID (e.g., `'eleven_flash_v2_5'`) |
| `voiceId` | `string` | Yes | Voice ID |
| `baseUrl` | `string` | Yes | WebSocket base URL |
| `sampleRate` | `16000 \| 22050 \| 24000 \| 44100` | No | Audio sample rate in Hz |
| `optimizeStreamingLatency` | `number` | No | Latency optimization level, 0-4 |
| `stability` | `number` | No | Voice stability, 0.0-1.0 |
| `similarityBoost` | `number` | No | Voice similarity boost, 0.0-1.0 |
| `style` | `number` | No | Voice style exaggeration, 0.0-1.0 |
| `useSpeakerBoost` | `boolean` | No | Enable speaker boost |
| `skipPatterns` | `number[]` | No | Skip patterns for bracketed content |

### MicrosoftTTS

<!-- snippet: fragment -->
```typescript
new MicrosoftTTS<SR extends MicrosoftSampleRate>(options: MicrosoftTTSOptions<SR>)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `key` | `string` | Yes | Azure Speech API key |
| `region` | `string` | Yes | Azure region (e.g., `'eastus'`) |
| `voiceName` | `string` | Yes | Voice name (e.g., `'en-US-JennyNeural'`) |
| `sampleRate` | `16000 \| 24000 \| 48000` | No | Audio sample rate in Hz |
| `speed` | `number` | No | Speaking rate multiplier |
| `volume` | `number` | No | Audio volume |
| `skipPatterns` | `number[]` | No | Skip patterns for bracketed content |

### OpenAITTS

<!-- snippet: fragment -->
```typescript
new OpenAITTS(options: OpenAITTSOptions)
```

Fixed at 24kHz — no configurable sample rate.

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | BYOK only | OpenAI API key |
| `voice` | `string` | Yes | Voice name (`'alloy'`, `'echo'`, `'fable'`, `'onyx'`, `'nova'`, `'shimmer'`) |
| `model` | `string` | BYOK only | Model name (e.g., `'tts-1'`, `'tts-1-hd'`) |
| `baseUrl` | `string` | BYOK only | OpenAI TTS endpoint URL |
| `instructions` | `string` | No | Custom instructions for voice style, accent, pace, and tone |
| `speed` | `number` | No | Speech speed multiplier |
| `skipPatterns` | `number[]` | No | Skip patterns for bracketed content |

`apiKey`, `model`, and `baseUrl` are required together for BYOK. `apiKey` is optional only for the Agora-managed `tts-1` path. If omitted with `model: 'tts-1'` or no explicit model, AgentKit sends the matching Agora-managed configuration.

### CartesiaTTS

<!-- snippet: fragment -->
```typescript
new CartesiaTTS<SR extends CartesiaSampleRate>(options: CartesiaTTSOptions<SR>)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `credentialMode` | `CredentialMode` | No | `Managed` or `Byok`; defaults to BYOK when omitted |
| `apiKey` | `string` | BYOK only | Cartesia API key; optional in managed mode |
| `voiceId` | `string` | Yes | Voice ID (serialized as `{"mode": "id", "id": "..."}`) |
| `modelId` | `string` | Yes | Model ID |
| `baseUrl` | `string` | No | WebSocket URL for the Cartesia streaming API |
| `language` | `string` | No | Target language for speech synthesis |
| `sampleRate` | `8000 \| 16000 \| 22050 \| 24000 \| 44100 \| 48000` | No | Audio sample rate in Hz |
| `skipPatterns` | `number[]` | No | Skip patterns for bracketed content |

Set `credentialMode: CredentialMode.Managed` to use Agora-managed Cartesia credentials without an API key.
Omitting the mode retains BYOK behavior. An explicit mode is serialized as top-level `tts.credential_mode`; an empty or omitted API key is excluded from `tts.params`.

### RimeTTS

<!-- snippet: fragment -->
```typescript
new RimeTTS(options: RimeTTSOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `credentialMode` | `CredentialMode` | No | Credential mode. Defaults to BYOK when omitted. |
| `key` | `string` | BYOK | Rime API key; optional in managed mode |
| `speaker` | `string` | BYOK | Rime speaker ID; optional in managed mode |
| `modelId` | `string` | Yes | Rime model ID |
| `baseUrl` | `string` | Managed | WebSocket URL for the Rime streaming API; optional in BYOK mode |
| `skipPatterns` | `number[]` | No | Skip patterns for bracketed content |

Use Agora-managed credentials by setting `credentialMode: CredentialMode.Managed` and providing `baseUrl` and `modelId`:

```typescript
import { CredentialMode, RimeTTS } from 'agora-agents';

const tts = new RimeTTS({
  credentialMode: CredentialMode.Managed,
  baseUrl: 'wss://users.rime.ai/ws',
  modelId: 'mist',
});
```

For BYOK, omit `credentialMode` or set it to `CredentialMode.Byok`, and provide `key`, `speaker`, and `modelId`.

### SmallestAITTS

`SmallestAITTS` is a global TTS vendor and emits `tts.vendor = 'smallestai'`.

<!-- snippet: fragment -->
```typescript
new SmallestAITTS(options: SmallestAITTSOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Smallest AI API key |
| `url` | `string` | No | Smallest AI streaming TTS HTTP endpoint |
| `model` | `string` | No | TTS model name |
| `voiceId` | `string` | No | Voice identifier |
| `sampleRate` | `number` | No | Output audio sample rate in Hz |
| `speed` | `number` | No | Speech rate multiplier |
| `language` | `string` | No | Speech synthesis language |
| `numberPronunciationLanguage` | `string` | No | Language used to pronounce numbers |
| `mathNotation` | `boolean` | No | Verbalize mathematical notation |
| `pronunciationDicts` | `string[]` | No | Pronunciation dictionaries |
| `sessionId` | `string` | No | Client-provided session identifier |
| `requestId` | `string` | No | Client-provided request identifier |
| `additionalParams` | `Partial<SmallestAiTtsParams>` | No | Additional provider parameters; explicit options take precedence |
| `skipPatterns` | `number[]` | No | Skip patterns for bracketed content |

### GeminiTTS

`GeminiTTS` uses the configured regional production endpoint with `tts.vendor = "gemini"`.
Package-root and historical preview imports alias the production TTS implementation.

| Option | Type | Required | Default | Description |
|---|---|---|---|---|
| `apiKey` | `string` | Yes | — | Google Gemini API key |
| `model` | `GeminiTTSModel` | No | `GeminiTTSModels.Flash38` | Model identifier, sent verbatim |
| `voice` | `string` | No | `Puck` | Voice name |
| `style` | `string` | No | omitted | Natural-language speaking instruction |
| `additionalParams` | `Record<string, unknown>` | No | omitted | Provider-specific parameters merged into `tts.params`; named options take precedence |
| `skipPatterns` | `number[]` | No | omitted | Patterns to skip in TTS output |

Options serialize inside `tts.params`, including `api_key`. Blank credentials,
model, or voice are rejected. v2.11.0 calls and raw configs remain compatible;
no preview feature header is added and no sample rate option is exposed.

### Soniox TTS

`SonioxTTS` is a global streaming TTS helper. Only `apiKey` is required. Optional fields are `baseUrl`, `model`, `language`, `voice`, `sampleRate`, `speed` (0.7–1.3), `reduceSilence`, `returnTimestamps`, `clientReferenceId`, `dump`, `skipPatterns`, and `additionalParams`. Omitted values remain with the provider's defaults. Named options take precedence over `additionalParams`.

<!-- snippet: executable -->
```typescript
import { SonioxTTS } from 'agora-agents';

const tts = new SonioxTTS({ apiKey: 'your-soniox-key' });
```

### SpekoTTS

The global Speko TTS provider sends `tts.vendor: "speko"`.

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Speko API key |
| `sampleRate` | `number` | Yes | Positive output sample rate in Hz. Use `24000` for 24 kHz output. |
| `skipPatterns` | `number[]` | No | Bracketed content patterns to skip |
| `additionalParams` | `Record<string, unknown>` | No | Provider parameters merged into `tts.params`. Explicit credentials and sample rate take precedence. |

<!-- snippet: executable -->
```typescript
import { SpekoTTS } from 'agora-agents';

const tts = new SpekoTTS({ apiKey: 'your-speko-key', sampleRate: 24000 });
```

### Other TTS vendors

The following vendors share a similar pattern. See `src/agentkit/vendors/tts.ts` for the full constructor options:

| Class | Key params |
|---|---|
| `GoogleTTS` | `key`, `voiceName`, `languageCode?`, `sampleRate?` |
| `AmazonTTS` | `accessKey`, `secretKey`, `region`, `voiceId`, `engine` |
| `DeepgramTTS` | `apiKey`, `model`, `baseUrl?`, `sampleRate?`, `additionalParams?` |
| `GradiumTTS` | `apiKey`, `url?`, `modelName?`, `voiceId?`, `speakers?: GradiumSpeaker[]`, `sampleRate?`, `additionalParams?` |
| `MistralTTS` | `apiKey`, `model?`, `voice?`, `additionalParams?` |
| `TypecastTTS` | `apiKey`, `voiceId`, `model`, `additionalParams?`, `skipPatterns?` |
| `GenericTTS` | `url`, `headers?`, `apiKey?`, `model?`, `voice?`, `speed?`, `sampleRate?`, `responseFormat?`, `instruction?`, `additionalParams?`, `skipPatterns?` |
| `FishAudioTTS` | `referenceId`, `backend`, `credentialMode?`; `key` required unless `credentialMode: CredentialMode.Managed` |
| `MiniMaxTTS` | `key?`, `groupId?`, `model`, `voiceId?`, `url?` |
| `MurfTTS` | `key`, `voiceId?`, `baseUrl?`, `locale?`, `rate?`, `pitch?`, `model?`, `sampleRate?` |
| `SarvamTTS` | `key`, `speaker`, `targetLanguageCode: SarvamTTSLanguage`, `pitch?`, `pace?`, `loudness?`, `speechSampleRate?`, `enablePreprocessing?`, `model?`, `additionalParams?` |
| `XAiTTS` | `apiKey`, `language`, `voiceId?`, `sampleRate?`, `additionalParams?` |

`FishAudioTTS` supports `credentialMode: CredentialMode.Managed` without a key and `CredentialMode.Byok` with a key. Omitting the mode retains BYOK behavior. An explicit mode is serialized as top-level `tts.credential_mode`; an empty or omitted API key is excluded from `tts.params`. `referenceId` and `backend` remain required in both modes.

`GradiumTTS` speaks with two voices when you pass `speakers`, a list of `GradiumSpeaker` (`{ name: string; voiceId: string }`), sent in order as `tts.params.speakers` (`[{ name, voice_id }]`). The LLM writes the speaker name in braces before each speaker's words, such as `{Harper} Hi! {Nolan} Hello.`; a tag sets the voice until the next tag, and each reply starts with the first speaker. Speakers must be non-empty, with non-blank names and voice IDs; names must be unique (case-sensitive) and must not contain `{` or `}`. Combining `voiceId` with `speakers` throws. Sessions with speakers route to the preview endpoint; single-voice Gradium stays on production. See [Preview endpoint](../guides/preview-endpoint.md#gradium-two-voice-tts) for a full example.

<!-- snippet: fragment -->
```typescript
const tts = new GradiumTTS({
    apiKey: process.env.GRADIUM_API_KEY!,
    speakers: [
        { name: "Harper", voiceId: "<harper-voice-id>" },
        { name: "Nolan", voiceId: "<nolan-voice-id>" },
    ],
});
// LLM system prompt: "Write {Harper} or {Nolan} before each speaker's words."
```

`SarvamTTS.additionalParams` is flattened into `tts.params`; it is not sent as a nested `additional_params` field. Explicit Sarvam options override conflicting keys from `additionalParams`.

Use `SarvamTTSLanguage` for discoverable target-language values, for example `SarvamTTSLanguage.EnIn`. Equivalent string literals such as `"en-IN"` remain accepted.

`GenericTTS` is the public AgentKit wrapper for generic TTS integrations. It currently accepts only absolute HTTP(S) URLs and serializes them with the wire vendor `generic_http`. WebSocket URLs are rejected until the generated API exposes a corresponding WebSocket TTS vendor; AgentKit can then route the same public wrapper by URL protocol.

For `MiniMaxTTS`, `key` is optional only for Agora-managed models:

- `speech-2.6-turbo`
- `speech-2.8-turbo`

For those models, omit `key` to use Agora-managed credentials. In that configuration, `groupId`, `voiceId`, and `url` are optional overrides rather than required fields. If `key` is provided, AgentKit uses BYOK.

---

## STT vendors

### ElevenLabsSTT

Global ElevenLabs ASR provider (`asr.vendor: "elevenlabs"`). The explicit key takes precedence over `additionalParams.api_key`. REST `asr.language` comes from the agent's `turnDetection.language` (default `en-US`).

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Non-empty ElevenLabs ASR API key |
| `additionalParams` | `Record<string, unknown>` | No | Additional provider parameters |

<!-- snippet: executable -->
```typescript
import { ElevenLabsSTT } from 'agora-agents';

const stt = new ElevenLabsSTT({ apiKey: 'your-elevenlabs-key' });
```

### FishAudioSTT

Global Fish Audio ASR provider (`asr.vendor: "fishaudio"`). The explicit key takes precedence over `additionalParams.api_key`. REST `asr.language` comes from the agent's `turnDetection.language` (default `en-US`).

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Non-empty Fish Audio ASR API key |
| `additionalParams` | `Record<string, unknown>` | No | Additional provider parameters |

<!-- snippet: executable -->
```typescript
import { FishAudioSTT } from 'agora-agents';

const stt = new FishAudioSTT({ apiKey: 'your-fishaudio-key' });
```

### SpekoSTT

The global Speko ASR provider sends `asr.vendor: "speko"`. The explicit `apiKey` takes precedence over `additionalParams.api_key`. REST `asr.language` follows the agent's `turnDetection.language` and defaults to `en-US`.

<!-- snippet: executable -->
```typescript
import { AgoraClient, Agent, Area, SpekoLLM, SpekoSTT, SpekoTTS } from 'agora-agents';

const apiKey = 'your-speko-key';
const client = new AgoraClient({
  area: Area.US,
  appId: 'your-agora-app-id',
  appCertificate: 'your-agora-app-certificate',
});
const agent = new Agent({ client })
  .withStt(new SpekoSTT({ apiKey }))
  .withLlm(new SpekoLLM({ apiKey }))
  .withTts(new SpekoTTS({ apiKey, sampleRate: 24000 }));
```

### DeepgramSTT

<!-- snippet: fragment -->
```typescript
new DeepgramSTT(options: DeepgramSTTOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | No | Deepgram API key. Optional only for `nova-2` and `nova-3` Agora-managed usage. |
| `model` | `string` | No | Model (e.g., `'nova-2'`, `'enhanced'`) |
| `language` | `string` | No | Language code (e.g., `'en-US'`) |
| `keyterm` | `string` | No | Boost specialized terms and brands; serialized as `asr.params.keyterm` |
| `smartFormat` | `boolean` | No | Enable smart formatting |
| `punctuation` | `boolean` | No | Enable punctuation |
| `additionalParams` | `Record<string, unknown>` | No | Additional vendor params |

For `nova-2` and `nova-3`, omit `apiKey` to use Agora-managed credentials. For all other Deepgram models, AgentKit requires `apiKey`.

### Other STT vendors

Use `turnDetection.language` for Agora interaction language; it defaults to `en-US`. Provider-specific language values stay under `asr.params` and may use a different format. AgentKit populates REST `asr.language` from `turnDetection.language`.

When `.withStt()` is omitted, AgentKit now selects the wire ASR vendor from `client.area`: `fengming` for `Area.CN`, otherwise `ares`.

| Class | Key params |
|---|---|
| `SpeechmaticsSTT` | `key`, `language`, `uri?`; deprecated `apiKey?` alias |
| `MicrosoftSTT` | `key`, `region`, `language` |
| `OpenAISTT` | `apiKey`, `model?`, `language?`, `prompt?`, `inputAudioTranscription?` |
| `GoogleSTT` | `projectId`, `location`, `adcCredentialsString`, `language`, `model?` |
| `AmazonSTT` | `accessKey`, `secretKey`, `region`, `language` |
| `AssemblyAISTT` | `apiKey`, `language`, `ws_url?` |
| `AresSTT` | `keywords?`, `additionalParams?` |
| `SarvamSTT` | `apiKey`, `language` |
| `RTZRSTT` | `clientId`, `clientSecret`, `apiBase?`, `modelName?`, `language?`, `sampleRate?`, filtering and punctuation options |
| `XAiSTT` | `apiKey`, `language?`, `baseUrl?`, `sampleRate?`, `additionalParams?` |
| `GeminiSTT` | `apiKey`; optional `model`, `language`, `languageHints`, deprecated `languageCodes`, `customVocabulary`, `sampleRate`, `wordTimestamp`, `additionalParams` |

For both `AresSTT` and `FengmingSTT`, `keywords` is serialized at the ASR top level as `asr.keywords`. Extra vendor fields supplied through `additionalParams` remain supported and are serialized under `asr.params`.

`GeminiSTT.model` defaults to `gemini-3.5-transcribe-live`, and `sampleRate` defaults to `16000`. `languageHints` serializes as `params.language_hints`; deprecated `languageCodes` is used only when `languageHints` is unset. Omitted arrays are not sent, while explicitly empty arrays are preserved. `customVocabulary` cannot be combined with `wordTimestamp: true`.

Set `model` to `gemini-transcribe-live-1` or `gemini-transcribe-1` to route the session automatically through the preview endpoint with `agora-feature: gemini`. The SDK uses the configured regional production endpoint for other Gemini ASR model IDs. [Gemini ASR preview models](../guides/preview-endpoint.md#gemini-asr-preview-models)

`SpeechmaticsSTT` always serializes its credential as `asr.params.key`. The deprecated `apiKey` option remains accepted for backward compatibility and is normalized to `key`; when both are provided, `key` takes precedence. `DeepgramSTT` keeps the public `apiKey` option and serializes it as the generated `asr.params.api_key` field.

### SmallestAISTT

`SmallestAISTT` is a global STT vendor and emits `asr.vendor = 'smallestai'`. Its provider language stays under `asr.params.language`; AgentKit continues to source the top-level interaction language from `turnDetection.language`.

<!-- snippet: fragment -->
```typescript
new SmallestAISTT(options: SmallestAISTTOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Smallest AI API key |
| `language` | `string` | No | Provider speech-recognition language |
| `url` | `string` | No | Smallest AI streaming STT WebSocket endpoint |
| `sampleRate` | `number` | No | Input audio sample rate in Hz |
| `encoding` | `string` | No | Input audio encoding |
| `wordTimestamps` | `boolean` | No | Include word-level timestamps |
| `sentenceTimestamps` | `boolean` | No | Include sentence-level timestamps |
| `diarize` | `boolean` | No | Enable speaker diarization |
| `vadEvents` | `boolean` | No | Return voice activity events |
| `endpointing` | `boolean` | No | Enable endpoint detection |
| `eouTimeoutMs` | `number` | No | End-of-utterance timeout in milliseconds |
| `format` | `boolean` | No | Format the transcript |
| `finalizeOnWords` | `boolean` | No | Finalize results based on recognized words |
| `maxWords` | `string` | No | Maximum words per result |
| `punctuate` | `boolean` | No | Add punctuation |
| `capitalize` | `boolean` | No | Capitalize transcript text |
| `itnNormalize` | `boolean` | No | Enable inverse text normalization |
| `fullTranscript` | `boolean` | No | Return the full transcript |
| `keywords` | `string` | No | Comma-separated `keyword:weight` boosts |
| `redactPii` | `boolean` | No | Redact personally identifiable information |
| `redactPci` | `boolean` | No | Redact payment-card information |
| `additionalParams` | `Partial<SmallestAiAsrParams>` | No | Additional provider parameters; explicit options take precedence |

AgentKit exposes the switches as booleans even though the generated REST schema currently models their wire values as strings. `toConfig()` converts `true` and `false` to `"true"` and `"false"`. Other generated parameter types are preserved; `eouTimeoutMs` is numeric because the latest API schema defines it as a number.

---

## MLLM vendors

All global and CN MLLM helpers share these tool options. This includes `OpenAIRealtime`, `FishAudioRealtime`, `SonioxOmnio`, `RimePrism`, `AzureOpenAIRealtime`, `GeminiLive`, `VertexAI`, `XaiGrok`, `OpenAIGPTLive`, and CN `QwenOmni`.

| Option | Type | Required | Description |
|---|---|---|---|
| `tools` | `LlmTool[]` | No | Inline synchronous REST tools emitted as top-level `mllm.tools` |
| `mcpServers` | `McpServer[]` | No | MCP servers emitted as top-level `mllm.mcp_servers`; omitted transport defaults to `streamable_http` |

Call `agent.withTools()` when either option is configured. `tools` and `mcpServers` are not placed inside the provider-specific `params` object.

### OpenAIRealtime

<!-- snippet: fragment -->
```typescript
new OpenAIRealtime(options: OpenAIRealtimeOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | OpenAI API key |
| `model` | `string` | No | Model name (e.g., `'gpt-4o-realtime-preview'`) |
| `url` | `string` | No | WebSocket URL (defaults to `wss://api.openai.com/v1/realtime` when omitted or empty) |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message played when the model call fails |
| `inputModalities` | `string[]` | No | Input modalities (e.g., `['audio']`) |
| `outputModalities` | `string[]` | No | Output modalities (e.g., `['text', 'audio']`) |
| `messages` | `Record<string, unknown>[]` | No | Conversation messages for short-term memory |
| `params` | `Record<string, unknown>` | No | Additional MLLM parameters |
| `turnDetection` | `MllmTurnDetectionConfig` | No | MLLM turn detection configuration; overrides top-level `turn_detection` |

### FishAudioRealtime

Fish Realtime-1 Mini (preview) speaks the OpenAI Realtime protocol. `FishAudioRealtime` delegates to `OpenAIRealtime`, so `toConfig()` returns `mllm.vendor: "openai"` and the same body as `OpenAIRealtime` with the Fish URL and model. See [Preview endpoint](../guides/preview-endpoint.md#fish-audio-realtime-1-mini) for routing.

<!-- snippet: fragment -->
```typescript
new FishAudioRealtime(options: FishAudioRealtimeOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Fish Audio API key |
| `voice` | `string` | Yes | Fish voice ID |
| `model` | `string` | No | Defaults to `realtime-1-mini` (`FishAudioRealtimeModels.Mini`) |
| `url` | `string` | No | Defaults to `wss://api.fish.audio/v1/realtime` (`FISH_AUDIO_REALTIME_URL`) |
| `instructions` | `string` | No | System instructions |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message played when the model call fails |
| `inputModalities` / `outputModalities` | `string[]` | No | Input and output modalities |
| `messages` | `Record<string, unknown>[]` | No | Conversation messages for short-term memory |
| `params` | `Record<string, unknown>` | No | Additional MLLM parameters |
| `turnDetection` | `MllmTurnDetectionConfig` | No | MLLM turn detection configuration |
| `tools` / `mcpServers` | | No | Shared MLLM tool options |

Caller transcripts are on by default. Fish transcribes with its own model, and caller transcripts arrive once per completed turn. Missing or empty `apiKey` or `voice` throws.

### GeminiLiveDuplex

Gemini Live Duplex 1 preview full-duplex voice model (Gemini Interactions API). `toConfig()` returns `mllm.vendor: "gemini_duplex"`. Sessions route to the preview endpoint with `agora-feature: gemini`. `GeminiLive` rejects `models/gemini-live-duplex-1`. Limits: English (en-US) only, server VAD only, no conversation history or text input, prebuilt voices only. See [Gemini Live Duplex](../guides/preview-endpoint.md#gemini-live-duplex).

<!-- snippet: fragment -->
```typescript
new GeminiLiveDuplex(options: GeminiLiveDuplexOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Google API key (`mllm.api_key`) |
| `model` | `string` | No | `params.model`. Defaults to `models/gemini-live-duplex-1` (`GeminiLiveDuplexModels.LiveDuplex1`) |
| `url` | `string` | No | Defaults to `wss://generativelanguage.googleapis.com/v1beta/interactions/live` (`GEMINI_LIVE_DUPLEX_URL`); always sent |
| `voice` | `string` | No | Prebuilt voice (`params.voice`) |
| `language` | `string` | No | `params.language`; en-US only |
| `instructions` | `string` | No | `params.instructions` |
| `thinkingLevel` | `string` | No | `low`, `medium`, or `high` (`params.thinking_level`); omitted when unset |
| `googleSearch` | `boolean` | No | `params.google_search`; omitted when unset |
| `greetingMessage` | `string` | No | `mllm.greeting_message` |
| `failureMessage` | `string` | No | `mllm.failure_message` |
| `additionalParams` | `Record<string, unknown>` | No | Extra `mllm.params`; typed options win |
| `turnDetection` | `MllmTurnDetectionConfig` | No | Only `server_vad` is accepted; `mllm.turn_detection` is always `{ mode: "server_vad" }` |

### SonioxOmnio

Soniox Omnio is a speech-to-speech model. `toConfig()` returns `mllm.vendor: "soniox"`. Soniox Omnio is served through Agora's preview endpoint: sessions route there with `agora-feature: avatar-actions`. See [Preview endpoint](../guides/preview-endpoint.md#soniox-omnio) for routing and the request body.

<!-- snippet: fragment -->
```typescript
new SonioxOmnio(options: SonioxOmnioOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Soniox API key (`mllm.api_key`) |
| `voice` | `string` | No | Output voice (`params.voice`). Defaults to `Emma` when omitted, empty, or whitespace-only |
| `model` | `SonioxOmnioModel` | No | `params.model`. Defaults to `omnio-v1` (`SonioxOmnioModels.V1`) when omitted, empty, or whitespace-only |
| `url` | `string` | No | Defaults to `wss://interactions-rt.soniox.com/v1/interactions-websocket` (`SONIOX_OMNIO_URL`) when omitted, empty, or whitespace-only; always sent |
| `instructions` | `string` | No | Optional system prompt, sent as the first `mllm.messages` entry with role `system` |
| `messages` | `Record<string, unknown>[]` | No | Conversation messages, sent after `instructions` |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message played when the model call fails |
| `singleLanguage` | `boolean` | No | Keep the whole call in the initial language (`params.single_language`) |
| `initialLanguage` | `string` | No | Language code the call starts in, for example `en` (`params.initial_language`) |
| `languageHints` | `string[]` | No | Language codes the caller is likely to speak (`params.language_hints`) |
| `speed` | `number` | No | Speech speed from `0.7` to `1.3` (`params.speed`). Soniox rejects other values; the SDK does not check the range |
| `params` | `Record<string, unknown>` | No | Other Soniox Omnio session fields, sent in `mllm.params` unchanged; typed options win on conflict |
| `tools` / `mcpServers` | | No | Shared MLLM tool options |

Other Soniox Omnio session fields, for example `timezone`, `recognition_context`, `max_duration_ms`, and `voice_isolation_enabled`, can be set through `params`. Soniox ignores fields it doesn't recognise, so check the spelling against the [Soniox Omnio configuration reference](https://docs.soniox.com/omnio/configuration).

Omnio decides the end of each turn itself, so there is no `turnDetection` or `inputAudioTranscription` option, and `params.turn_detection` or `params.input_audio_transcription` throws. A missing, empty, or whitespace-only `apiKey` throws. An empty `messages` list with no `instructions` omits `mllm.messages`.

### RimePrism

Rime Prism is a speech-to-speech model. `toConfig()` returns `mllm.vendor: "rime"`. Rime Prism is served through Agora's preview endpoint: sessions route there with `agora-feature: avatar-actions`. See [Preview endpoint](../guides/preview-endpoint.md#rime-prism) for routing and the request body.

Prism waits for the caller to finish speaking. Backchannels such as "mm-hm" don't cut its reply; an interruption such as "wait, stop" does.

<!-- snippet: fragment -->
```typescript
new RimePrism(options: RimePrismOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Rime API key (`mllm.api_key`) |
| `url` | `string` | No | Defaults to `wss://prism.api.rime.ai/v1/realtime` (`RIME_PRISM_URL`) when omitted, empty, or whitespace-only; always sent |
| `voice` | `string` | No | Output voice (`params.voice`). Defaults to `aurora` when neither `voice` nor `params.voice` is set; always sent |
| `instructions` | `string` | No | Optional system prompt, sent as the first `mllm.messages` entry with role `system` |
| `messages` | `Record<string, unknown>[]` | No | Conversation messages, sent after `instructions` |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message played when the model call fails |
| `turnDetection` | `MllmTurnDetectionConfig` | No | `mllm.turn_detection`. Defaults to `{ mode: "server_vad" }`. `mllm_direct_audio` needs `server_vad` |
| `params` | `Record<string, unknown>` | No | Other Rime Prism session fields, merged into `mllm.params`; typed options win on conflict |
| `tools` / `mcpServers` | | No | Shared MLLM tool options |

A missing, empty, or whitespace-only `apiKey` throws. An empty `messages` list with no `instructions` omits `mllm.messages`.

To send caller audio straight to Prism, set the session parameter `mllm_direct_audio`. This cuts the time from end of speech to first audio to about 0.35 to 0.5 seconds, against 0.75 to 1.4 seconds without it. It only applies with `turn_detection.mode` set to `server_vad`, mono audio, SAL off, and no SIP. It is fixed when the agent joins; an update cannot change it. The SDK never sets it for you.

<!-- snippet: fragment -->
```typescript
const agent = new Agent({ client })
    .withMllm(
        new RimePrism({
            apiKey: process.env.RIME_API_KEY!,
            instructions: "You are a friendly voice assistant.",
            greetingMessage: "Hi, I'm Emma. How can I help?",
        }),
    )
    .withParameters({ mllm_direct_audio: true });
```

### OpenAIGPTLive

GPT Live v3 uses `mllm.vendor: "openai_gpt_live"`, model `gpt-live-1`, and `wss://api.openai.com/v1/live/sessions`. Sessions use the configured regional production endpoint. Existing preview-era integrations are migrated automatically without constructor or request-body changes.

The SDK omits `params.alpha_selector` by default. Set `alphaSelector` only when a future preview contract requires an `OpenAI-Alpha` selector. Other tuning defaults remain owned by the provider. Explicit options override entries in `params`. Zero and false values are preserved.

| Option | Type | Wire parameter / behavior |
|---|---|---|
| `apiKey` | string, required | `mllm.api_key` |
| `url` | string | `mllm.url`; overrides base/path. Only the legacy `/v1/live` route on OpenAI's host is rewritten to `/v1/live/sessions`. Custom endpoints are preserved. |
| `model` | `string` | `params.model`. Defaults to gpt-live-1. |
| `voice` | `string` | `params.voice`. Output voice; provider default marin. Custom voice objects require PR #1522; use params after rollout. |
| `prompt` | `string` | `params.prompt`. Session instructions. |
| `baseUrl` | `string` | `params.base_url`. Host when url is omitted; default wss://api.openai.com. |
| `path` | `string` | `params.path`. WebSocket path; default /v1/live/sessions. |
| `alphaSelector` | `string` | Optional `params.alpha_selector` for preview contracts; omitted by default. |
| `headers` | `string` | `params.headers`. Extra provider request headers as a JSON string; protocol headers win. |
| `outputIdleEndMs` | `number` | `params.output_idle_end_ms`. Assistant silence boundary in ms; provider default 600. Zero disables inference. |
| `inputIdleEndMs` | `number` | `params.input_idle_end_ms`. Caller silence boundary in ms; provider default 1500. |
| `outputSilencePeak` | `number` | `params.output_silence_peak`. Speech amplitude threshold on the 16-bit scale; provider default 50. |
| `outputSampleRate` | `number` | `params.output_sample_rate`. Graph PCM sample rate; provider default 24000. |
| `outputBufferMs` | `number` | `params.output_buffer_ms`. Initial audio cushion; provider default 0. Negative disables pacing. |
| `inputBatchMs` | `number` | `params.input_batch_ms`. Mic append batching in ms. Join default 0; extension class default 100. |
| `toolEnabled` | `boolean` | `params.tool_enabled`. Advertise graph tools; provider default false. Does not control delegate built-ins. |
| `delegation` | `"client" \| "responses"` | `params.delegation`. Tool delegation mode; provider default responses. Fixed for the session. |
| `responsesModel` | `string` | `params.responses_model`. Tool delegate model; provider default gpt-5.6-sol. |
| `interruptOnUserTurn` | `boolean` | `params.interrupt_on_user_turn`. Interrupt playback on caller speech; provider default false. |
| `sessionParams` | `Record<string, unknown>` | `params.session_params`. Unmodelled v3 session fields. Cannot override model, delegation, audio, instructions or input. |
| `instructions` | string | Compatibility alias for `prompt`; explicit prompt wins. |
| `greeting` | string | `mllm.greeting_message`; v3 may reword this request. |
| `messages` | list | `mllm.messages`; prior conversation seeded by Agora. |
| `mcpServers` | list | `mllm.mcp_servers`; MCP servers exposed to GPT Live. Requires `Agent.withTools()`. |
| `tools` | `LlmTool[]` | `mllm.tools`; inline synchronous REST tools. Requires `Agent.withTools()`. |
| `failureMessage` | string | `mllm.failure_message` |
| `inputModalities / outputModalities` | string lists | Agora outer `mllm.input_modalities` / `mllm.output_modalities` |
| `params` | object | Additional snake_case provider parameters. |
| `turnDetection` | object | Unsupported in v3; ignored with a warning. |
| `inputAudioTranscription` | object | Legacy Realtime option; rejected for GPT Live v3. |

Backend PR #1522 is not assumed to be deployed, so custom voice objects, `responses_params`, and first-class `context_management` have no typed options. After rollout, opt in through raw `params`; before rollout, use `params.session_params.context_management` for context management. Leaving context management unset preserves the provider default.

For complete examples and main-body settings, see [GPT Live v3](../guides/openai-gpt-live-v3.md).

### AzureOpenAIRealtime

<!-- snippet: fragment -->
```typescript
new AzureOpenAIRealtime(options: AzureOpenAIRealtimeOptions)
```

Global Azure OpenAI Realtime wrapper. It emits `mllm.vendor = 'azure'`; `maxHistory` maps to the Azure-only top-level field `mllm.max_history`.

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Azure OpenAI API key |
| `url` | `string` | Yes | Azure OpenAI Realtime WebSocket URL |
| `model` | `string` | No | Model or deployment model identifier |
| `voice` | `string` | No | Voice identifier |
| `instructions` | `string` | No | System instructions |
| `maxHistory` | `number` | No | Number of cached conversation messages |
| `greetingMessage` | `string` | No | Agent greeting message |
| `outputModalities` | `string[]` | No | Output modalities |
| `messages` | `Record<string, unknown>[]` | No | Conversation messages |
| `params` | `AzureOpenAIRealtimeParams` | No | Azure parameters limited to `instructions`, `model`, and `voice` |
| `turnDetection` | `MllmTurnDetectionConfig` | Yes | MLLM turn detection configuration |

### GeminiLive

`GeminiLive` supports existing Gemini Live models and both public Gemini 3.8 voice models through the configured regional production endpoint. Existing preview-era imports continue to work without adding an `agora-feature` header.

The Gemini Live preview models (`gemini-4-live`, `gemini-4-live-translate`, `models/gemini-live-1`) are the exception: they route to the preview endpoint with `agora-feature: gemini`. See [Gemini Live preview models](../guides/preview-endpoint.md#gemini-live-preview-models).

<!-- snippet: fragment -->
```typescript
new GeminiLive(options: GeminiLiveOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Google API key |
| `model` | `string` | No | Model name; defaults to `models/gemini-3.8-live` |
| `thinkingLevel` | `string` | No | `low`, `medium`, or `high`; sent only for 3.8 Extended Thinking, `gemini-4-live` and `models/gemini-live-1` |
| `languageCodes` | `string[]` | No | 3.8 language codes in `mllm.params.language_codes` |
| `translateTo` | `string` | No | Target language code for `gemini-4-live-translate`; sent as `mllm.params.translate_to` |
| `echoTargetLanguage` | `boolean` | No | Sent as `mllm.params.echo_target_language` |
| `url` | `string` | No | Custom endpoint; 3.8 defaults to the Gemini Developer API host |
| `instructions` | `string` | No | System instructions for the model |
| `voice` | `string` | No | Voice name (e.g., `'Aoede'`, `'Charon'`) |
| `greetingMessage` | `string` | No | Agent greeting; sent as `mllm.greeting_message` |
| `failureMessage` | `string` | No | Message played when the model call fails |
| `inputModalities` | `string[]` | No | Input modalities |
| `outputModalities` | `string[]` | No | Output modalities |
| `messages` | `Record<string, unknown>[]` | No | Conversation messages |
| `additionalParams` | `Record<string, unknown>` | No | Additional parameters |
| `turnDetection` | `MllmTurnDetectionConfig` | No | MLLM turn detection configuration; overrides top-level `turn_detection` |

### VertexAI

<!-- snippet: fragment -->
```typescript
new VertexAI(options: VertexAIOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `model` | `string` | Yes | Model name (e.g., `'gemini-live-2.5-flash-preview-native-audio-09-2025'`) |
| `url` | `string` | No | WebSocket URL |
| `projectId` | `string` | Yes | Google Cloud project ID |
| `location` | `string` | Yes | Google Cloud location/region |
| `adcCredentialsString` | `string` | Yes | Application Default Credentials JSON string |
| `instructions` | `string` | No | System instructions for the model |
| `voice` | `string` | No | Voice name (e.g., `'Aoede'`, `'Charon'`) |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message played when the model call fails |
| `inputModalities` | `string[]` | No | Input modalities |
| `outputModalities` | `string[]` | No | Output modalities |
| `messages` | `Record<string, unknown>[]` | No | Conversation messages |
| `additionalParams` | `Record<string, unknown>` | No | Additional parameters |
| `turnDetection` | `MllmTurnDetectionConfig` | No | MLLM turn detection configuration; overrides top-level `turn_detection` |

### XaiGrok

<!-- snippet: fragment -->
```typescript
new XaiGrok(options: XaiGrokOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | xAI API key |
| `url` | `string` | No | WebSocket URL (defaults to xAI Realtime API) |
| `voice` | `string` | No | Voice identifier (for example, `'eve'`) |
| `language` | `string` | No | Language code |
| `sampleRate` | `number` | No | Audio sample rate in Hz |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message played when the model call fails |
| `inputModalities` | `string[]` | No | Input modalities |
| `outputModalities` | `string[]` | No | Output modalities |
| `messages` | `Record<string, unknown>[]` | No | Conversation messages |
| `params` | `Record<string, unknown>` | No | Additional xAI parameters |
| `turnDetection` | `MllmTurnDetectionConfig` | No | MLLM turn detection configuration; overrides top-level `turn_detection` |

### QwenOmni

<!-- snippet: fragment -->
```typescript
new QwenOmni(options: QwenOmniOptions)
```

Chinese mainland Alibaba Cloud Qwen Omni Realtime wrapper. It emits `mllm.vendor = 'qwen_omni'` and is assignable to `CNMllmVendor`, not `GlobalMllmVendor`.

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Alibaba Cloud DashScope API key |
| `model` | `string` | Yes | Qwen Omni model identifier |
| `url` | `string` | Yes | Qwen Omni Realtime WebSocket URL |
| `voice` | `string` | No | Voice identifier |
| `instructions` | `string` | No | System instructions |
| `greetingMessage` | `string` | No | Agent greeting message |
| `failureMessage` | `string` | No | Message played when the model call fails |
| `inputModalities` | `string[]` | No | Input modalities |
| `outputModalities` | `string[]` | No | Output modalities |
| `messages` | `Record<string, unknown>[]` | No | Conversation messages |
| `params` | `Record<string, unknown>` | No | Additional Qwen Omni parameters |
| `turnDetection` | `MllmTurnDetectionConfig` | No | MLLM turn detection configuration |

---

## Avatar vendors

AgentKit auto-fills `agora_token` only for vendors that publish a separate RTC video identity: `HeyGenAvatar`, `LiveAvatarAvatar`, `GenericAvatar`, `Tavus`, `Protoface`, `LemonSlice`, `SensetimeAvatar`, and `SpatiusAvatar`. When `agoraToken` is omitted on those vendors, AgentKit generates it at `session.start()` from the session App ID, channel, app certificate, and avatar `agoraUid`. Avatar tokens use the same ConvoAI token format as agent tokens, scoped to the avatar UID. Explicit `agoraToken` values are preserved. `AkoolAvatar` and `AnamAvatar` never receive an auto-generated token (the avatar provider handles publishing). Use `isAvatarTokenManaged(avatar)` to check whether a config is in the managed group.

### HeyGenAvatar

<!-- snippet: fragment -->
```typescript
new HeyGenAvatar(options: HeyGenAvatarOptions)
```

Deprecated. Use `LiveAvatarAvatar` for new integrations. Requires TTS at **24,000 Hz**. See [Avatar Integration](../guides/avatars.md).

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | HeyGen API key |
| `quality` | `"low" \| "medium" \| "high"` | Yes | Video quality (360p / 480p / 720p) |
| `agoraUid` | `string` | Yes | RTC UID for the avatar stream |
| `agoraToken` | `string` | No | Avatar token override |
| `avatarId` | `string` | No | HeyGen avatar ID |
| `disableIdleTimeout` | `boolean` | No | Disable idle timeout (default: false) |
| `activityIdleTimeout` | `number` | No | Idle timeout in seconds (default: 120) |
| `enable` | `boolean` | No | Enable/disable the avatar (default: true) |

### LiveAvatarAvatar

<!-- snippet: fragment -->
```typescript
new LiveAvatarAvatar(options: LiveAvatarAvatarOptions)
```

Requires TTS at **24,000 Hz**. See [Avatar Integration](../guides/avatars.md).

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | LiveAvatar API key |
| `quality` | `"low" \| "medium" \| "high"` | Yes | Video quality |
| `agoraUid` | `string` | Yes | RTC UID for the avatar stream |
| `agoraToken` | `string` | No | Avatar token override |
| `avatarId` | `string` | No | Avatar ID |
| `disableIdleTimeout` | `boolean` | No | Disable idle timeout |
| `activityIdleTimeout` | `number` | No | Idle timeout in seconds |
| `enable` | `boolean` | No | Enable/disable the avatar (default: true) |

### AkoolAvatar

<!-- snippet: fragment -->
```typescript
new AkoolAvatar(options: AkoolAvatarOptions)
```

Requires TTS at **16,000 Hz**. See [Avatar Integration](../guides/avatars.md).

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Akool API key |
| `avatarId` | `string` | No | Akool avatar ID |
| `enable` | `boolean` | No | Enable/disable the avatar (default: true) |

### AnamAvatar

<!-- snippet: fragment -->
```typescript
new AnamAvatar(options: AnamAvatarOptions)
```

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Anam API key |
| `avatarId` | `string` | No | Anam avatar ID |
| `avatarModel` | `string` | No | Anam model, such as `cara_mk4` for Cara 4 portrait mode |
| `videoWidth` | `number` | No | Output width in pixels; set together with `videoHeight` |
| `videoHeight` | `number` | No | Output height in pixels; set together with `videoWidth` |
| `enable` | `boolean` | No | Enable/disable the avatar (default: true) |

### SpatiusAvatar

<!-- snippet: fragment -->
```typescript
new SpatiusAvatar(options: SpatiusAvatarOptions)
```

`SpatiusAvatar` is a CN avatar helper. `agoraToken` is optional; when omitted, AgentKit generates it at `session.start()`.

| Option | Type | Required | Description |
|---|---|---|---|
| `spatiusApiKey` | `string` | Yes | Spatius API key |
| `spatiusAppId` | `string` | Yes | Spatius application ID |
| `spatiusAvatarId` | `string` | Yes | Spatius avatar ID |
| `agoraUid` | `string` | Yes | RTC UID for the avatar stream |
| `agoraToken` | `string` | No | Avatar token override |
| `region` | `string` | No | Spatius service region (for example, `cn-beijing`) |
| `sampleRate` | `16000 \| 24000` | No | Audio sample rate in Hz |
| `sessionExpireMinutes` | `number` | No | Spatius session validity duration in minutes |
| `enable` | `boolean` | No | Enable/disable the avatar (default: true) |

### GenericAvatar

<!-- snippet: fragment -->
```typescript
new GenericAvatar(options: GenericAvatarOptions)
```

Generic avatars can omit `agoraAppId`, `agoraChannel`, and `agoraToken`. AgentKit fills them from the session at `start()`.

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Custom avatar provider API key |
| `apiBaseUrl` | `string` | Yes | Avatar provider API base URL |
| `avatarId` | `string` | Yes | Avatar ID |
| `agoraUid` | `string` | Yes | RTC UID for the avatar stream |
| `agoraAppId` | `string` | No | Agora App ID override |
| `agoraChannel` | `string` | No | Agora channel override |
| `agoraToken` | `string` | No | Avatar token override |
| `enable` | `boolean` | No | Enable/disable the avatar (default: true) |

### Branded generic providers

These branded wrappers reuse `GenericAvatar`, serialize with `vendor: "generic"`, and share its session field and token auto-fill behavior. `apiKey` and `agoraUid` remain required. Tavus and Protoface also require `avatarId`. Explicit `apiBaseUrl` overrides remain supported; `GenericAvatar` itself still requires an endpoint.

| Provider | Default `apiBaseUrl` | Default `avatarId` |
|---|---|---|
| `Tavus` | `https://tavusapi.com/v2/conversations/agora` | Required |
| `Protoface` | `https://api.protoface.com/v1/agora` | Required |
| `LemonSlice` | `https://lemonslice.com/api/liveai/agora` | `lemonslice` |

LemonSlice recommends the fixed `avatarId: 'lemonslice'`; explicit overrides are retained for backwards compatibility. Its `LemonSliceOptions` accepts optional `agentId`, `agentImageUrl`, `agentImageBase64`, and `aspectRatio`. These serialize directly as `agent_id`, `agent_image_url`, `agent_image_base64`, and `aspect_ratio` inside `avatar.params`.

Supply exactly one nonempty string selector among `agentId`, `agentImageUrl`, and `agentImageBase64`, or their snake_case keys in `additionalParams`. Validation uses the final merged parameters; explicitly supplied typed fields override matching additional parameters. Empty, whitespace-only, and nonstring selectors are rejected, including malformed alternative selectors. Inputs are not mutated. `aspectRatio` (or `additionalParams.aspect_ratio`) accepts only `2x3`, `9x16`, or `1x1`. When unset it is omitted, allowing the provider default `2x3`.

## CN vendors

### CN LLM vendors

All CN LLM helpers share the OpenAI-compatible shape and require `url` + `model`:

| Class | Key options |
|---|---|
| `AliyunLLM` | `url`, `model`, `apiKey?`, `systemMessages?`, `greetingMessage?`, `failureMessage?`, `maxHistory?`, `params?`, `headers?`, `tools?`, `mcpServers?` |
| `BytedanceLLM` | `url`, `model`, `apiKey?`, `systemMessages?`, `greetingMessage?`, `failureMessage?`, `maxHistory?`, `params?`, `headers?` |
| `DeepSeekLLM` | `url`, `model`, `apiKey?`, `systemMessages?`, `greetingMessage?`, `failureMessage?`, `maxHistory?`, `params?`, `headers?` |
| `TencentLLM` | `url`, `model`, `apiKey?`, `systemMessages?`, `greetingMessage?`, `failureMessage?`, `maxHistory?`, `params?`, `headers?` |
| `CustomLLM` | `apiKey`, `model`, `url` |

`AliyunLLM` is the Alibaba Cloud helper for the cascading text LLM flow. It emits inline REST tools and MCP servers at top-level `llm.tools` and `llm.mcp_servers`, defaulting an omitted MCP transport to `streamable_http`. For realtime multimodal Alibaba Cloud sessions, use `QwenOmni`, which emits the same features at top-level `mllm.tools` and `mllm.mcp_servers`.

### CN TTS vendors

CN TTS helpers reuse shared vendor names where possible. `GenericTTS` is available in both CN and Global vendor types. `MiniMaxCNTTS` and `MicrosoftCNTTS` are the CN-specific classes; `MiniMaxTTS` and `MicrosoftTTS` remain the global helpers.

| Class | Key options |
|---|---|
| `MiniMaxCNTTS` | `key`, `model`, plus either `voiceSetting.voice_id` or non-empty `timberWeights`, with optional `audioSetting`, `pronunciationDict`, `languageBoost`, `skipPatterns` |
| `MiniMaxDuplexTTS` | `key`, `model`, `voiceSetting.voice_id`; optional `url`, `audioSetting`, `pronunciationDict`, `voiceModify`, `languageBoost`, `textNormalizationMode`, `subtitleEnable`, `subtitleType`, `continuousSound`, `sessionId`, `skipPatterns`, `additionalParams` |
| `TencentTTS` | `appId`, `secretId`, `secretKey`, `voiceType`; optional `volume`, `speed`, `emotionCategory`, `emotionIntensity`, `skipPatterns` |
| `BytedanceTTS` | `token`, `appId`, `cluster`, `voiceType`; optional `speedRatio`, `volumeRatio`, `pitchRatio`, `emotion`, `skipPatterns` |
| `MicrosoftCNTTS` | `key`, `region`, `voiceName`; optional `sampleRate`, `speed`, `volume`, `skipPatterns`, `additionalParams` |
| `CosyVoiceTTS` | `apiKey`, `model`, `sampleRate`, `voice`; optional `skipPatterns` |
| `BytedanceDuplexTTS` | `appId`, `token`, `speaker`; optional `skipPatterns` |
| `StepFunTTS` | `apiKey`, `model`, `voiceId`; optional `skipPatterns` |

`MiniMaxDuplexTTS` currently has only a CN variant (`vendor: "minimax_duplex"`). It requires BYOK credentials and does not infer a managed MiniMax preset. Its nested settings use the generated `MinimaxDuplexTtsParams` types; fractional voice multipliers and explicit `false` values are preserved.

<!-- snippet: executable -->
```typescript
import { MiniMaxDuplexTTS, StepFunSTT } from 'agora-agents';

const tts = new MiniMaxDuplexTTS({
  key: 'your-minimax-key',
  model: 'speech-2.8-turbo',
  voiceSetting: { voice_id: 'female-shaonv' },
  audioSetting: { sample_rate: 24000, format: 'pcm', channels: 1 },
});
const stt = new StepFunSTT({ apiKey: 'your-stepfun-key' });
```

### CN STT vendors

#### QwenSTT

Mainland China Qwen ASR provider (`asr.vendor: "qwen"`). The explicit key takes precedence over `additionalParams.api_key`. Set the agent's `turnDetection: { language: 'zh-CN' }` for Chinese recognition; AgentKit writes REST `asr.language` from it (default `en-US`).

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | Non-empty DashScope API key |
| `additionalParams` | `Record<string, unknown>` | No | Additional Qwen ASR parameters |

<!-- snippet: executable -->
```typescript
import { QwenSTT } from 'agora-agents';

const stt = new QwenSTT({ apiKey: 'your-dashscope-key' });
```

| Class | Key options |
|---|---|
| `FengmingSTT` | optional `keywords`, `additionalParams` |
| `StepFunSTT` | `apiKey`; optional `additionalParams`; emits `vendor: "stepfun"` |
| `TencentSTT` | `key`, `appId`, `secret`, `engineModelType`, `voiceId`; optional `language`, `additionalParams` |
| `MicrosoftCNSTT` | `key`, `region`, `language` |
| `XfyunSTT` | `apiKey`, `appId`, `apiSecret`, `language`; optional `additionalParams` |
| `XfyunBigModelSTT` | `apiKey`, `appId`, `apiSecret`, `languageName`, `language`; optional `additionalParams` |
| `XfyunDialectSTT` | `appId`, `accessKeyId`, `accessKeySecret`, `language`; optional `additionalParams` |

### CN Avatar vendors

| Class | Key options |
|---|---|
| `SensetimeAvatar` | `agoraUid`, `appId`, `appKey`; optional `sceneList`, `agoraToken`, `enable`, `additionalParams` |
| `SpatiusAvatar` | `spatiusApiKey`, `spatiusAppId`, `spatiusAvatarId`, `agoraUid`; optional `agoraToken`, `region`, `sampleRate`, `sessionExpireMinutes`, `enable`, `additionalParams` |
