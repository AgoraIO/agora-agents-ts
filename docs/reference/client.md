---
sidebar_position: 1
title: AgoraClient
description: AgoraClient constructor options and public methods.
---

# AgoraClient

`AgoraClient` extends the Fern-generated base client with domain pool support for regional URL cycling and three authentication modes.

Pass `appId` and `appCertificate` only for the recommended app-credentials mode. The SDK mints fresh REST tokens per request and generates RTC join tokens at session start.

`area` selects both the API routing region and the default cascading-pipeline ASR vendor used when an `Agent` omits `.withStt()` (`Area.CN` → `fengming`, all other areas → `ares`).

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
| `area` | `AgoraArea` | Yes | Region for API routing (`Area.US`, `Area.EU`, `Area.AP`, `Area.CN`) |
| `appId` | `string` | Yes | Agora App ID |
| `appCertificate` | `string` | Yes | Agora App Certificate (keep secret) |
| `customerId` | `string` | No | Customer ID for Basic Auth |
| `customerSecret` | `string` | No | Customer Secret for Basic Auth |
| `authToken` | `string` | No | Pre-built `agora token=<value>` string |
| `timeoutInSeconds` | `number` | No | Request timeout in seconds |
| `maxRetries` | `number` | No | Max retry attempts (default from Fern config) |
| `logging` | `LogConfig \| Logger` | No | SDK logger configuration |
| `fetch` | `typeof fetch` | No | Custom fetch implementation |

Authentication mode is determined by which options you provide:

| Options provided | Resolved mode |
|---|---|
| `customerId` + `customerSecret` | `"basic"` |
| `authToken` | `"token"` |
| Neither | `"app-credentials"` |

See [Authentication](../getting-started/authentication.md) for details on each mode.

## Public properties

| Property | Type | Description |
|---|---|---|
| `appId` | `string` (readonly) | The Agora App ID |
| `appCertificate` | `string` (readonly) | The Agora App Certificate |
| `authMode` | `AgoraAuthMode` (readonly) | `"basic"`, `"token"`, or `"app-credentials"` |
| `area` | `TArea` (readonly) | The configured routing area |
| `pool` | `Pool` (readonly) | The domain pool instance |

## Public methods

### `stopAgent(agentId: string): Promise<void>`

Stop a running agent by ID at the client's configured regional production endpoint. This method uses the client's credentials and treats a 404 response as success. When `authMode` is `"app-credentials"`, the SDK mints a short-lived REST token for the stop request.

For a preview agent, use `session.stop()` or create a preview route if you only have the agent ID. [Stopping a Gemini ASR preview agent by ID](../guides/preview-endpoint.md#stopping-a-gemini-asr-preview-agent-by-id)

### `nextRegion(): void`

Cycle to the next region prefix in the pool. Call this after a request failure to try a different regional endpoint.

### `selectBestDomain(signal?: AbortSignal): Promise<void>`

Trigger a manual DNS resolution check to select the best domain suffix. This runs automatically every 30 seconds, but you can call it manually.

### `getCurrentURL(): string`

Returns the full URL currently being used for API requests (e.g., `https://api-us-west-1.agora.io/api/conversational-ai-agent`).

## Sub-clients

The client exposes Fern-generated sub-clients for direct API access:

| Property | Description |
|---|---|
| `client.agents` | Start, stop, update, speak, interrupt, get history, list agents |
| `client.telephony` | Telephony-related endpoints |
| `client.phoneNumbers` | Phone number management |

See the [API Reference](../../reference.md) for the full sub-client method signatures.
