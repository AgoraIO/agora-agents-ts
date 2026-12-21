import { describe, expect, it, vi } from "vitest";
import { buildV3Agent, savePatch, toV3Module } from "../../../src/agentkit/v3.js";
import {
    Agent,
    AgentSession,
    AgoraClient,
    AliyunLLM,
    Area,
    AresSTT,
    AzureOpenAIRealtime,
    CustomLLM,
    GeminiLive,
    GenericTTS,
    IdempotencyKeyConflictError,
    MiniMaxDuplexTTS,
    MiniMaxTTS,
    OpenAI,
    OpenAIGPTLive,
    OpenAIRealtime,
    OpenAITTS,
    PreconditionFailedError,
    SarvamTTS,
    SavedAgent,
    secretRef,
    TencentTTS,
    UnsupportedFieldError,
    V3Error,
    V3ValidationError,
} from "../../../src/index.js";
import type * as V3 from "../../../src/v3/types.js";

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", ETag: '"1"', "Agora-Request-Id": "req-1", ...headers },
    });
function setup(replies: Response[] = [], area: Area = Area.US) {
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => replies.shift() ?? reply({}));
    // The CN region has no default host.
    const v3 = area === Area.CN && { v3: { baseUrl: "https://cn.example" } };
    const client = new AgoraClient({ area, appId: "app", customerId: "id", customerSecret: "secret", fetch, ...v3 });
    return { client, fetch };
}
const call = (fetch: ReturnType<typeof vi.fn>, i = 0) => ({
    url: String(fetch.mock.calls[i][0]),
    init: fetch.mock.calls[i][1] as RequestInit,
});
const body = (fetch: ReturnType<typeof vi.fn>, i = 0) => JSON.parse(call(fetch, i).init.body as string);
const receipt = { agent_session_id: "a".repeat(32), channel: "room", start_ts: 1737111452 };
const session = (extra: Record<string, unknown> = {}) => ({
    agent_session_id: "a".repeat(32),
    agent_name: "Support",
    agent_id: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    status: "running",
    create_ts: 1737111452,
    start_ts: 1737111452,
    stop_ts: null,
    labels: { team: "support" },
    failure: null,
    ...extra,
});
const base = "https://agents.api.agora.io/v1/projects/app";

