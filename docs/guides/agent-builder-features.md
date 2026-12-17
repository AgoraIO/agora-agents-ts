---
sidebar_position: 5
title: Agent Builder Features
description: Configure SAL, advanced features, parameters, geofence, labels, RTC, filler words, and more.
---

# Agent Builder Features

The Agent builder supports many configuration options beyond the core LLM, TTS, and STT vendors. This guide shows how to use each feature.

Every example assumes an `AgoraClient` is created first and passed to `new Agent({ client })`.

## Overview

| Feature | Method | Description |
|---|---|---|
| `sal` | `withSal(config)` | Selective Attention Locking — speaker recognition and noise suppression |
| `advancedFeatures` | `withAdvancedFeatures(features)` | Enable MLLM, RTM, SAL, tools |
| `tools` | `withTools(enabled)` | Enable MCP and inline REST tool invocation |
| `llm.tools` | LLM vendor `tools` option | Define inline synchronous REST function-calling tools |
| `pipeline.silence_config` | `withSilence` | Prompt the participant after silence |
| `parameters` | `withParameters(params)` | Farewell config, data channel |
| `failureMessage` | LLM/MLLM vendor option | Message spoken when LLM fails |
| `maxHistory` | LLM vendor option | Maximum recent messages in context, excluding agent instructions |
| `geofence` | `withGeofence(config)` | Restrict backend server regions |
| `labels` | `withLabels(labels)` | Custom key-value labels (returned in callbacks) |
| `rtc` | `withRtc(config)` | RTC media encryption |
| `fillerWords` | `withFillerWords(config)` | Filler words while waiting for LLM |

## SAL (Selective Attention Locking)

SAL helps the agent focus on the primary speaker and suppress background noise. Enable it via `advancedFeatures` and configure with `withSal`:

```typescript
import {
  AgoraClient,
  Area,
  Agent,
  OpenAI,
  ElevenLabsTTS,
  DeepgramSTT,
} from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

const agent = new Agent({ client })
  .withInstructions('You are a helpful assistant.').withLlm(new OpenAI({
    apiKey: 'your-key',
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
  }))
  .withTts(new ElevenLabsTTS({ key: 'your-key', modelId: 'eleven_flash_v2_5', voiceId: 'your-voice-id', baseUrl: 'wss://api.elevenlabs.io/v1', sampleRate: 24000 }))
  .withStt(new DeepgramSTT({ apiKey: 'your-key', model: 'nova-2', language: 'en-US' }))
  .withAdvancedFeatures({ enable_sal: true })
  .withSal({
    sal_mode: 'locking',
    sample_urls: { 'primary-speaker': 'https://example.com/voiceprint.pcm' },
  });
```

`sal_mode` can be `'locking'` (speaker lock) or `'recognition'` (voiceprint recognition).

## Advanced Features

Enable MLLM, RTM, SAL, or tools:

```typescript
import { AgoraClient, Area, Agent } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

// MLLM mode (see mllm-flow guide) — withMllm() enables it automatically
const mllmAgent = new Agent({ client })
  .withMllm(/* ... */);

// RTM signaling for custom data delivery
const rtmAgent = new Agent({ client })
  .withAdvancedFeatures({ enable_rtm: true });

// Enable tool invocation for both MCP servers and inline LLM REST tools.
// This must be enabled when either tool definition is configured.
const toolsAgent = new Agent({ client })
  .withTools();
```

## Session Parameters

Configure silence handling, farewell behavior, and data channel:

```typescript
import { AgoraClient, Area, Agent } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

const agent = new Agent({ client })
  .withLlm(/* ... */)
  .withTts(/* ... */)
  .withStt(/* ... */)
  .withSilence({
    timeoutMs: 10000,
    action: 'speak',
    content: 'I\'m still here. Take your time.',
  })
  .withParameters({
    farewell_config: {
      graceful_enabled: true,
      graceful_timeout_seconds: 10,
    },
    data_channel: 'rtm', // or 'datastream'
  });
```

## Failure Message and Max History

```typescript
import { AgoraClient, Area, Agent, OpenAI } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

const agent2 = new Agent({ client })
  .withLlm(new OpenAI({
    apiKey: 'your-key',
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    failureMessage: 'Something went wrong.',
    maxHistory: 15,
  }))
  .withTts(/* ... */)
  .withStt(/* ... */);
```

