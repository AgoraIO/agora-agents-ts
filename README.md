# Agora Conversational AI TypeScript SDK

[![fern shield](https://img.shields.io/badge/%F0%9F%8C%BF-Built%20with%20Fern-brightgreen)](https://buildwithfern.com?utm_source=github&utm_medium=github&utm_campaign=readme&utm_source=https%3A%2F%2Fgithub.com%2FAgoraIO%2Fagora-agents-ts)
[![npm shield](https://img.shields.io/npm/v/agora-agents)](https://www.npmjs.com/package/agora-agents)
[![ci](https://github.com/AgoraIO/agora-agents-ts/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/AgoraIO/agora-agents-ts/actions/workflows/ci.yml)
[![coverage](https://codecov.io/gh/AgoraIO/agora-agents-ts/branch/main/graph/badge.svg)](https://codecov.io/gh/AgoraIO/agora-agents-ts/branch/main)

The Agora Agents SDK for TypeScript lets you build real-time voice agents on Agora Conversational AI with a high-level `Agent` / `AgentSession` API and a generated REST client.

## Configure once, then run or save

`Agent` is the configuration builder. Choose `config.createSession(...).start()` for a running conversation, or `await config.save({name})` for a `SavedAgent`. Continue with the returned session or saved handle: `saved.update(revisedConfig)`, `assignNumber()`, `unassignNumber()`, `listNumbers()`, and `delete()`.

Use `client.secrets` and `secretRef()` for stored credentials, `withVariable()` for template/extraction definitions, and `client.numbers` to register numbers. Number listing scans project pages and filters assignments locally. `client.campaigns` provides typed campaign creation, reads, updates, pause/resume/cancel, and deletion.

Start with [Saving agents](docs/guides/saved-agents.md). `agent.createSession(...)` runs the configuration without saving it, and `saved.createSession(...)` runs a saved one. Both return the same session handle, with `start`, `stop`, `say`, `inject`, `interrupt`, `update`, `history` and `getInfo`. Use `agent.call(...)` or `saved.call(...)` for an outbound phone call.

Upgrading from v2? Follow the [upgrade guide](docs/guides/v3-preview.md#upgrade-from-v2). For direct REST access, see the [v3 API reference](docs/reference/v3.md).

## Installation

```sh
npm install agora-agents@3
```

### Not ready to upgrade?

You can keep using v2. Installing without a version still gets v2 for now, but that will change, so set the version:

```sh
npm install agora-agents@2
```

See the [v2 documentation](https://github.com/AgoraIO/agora-agents-ts/tree/release/v2.x).

> **Global only:** v3 doesn't support `Area.CN` or the CN vendors yet. If you use them, stay on v2.

## Quick Start

Start with the `Agent` builder: create a client with app credentials, configure ASR, LLM, and TTS with vendor classes, then start a session. Omit vendor API keys for supported Agora-managed models, or provide keys when you want BYOK.
Set Agora interaction language with `turnDetection.language`; provider-specific STT language values remain under `asr.params`. Ares uses only the REST `asr.language` value sourced from `turnDetection.language`.

```typescript
import { AgoraClient, Agent, Area, DeepgramSTT, ExpiresIn, MiniMaxTTS, OpenAI } from 'agora-agents';

const AGENT_PROMPT = `You are a concise, technically credible voice assistant. Keep replies short unless the user asks for detail.`;

const GREETING = 'Hi there! I am your Agora voice assistant. How can I help?';

export async function startConversation(): Promise<string> {
  const appId = process.env.AGORA_APP_ID!;
  const appCertificate = process.env.AGORA_APP_CERTIFICATE!;
  // The UID your end user joins the channel with. The agent listens to this user only.
  const userUid = process.env.AGORA_USER_UID;
  if (!userUid) throw new Error('Set AGORA_USER_UID to the UID your end user joins with');

  const client = new AgoraClient({
    area: Area.US,
    appId,
    appCertificate,
  });

  const agent = new Agent({
    client,
    turnDetection: {
      language: 'en-US',
      speechThreshold: 0.5,
      startOfSpeech: { type: "vad", interruptDurationMs: 160, prefixPaddingMs: 300 },
      endOfSpeech: { type: "vad", silenceDurationMs: 480 },
    },
  })
    .withStt(
      new DeepgramSTT({
        model: 'nova-3',
        language: 'en',
      }),
    )
    .withGreeting(GREETING).withInstructions(AGENT_PROMPT).withLlm(
      new OpenAI({
        model: 'gpt-4o-mini',
        failureMessage: 'Please wait a moment.',
        maxHistory: 50,
        params: {
          max_tokens: 1024,
          temperature: 0.7,
          top_p: 0.9,
        },
      }),
    )
    .withTts(
      new MiniMaxTTS({
        model: 'speech-2.6-turbo',
        voiceId: 'English_captivating_female1',
      }),
    );

  const session = agent.createSession({
    name: `conversation-${Date.now()}`,
    channel: `demo-channel-${Date.now()}`,  // Unique channel name
    agentUid: '123456',                     // Unique agent UID. Can be a random number or a specific user ID.
    remoteUids: [userUid],                  // Exactly one UID. Wildcards are not supported.
    idleTimeout: 30,
    expiresIn: ExpiresIn.hours(1),
    debug: false,
  });

  return await session.start();
}
```

### Why no token or vendor key in the example?

`AgoraClient` generates the required ConvoAI REST auth and RTC join tokens automatically when you provide `appId` and `appCertificate`. For supported Agora-managed global models, leave vendor API keys unset; provide keys when you want BYOK.

### Regional agent builders

`area` is optional and defaults to `Area.US`. It selects the API region and the default ASR vendor. You may combine any supported vendor class with any area. See [`docs/guides/regional-routing.md`](./docs/guides/regional-routing.md) for examples.

### BYOK version

Use the same `Agent` builder shape, but provide credentials explicitly when you want vendor-managed billing and routing instead of Agora-managed models.

```typescript
import { AgoraClient, Agent, Area, DeepgramSTT, MiniMaxTTS, OpenAI } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: process.env.AGORA_APP_ID!,
  appCertificate: process.env.AGORA_APP_CERTIFICATE!,
});

const SUPPORT_PROMPT = 'You are a concise support assistant.';
const GREETING = 'Hi there! I am your Agora voice assistant. How can I help?';

const agent = new Agent({ client, turnDetection: { language: 'en-US' } })
  .withStt(
    new DeepgramSTT({
      apiKey: process.env.DEEPGRAM_API_KEY!,
      model: 'nova-3',
      language: 'en',
    }),
  )
  .withGreeting(GREETING).withInstructions(SUPPORT_PROMPT).withLlm(
    new OpenAI({
      apiKey: process.env.OPENAI_API_KEY!,
      url: 'https://api.openai.com/v1/chat/completions',
      model: 'gpt-4o-mini',
      maxTokens: 1024,
      temperature: 0.7,
      topP: 0.9,
    }),
  )
  .withTts(
    new MiniMaxTTS({
      model: 'speech-2.6-turbo',
      voiceId: 'English_captivating_female1',
    }),
  );
```

Migrating from `agora-agent-server-sdk`? Install and import `agora-agents` instead — see [changelog migration notes](./changelog.md#migration-notes) or [installation guide](./docs/getting-started/installation.md#migrating-from-a-previous-package-name).

## BYOK

If you want to bring your own vendor credentials instead of using Agora-managed models, use the BYOK guide:

- [BYOK Guide](./docs/guides/byok.md)

## MLLM (Realtime / Multimodal)

Saved agents and ephemeral sessions support cascaded and BYOK realtime pipelines.

Use `withMllm()` for OpenAI Realtime, Gemini Live, Vertex AI, or xAI Grok — no STT, LLM, or TTS vendor needed. MLLM mode is enabled automatically.

```typescript
import { AgoraClient, Agent, Area, OpenAIRealtime } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: process.env.AGORA_APP_ID!,
  appCertificate: process.env.AGORA_APP_CERTIFICATE!,
});

const agent = new Agent({ client }).withGreeting('Hello! Ready to chat.').withMllm(
  new OpenAIRealtime({
    apiKey: process.env.OPENAI_API_KEY!,
    model: 'gpt-4o-realtime-preview',
  }),
);
```

For Gemini 3.8 Live Extended Thinking, use the same single `GeminiLive` class as the regular Live model:

```typescript
import { GeminiLive } from 'agora-agents';

const geminiAgent = new Agent({ client }).withGreeting('Hello! Ready to chat.').withMllm(new GeminiLive({
  apiKey: process.env.GOOGLE_API_KEY!,
  model: 'models/gemini-3.8-live-extended-thinking',
  thinkingLevel: 'medium',
}));
```

Use `models/gemini-3.8-live` without `thinkingLevel` for the lower-latency model. Rime Prism, Soniox Omnio, Fish Audio Realtime and the Gemini Live preview models are available in ephemeral sessions. See [early access providers](./docs/guides/preview-endpoint.md).

See the [MLLM Flow guide](./docs/guides/mllm-flow.md) for full examples with Gemini Live, Vertex AI, and xAI Grok.



## Avatars

AgentKit supports LiveAvatar, Generic Avatar (including Tavus, Protoface, and LemonSlice), Anam, Akool, and deprecated HeyGen. Avatar `agoraToken` is optional: when omitted, `session.start()` generates a token using the same ConvoAI token format as the agent token, scoped to the avatar `agoraUid`. Avatars require the cascading ASR + LLM + TTS pipeline (not MLLM).

See the [Avatar Integration guide](./docs/guides/avatars.md) for sample-rate requirements, provider URL defaults, LemonSlice image/agent selectors and aspect ratios, and Generic Avatar setup.

## Documentation

- [Overview](./docs/index.md)
- [Authentication](./docs/getting-started/authentication.md)
- [Quick Start](./docs/getting-started/quick-start.md)
- [BYOK Guide](./docs/guides/byok.md)
- [MLLM Flow](./docs/guides/mllm-flow.md)
- [Low-Level API](./docs/guides/low-level-api.md)
- [Saving agents](./docs/guides/saved-agents.md)
- [v3 Guide](./docs/guides/v3-preview.md)
- [v3 API Reference](./docs/reference/v3.md)

## Reference

- [SDK Reference](./reference.md)
- [Agora Conversational AI Docs](https://docs.agora.io/en/conversational-ai/overview)

### Building from source

Run `npm install`, then `npm run build`. This works in PowerShell, Command Prompt and any Unix shell.