describe("session actions", () => {
    it("speaks, injects and interrupts with typed receipts", async () => {
        const { client, fetch } = setup([reply(receipt), reply(receipt), reply(receipt)]);
        const spoken = await client.sessions.speak({
            agentSessionId: "s1",
            text: "Your order is ready.",
            if_busy: "queue",
            interruption: "off",
        });
        expect(spoken).toEqual(receipt);
        expect(call(fetch).url).toBe(`${base}/sessions/s1:speak`);
        expect(call(fetch).init.method).toBe("POST");
        expect(body(fetch)).toEqual({ text: "Your order is ready.", if_busy: "queue", interruption: "off" });

        const injected: V3.SessionActionReceipt = await client.sessions.inject({
            agentSessionId: "s1",
            messages: [{ role: "user", content: "At the downtown store." }],
            if_busy: { listening: "merge", thinking: "queue", speaking: "queue" },
        });
        expect(injected.channel).toBe("room");
        expect(call(fetch, 1).url).toBe(`${base}/sessions/s1:inject`);
        expect(body(fetch, 1)).toEqual({
            messages: [{ role: "user", content: "At the downtown store." }],
            if_busy: { listening: "merge", thinking: "queue", speaking: "queue" },
        });

        await client.sessions.interrupt({ agentSessionId: "s1" });
        expect(call(fetch, 2).url).toBe(`${base}/sessions/s1:interrupt`);
        expect(call(fetch, 2).init.body).toBeUndefined();
    });

    it.each([
        [{ text: "   " }, "blank"],
        [{ text: "é".repeat(257) }, "512 UTF-8 bytes"],
        [{ text: "Hi", if_busy: "append" }, "if_busy"],
        [{ text: "Hi", interruption: "never" }, "interruption"],
        [{ text: "Hi", priority: "INTERRUPT" }, "priority"],
    ])("rejects invalid speak bodies locally: %j", async (request, message) => {
        const { client, fetch } = setup();
        expect(() => client.sessions.speak({ agentSessionId: "s1", ...(request as V3.SpeakActionRequest) })).toThrow(
            message,
        );
        expect(fetch).not.toHaveBeenCalled();
    });

    it.each([
        [{ messages: [] }, "exactly one"],
        [
            {
                messages: [
                    { role: "user", content: "a" },
                    { role: "user", content: "b" },
                ],
            },
            "exactly one",
        ],
        [{ messages: [{ role: "assistant", content: "Hi" }] }, "role must be user"],
        [{ messages: [{ role: "user", content: " " }] }, "blank"],
        [{ messages: [{ role: "user", content: "Hi" }], if_busy: { speaking: "merge" } }, "if_busy.speaking"],
        [{ messages: [{ role: "user", content: "Hi" }], if_busy: { other: "drop" } }, "other"],
        [{ messages: [{ role: "user", content: "Hi" }], if_busy: "merge" }, "if_busy"],
    ])("rejects invalid inject bodies locally: %j", async (request, message) => {
        const { client, fetch } = setup();
        expect(() =>
            client.sessions.inject({ agentSessionId: "s1", ...(request as unknown as V3.InjectActionRequest) }),
        ).toThrow(message);
        expect(fetch).not.toHaveBeenCalled();
    });

    it("propagates action conflicts with status, request ID and reason without retrying", async () => {
        const { client, fetch } = setup([reply({ detail: "Session is not running", reason: "TaskNotRunning" }, 409)]);
        const error = await client.sessions
            .speak({ agentSessionId: "s1", text: "Hi" }, { maxRetries: 3 })
            .catch((e: unknown) => e);
        expect(error).toBeInstanceOf(V3Error);
        expect(error).toMatchObject({
            statusCode: 409,
            reason: "TaskNotRunning",
            detail: "Session is not running",
            requestId: "req-1",
        });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("maps AgentSession say, inject and interrupt onto the session actions", async () => {
        const { client, fetch } = setup([reply(session(), 201), reply(receipt), reply(receipt), reply(receipt)]);
        const handle = new Agent({ client }).createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] });
        await expect(handle.say("too early")).rejects.toThrow("idle");
        await handle.start();
        expect(await handle.say("Hello", { ifBusy: "drop", interruption: "off" })).toEqual(receipt);
        await handle.inject("When can I collect my order?", { ifBusy: { listening: "merge" } });
        await handle.interrupt();
        const id = "a".repeat(32);
        expect(call(fetch, 1).url).toBe(`${base}/sessions/${id}:speak`);
        expect(body(fetch, 1)).toEqual({ text: "Hello", if_busy: "drop", interruption: "off" });
        expect(call(fetch, 2).url).toBe(`${base}/sessions/${id}:inject`);
        expect(body(fetch, 2)).toEqual({
            messages: [{ role: "user", content: "When can I collect my order?" }],
            if_busy: { listening: "merge" },
        });
        expect(call(fetch, 3).url).toBe(`${base}/sessions/${id}:interrupt`);
        expect(call(fetch, 3).init.body).toBeUndefined();
        await expect(handle.say("Hi", { interruptable: true } as never)).rejects.toBeInstanceOf(V3ValidationError);
        await expect(handle.think("Hi")).rejects.toThrow("inject");
    });

    it("controls a retrieved session by ID", async () => {
        const { client, fetch } = setup([reply(session()), reply(receipt)]);
        const retrieved = await AgentSession.get(client, "run");
        expect(retrieved.status).toBe("running");
        await retrieved.interrupt();
        expect(call(fetch, 1).url).toBe(`${base}/sessions/run:interrupt`);
    });

    it("exposes speak() as an alias for say() and tracks stopping on stop()", async () => {
        const { client, fetch } = setup([
            reply(session(), 201),
            reply(receipt),
            reply(session({ status: "stopping", start_ts: null })),
            reply(session({ status: "stopped", stop_ts: 1737111500 })),
        ]);
        const handle = new Agent({ client }).createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] });
        await handle.start();
        expect(await handle.speak("Short update.")).toEqual(receipt);
        expect(call(fetch, 1).url).toBe(`${base}/sessions/${"a".repeat(32)}:speak`);
        await handle.stop();
        expect(handle.status).toBe("stopping");
        await handle.getInfo();
        expect(handle.status).toBe("stopped");
    });
});

