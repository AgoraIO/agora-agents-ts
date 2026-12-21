---
sidebar_position: 6
title: Error Handling
description: Handle API, connection and validation errors.
---

# Error Handling

Errors from the v3 API extend `AgoraV3Error`. Check the class to see what went wrong:

```typescript
import { V3ConnectionError, V3Error, V3ValidationError } from "agora-agents";

try {
  await session.start();
} catch (err) {
  if (err instanceof V3Error) {
    // The API returned an error.
    console.log(err.statusCode, err.reason, err.detail, err.requestId);
  } else if (err instanceof V3ConnectionError) {
    // The request did not complete. V3TimeoutError is a subclass.
    console.log(err.cause);
  } else if (err instanceof V3ValidationError) {
    // The SDK rejected the input. Nothing was sent.
    console.log(err.message);
  }
}
```

`V3ConfigurationError` means the client credentials or base URL are wrong. See [every error class](../reference/v3.md#responses-errors-and-retries).

## Common Conversational AI responses

`err.body` holds the full API response. These status codes are common:

| Status | Meaning |
|---|---|
| `400` | Invalid request parameters |
| `401` | Authentication failed |
| `403` | Unauthorized access or service not enabled |
| `404` | Agent not found or has exited |
| `409` | Agent conflict (duplicate join, conflicting session state) |
| `422` | Access limit exceeded |
| `429` | Rate limit exceeded |
| `500` | Internal server error |
| `502` | Gateway error |
| `503` | Agent startup failure |
| `504` | Request timeout |

Branch on `err.reason`, which is stable. Keep `err.detail` for logs.

```typescript
if (err instanceof V3Error && err.reason === "TaskNotFound") {
  console.log("The session has already ended.");
}
```

See [Error Reference](../reference/errors.md) for `reason` changes.
