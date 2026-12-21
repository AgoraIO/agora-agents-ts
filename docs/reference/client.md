---
sidebar_position: 1
title: AgoraClient
description: AgoraClient constructor options and public methods.
---

# AgoraClient

`AgoraClient` is the project client for the Platform API. It supports three authentication modes.

Pass `appId` and `appCertificate` only for the recommended app-credentials mode. The SDK mints fresh REST tokens per request and generates RTC join tokens at session start.

`area` selects the default cascading-pipeline ASR vendor used when an `Agent` omits `.withStt()` (`Area.CN` → `fengming`, all other areas → `ares`). It also selects the API region. `Area.US` (the default), `Area.EU` and `Area.AP` use `https://agents.api.agora.io`. The v3 API isn't available in mainland China yet, so requests from an `Area.CN` client throw `V3ConfigurationError` unless you set `v3.baseUrl`. Use SDK v2.21 for the CN region.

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
| `area` | `AgoraArea` | No | Selects the API region and the default ASR vendor. Defaults to `Area.US` (`Area.US`, `Area.EU`, `Area.AP`, `Area.CN`) |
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

Stop a running agent by ID without holding an `AgentSession` reference. Uses the same credentials as this client. Returns successfully if the agent has already stopped or is already stopping. When `authMode` is `"app-credentials"`, the SDK mints a short-lived REST token for the stop request.

### `nextRegion(): void`

Legacy domain pool method. It does not change the endpoint used by Platform requests.

### `selectBestDomain(signal?: AbortSignal): Promise<void>`

Legacy domain pool method. It does not change the endpoint used by Platform requests.

### `getCurrentURL(): string`

Returns the legacy domain pool URL. Platform requests do not use it.

## Sub-clients

Use these resources to call the REST API directly:

| Resource | Use it for |
|---|---|
| `client.agents` | Saved agent configurations |
| `client.sessions` | Start, read, update and stop sessions |
| `client.secrets` | Stored provider credentials |
| `client.numbers` | Phone numbers and SIP trunks |
| `client.campaigns` | Outbound call campaigns |

Numbers, campaigns and phone calls need `customerId` and `customerSecret`. See the [v3 API reference](./v3.md) for every method.