describe("write-only provider headers on update", () => {
    const stage = (vendor: string, extra = {}) => ({ vendor, credential: { mode: "managed" }, ...extra });
    const patch = (previous: object, desired: object) =>
        savePatch({ pipeline: previous } as never, { agent_name: "A", pipeline: desired } as never).pipeline as Record<
            string,
            any
        >;

    it("clears headers the new configuration does not set, only where the API has them", () => {
        const stages = { asr: stage("ares"), llm: stage("openai"), tts: stage("rime"), avatar: stage("akool") };
        const result = patch({ mode: "cascaded", ...stages }, { mode: "cascaded", ...stages });
        expect(result.llm.headers).toBeNull();
        expect(result.tts.headers).toBeNull();
        expect(result.asr).not.toHaveProperty("headers");
        expect(result.avatar).not.toHaveProperty("headers");
        const realtime = { mode: "realtime", mllm: stage("openai") };
        expect(patch(realtime, realtime).mllm.headers).toBeNull();
    });

    it("keeps headers that are set", () => {
        const next = { mode: "cascaded", llm: stage("custom", { headers: { "X-Team": "a" } }) };
        expect(patch({ mode: "cascaded", llm: stage("openai") }, next).llm.headers).toEqual({ "X-Team": "a" });
    });

    it("sends nothing for the stage left behind by a mode switch", () => {
        const result = patch(
            { mode: "cascaded", llm: stage("openai"), tts: stage("rime") },
            { mode: "realtime", mllm: stage("openai") },
        );
        expect(result).toEqual({ mode: "realtime", mllm: stage("openai") });
    });
});

describe("provider credentials", () => {
    it.each([
        ["an LLM", (agent: Agent) => agent.withTts(new OpenAITTS({ voice: "alloy" })), "llm. Add withLlm()."],
        ["a TTS", (agent: Agent) => agent.withLlm(new OpenAI({ model: "gpt-4o-mini" })), "tts. Add withTts()."],
        ["both", (agent: Agent) => agent.withStt(new AresSTT()), "llm, tts. Add withLlm() and withTts()."],
    ])("names a missing stage before any request: %s", async (_name, build, message) => {
        const { client, fetch } = setup();
        const agent = build(new Agent({ client }));
        const options = { channel: "room", agentUid: "1", remoteUids: ["2"] };
        for (const attempt of [async () => agent.save(), async () => agent.createSession(options)]) {
            const error = await attempt().catch((e: unknown) => e);
            expect(error).toBeInstanceOf(V3ValidationError);
            expect((error as Error).message).toBe(
                `A cascaded agent needs an LLM and a TTS vendor. Missing: ${message}`,
            );
        }
        expect(fetch).not.toHaveBeenCalled();
    });

    it("keeps the saved LLM when an update only changes the TTS", async () => {
        const saved = {
            agent_id: "a",
            agent_name: "A",
            create_ts: 1,
            pipeline: {
                mode: "cascaded",
                llm: { vendor: "openai", credential: { mode: "managed" } },
                tts: { vendor: "rime", credential: { mode: "byok" } },
            },
        };
        const { client, fetch } = setup([reply(saved), reply(saved)]);
        await new Agent({ client }).withTts(new OpenAITTS({ voice: "alloy" })).save({ agentId: "a" });
        const { pipeline } = body(fetch, 1);
        expect(pipeline.tts.vendor).toBe("openai");
        expect(pipeline).not.toHaveProperty("llm");
    });

    it("starts sessions with mainland China TTS vendors", async () => {
        for (const [tts, fields] of [
            [
                new TencentTTS({ appId: "app", secretId: "id", secretKey: "secret", voiceType: 1 }),
                { secret_id: "id", secret_key: "secret" },
            ],
            [new MiniMaxDuplexTTS({ key: "secret", model: "m", voiceSetting: { voice_id: "v" } }), { key: "secret" }],
        ] as const) {
            const { client, fetch } = setup([reply(session(), 201)], Area.CN);
            await new Agent({ client })
                .withLlm(new AliyunLLM({ apiKey: "k", model: "qwen-plus", url: "https://llm.example/v1" }))
                .withTts(tts as never)
                .createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] })
                .start();
            expect(body(fetch).agent.pipeline.tts.credential).toEqual({ mode: "byok", fields });
            expect(new Headers(fetch.mock.calls[0]![1]?.headers).has("agora-feature")).toBe(false);
        }
    });

    it.each([
        [
            new TencentTTS({ appId: "app", secretId: "id", secretKey: "secret", voiceType: 1 }),
            { secret_id: "id", secret_key: "secret" },
            { app_id: "app", voice_type: 1 },
        ],
        [
            new MiniMaxDuplexTTS({ key: "secret", model: "m", voiceSetting: { voice_id: "v" } }),
            { key: "secret" },
            { model: "m", voice_setting: { voice_id: "v" } },
        ],
    ])("keeps mainland China TTS credentials out of params", (tts, fields, params) => {
        const errors: string[] = [];
        const module = toV3Module(tts.toConfig(), "tts", errors);
        expect(errors).toEqual([]);
        expect(module.credential).toEqual({ mode: "byok", fields });
        expect(module.params).toEqual(params);
    });
});

