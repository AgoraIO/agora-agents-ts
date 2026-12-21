---
sidebar_position: 7
title: Pagination
description: Iterate over paginated list endpoints.
---

# Pagination

List endpoints are paginated. Use `listAll()` to loop over every item:

```typescript
import { AgoraClient, Area } from "agora-agents";

const client = new AgoraClient({
  area: Area.US,
  appId: "your-app-id",
  appCertificate: "your-app-certificate",
});

for await (const session of client.sessions.listAll({ limit: 100 })) {
  console.log(session.agent_session_id, session.status);
}
```

`client.agents`, `client.secrets`, `client.numbers` and `client.campaigns` have the same method.

## Manual page-by-page iteration

```typescript
let cursor: string | null = null;
do {
  const page = await client.sessions.list({ limit: 100, cursor });
  for (const session of page.data.list) console.log(session.agent_session_id);
  cursor = page.has_more ? page.next_cursor : null;
} while (cursor);
```

See the [v3 API reference](../reference/v3.md#pagination) for filters and limits.
