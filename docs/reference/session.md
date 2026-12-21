---
sidebar_position: 3
title: AgentSession
description: Full API reference for the AgentSession class.
---

# AgentSession Reference

<!-- snippet: fragment -->

<!-- snippet: fragment -->
```typescript
import { AgentSession } from 'agora-agents';
```

Create sessions via [`agent.createSession()`](./agent.md) — not by calling the constructor directly.

## State machine

```
idle ──► starting ──► running ──► stopping ──► stopped
                         │
                         ▼
                       error
```

| Transition           | Trigger                                                |
| -------------------- | ------------------------------------------------------ |
| `idle → starting`    | `start()` called                                       |
| `starting → running` | API reports that the session is running               |
| `starting → error`   | API request fails                                      |
| `running → stopping` | `stop()` called                                        |
| `stopping → stopped` | API confirms the session ended                         |
| `stopping → error`   | Stop request fails. `stop()` can be called again       |
| `running → error`    | Unrecoverable error during interaction                 |

`start()` can also be called again to run a new session. See [stop and restart](#stop-and-restart).

`AgentSessionStatus` also admits values this SDK version doesn't know. Use `isKnownAgentSessionStatus(status)` to narrow it to `KnownAgentSessionStatus` before an exhaustive `switch`.

### Stop and restart

- If `stop()` fails, for example on a timeout, the handle keeps its session ID. Call `stop()` again.
- If the previous session is `stopping`, or its stop failed, `start()` checks it first. It throws while that session is still active.
- If that check fails, an RTC start goes ahead because the API rejects a second agent with the same channel and UID. A phone start throws, because it would dial again.
- If a phone call's first start times out, the call may have been placed. `start()` then throws unless you set `idempotencyKey`. List sessions to check before calling again.
- A new session handle is never blocked by an earlier one.

### Wait for the session to run

`start()` can resolve while the status is still `starting`. The service reports that session as `idle`. You can stop it, but starting it again throws. Actions and updates go to the API, which answers `409 TaskNotRunning` if it's too early. Poll until it runs:

<!-- snippet: fragment -->

```typescript
await session.start();
while (session.status === 'starting') {
  await new Promise((resolve) => setTimeout(resolve, 500));
  await session.getInfo();
}
```

## Methods

### `start(): Promise<string>`

Start the agent session. Validates avatar/TTS configuration, sends the start request, and returns the agent ID.

- Transitions: `idle` / `stopped` / `error` → `starting` → `running`
- Throws if called while this session is `starting` or `running`, or if a `stopping` session is still active
- Throws if avatar config is invalid (wrong TTS sample rate)
- Sends the Agora-managed configuration when supported vendor credentials are omitted
- Fills generic avatar `agora_appid` and `agora_channel` from the session when omitted
- Generates avatar `agora_token` for `HeyGenAvatar`, `LiveAvatarAvatar`, `GenericAvatar`, `Tavus`, `Protoface`, `LemonSlice`, `SensetimeAvatar`, and `SpatiusAvatar` when `agoraToken` is omitted and the client has an `appCertificate`. Other vendors (`AkoolAvatar`, `AnamAvatar`) never receive an auto-generated token.

### `stop(): Promise<void>`

Stop the agent session. Resolves when the API accepts the stop. If the session already ended or is already stopping, it resolves too.

- Transitions: any active state → `stopping` or `stopped`. Call `getInfo()` to confirm that a `stopping` session ended
- Throws if the session never started or is known to have ended
- If the request fails, throws and keeps the session ID so you can call `stop()` again

### `say(text: string, options?: SayOptions): Promise<SessionActionReceipt>`

Instruct the agent to speak the given text.

- Valid while `running`. While `starting`, the API can answer `409 TaskNotRunning`
- `options.ifBusy`: `interrupt`, `queue` or `drop`
- `options.interruption`: `inherit` or `off`

### `inject(text: string, options?: InjectOptions): Promise<SessionActionReceipt>`

Send a user message to the model and speak its reply.

- Valid while `running`. While `starting`, the API can answer `409 TaskNotRunning`

### `interrupt(): Promise<SessionActionReceipt>`

Interrupt the agent's current speech.

- Valid while `running`. While `starting`, the API can answer `409 TaskNotRunning`

### `update(config: AgentConfigUpdate): Promise<void>`

Replace the messages, the model parameters (`llm.params` or `mllm.params`) or the RTC token mid-session.

- Valid while `running`. While `starting`, the API can answer `409 TaskNotRunning`
- Each supplied field replaces the current value, so include everything you want to keep

### `history(options?: BaseRequestOptions): Promise<SessionHistory>`

Read the conversation for this session with `GET /sessions/{agent_session_id}/history`.

- Requires a session ID (`start()` must have succeeded, or the handle came from `AgentSession.get`)
- Returns `agent_session_id`, `status`, optional `start_ts` (Unix seconds) and `items: HistoryMessage[]`, oldest first
- Replace the previous view on each read; the runtime can merge entries and omit older turns
- Throws `V3Error` with `403 HistoryDisabled` (retention `none`), `404 TaskNotFound` or `409 TaskNotRunning`

### Removed in v3

`think()`, `getHistory()`, `getTurns()` and `getAllTurns()` throw `UnsupportedSessionOperationError`. Use `inject()` to send a message and `history()` to read the conversation. Turn analytics have no v3 replacement.

### `getInfo(): Promise<SessionInfo>`

Fetch current agent metadata from the API.

- Requires a valid `agentId`

### `on<T>(event: AgentSessionEvent, handler: AgentSessionEventHandler<T>): void`

Subscribe to a session event.

### `off<T>(event: AgentSessionEvent, handler: AgentSessionEventHandler<T>): void`

Unsubscribe from a session event.

## Events

| Event       | Payload type          | Description                           |
| ----------- | --------------------- | ------------------------------------- |
| `"started"` | `{ agentId: string }` | Agent successfully joined the channel |
| `"stopped"` | `{ agentId: string }` | A `stop()` call succeeded. Fires once per call, and the session can still be `stopping` |
| `"error"`   | `Error`               | An unrecoverable error occurred       |

Event type: `AgentSessionEvent = "started" | "stopped" | "error"`

Handler type: `AgentSessionEventHandler<T> = (data: T) => void`

## Properties

| Property | Type                                                                      | Description                                                                |
| -------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `status` | `AgentSessionStatus` | Current session state. An unknown service status is returned unchanged |
| `id`     | `string \| null`                                                          | Session ID, set when `start()` resolves                              |
| `agent`  | `Agent`                                                                   | The agent configuration this session was created from                      |
| `appId`  | `string`                                                                  | The App ID for this session                                                |
| `raw`    | `client.sessions` | The REST resource for sessions |

### Using `session.raw`

`session.raw` is `client.sessions`. Pass the session ID yourself:

<!-- snippet: fragment -->

```typescript
const info = await session.raw.get({ agentSessionId: session.id! });
```

## Managed models and BYOK

Prefer configuring vendors on the `Agent` builder. When you omit credentials for supported Agora-managed global models, AgentKit sends the matching Agora-managed configuration at session start. CN MiniMax TTS is not Agora-managed and always requires `key`.

- Omit vendor credentials on the builder for supported Agora-managed global models.
- Provide vendor API keys when you want BYOK.

Supported Agora-managed models:

- Deepgram STT: `nova-2`, `nova-3`
- OpenAI LLM: `gpt-4o-mini`, `gpt-4.1-mini`, `gpt-5-nano`, `gpt-5-mini`
- OpenAI TTS: `tts-1`
- MiniMax TTS: `speech-2.6-turbo`, `speech-2.8-turbo`

## Saved and ephemeral sessions

`SavedAgent.createSession(options)` and `Agent.createSession(options)` return the same `AgentSession`. An unsaved agent always starts an ephemeral session.

Both implement `start`, `stop`, `getInfo`, status, IDs and events. `STARTING` remains `starting` locally until a read reports progress; it permits stop. `FAILED` maps to the existing `error` state. `getInfo` exposes `agent_session_id` without substituting it into `agent_id`. Stop errors propagate. Saved sessions have no local `agent` builder.

Options include `channel`, `agentUid`, `remoteUids`, `idleTimeout` and `maxDuration` (seconds), `values`, `labels`, `token`, `encryption`, `audioScenario`, `gracefulStop`, `dataPolicy`, and `idempotencyKey`. `name` is local; `preset`, `pipelineId` and `enableStringUid` throw. The v3 API does not support `geofence` yet, so a start that sets it fails. See [saved and ephemeral lifecycle examples](../guides/saved-agents.md).
