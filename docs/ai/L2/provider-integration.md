# Provider integration

Read before adding a model, vendor option or early access route.

1. Check the [vendor adapters](../../../src/agentkit/vendors/) and existing model builders. Compare v2.21 additions against the actual v3 schema. Provider support and gateway entitlement are separate questions.
2. Put cascaded options under ASR, LLM or TTS. Realtime uses `pipeline.mode = realtime` and `pipeline.mllm`. Keep cascaded speech controls out of realtime. `mllm.vendor` accepts any non-empty string; Platform validates it.
3. Map secrets through `secretRef` for saved agents. Keep non-secret vendor options in provider parameters. Test managed, saved BYOK and inline credentials as applicable. Check both requests and redacted responses.
4. For an early access provider, add one rule to `RULES` in [preview-features.ts](../../../src/v3/preview-features.ts). The transport adds `agora-feature` to ephemeral starts only, and AgentKit refuses to save the configuration. Never put that header in provider `headers`, and never choose a host or region from the model. Remove the rule when the provider reaches production. See [early access providers](../../guides/preview-endpoint.md).

See [BYOK](../../guides/byok.md) and [realtime models](../../guides/mllm-flow.md).
