# Session lifecycle

Read when changing start, stop or recovery.

| Operation | Identity and body |
| --- | --- |
| POST `/sessions/ephemeral` | Inline `agent` and `transport` (201 `Session`) |
| POST `/sessions` | Saved `agent_id` and `transport` (201 `Session`) |
| GET `/sessions/{agent_session_id}` | Read the individual run (`Session`) |
| POST `/sessions/{agent_session_id}:stop` | No body. Returns the `Session` (`stopping` or `stopped`). |
| POST `/sessions/{agent_session_id}:speak` | `{ text, if_busy?, interruption? }` -> `SessionActionReceipt` |
| POST `/sessions/{agent_session_id}:inject` | `{ messages: [{ role: "user", content }], if_busy?, interruption? }` -> `SessionActionReceipt` |
| POST `/sessions/{agent_session_id}:interrupt` | No body. Returns `SessionActionReceipt`. |
| GET `/sessions/{agent_session_id}/history` | No body. Returns `SessionHistory` (`status`, optional `start_ts` in seconds, `items: HistoryMessage[]`). |

Use `await AgentSession.get(client, sessionId)` to resume control after restart. If the ID is known, `await client.sessions.stop({ agentSessionId: sessionId })` needs no preceding list or get. A local stop transition or a successful response can precede remote completion. The returned status may be `stopping`. Poll by ID if completion matters. Check status casing at the adapter boundary. Preserve 404 and 409 reasons. A timeout does not establish completion.

For an unknown ID, narrow the list by channel, status and start time and follow opaque cursors. Phone sessions have no RTC channel. Never stop the first result on a name match. Reconcile an ambiguous start before retrying and reuse its idempotency key.

Keep labels on the session or individual call. Set audio scenario, encryption and geofence only on RTC. Pass exactly one subscriber. AgentKit idle and maximum durations are seconds. The wire uses milliseconds. Graceful stop is off when omitted. Supplying options enables it by default. Preserve explicit false and zero milliseconds. Omit retention to keep 30 days. Explicit `none` disables extraction.

`AgentSession.history()` needs only a session ID, so it works on retrieved handles and leaves liveness to the server. Today only running sessions return history (`409 TaskNotRunning` otherwise, `403 HistoryDisabled` with retention `none`). Keep `status` as `SessionStatus` and keep unknown response fields so retained history for `stopped` and `failed` sessions needs no SDK change. Treat each read as a replacement view.

See the [stop request test](../../../tests/unit/AgoraPoolClient.test.ts) and [retrieval test](../../../tests/unit/agentkit/session-retrieval.test.ts), and the [history test](../../../tests/unit/agentkit/session-history.test.ts).
