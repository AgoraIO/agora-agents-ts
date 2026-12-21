---
sidebar_position: 1
title: Architecture
description: How the TypeScript SDK layers are structured and when to use each.
---

# Architecture

The SDK is built in three layers: a hand-written AgentKit layer on top of a client wrapper and generated REST resources.

```
┌──────────────────────────────────────────────────────────┐
│                    Developer API                         │
│  Agent  ·  AgentSession  ·  Vendors  ·  Token helpers    │  ← agentkit/ (hand-written)
├──────────────────────────────────────────────────────────┤
│               AgoraClient / Pool                         │  ← AgoraPoolClient (hand-written)
├──────────────────────────────────────────────────────────┤
│                  v3 REST resources                       │
│  client.agents  ·  client.sessions  ·  Type system       │  ← generated, do not edit
└──────────────────────────────────────────────────────────┘
```

## When to use each layer

| Use case | Layer | Entry point |
|---|---|---|
| Start a voice agent with typed vendor config | AgentKit | `new Agent({ client }).withLlm().withTts().withStt()` |
| Manage session lifecycle and events | AgentKit | `session.start()`, `session.stop()`, `session.on()` |
| Auto-generate RTC/ConvoAI tokens | AgentKit | App-credentials auth mode, `generateRtcToken()` |
| Access a new API endpoint not yet in the agentkit | Raw client | `client.sessions`, `client.campaigns` |
| Build inline session requests | Raw client | `client.sessions.startEphemeral({ agent, transport })` |
| Use advanced `mllm` or vendor params not in typed classes | Raw client | Pass raw config objects directly |

## What Fern generates vs. what is hand-written

**Generated**:
- `src/v3/`: the resources, types and validators, from `src/v3/openapi.json`
- `src/api/`: the v2 request types, from Fern. `reference.md` describes the v2 clients

**Hand-written**:
- `AgoraPoolClient.ts` — `AgoraClient` with the Platform endpoint and three auth modes
- `agentkit/Agent.ts` — immutable builder pattern with phantom-type avatar safety
- `agentkit/AgentSession.ts` — state machine, events, lifecycle methods
- `agentkit/vendors/` — typed vendor classes for all LLM, TTS, STT, MLLM, and Avatar providers
- `agentkit/token.ts` — RTC and ConvoAI token generation
- `core/domain/index.ts` — `Area` enum, `Pool` class, DNS-based domain selection

See the [v3 API reference](../reference/v3.md) for the REST layer.