describe("session lifecycle", () => {
    it("returns the created Session from both starts (201)", async () => {
        const created = session();
        const { client } = setup([reply(created, 201), reply({ ...created, agent_id: null, agent_name: "" }, 201)]);
        const transport = { type: "rtc" as const, channel: "room", uid: "1", subscribe_uids: ["2"] };
        const saved = await client.sessions
            .start({ agent_id: created.agent_id, transport, labels: { team: "support" } })
            .withRawResponse();
        expect(saved.rawResponse.status).toBe(201);
        expect(saved.data).toEqual(created);
        const inline = await client.sessions.startEphemeral({ agent: {}, transport });
        expect(inline).toMatchObject({ agent_id: null, agent_name: "", status: "running", stop_ts: null });
    });

    it("normalizes uppercase rollout statuses and missing nullable fields", async () => {
        const { client } = setup([reply({ agent_session_id: "s", status: "STARTING", create_ts: 5 }, 201)]);
        const transport = { type: "rtc" as const, channel: "room", subscribe_uids: ["2"] };
        expect(await client.sessions.start({ agent_id: "a", transport })).toEqual({
            agent_session_id: "s",
            status: "starting",
            create_ts: 5,
            stop_ts: null,
            failure: null,
        });
    });

    it("exposes structured failure and maps failed sessions to error", async () => {
        const failure = { code: "runtime_error", provider: "openai", message: "Provider failed", ts: 10 };
        const failed = session({ status: "failed", stop_ts: 10, failure });
        const { client } = setup([reply(failed), reply(failed)]);
        const retrieved = await AgentSession.get(client, "run");
        expect(retrieved.status).toBe("error");
        const info = await retrieved.getInfo();
        expect(info.failure).toEqual(failure);
        expect(info.stop_ts).toBe(10);
    });

    it("surfaces start idempotency-key conflicts as a typed conflict", async () => {
        const { client } = setup([reply({ detail: "Key reused", reason: "IdempotencyKeyConflict" }, 409)]);
        const handle = new Agent({ client }).createSession({
            channel: "room",
            agentUid: "1",
            remoteUids: ["2"],
            idempotencyKey: "start-1",
        });
        const error = await handle.start().catch((e: unknown) => e);
        expect(error).toBeInstanceOf(IdempotencyKeyConflictError);
        expect(error).toMatchObject({ statusCode: 409, reason: "IdempotencyKeyConflict", requestId: "req-1" });
        expect(handle.status).toBe("error");
    });

    it("serializes status filters as comma-separated values and sends no order", async () => {
        const page = { data: { count: 0, list: [] }, has_more: false, next_cursor: null };
        const { client, fetch } = setup([reply(page), reply(page), reply(page)]);
        await client.sessions.list({ status: ["running", "stopped"], limit: 200 });
        const url = new URL(call(fetch).url);
        expect(url.searchParams.get("status")).toBe("running,stopped");
        expect(url.searchParams.has("order")).toBe(false);
        await client.sessions.list({ status: "failed" });
        expect(new URL(call(fetch, 1).url).searchParams.get("status")).toBe("failed");
        for await (const _ of client.sessions.listAll({ status: ["idle"] })) {
        }
        expect(new URL(call(fetch, 2).url).searchParams.get("status")).toBe("idle");
        expect(() => client.sessions.list({ status: ["running,stopped"] as never })).toThrow("commas");
        await expect(client.sessions.list({ order: "create_ts.desc" } as never)).rejects.toThrow("order");
        await expect(client.sessions.list({}, { queryParams: { order: "create_ts.desc" } })).rejects.toThrow("order");
    });

    it("accepts 72-hour lifecycles and the RTC limits", async () => {
        const { client, fetch } = setup([reply(session(), 201)]);
        await new Agent({ client })
            .createSession({ channel: "c".repeat(64), agentUid: 2147483647, remoteUids: [1], maxDuration: 259200 })
            .start();
        expect(body(fetch).lifecycle).toEqual({ max_duration_ms: 259200000 });
        for (const options of [
            { channel: "c".repeat(65), remoteUids: ["2"] },
            { channel: "room", agentUid: 2147483648, remoteUids: [1] },
            { channel: "room", remoteUids: [2147483648] },
            { channel: "room", remoteUids: ["2"], maxDuration: 259201 },
        ])
            expect(() => new Agent({ client }).createSession(options)).toThrow(V3ValidationError);
    });
});

