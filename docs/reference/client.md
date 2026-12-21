---
sidebar_position: 1
title: AgoraClient
description: AgoraClient constructor options and public methods.
---

# AgoraClient

`AgoraClient` is the project client for the Platform API. It supports three authentication modes.

Pass `appId` and `appCertificate` only for the recommended app-credentials mode. The SDK mints fresh REST tokens per request and generates RTC join tokens at session start.

`area` selects the default cascading-pipeline ASR vendor used when an `Agent` omits `.withStt()` (`Area.CN` → `fengming`, all other areas → `ares`). It does not select an endpoint: Platform requests go to `https://agents.api.agora.io` unless you set `v3.baseUrl`.

<!-- snippet: fragment -->
```typescript
import { AgoraClient, Area } from 'agora-agents';
```

## Constructor

<!-- snippet: fragment -->
```typescript
const client = new AgoraClient<TArea>(options: AgoraClient.Options<TArea>);
```

### Options

| Option | Type | Required | Description |
|---|---|---|---|
| `area` | `AgoraArea` | Yes | Selects the default ASR vendor (`Area.US`, `Area.EU`, `Area.AP`, `Area.CN`) |
| `appId` | `string` | Yes | Agora App ID |
| `appCertificate` | `string` | For generated REST tokens | Optional with Basic or `authToken`; enables automatic RTC signing |
| `authToken` | `string` | No | Raw Agora token; the SDK adds `agora token=` |
| `customerId`, `customerSecret` | `string` | Together for Basic | Customer credentials; mutually exclusive with `authToken` |
| `timeoutInSeconds` | `number` | No | Request timeout in seconds |
| `maxRetries` | `number` | No | Max retry attempts (default from Fern config) |
| `logging` | `LogConfig \| Logger` | No | SDK logger configuration |
| `v3` | `V3Options` | No | Optional origin override and custom headers; see the [v3 reference](./v3.md) |
| `fetch` | `typeof fetch` | No | Custom fetch implementation |

Authentication mode is determined by which options you provide:

| Options provided | Resolved mode |
|---|---|
| `authToken` | `"token"` |
| `customerId` + `customerSecret` | `"basic"` |
| `appCertificate` without either above | `"app-credentials"` |

See [Authentication](../getting-started/authentication.md) for details on each mode.

## Public properties

| Property | Type | Description |
|---|---|---|
| `appId` | `string` (readonly) | The Agora App ID |
| `appCertificate` | `string \| undefined` (readonly) | The Agora App Certificate |
| `authMode` | `AgoraAuthMode` (readonly) | `"basic"`, `"token"`, or `"app-credentials"` |
| `area` | `TArea` (readonly) | The configured area |
| `pool` | `Pool` (readonly) | Legacy domain pool. Does not affect Platform requests |

## Public methods

### `stopAgent(agentId: string): Promise<void>`

Stop a running agent by ID without holding an `AgentSession` reference. Uses the same credentials as this client. Returns successfully if the agent has already stopped (404 is treated as success). When `authMode` is `"app-credentials"`, the SDK mints a short-lived REST token for the stop request.

### `nextRegion(): void`

Legacy domain pool method. It does not change the endpoint used by Platform requests.

### `selectBestDomain(signal?: AbortSignal): Promise<void>`

Legacy domain pool method. It does not change the endpoint used by Platform requests.

### `getCurrentURL(): string`

Returns the legacy domain pool URL. Platform requests do not use it.

## Sub-clients

The client exposes Fern-generated sub-clients for direct API access:

| Property | Description |
|---|---|
| `client.agents` | Start, stop, update, speak, interrupt, get history, list agents |
| `client.telephony` | Telephony-related endpoints |
| `client.phoneNumbers` | Phone number management |

See the [API Reference](../../reference.md) for the full sub-client method signatures.

## Project provisioning (preview)

Use `client.agents` for saved configurations and `client.sessions` for runs. The same client exposes `client.secrets`, `client.numbers` and `client.campaigns`.
