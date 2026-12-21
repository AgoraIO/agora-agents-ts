---
sidebar_position: 3
title: AgentSession
description: Manage the full lifecycle of a running Agora Conversational AI agent.
---

# AgentSession

`AgentSession` manages the full lifecycle of a running agent — from starting to stopping, with events and interaction methods in between.

Create a session via [`agent.createSession()`](./agent.md):

<!-- snippet: fragment -->
```typescript
const session = agent.createSession({
  name: `conversation-${Date.now()}`,
  channel: `demo-channel-${Date.now()}`,
  agentUid: '1',
  remoteUids: ['100'],
});
```

`name` is the unique agent instance identifier sent to the Agora API. Pass it in `createSession()`, not on `Agent`.

Presets are configured at session creation time when you use them explicitly. Most applications should configure vendors on the `Agent` builder instead — see [Quick Start](../getting-started/quick-start.md).

## State machine

A session progresses through these states:

```
idle ──► starting ──► running ──► stopping ──► stopped
                         │
                         ▼
                       error
```

| State | Meaning |
|---|---|
| `idle` | Session created but not yet started |
| `starting` | `start()` called, or the session exists but isn’t running yet |
| `running` | Agent is active in the channel; you can call `say()`, `interrupt()`, `update()` |
| `stopping` | Stop accepted; waiting for the agent to leave |
| `stopped` | Agent has left the channel; session is finished |
| `error` | The session failed, or a `start()` or `stop()` request failed |

Read the current state with `session.status`. If the service reports a status this SDK version doesn't know, you get that value unchanged. See [stop and restart](../reference/session.md#stop-and-restart) for what to do after a failed request.

## Methods

Call the interaction methods while the session is `running`. They also work while it is `starting`, but the API can answer `409 TaskNotRunning`.

| Method | Returns | Description |
|---|---|---|
| `start()` | `Promise<string>` | Start the agent. Transitions `idle → starting → running`. Returns the `agentId`. |
| `stop()` | `Promise<void>` | Stop the agent. Resolves when the stop is accepted, so the status is usually `stopping`. Succeeds if the session already ended, and can be retried if the request fails. |
| `say(text, options?)` | `Promise<SessionActionReceipt>` | Instruct the agent to speak `text`. |
| `inject(text, options?)` | `Promise<SessionActionReceipt>` | Send a user message to the model and speak the reply. |
| `interrupt()` | `Promise<SessionActionReceipt>` | Interrupt the agent's current speech. |
| `update(config)` | `Promise<void>` | Replace the messages, model parameters or RTC token mid-session. |
| `history(options?)` | `Promise<SessionHistory>` | Read the Platform conversation (`GET /sessions/{id}/history`). Replace the previous view on each read. |
| `getInfo()` | `Promise<SessionInfo>` | Fetch current agent metadata. |
| `on(event, handler)` | `void` | Subscribe to a session event. |
| `off(event, handler)` | `void` | Unsubscribe from a session event. |

## Agora-managed models and BYOK

When you omit credentials for supported Agora-managed global models on the builder, AgentKit sends the matching Agora-managed configuration at session start. Pass your own vendor API keys when you need BYOK. CN MiniMax TTS is not Agora-managed and always requires `key`.

<!-- snippet: fragment -->
```typescript
const client = new AgoraClient({ area: Area.US, appId: '...', appCertificate: '...' });

const agent = new Agent({ client })
  .withStt(new DeepgramSTT({ model: 'nova-3', language: 'en-US' }))
  .withInstructions('Be concise.').withLlm(new OpenAI({
    model: 'gpt-4o-mini',
  }))
  .withTts(new OpenAITTS({ voice: 'alloy' }));
```

For the full list of Agora-managed models, see [AgentSession Reference](../reference/session.md).

### SayOptions

| Field | Type | Description |
|---|---|---|
| `ifBusy` | `"interrupt" \| "queue" \| "drop"` | What to do if the agent is busy |
| `interruption` | `"inherit" \| "off"` | Use `off` so the user cannot interrupt the message |

## Events

| Event | Payload | When it fires |
|---|---|---|
| `started` | `{ agentId: string }` | Agent successfully joined the channel |
| `stopped` | `{ agentId: string }` | Agent left the channel |
| `error` | `Error` | An unrecoverable error occurred |

### Example: listening for events

<!-- snippet: executable -->
```typescript
import { AgoraClient, Area, Agent, OpenAI, ElevenLabsTTS, DeepgramSTT } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,

  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

const agent = new Agent({ client })
  .withInstructions('You are helpful.').withLlm(new OpenAI({
    apiKey: 'your-openai-key',
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
  }))
  .withTts(new ElevenLabsTTS({ key: 'your-elevenlabs-key', modelId: 'eleven_flash_v2_5', voiceId: 'your-voice-id', baseUrl: 'wss://api.elevenlabs.io/v1', sampleRate: 24000 }))
  .withStt(new DeepgramSTT({ apiKey: 'your-deepgram-key', model: 'nova-2' }));

const session = agent.createSession({
  name: `conversation-${Date.now()}`,
  channel: `demo-channel-${Date.now()}`,
  agentUid: '1',
  remoteUids: ['100'],
});

// Subscribe before starting
session.on('started', ({ agentId }) => {
  console.log('Agent started:', agentId);
});

session.on('stopped', ({ agentId }) => {
  console.log('Agent stopped:', agentId);
});

session.on('error', (err) => {
  console.error('Session error:', err);
});

const agentId = await session.start();
console.log('Running with agent ID:', agentId);

// Later...
await session.stop();
```

## Properties

| Property | Type | Description |
|---|---|---|
| `status` | `AgentSessionStatus` | Current state |
| `id` | `string \| null` | Agent ID (available after `start()` resolves) |
| `agent` | `Agent` | The agent configuration this session was created from |
| `appId` | `string` | The App ID for this session |
| `raw` | `AgentsClient` | Direct access to the Fern-generated `AgentsClient` |

### Using `session.raw`

If the Agora API adds a new endpoint before the agentkit is updated, you can call it directly:

<!-- snippet: fragment -->
```typescript
await session.raw.someNewEndpoint({
  appid: session.appId,
  agentId: session.id!,
});
```

See [AgentSession Reference](../reference/session.md) for full TypeScript signatures.
