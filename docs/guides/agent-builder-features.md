---
sidebar_position: 5
title: Agent Builder Features
description: Configure tools, filler words, and more.
---

# Agent Builder Features

The Agent builder supports many configuration options beyond the core LLM, TTS, and STT vendors. This guide shows how to use each feature.

Every example assumes an `AgoraClient` is created first and passed to `new Agent({ client })`.

## Overview

| Feature | Method | Description |
|---|---|---|
| `llm.tools` | LLM vendor `tools` option | Define inline synchronous REST function-calling tools |
| `pipeline.silence_config` | `withSilence` | Prompt the participant after silence |
| `failureMessage` | LLM/MLLM vendor option | Message spoken when LLM fails |
| `maxHistory` | LLM vendor option | Maximum recent messages in context, excluding agent instructions |
| `fillerWords` | `withFillerWords(config)` | Filler words while waiting for LLM |

## Tool configuration

Pass inline function tools and MCP servers to the LLM or realtime vendor. AgentKit sends them with the model. Function tool names can contain only letters and digits, such as `getWeather`, and each tool needs a description. See the [upgrade guide](./v3-preview.md) for all the rules. The platform enables client signaling automatically. V3 has no SAL setting, so `withSal()` throws when the session is created.

## Silence handling

Choose how long the agent waits before prompting the user.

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

const agent = new Agent({ client });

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
  .withSilence({ timeoutMs: 8000, action: 'speak', content: 'I\'m listening.' })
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
- [Area and Endpoint](./regional-routing.md) — client area and the API endpoint