describe("realtime pipeline", () => {
    it("puts turn detection and silence on the realtime pipeline with the contract sensitivity values", async () => {
        const { client } = setup();
        const agent = buildV3Agent(
            new Agent({ client })
                .withMllm(
                    new GeminiLive({
                        apiKey: "k",
                        model: "gemini-3.1-flash-live-preview",
                        turnDetection: {
                            mode: "server_vad",
                            server_vad_config: {
                                start_of_speech_sensitivity: "START_SENSITIVITY_HIGH",
                                end_of_speech_sensitivity: "END_SENSITIVITY_LOW",
                            },
                        } as never,
                    }),
                )
                .withSilence({ timeoutMs: 5000, action: "speak", content: "Still there?" }).config,
            {},
            "Realtime",
        );
        expect(agent.pipeline).toMatchObject({
            mode: "realtime",
            turn_detection: {
                type: "server_vad",
                start_of_speech_sensitivity: "high",
                end_of_speech_sensitivity: "low",
            },
            silence_config: { enabled: true, timeout_ms: 5000, action: "speak", content: "Still there?" },
        });
        expect((agent.pipeline as V3.RealtimePipeline).mllm).not.toHaveProperty("turn_detection");
        expect((agent.pipeline as V3.RealtimePipeline).mllm).not.toHaveProperty("silence_config");
    });

    it("maps Agora VAD speaking interruption, MLLM headers, max history and HTTP options", async () => {
        const { client, fetch } = setup([reply(session(), 201)]);
        await new Agent({ client })
            .withMllm(
                new OpenAIRealtime({
                    apiKey: "k",
                    model: "gpt-realtime",
                    headers: { "X-Trace": "abc" },
                    maxHistory: 64,
                    turnDetection: { type: "agora_vad", speaking_interrupt_duration_ms: 200, threshold: 0.5 } as never,
                }),
            )
            .createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] })
            .start();
        const pipeline = body(fetch).agent.pipeline;
        expect(pipeline.mllm).toMatchObject({ headers: { "X-Trace": "abc" }, max_history: 64 });
        expect(pipeline.turn_detection).toEqual({
            type: "agora_vad",
            speaking_interrupt_duration_ms: 200,
            threshold: 0.5,
        });
        const gemini = buildV3Agent(
            new Agent({ client }).withMllm(
                new GeminiLive({ apiKey: "k", model: "gemini-live", httpOptions: { api_version: "v1beta" } }),
            ).config,
            {},
            "Gemini",
        );
        expect((gemini.pipeline as V3.RealtimePipeline).mllm.params?.http_options).toEqual({ api_version: "v1beta" });
        const gptLive = new OpenAIGPTLive({ apiKey: "k", headers: { "X-Meta": "1" } }).toConfig();
        expect(gptLive.headers).toEqual({ "X-Meta": "1" });
        expect(gptLive.params).not.toHaveProperty("headers");
        expect(new OpenAIGPTLive({ apiKey: "k", headers: '{"X-Meta":"1"}' }).toConfig().params?.headers).toBe(
            '{"X-Meta":"1"}',
        );
    });

    it("rejects out-of-contract realtime values before HTTP", () => {
        const { client } = setup();
        for (const vendor of [
            new AzureOpenAIRealtime({ apiKey: "k", url: "wss://example.com/rt", maxHistory: 0 }),
            new OpenAIRealtime({
                apiKey: "k",
                turnDetection: { type: "server_vad", start_of_speech_sensitivity: "medium" } as never,
            }),
            new OpenAIRealtime({ apiKey: "k", turnDetection: { type: "agora_vad", threshold: 1 } as never }),
        ])
            expect(() => buildV3Agent(new Agent({ client }).withMllm(vendor).config, {}, "A")).toThrow(
                UnsupportedFieldError,
            );
        expect(() =>
            buildV3Agent(
                new Agent({ client }).withMllm(new OpenAIRealtime({ apiKey: "k" })).withTurnDetection({}).config,
                {},
                "A",
            ),
        ).toThrow(UnsupportedFieldError);
    });

    it("keeps the pipeline optional and non-nullable", async () => {
        const { client, fetch } = setup([reply({ agent_id: "a", agent_name: "A" }, 201)]);
        await new Agent({ client }).save({ name: "Managed" });
        expect(body(fetch)).not.toHaveProperty("pipeline");
        const previous = {
            agent_id: "a",
            agent_name: "A",
            create_ts: 1,
            update_ts: 1,
            pipeline: { mode: "cascaded", llm: { vendor: "openai", credential: { mode: "managed" } } },
        } as V3.AgentResponse;
        expect(savePatch(previous, { agent_name: "A" })).not.toHaveProperty("pipeline");
        for (const badPipeline of [null, {}]) {
            await expect(client.agents.create({ agent_name: "A", pipeline: badPipeline as never })).rejects.toThrow(
                "pipeline",
            );
            await expect(
                client.agents.update({ id: "a", ifMatch: '"1"', pipeline: badPipeline as never }),
            ).rejects.toThrow("pipeline");
            await expect(
                client.sessions.startEphemeral({
                    agent: { pipeline: badPipeline as never },
                    transport: { type: "rtc", channel: "room", subscribe_uids: ["2"] },
                }),
            ).rejects.toThrow("pipeline");
        }
        await expect(
            client.agents.create({
                agent_name: "A",
                pipeline: {
                    mode: "realtime",
                    mllm: {
                        vendor: "openai",
                        credential: { mode: "byok", fields: { api_key: "$secrets.a.b" } },
                        turn_detection: { type: "server_vad" },
                    },
                } as never,
            }),
        ).rejects.toThrow("pipeline.mllm");
        await expect(
            client.sessions.update({
                agentSessionId: "s1",
                agent: {
                    overrides: { pipeline: { mllm: { params: { http_options: { api_version: "v1beta" } } as never } } },
                },
            }),
        ).rejects.toThrow("Immutable");
        await expect(
            client.sessions.update({
                agentSessionId: "s1",
                agent: { overrides: { pipeline: { mllm: { params: { unknown_flag: true } as never } } } },
            }),
        ).rejects.toThrow("Unsupported realtime session parameter");
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("replaces turn and silence settings when switching pipeline modes", () => {
        const previous = {
            agent_id: "a",
            agent_name: "A",
            create_ts: 1,
            update_ts: 1,
            pipeline: {
                mode: "cascaded",
                llm: { vendor: "openai", credential: { mode: "managed" } },
                turn_detection: { start_of_speech: { type: "vad" } },
                silence_config: { enabled: true, timeout_ms: 1000, action: "speak", content: "Hi" },
            },
        } as V3.AgentResponse;
        const realtime = {
            agent_name: "A",
            pipeline: {
                mode: "realtime" as const,
                mllm: {
                    vendor: "openai" as const,
                    credential: { mode: "byok" as const, fields: { api_key: "$secrets.a.b" } },
                },
                turn_detection: { type: "server_vad" as const },
            },
        };
        const patch = savePatch(previous, realtime);
        expect(patch.pipeline).toMatchObject({
            mode: "realtime",
            turn_detection: { type: "server_vad" },
            silence_config: null,
        });
        expect(patch.pipeline).not.toHaveProperty("llm");
        const sameMode = savePatch({ ...previous, pipeline: realtime.pipeline } as unknown as V3.AgentResponse, {
            agent_name: "A",
            pipeline: { ...realtime.pipeline, turn_detection: { type: "semantic_vad" as const } },
        });
        expect(sameMode.pipeline?.turn_detection).toEqual({ type: "semantic_vad" });
    });
});