## Geofence

Restrict which geographic regions the backend can use:

```typescript
import { AgoraClient, Area, Agent } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

const agent = new Agent({ client })
  .withGeofence({
    area: 'NORTH_AMERICA',
  })
  .withLlm(/* ... */)
  .withTts(/* ... */)
  .withStt(/* ... */);

// Global with exclusion
const agent2 = new Agent({ client })
  .withGeofence({
    area: 'GLOBAL',
    exclude_area: 'EUROPE',
  })
  .withLlm(/* ... */)
  .withTts(/* ... */)
  .withStt(/* ... */);
```

Valid `area` values: `'GLOBAL'`, `'NORTH_AMERICA'`, `'EUROPE'`, `'ASIA'`, `'INDIA'`, `'JAPAN'`.

## Labels

Attach custom labels returned in notification callbacks:

```typescript
import { AgoraClient, Area, Agent } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

const agent = new Agent({ client })
  .withLabels({
    environment: 'production',
    team: 'support',
    version: '1.2.0',
  })
  .withLlm(/* ... */)
  .withTts(/* ... */)
  .withStt(/* ... */);
```

## RTC Encryption

Configure RTC media encryption:

```typescript
import { AgoraClient, Area, Agent } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

const agent = new Agent({ client })
  .withRtc({
    encryption_key: 'your-32-byte-key',
    encryption_mode: 5, // AES_128_GCM
  })
  .withLlm(/* ... */)
  .withTts(/* ... */)
  .withStt(/* ... */);
```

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

## Getters

Read back configuration via getter properties:

```typescript
import { AgoraClient, Area, Agent } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

const agent = new Agent({ client })
  .withGeofence({ area: 'EUROPE' })
  .withLabels({ env: 'staging' });

agent.geofence;       // { area: 'NORTH_AMERICA' }
agent.labels;         // { env: 'staging' }
agent.sal;            // SalConfig | undefined
agent.advancedFeatures;
agent.parameters;
agent.rtc;
agent.fillerWords;
agent.config;         // Full read-only snapshot
```

## Chaining All Features

```typescript
import {
  Agent,
  AgoraClient,
  Area,
  OpenAI,
  ElevenLabsTTS,
  DeepgramSTT,
} from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

const agent = new Agent({ client })
  .withGreeting('Hello! How can I help?').withInstructions('You are a helpful voice assistant.').withLlm(new OpenAI({
    apiKey: 'your-key',
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    failureMessage: 'Sorry, I had trouble processing that.',
    maxHistory: 20,
  }))
  .withTts(new ElevenLabsTTS({ key: 'your-key', modelId: 'eleven_flash_v2_5', voiceId: 'your-voice-id', baseUrl: 'wss://api.elevenlabs.io/v1', sampleRate: 24000 }))
  .withStt(new DeepgramSTT({ apiKey: 'your-key', model: 'nova-2', language: 'en-US' }))
  .withAdvancedFeatures({ enable_rtm: true })
  .withSilence({ timeoutMs: 8000, action: 'speak', content: 'I\'m listening.' })
  .withParameters({
    farewell_config: { graceful_enabled: true, graceful_timeout_seconds: 5 },
  })
  .withGeofence({ area: 'NORTH_AMERICA' })
  .withLabels({ app: 'voice-assistant', version: '2.0' })
  .withFillerWords({
    trigger: { responseWaitMs: 1500 },
    content: { mode: 'static', phrases: ['Let me check.', 'One moment.'] },
  });

const session = agent.createSession({
  name: `conversation-${Date.now()}`,
  channel: `demo-channel-${Date.now()}`,
  agentUid: '1',
  remoteUids: ['100'],
  idleTimeout: 120,
});

const agentId = await session.start();
```

## Next steps

- [Agent Reference](../reference/agent.md) — full API signatures
- [Cascading Flow](./cascading-flow.md) — ASR → LLM → TTS setup
- [MLLM Flow](./mllm-flow.md) — end-to-end audio with global providers or Chinese mainland Qwen Omni
- [Regional Routing](./regional-routing.md) — client area and geofence
