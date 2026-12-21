# Architecture

A [configuration](../../../src/agentkit/Agent.ts) holds instructions, greeting, initial messages and model builders. [Mapping](../../../src/agentkit/v3.ts) produces the provider and credential fields. Saving creates a server resource and returns a snapshot. A session can be started directly from either handle.

The [project client](../../../src/AgoraPoolClient.ts) binds credentials. [Session state](../../../src/agentkit/AgentSession.ts) tracks one execution. The [HTTP layer](../../../src/v3/transport.ts) owns transport concerns. Keep provider serialization out of the HTTP layer. Trace an invitation from `createSession` to the final HTTP request in [these tests](../../../tests/unit/agentkit/v3.test.ts).

See [why these boundaries exist](../L2/agentkit-design-decisions.md).
