# Interfaces

| Intent | TypeScript expression |
| --- | --- |
| Save once | `await agent.save({ name: "Ada" })` |
| Refresh by saved agent ID | `await SavedAgent.get(client, id)` |
| Read the current snapshot locally | `saved.data` |
| Retrieve a session handle | `await AgentSession.get(client, sessionId)` |
| Read status directly | `await client.sessions.get({ agentSessionId: sessionId })` |
| Request a stop | `await client.sessions.stop({ agentSessionId: sessionId })` |

Expressions assume an authenticated project client. Handle errors and persist the two IDs separately. See the [resource reference](../../reference/v3.md) and [session notes](../L2/session-lifecycle.md).
