# Conventions

Keep the CJS and ESM entry points consistent. Export public types from `src/index.ts`. Preserve `withRawResponse()` when wrapping HTTP promises so callers can still access ETags.

Keep public names idiomatic and preserve wire field names. Separate session options from the agent builder. Avoid secondary aliases for the same operation. When updating a default, test absence, explicit disablement and the configured value. The [decision record](../L2/agentkit-design-decisions.md) explains why these cases differ.
