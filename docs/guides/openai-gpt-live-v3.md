# GPT Live v3

GPT Live targets `gpt-live-1` on `/v1/live/sessions` and is available through the production Conversational AI gateway.

<!-- snippet: fragment -->
```typescript
import { Agent, OpenAIGPTLive } from "agora-agents";

let agent = new Agent({ client }).withInstructions("You are a helpful assistant. Keep responses concise.").withMllm(new OpenAIGPTLive({
    apiKey: openaiKey,
    voice: "cedar",
    toolEnabled: true,
    outputIdleEndMs: 600,
    inputIdleEndMs: 1500,
    mcpServers: [{ name: "lookup", endpoint: "https://tools.example/mcp" }],
}));
```

## Request placement

The following fragment shows a saved agent using an MCP server. Supply the key through a secret reference. An ephemeral session can also use the key directly.

```json
{
  "pipeline": {
    "mode": "realtime",
    "mllm": {
      "vendor": "openai_gpt_live",
      "model": "gpt-live-1",
      "credential": {"mode": "byok", "fields": {"api_key": "$secrets.prod.openai"}},
      "params": {"voice": "cedar", "tool_enabled": true},
      "mcp_servers": [{
        "name": "lookup",
        "endpoint": "https://tools.example/mcp",
        "transport": "streamable_http"
      }]
    }
  }
}
```

## Silence and backend rollout

Use `withSilence` for cascaded agents. GPT Live handles endpointing internally.

## Preview-only options

The supplied backend contract marks custom voice objects, `responses_params`, and first-class context management as pending PR #1522. The SDK does not expose typed options for those fields. Use raw params only once your target backend supports that PR. Until then, context management is reachable via `session_params.context_management`.

`session_params` cannot override `model`, `delegation`, `audio`, `instructions`, `prompt`, or `input`; put modelled values in their dedicated options instead. Unknown session fields may still be rejected by the alpha API. Delegation and voice are fixed for a session: apply changes when creating a new session. See the [vendor reference](../reference/vendors.md) for every option and provider default.
