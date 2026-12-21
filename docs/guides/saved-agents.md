---
title: Saving agents
description: Configure once, start a conversation or save the configuration, then use the returned handle.
---

# Saving agents

`Agent` is an immutable configuration builder. Choose `createSession()` for an idle session that you start, or `await save()` for a saved configuration. Continue with the returned session or `SavedAgent` handle. Saving never starts a conversation.

AgentKit supports cascaded and realtime pipelines. Configure a client with app credentials, `authToken`, or `customerId`/`customerSecret` for Basic authentication; [public transport setup](./v3-preview.md#1-configure-client) needs no internal gateway headers.

```ts
import { Agent, AgoraClient, Area, OpenAI, OpenAITTS, SavedAgent, secretRef } from 'agora-agents';
const client = new AgoraClient({ area: Area.US, appId: process.env.AGORA_APP_ID!, appCertificate: process.env.AGORA_APP_CERTIFICATE! });
await client.secrets.create({ name: 'support', secrets: { openai: process.env.OPENAI_API_KEY! } });
const config = new Agent({ client }).withInstructions('Help callers briefly.').withLlm(new OpenAI({
  apiKey: secretRef('support', 'openai'), url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini',
})).withTts(new OpenAITTS({ voice: 'alloy' }));
const session = config.createSession({ channel: 'room', agentUid: '1002', remoteUids: ['1001'] });
await session.start();
await session.stop();
const saved = await config.save({ name: 'Support' });
```

Use `agent.createSession()` to try the current configuration without saving it. Calling `agent.save()` returns a separate handle. Only `saved.createSession()` uses the saved ID. Saved BYOK credentials require `secretRef()`. Inline sessions accept keys directly.

## Update, load, and assign numbers

```ts
const revised = config.withInstructions('Ask one question at a time.').withLlm(new OpenAI({
  apiKey: secretRef('support', 'openai'), url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini',
}));
const updated = await saved.update(revised);
const loaded = await SavedAgent.get(client, updated.id);
const number = await client.numbers.create({
  number: '+12025550123', sip_trunk: { hostname: 'your-provider-host', transport: 'tls', port: 5061 },
});
await loaded.assignNumber(number, { maxCallDurationSeconds: 900 });
console.log(await loaded.listNumbers());
await loaded.unassignNumber(number.number_id);
```

Use an authorized number/trunk and a complete supported pipeline. Assignment does not implicitly register numbers. `listNumbers()` scans project pages and filters locally. `update(config,{name?})` preserves identity/name, requires the same client instance, and returns a new snapshot. If the configuration leaves out the LLM or TTS, the saved one stays. It does not mutate the builder. `SavedAgent.get` reloads a handle; `delete()` removes its configuration. Read [update limits](./v3-preview.md#4-update-and-handle-conflicts) before changing hidden write-only fields.

## Secrets and runtime values

```ts
await client.secrets.create({ name: 'support', secrets: { openai: process.env.OPENAI_API_KEY! } });
const referenced = config.withInstructions('Help {{customer}}.').withLlm(new OpenAI({
  apiKey: secretRef('support', 'openai'), url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini',
})).withVariable('customer', { type: 'str', required: true });
const ephemeral = referenced.createSession({
  channel: 'ephemeral-room', agentUid: '1002', remoteUids: ['1001'],
  values: { customer: 'Ada' }, labels: { team: 'support' },
  idempotencyKey: 'support-session-4821',
});
await ephemeral.start();
await ephemeral.stop();
```

Secrets are write-only; references do not recover their values. Variable definitions belong to the configuration; primitive runtime `values` belong to a session. Saved starts use the saved configuration. After startup, `session.update()` can replace messages, model params, or the RTC token without changing the saved configuration.

## Session options and status

```ts
const fromSaved = saved.createSession({
  channel: 'saved-room', agentUid: '1002', remoteUids: ['1001'],
  token: process.env.AGORA_RTC_TOKEN,
  idleTimeout: 60, maxDuration: 120,
  gracefulStop: { timeout_ms: 10000 },
  dataPolicy: { retention: 'none' },
  audioScenario: 'aiserver', labels: { team: 'support' },
});
const sessionId = await fromSaved.start();
const info = await fromSaved.getInfo();
console.log(sessionId, info.agent_session_id, info.status);
await fromSaved.stop();
```

Saved/ephemeral starts support `values`, `labels`, optional `token`, RTC `encryption`, `audioScenario`, `gracefulStop`, and `dataPolicy`. The v3 API does not support `geofence` yet, so a start that sets it fails. `idleTimeout` uses seconds (0–259,200); `maxDuration` uses seconds (1–259,200). Graceful timeout uses milliseconds (0–120000). RTC accepts numeric (`0`–`2147483647`) or string UIDs of the same type, or omit `agentUid` (or use `0`) for automatic selection, with exactly one nonzero, non-wildcard subscriber. `clientReference`/`client_reference` are rejected because the field is removed. `name` remains a local session name and is not sent as a correlation field.

Start returns the actual session ID (HTTP `201`) and reports `starting` or `running` locally. The service reports `idle` for a session that isn’t running yet, which the handle shows as `starting`. See [wait for the session to run](../reference/session.md#wait-for-the-session-to-run). `getInfo()` updates local status; wire statuses are lowercase (`idle`, `starting`, `running`, `stopping`, `stopped`, `failed`), with `failed` mapped to local `error`. An unknown status is returned unchanged. `stop()` works while a session might still be active, and reflects the returned status. It also succeeds when the session already ended (404 `TaskNotFound`, 409 `TaskNotRunning`) or is already stopping (409 `TaskConflict`). Other failures set local state to `error`, propagate, and leave `stop()` retryable. See [stop and restart](../reference/session.md#stop-and-restart).

Session-start idempotency keys last 24 hours. A duplicate returns `IdempotencyKeyConflictError` (`409 IdempotencyKeyConflict`) without the original response; reconcile by listing sessions and keep the same key if you retry. The SDK does not automatically retry writes. Secret creation accepts an optional `Idempotency-Key`; number creation does not.

Retention `none` disables stored recordings/transcripts/turns and extraction; it does not delete saved agents, secrets, or numbers. Omit `dataPolicy` for the 30-day default. Passing `gracefulStop` enables it unless you set `enabled` to `false`. Unsupported settings fail before a request. `say()`/`speak()` (`:speak`), `inject()` (`:inject`), and `interrupt()` (`:interrupt`) return `SessionActionReceipt`. `history()` reads the conversation. `think()`, `getHistory()`, `getTurns()` and `getAllTurns()` throw.

## Update a running session

```ts
await fromSaved.update({
  token: 'renewed-rtc-token',
  messages: [{ role: 'system', content: 'Keep replies concise.' }],
  llm: { params: { temperature: 0.5 } },
});
```

Use `llm.params` for cascaded models; each supplied params object **replaces** the current provider params, so include settings you want to retain. `messages` replaces the conversation message list; the existing `llm.system_messages` spelling also maps to that field for saved/ephemeral sessions. Endpoint aliases (`url`, `base_url`, `api_base_url`, `endpoint`) cannot change at runtime. Realtime sessions accept `mllm.params` and `mllm.messages`. While the session is still `starting`, the API can reject an update with `409 TaskNotRunning`.

## Campaigns and advanced access

`client.campaigns` exposes typed create/list/get/update/delete and pause/resume/cancel, with raw response headers and pagination. It does not implement a separate scheduling state machine or contact retry loop. See the [complete reference](../reference/v3.md#campaigns-eight-operations).

Session lists still lack a reliable saved-agent association; store your own returned session-ID → saved-ID relationship.

Status reads started before a stop or restart cannot overwrite the newer local state. Concurrent status reads apply only the most recently issued read. During a restart, `id` is null until the new session ID arrives; reads and stop cannot target the previous session.

## Outbound calls

```ts
const call = saved.call({
  from: number.number_id, to: '+12025550199',
  callPolicy: { max_ring_duration_ms: 30000 },
  idempotencyKey: 'outbound-4821',
});
await call.start();
await call.stop();
```

`config.call()` provides the same lifecycle for an unsaved configuration. `from` is a registered number ID, not a phone number. Use `assignNumber(number, { callPolicy: { end_call: { on_user_request: true } } })` to configure the full inbound policy while the SDK handles conditional updates.

For RTC sessions, an explicit nonzero `agentUid` and client certificate let the SDK generate the RTC token when `token` is omitted. Explicit tokens are preserved. If the UID is omitted, zero, or a numeric identity outside the local signer’s unsigned 32-bit range, token provisioning stays with the service. A client using `authToken` can omit `appCertificate`; in that case, supply the RTC token yourself or use service provisioning.
