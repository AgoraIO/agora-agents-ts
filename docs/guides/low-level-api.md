---
sidebar_position: 9
title: Low-Level API
description: Call the v3 REST API directly while keeping agent sessions on AgentKit.
---

# Low-Level API

Use the `Agent` builder and `AgentSession` to run conversations. They handle authentication, RTC tokens, provider settings and session state. Use the resources on the client when you need a REST operation directly.

## Client setup

```typescript
import { AgoraClient, Area } from "agora-agents";

const client = new AgoraClient({
  area: Area.US,
  appId: "your-app-id",
  appCertificate: "your-app-certificate",
});
```

## Resources

| Resource | Use it for |
|---|---|
| `client.agents` | Saved agent configurations |
| `client.sessions` | Start, read, update and stop sessions |
| `client.secrets` | Stored provider credentials |
| `client.numbers` | Phone numbers and SIP trunks |
| `client.campaigns` | Outbound call campaigns |

```typescript
const info = await client.sessions.get({ agentSessionId: session.id! });
console.log(info.status);
```

`session.raw` is the same object as `client.sessions`.

Numbers, campaigns and phone calls need `customerId` and `customerSecret` on the client. An App Certificate or token alone is rejected before the request.

See the [v3 API reference](../reference/v3.md) for every method, request and response.
