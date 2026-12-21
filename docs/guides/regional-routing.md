---
sidebar_position: 4
title: Area and Endpoint
description: What the client area controls and how to change the API endpoint.
---

# Area and Endpoint

`area` selects the API region and the default ASR vendor. It is optional and defaults to `Area.US`. `Area.US`, `Area.EU` and `Area.AP` all use the global API at `https://agents.api.agora.io`.

## Mainland China

The v3 API isn't available in mainland China yet. Use SDK v2.21 for the CN region. You can create a client with `Area.CN`, but its requests throw `V3ConfigurationError` before anything is sent, unless you [set a base URL](#change-the-endpoint).

## Area enum

```typescript
import { Area } from 'agora-agents';
```

| Value | Area |
|---|---|
| `Area.US` | United States (west + east) |
| `Area.EU` | Europe (west + central) |
| `Area.AP` | Asia-Pacific (southeast + northeast) |
| `Area.CN` | Mainland China. Not available in v3 yet |

Pass the area when creating the client:

```typescript
import { AgoraClient, Area } from 'agora-agents';

const client = new AgoraClient({
  area: Area.EU,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});
```

## Vendor classes

Import any supported vendor class and pass it to `.withStt()`, `.withLlm()`, `.withTts()`, or `.withMllm()`. `client.area` does not restrict explicit provider choice, and it also determines the default ASR vendor when `.withStt()` is omitted:

- `Area.CN` defaults to `FengmingSTT`
- all other areas default to `AresSTT`

| Typical global providers | Typical CN providers |
|---|---|
| `DeepgramSTT`, `OpenAI`, `MiniMaxTTS`, `AzureOpenAIRealtime`, `GenericTTS`, … | `FengmingSTT`, `AliyunLLM`, `MiniMaxCNTTS`, `QwenOmni`, `GenericTTS`, … |

See the tables below for the full catalog. You may combine any explicit vendor with any `client.area`.
`GenericTTS` is included in both the exported `GlobalTtsVendor` and `CNTtsVendor` types.
MLLM helpers retain their region in the exported `GlobalMllmVendor` and `CNMllmVendor` types: Azure is global and Qwen Omni is CN.

Global client example:

```typescript
import { AgoraClient, Agent, Area, DeepgramSTT, MiniMaxTTS, OpenAI } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
});

const agent = new Agent({
  client,
  turnDetection: { language: 'en-US' },
})
  .withStt(new DeepgramSTT({ model: 'nova-3', language: 'en-US' }))
  .withLlm(new OpenAI({ model: 'gpt-4o-mini' }))
  .withTts(new MiniMaxTTS({ model: 'speech-2.6-turbo', voiceId: 'English_captivating_female1' }));

const session = agent.createSession({
  name: `conversation-${Date.now()}`,
  channel: `demo-channel-${Date.now()}`,
  agentUid: '1001',
  remoteUids: ['<END_USER_UID>'], // Replace with the UID your end user joins with
});
```

CN client example. It needs a v3 base URL, because the v3 API isn't available in mainland China yet:

```typescript
import { AgoraClient, Agent, Area, AliyunLLM, FengmingSTT, MiniMaxCNTTS } from 'agora-agents';

const client = new AgoraClient({
  area: Area.CN,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
  v3: { baseUrl: 'https://your-assigned-gateway.example' },
});

const agent = new Agent({
  client,
  turnDetection: { language: 'zh-CN' },
})
  .withStt(new FengmingSTT())
  .withLlm(new AliyunLLM({
    url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    model: 'qwen-plus',
  }))
  .withTts(new MiniMaxCNTTS({
    key: process.env.MINIMAX_API_KEY!,
    model: 'speech-01-turbo',
    voiceSetting: { voice_id: 'female-shaonv' },
    audioSetting: { sample_rate: 16000 },
  }));

const session = agent.createSession({
  name: `conversation-${Date.now()}`,
  channel: `demo-channel-${Date.now()}`,
  agentUid: '1001',
  remoteUids: ['<END_USER_UID>'], // Replace with the UID your end user joins with
});
```

## Change the endpoint

Set `v3.baseUrl` or `AGORA_AGENTS_V3_BASE_URL` only when Agora assigns your project another gateway. The option takes precedence. Use an origin without a path; the SDK adds the API path:

```typescript
import { AgoraClient, Area } from 'agora-agents';

const client = new AgoraClient({
  area: Area.US,
  appId: 'your-app-id',
  appCertificate: 'your-app-certificate',
  v3: { baseUrl: 'https://your-assigned-gateway.example' },
});
```

`client.nextRegion()`, `client.selectBestDomain()`, `client.getCurrentURL()` and `client.pool` belong to the legacy domain pool. They do not affect Platform requests, so do not use them for failover.
