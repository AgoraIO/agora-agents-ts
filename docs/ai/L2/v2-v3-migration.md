# Migration checklist

Read before porting v2 code. Start with the [public migration guide](../../guides/v3-preview.md).

- Replace join payloads with an agent configuration and transport. Expose project resources directly. Do not retry rejected v3 requests against v2.
- Use `createSession` and retain the runtime ID returned by start. Keep RTC examples ephemeral. Show `await agent.save({ name: "Ada" })` as a separate one-time step outside the invitation handler.
- Move prompts, greetings and initial messages off the model. Remove legacy RTM switches and wildcard subscribers. Move labels and lifetime settings to the run.
- Use saved secret references for persisted BYOK configuration. Keep App Certificate authentication for RTC. Use REST customer keys for PSTN.
- For runtime message changes include the original system instruction if it must survive. Send complete replacement provider parameters. For saved agent patches preserve explicit null deletions.
- Test [direct session recovery](../../../tests/unit/agentkit/session-retrieval.test.ts), [bodyless stop](../../../tests/unit/AgoraPoolClient.test.ts), and [session actions and pipelines](../../../tests/unit/agentkit/v3-contract.test.ts). Use `say`/`speak`, `inject`, and `interrupt` for live session actions and `history()` to read the conversation (`think`, `getHistory`, and `getTurns` remain unsupported on Platform).