describe("cascaded providers", () => {
    it("saves custom LLM, generic HTTP TTS, ARES keywords, Sarvam bulbul:v3 and MiniMax speed", async () => {
        const { client, fetch } = setup([reply({ agent_id: "a", agent_name: "A" }, 201)]);
        await new Agent({ client })
            .withStt(new AresSTT({ keywords: ["Agora"] }))
            .withLlm(
                new CustomLLM({
                    apiKey: secretRef("prod", "llm"),
                    url: "https://llm.example.com/v1/chat/completions",
                    model: "my-model",
                }),
            )
            .withTts(
                new GenericTTS({
                    url: "https://tts.example.com/v1/audio/speech",
                    apiKey: secretRef("prod", "tts"),
                    model: "tts",
                    voice: "alloy",
                    responseFormat: "pcm",
                }),
            )
            .save({ name: "A" });
        const pipeline = body(fetch).pipeline;
        expect(pipeline.asr).toMatchObject({ vendor: "ares", params: { keywords: ["Agora"] } });
        expect(pipeline.llm).toMatchObject({
            vendor: "custom",
            url: "https://llm.example.com/v1/chat/completions",
            credential: { mode: "byok", fields: { api_key: "$secrets.prod.llm" } },
        });
        expect(pipeline.tts).toMatchObject({
            vendor: "generic_http",
            url: "https://tts.example.com/v1/audio/speech",
            credential: { mode: "byok", fields: { api_key: "$secrets.prod.tts" } },
        });
        expect(
            new SarvamTTS({ key: "k", speaker: "shubh", targetLanguageCode: "en-IN" }).toConfig().params,
        ).toMatchObject({ model: "bulbul:v3" });
        expect(
            (new MiniMaxTTS({ model: "speech_2_6_turbo", voiceId: "v" }).toConfig().params as Record<string, any>)
                .voice_setting.speed,
        ).toBe(1);
    });
});

describe("numbers and campaigns", () => {
    it("assigns inbound agents by agent_id with millisecond limits and transfer rules", async () => {
        const number = { number_id: "n1", number: "+12025550123", create_ts: 1 };
        const { client, fetch } = setup([reply({ agent_id: "a", agent_name: "A" }), reply(number), reply(number)]);
        const saved = await SavedAgent.get(client, "a");
        await saved.assignNumber("n1", {
            maxCallDurationMs: 1800000,
            callPolicy: {
                transfer_enabled: true,
                transfer: [{ to: "+14155550100", condition: "The caller asks for a person.", mode: "refer" }],
            },
        });
        expect(body(fetch, 2)).toEqual({
            inbound: {
                agent_id: "a",
                call_policy: {
                    max_call_duration_ms: 1800000,
                    transfer_enabled: true,
                    transfer: [{ to: "+14155550100", condition: "The caller asks for a person.", mode: "refer" }],
                },
            },
        });
        await expect(saved.assignNumber("n1", { maxCallDurationMs: 1000, maxCallDurationSeconds: 1 })).rejects.toThrow(
            "not both",
        );
    });

    it("sends non-E.164 contacts, schedule windows and timezone unchanged", async () => {
        const { client, fetch } = setup();
        await client.campaigns.create({
            name: "renewals",
            agent_id: "a",
            transport: {
                type: "telephony",
                from: ["n1"],
                call_policy: { max_call_duration_ms: 600000, transfer_enabled: false },
            },
            contacts: [{ phone: "10086" }, { phone: "ext-1234" }, { phone: "+12025550123" }],
            schedule: {
                mode: "scheduled",
                timezone: "America/New_York",
                start: "2026-11-02T09:00",
                end: "2026-11-13T17:00",
                days: [{ weekday: "mon", ranges: [{ start: "09:00", end: "12:00" }] }],
            },
        });
        expect(body(fetch)).toMatchObject({
            contacts: [{ phone: "10086" }, { phone: "ext-1234" }, { phone: "+12025550123" }],
            schedule: { timezone: "America/New_York", days: [{ weekday: "mon" }] },
            transport: { call_policy: { max_call_duration_ms: 600000 } },
        });
    });

    it("unassignNumber rechecks inbound ownership and never sends a second PATCH after reassignment", async () => {
        const { client, fetch } = setup([
            reply({ agent_id: "agent-a", agent_name: "A" }),
            reply({ number_id: "n1", number: "+12025550123", create_ts: 1, inbound: { agent_id: "agent-a" } }, 200, {
                ETag: '"e1"',
            }),
            reply({ reason: "PreconditionFailed", detail: "stale" }, 412),
            reply({ number_id: "n1", number: "+12025550123", create_ts: 1, inbound: { agent_id: "agent-b" } }, 200, {
                ETag: '"e2"',
            }),
        ]);
        const saved = await SavedAgent.get(client, "agent-a");
        await expect(saved.unassignNumber("n1")).rejects.toBeInstanceOf(PreconditionFailedError);
        const methods = fetch.mock.calls.map(([, init]) => (init?.method ?? "GET").toUpperCase());
        expect(methods).toEqual(["GET", "GET", "PATCH", "GET"]);

        // Initial GET already shows another owner -> 0 PATCHes.
        const initial = setup([
            reply({ agent_id: "agent-a", agent_name: "A" }),
            reply({ number_id: "n1", number: "+12025550123", create_ts: 1, inbound: { agent_id: "agent-b" } }, 200, {
                ETag: '"e2"',
            }),
        ]);
        const saved2 = await SavedAgent.get(initial.client, "agent-a");
        await expect(saved2.unassignNumber("n1")).rejects.toBeInstanceOf(PreconditionFailedError);
        const initialMethods = initial.fetch.mock.calls.map(([, init]) => (init?.method ?? "GET").toUpperCase());
        expect(initialMethods).toEqual(["GET", "GET"]);
    });

    it("treats mllm.vendor as an extensible string while rejecting blank vendors", async () => {
        const { client, fetch } = setup([
            reply({ agent_session_id: "s1", status: "running", create_ts: 1 }, 201),
            reply(
                {
                    agent_id: "a1",
                    agent_name: "Rime Agent",
                    create_ts: 1,
                    update_ts: 1,
                    pipeline: {
                        mode: "realtime",
                        mllm: { vendor: "soniox", credential: { mode: "byok" }, model: "omnio-v1" },
                    },
                },
                201,
            ),
        ]);
        await client.sessions.startEphemeral({
            agent: {
                instructions: "Help the caller.",
                pipeline: {
                    mode: "realtime",
                    mllm: {
                        vendor: "rime",
                        url: "wss://prism.api.rime.ai/v1/realtime",
                        credential: { mode: "byok", fields: { api_key: "rime-inline-key" } },
                        params: { voice: "aurora" },
                    },
                    turn_detection: { type: "server_vad" },
                },
            },
            transport: { type: "rtc", channel: "support", uid: "1002", subscribe_uids: ["1001"] },
        });
        expect(body(fetch, 0).agent.pipeline.mllm).toMatchObject({
            vendor: "rime",
            url: "wss://prism.api.rime.ai/v1/realtime",
            params: { voice: "aurora" },
        });

        const saved = await client.agents.create({
            agent_name: "Soniox Agent",
            pipeline: {
                mode: "realtime",
                mllm: {
                    vendor: "soniox",
                    model: "omnio-v1",
                    url: "wss://interactions-rt.soniox.com/v1/interactions-websocket",
                    credential: { mode: "byok", fields: { custom_token: "$secrets.prod.soniox" } },
                },
            },
        });
        expect((saved.pipeline as V3.ResolvedRealtimePipeline).mllm.vendor).toBe("soniox");
        expect(body(fetch, 1).pipeline.mllm).toMatchObject({
            vendor: "soniox",
            model: "omnio-v1",
            credential: { mode: "byok", fields: { custom_token: "$secrets.prod.soniox" } },
        });

        await expect(
            client.agents.create({
                agent_name: "Blank Vendor",
                pipeline: {
                    mode: "realtime",
                    mllm: {
                        vendor: "   ",
                        credential: { mode: "byok", fields: { api_key: "$secrets.prod.k" } },
                    },
                },
            }),
        ).rejects.toThrow("Invalid realtime pipeline");
    });
});
