import { describe, expect, it, vi } from "vitest";
import { buildV3Agent, saveAgent, savePatch } from "../../../src/agentkit/v3.js";
import {
    AzureOpenAIRealtime,
    GeminiLive,
    OpenAIGPTLive,
    VertexAI,
    XaiGrok,
} from "../../../src/agentkit/vendors/mllm.js";
import {
    Agent,
    AgentSession,
    AgoraClient,
    Anthropic,
    Area,
    DeepgramSTT,
    OpenAI,
    OpenAIRealtime,
    OpenAITTS,
    PreconditionFailedError,
    SavedAgent,
    type SaveOptions,
    SecretRefNotSupportedError,
    secretRef,
    UnsupportedFieldError,
    UnsupportedSessionOperationError,
} from "../../../src/index.js";
import type * as V3 from "../../../src/v3/types.js";
import { cascadedAgent, stages, wireStages } from "./cascaded.js";

const response = (body: unknown, status = 200, tag = '"v1"') =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", ETag: tag, "Agora-Request-Id": "req-test" },
    });
function setup(replies: Response[] = []) {
    const fetch = vi.fn(async () => replies.shift() ?? response({}));
    const client = new AgoraClient({
        area: Area.US,
        appId: "app",
        customerId: "id",
        customerSecret: "secret",
        fetch,
        v3: { baseUrl: "https://staging.test", headers: { "X-Test-Context": "test" } },
    });
    return { client, fetch };
}
const saved = (extra = {}) => ({ agent_id: "agent-1", agent_name: "Test", create_ts: 1, update_ts: 2, ...extra });
const number = (id = "num-1", phone = "+12025550123") => ({ number_id: id, number: phone, create_ts: 1 });
const page = (list: unknown[], cursor: string | null = null) => ({
    data: { count: list.length, list },
    has_more: !!cursor,
    next_cursor: cursor,
});
const request = (fetch: ReturnType<typeof vi.fn>, index = 0) => ({
    url: String(fetch.mock.calls[index][0]),
    init: fetch.mock.calls[index][1] as RequestInit,
});
const body = (fetch: ReturnType<typeof vi.fn>, index = 0) => JSON.parse(request(fetch, index).init.body as string);

describe("v3 preview", () => {
    it("shares transport/auth, injects project, encodes paths and exposes raw headers", async () => {
        const { client, fetch } = setup([response(saved())]);
        const result = await client.agents.get({ id: "a/b" }).withRawResponse();
        expect(result.data.agent_id).toBe("agent-1");
        expect(result.rawResponse.headers.get("etag")).toBe('"v1"');
        const r = request(fetch);
        expect(r.url).toBe("https://staging.test/conversational-ai/v1/projects/app/agents/a%2Fb");
        expect(new Headers(r.init.headers).get("authorization")).toBe("Basic aWQ6c2VjcmV0");
        expect(new Headers(r.init.headers).get("x-test-context")).toBe("test");
        expect(() => client.agents.get({ id: " " })).toThrow("must not be empty");
    });
    it("pages through results and rejects repeated cursors", async () => {
        const { client, fetch } = setup([response(page([number()], "next")), response(page([number("num-2")]))]);
        const results = [];
        for await (const n of client.numbers.listAll({ limit: 100 })) results.push(n.number_id);
        expect(results).toEqual(["num-1", "num-2"]);
        expect(request(fetch, 1).url).toContain("cursor=next");
        const broken = setup([response(page([], "same")), response(page([], "same"))]);
        await expect(async () => {
            for await (const _ of broken.client.agents.listAll()) {
            }
        }).rejects.toThrow("cursor");
    });
    it("implements every resource operation with the right method and headers", async () => {
        const { client, fetch } = setup();
        await client.agents.create({ agent_name: "A" });
        await client.agents.list();
        await client.agents.get({ id: "a" });
        await client.agents.update({ id: "a", ifMatch: '"1"', instructions: null });
        await client.agents.delete({ id: "a" });
        await client.secrets.create({ name: "s", secrets: { key: "value" } });
        await client.secrets.list();
        await client.secrets.get({ name: "s" });
        await client.secrets.update({ name: "s", secrets: { key: null } });
        await client.secrets.replace({ name: "s", ifMatch: '"1"', secrets: { key: "new" } });
        await client.secrets.delete({ name: "s", ifMatch: '"1"' });
        await client.secrets.setKey({ name: "s", key: "k", value: "new", ifNoneMatch: "*" });
        await client.secrets.deleteKey({ name: "s", key: "k" });
        await client.numbers.create({ number: "+12025550123" });
        await client.numbers.list();
        await client.numbers.get({ id: "n" });
        await client.numbers.update({ id: "n", ifMatch: '"1"', inbound: { agent_id: null } });
        await client.numbers.delete({ id: "n" });
        await client.sessions.list({ status: "RUNNING", started_after: 1 });
        await client.sessions.get({ agentSessionId: "session" });
        expect(fetch).toHaveBeenCalledTimes(20);
        expect(fetch.mock.calls.map((_, i) => request(fetch, i).init.method)).toEqual([
            "POST",
            "GET",
            "GET",
            "PATCH",
            "DELETE",
            "POST",
            "GET",
            "GET",
            "PATCH",
            "PUT",
            "DELETE",
            "PUT",
            "DELETE",
            "POST",
            "GET",
            "GET",
            "PATCH",
            "DELETE",
            "GET",
            "GET",
        ]);
        expect(new Headers(request(fetch, 11).init.headers).get("If-None-Match")).toBe("*");
        expect(body(fetch, 11)).toEqual({ value: "new" });
        expect(body(fetch, 3)).toEqual({ instructions: null });
    });
    it("does not retry creates or conflicting writes and exposes latest", async () => {
        const { client, fetch } = setup([response({ reason: "PreconditionFailed" }, 412), response(saved())]);
        const error = await client.agents.update({ id: "a", ifMatch: "stale" }).catch((e) => e);
        expect(error).toBeInstanceOf(PreconditionFailedError);
        expect(error.requestId).toBe("req-test");
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(await error.latest()).toMatchObject({ agent_id: "agent-1" });
        const create = setup([response({ reason: "Internal" }, 500)]);
        await expect(create.client.agents.create({ agent_name: "A" })).rejects.toMatchObject({ statusCode: 500 });
        expect(create.fetch).toHaveBeenCalledTimes(1);
    });
    it("replaces initial history without changing the original agent or its instructions", async () => {
        const { client, fetch } = setup([response(saved(), 201), response(saved(), 201)]);
        const history = [{ role: "user" as const, content: "First" }];
        const original = new Agent({ client, instructions: "Help" }).withMessages(history);
        history[0].content = "Changed";
        const next = original.withMessages([{ role: "assistant", content: "Second" }]);
        await next.save({ name: "Next" });
        await next.withMessages([]).save({ name: "Cleared" });
        const first = original.withLlm(new OpenAI({ model: "gpt-4o-mini", maxHistory: 12 }));
        const switched = first.withLlm(
            new Anthropic({
                model: "claude-3-5-sonnet-20241022",
                apiKey: "key",
                url: "https://api.anthropic.com/v1/messages",
                headers: { "anthropic-version": "2023-06-01" },
                maxTokens: 1024,
            }),
        );
        expect(first.config.llm?.max_history).toBe(12);
        expect(switched.config.llm?.max_history).toBeUndefined();
        expect(switched.messages).toEqual(original.messages);
        expect(switched.config.llm).not.toHaveProperty("messages");
        expect(original.messages).toEqual([{ role: "user", content: "First" }]);
        expect(body(fetch)).toMatchObject({
            instructions: "Help",
            messages: [{ role: "assistant", content: "Second" }],
        });
        expect(body(fetch, 1)).toMatchObject({ instructions: "Help", messages: [] });
        expect(() => original.withMessages([{ role: "system", content: "Override" }] as never)).toThrow(
            /withInstructions/,
        );
    });

    it("saves immutable variables, credentials, messages and cascaded modules", async () => {
        const { client, fetch } = setup([response(saved(), 201)]);
        const base = cascadedAgent({ client })
            .withMessages([{ role: "user", content: "Hello" }])
            .withLlm(
                new OpenAI({
                    model: "gpt-4o-mini",
                    url: "https://api.openai.com/v1/chat/completions",
                    apiKey: secretRef("prod", "llm"),
                    failureMessage: "Please try again.",
                    maxHistory: 12,
                }),
            )
            .withStt(new DeepgramSTT({ apiKey: secretRef("prod", "asr"), model: "nova-3" }));
        const agent = base
            .withInstructions("Old")
            .withInstructions("Help")
            .withVariable("outcome", { type: "bool", extract: true, description: "Resolved?" });
        const handle = await agent.save({ name: "Test" });
        expect(handle.id).toBe("agent-1");
        expect(body(fetch).pipeline.llm.failure_message).toBe("Please try again.");
        expect(body(fetch)).not.toHaveProperty("failure_message");
        expect(body(fetch).pipeline.llm.max_history).toBe(12);
        expect(body(fetch)).not.toHaveProperty("max_history");
        expect(body(fetch)).toMatchObject({
            instructions: "Help",
            messages: [{ role: "user", content: "Hello" }],
            variables: { outcome: { type: "bool" } },
            pipeline: {
                mode: "cascaded",
                llm: { credential: { mode: "byok", fields: { api_key: "$secrets.prod.llm" } }, model: "gpt-4o-mini" },
                asr: { credential: { mode: "byok", fields: { api_key: "$secrets.prod.asr" } } },
            },
        });
        expect(base.createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] })).toBeInstanceOf(AgentSession);
        expect(() => base.toProperties({ channel: "room", agentUid: "1", remoteUids: ["*"], token: "rtc" })).toThrow(
            SecretRefNotSupportedError,
        );
        expect(() => agent.withVariable("Bad", { type: "str" })).toThrow();
        expect(() => agent.withVariable("missing", { type: "str", extract: true })).toThrow();
    });
    it("maps explicit interaction language to the single Platform ASR language", async () => {
        const { client, fetch } = setup([response(saved())]);
        const agent = cascadedAgent({ client })
            .withStt(new DeepgramSTT({ apiKey: secretRef("prod", "asr"), model: "nova-3", language: "fr" }))
            .withTurnDetection({
                language: "de-DE",
                startOfSpeech: { type: "vad", interruptDurationMs: 160 },
            });
        await agent.save({ name: "German" });
        expect(body(fetch).pipeline.asr).toMatchObject({
            vendor: "deepgram",
            language: "de-DE",
            credential: { mode: "byok", fields: { api_key: "$secrets.prod.asr" } },
        });
        expect(body(fetch).pipeline.turn_detection).toEqual({
            start_of_speech: { type: "vad", interrupt_duration_ms: 160 },
        });
        const v2 = agent.withStt(new DeepgramSTT({ apiKey: "inline", model: "nova-3", language: "fr" })).toProperties({
            channel: "room",
            agentUid: "1",
            remoteUids: ["*"],
            token: "rtc",
            allowMissingVendorCategories: new Set(["llm", "tts"]),
        });
        expect(v2.asr?.language).toBe(body(fetch).pipeline.asr.language);
    });
    it("uses default ASR for explicit interaction language without adding one to partial configs", async () => {
        const { client, fetch } = setup([response(saved()), response(saved()), response(saved())]);
        await cascadedAgent({ client }).withTurnDetection({ language: "ja-JP" }).save({ name: "Japanese" });
        expect(body(fetch).pipeline.asr).toEqual({
            vendor: "ares",
            language: "ja-JP",
            credential: { mode: "managed" },
        });
        expect(body(fetch).pipeline.turn_detection).not.toHaveProperty("language");
        await new Agent({ client }).save({ name: "Default" });
        expect(body(fetch, 1)).not.toHaveProperty("pipeline");
        await cascadedAgent({ client })
            .withStt(new DeepgramSTT({ apiKey: secretRef("prod", "key"), model: "nova-3", language: "fr" }))
            .save({ name: "Default interaction language" });
        expect(body(fetch, 2).pipeline.asr).toMatchObject({ language: "fr" });
        expect(
            buildV3Agent({ client, ...stages, turnDetection: { language: "es-ES" } }, {}, "Direct").pipeline,
        ).toMatchObject({
            mode: "cascaded",
            asr: { vendor: "ares", language: "es-ES" },
        });
    });
    it("keeps cascaded provider instructions separate from Agent instructions", async () => {
        const { client, fetch } = setup([response(saved()), response(saved())]);
        const vendor = new OpenAI({
            apiKey: secretRef("prod", "key"),
            url: "https://api.openai.com/v1/chat/completions",
            model: "gpt-4o-mini",
            params: { instructions: "Provider-specific setting" },
        });
        await cascadedAgent({ client, instructions: "Agent fallback" }).withLlm(vendor).save({ name: "Cascaded" });
        expect(body(fetch).instructions).toBe("Agent fallback");
        expect(body(fetch).pipeline.llm.params.instructions).toBe("Provider-specific setting");
        await cascadedAgent({ client }).withLlm(vendor).save({ name: "No instructions" });
        expect(body(fetch, 1)).not.toHaveProperty("instructions");
        expect(body(fetch, 1).pipeline.llm.params.instructions).toBe("Provider-specific setting");
        expect(body(fetch, 1).pipeline).not.toHaveProperty("asr");
    });
    it("saves references and starts inline realtime on the configured gateway", async () => {
        const { client, fetch } = setup([
            response(saved(), 201),
            response({ agent_session_id: "running-1", status: "RUNNING", create_ts: 1 }),
        ]);
        const agent = new Agent({ client }).withMllm(
            new OpenAIRealtime({
                apiKey: "inline",
                model: "gpt-realtime",
                turnDetection: { mode: "server_vad", server_vad_config: { threshold: 0.5 } },
            }),
        );
        await agent.withMllm(new OpenAIRealtime({ apiKey: secretRef("prod", "key") })).save({ name: "test" });
        expect(body(fetch).pipeline.mllm.credential.fields.api_key).toEqual("$secrets.prod.key");
        await agent.createSession({ channel: "room", token: "rtc", agentUid: "1", remoteUids: ["2"] }).start();
        expect(body(fetch, 1).agent.pipeline).toMatchObject({
            mode: "realtime",
            mllm: {
                vendor: "openai",
                model: "gpt-realtime",
                credential: { mode: "byok", fields: { api_key: "inline" } },
            },
            turn_detection: { type: "server_vad", threshold: 0.5 },
        });
        expect(body(fetch, 1).agent.pipeline.mllm).not.toHaveProperty("enable");
        expect(body(fetch, 1).agent.pipeline.mllm).not.toHaveProperty("turn_detection");
        expect(String(fetch.mock.calls[1][0])).toContain(
            "staging.test/conversational-ai/v1/projects/app/sessions/ephemeral",
        );
    });
    it("clears static phrases and keeps explicit false when switching filler modes", () => {
        const { client } = setup();
        const old: V3.AgentResponse = {
            ...saved(),
            filler_words: {
                enabled: true,
                content: { mode: "static", phrases: ["Wait"], selection_rule: "round_robin" },
            },
        };
        const next = buildV3Agent(
            { client, fillerWords: { enabled: false, content: { mode: "generated", instructions: "Be brief." } } },
            {},
            "Test",
        );
        expect(savePatch(old, next).filler_words).toEqual({
            enabled: false,
            content: { mode: "generated", instructions: "Be brief.", phrases: null, selection_rule: null },
        });
    });
    it("rejects invalid filler triggers, empty content and legacy options", () => {
        const { client } = setup();
        for (const fillerWords of [
            { trigger: { responseWaitMs: 99 } },
            { trigger: { responseWaitMs: 10001 } },
            { trigger: {} },
            { trigger: { mode: "unknown", responseWaitMs: 100 } },
            { content: { mode: "generated", instructions: "   " } },
            { content: { mode: "static", phrases: [] } },
            { enable: true },
            { content: { mode: "generated", generated_config: { prompt: "old" } } },
        ]) {
            expect(() => buildV3Agent({ client, fillerWords: fillerWords as never }, {}, "A")).toThrow(/filler/i);
        }
    });
    it("maps greeting, turn detection, filler and silence", () => {
        const { client } = setup();
        const cascade = buildV3Agent(
            {
                client,
                ...stages,
                greeting: "Hi",
                turnDetection: {
                    startOfSpeech: { type: "vad", interruptDurationMs: 160 },
                    endOfSpeech: { type: "semantic", maxWaitMs: 1000 },
                    interruption: { mode: "off", whenOff: "append" },
                },
                fillerWords: {
                    trigger: { responseWaitMs: 500 },
                    content: { mode: "generated", instructions: "Wait" },
                },
                silence: { action: "speak", content: "There?", timeoutMs: 1000 },
            },
            {},
            "Test",
        );
        expect(cascade.greeting).toEqual({ mode: "text", text: "Hi" });
        expect(cascade.pipeline).toMatchObject({
            turn_detection: {
                start_of_speech: { type: "vad", interrupt_duration_ms: 160 },
                end_of_speech: { type: "semantic", max_wait_ms: 1000 },
                interruption: { mode: "off", when_off: "append" },
            },
            silence_config: { enabled: true, action: "speak" },
        });
        expect(cascade.filler_words).toEqual({
            enabled: true,
            trigger: { mode: "fixed_time", response_wait_ms: 500 },
            content: { mode: "generated", instructions: "Wait" },
        });
    });
    it("accepts max_wait_ms -1 (no timeout) and rejects values below 500", () => {
        const { client } = setup();
        const build = (max_wait_ms: number) =>
            buildV3Agent(
                {
                    client,
                    ...stages,
                    turnDetection: {
                        endOfSpeech: { type: "semantic", maxWaitMs: max_wait_ms },
                    },
                },
                {},
                "Test",
            );
        expect(build(-1).pipeline).toMatchObject({ turn_detection: { end_of_speech: { max_wait_ms: -1 } } });
        expect(build(500).pipeline).toMatchObject({ turn_detection: { end_of_speech: { max_wait_ms: 500 } } });
        expect(() => build(499)).toThrow(/end_of_speech\.max_wait_ms/);
    });
    it("rejects standalone interruption options from JavaScript callers", () => {
        const { client } = setup();
        const options = { client, interruption: { enable: false } };
        expect(() => new Agent(options)).toThrow("turnDetection.interruption");
    });
    it("rejects the nested v2 configuration", () => {
        const { client } = setup();
        const turnDetection = { language: "en-US" as const, config: { start_of_speech: { mode: "manual" } } };
        expect(() => buildV3Agent({ client, turnDetection }, {}, "A")).toThrow(/turnDetection.config/);
    });
    it("preserves semantic timing, false and zero values and the interruption policy", () => {
        const { client } = setup();
        const agent = buildV3Agent(
            {
                client,
                ...stages,
                turnDetection: {
                    startOfSpeech: {
                        type: "semantic",
                        interruptDurationMs: 240,
                        prefixPaddingMs: 0,
                        speakingInterruptDurationMs: 160,
                    },
                    endOfSpeech: { type: "semantic", pauseStateEnabled: false },
                    interruption: { mode: "off", whenOff: "ignore" },
                },
            },
            {},
            "Test",
        );
        expect(agent.pipeline?.turn_detection).toEqual({
            start_of_speech: {
                type: "semantic",
                interrupt_duration_ms: 240,
                prefix_padding_ms: 0,
                speaking_interrupt_duration_ms: 160,
            },
            end_of_speech: { type: "semantic", pause_state_enabled: false },
            interruption: { mode: "off", when_off: "ignore" },
        });
    });
    it("saves semantic start-of-speech interrupt duration and prefix padding", async () => {
        const { client, fetch } = setup([response(saved())]);
        const startOfSpeech: V3.AgentRequest_SemanticTurnStart = {
            type: "semantic",
            interrupt_duration_ms: 240,
            speaking_interrupt_duration_ms: 160,
            prefix_padding_ms: 500,
        };
        await saveAgent(
            client,
            {
                agent_name: "Semantic",
                pipeline: { mode: "cascaded", ...wireStages, turn_detection: { start_of_speech: startOfSpeech } },
            },
            {},
        );
        expect(body(fetch).pipeline.turn_detection).toEqual({ start_of_speech: startOfSpeech });
        const read: V3.SemanticTurnStart = { type: "semantic", interrupt_duration_ms: null, prefix_padding_ms: null };
        expect(read.type).toBe("semantic");
    });
    it.each([
        ["semantic", { speaking_interrupt_duration_ms: 119 }, "speaking_interrupt_duration_ms"],
        ["semantic", { interrupt_duration_ms: 119 }, "interrupt_duration_ms"],
        ["semantic", { interrupt_duration_ms: 1201 }, "interrupt_duration_ms"],
        ["semantic", { interrupt_duration_ms: 160.5 }, "interrupt_duration_ms"],
        ["semantic", { prefix_padding_ms: -1 }, "prefix_padding_ms"],
        ["semantic", { prefix_padding_ms: 5001 }, "prefix_padding_ms"],
        ["vad", { interrupt_duration_ms: 1201 }, "interrupt_duration_ms"],
        ["vad", { prefix_padding_ms: 5001 }, "prefix_padding_ms"],
    ] as const)("rejects out-of-range %s start-of-speech %o before HTTP", async (type, fields, field) => {
        const { client, fetch } = setup();
        const pipeline = {
            mode: "cascaded",
            ...wireStages,
            turn_detection: { start_of_speech: { type, ...fields } },
        } as const;
        const error = await saveAgent(client, { agent_name: "Bad", pipeline }, {}).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(UnsupportedFieldError);
        expect((error as UnsupportedFieldError).fields).toEqual([
            `agent.pipeline.turn_detection.start_of_speech.${field}`,
        ]);
        expect(fetch).not.toHaveBeenCalled();
    });
    it.each([
        { interrupt_duration_ms: 120, prefix_padding_ms: 0 },
        { interrupt_duration_ms: 1200, prefix_padding_ms: 5000 },
        { interrupt_duration_ms: null, prefix_padding_ms: null },
    ])("accepts semantic start-of-speech boundary values %o", async (fields) => {
        const { client, fetch } = setup([response(saved())]);
        await saveAgent(
            client,
            {
                agent_name: "Edge",
                pipeline: {
                    mode: "cascaded",
                    ...wireStages,
                    turn_detection: { start_of_speech: { type: "semantic", ...fields } },
                },
            },
            {},
        );
        expect(body(fetch).pipeline.turn_detection.start_of_speech).toEqual({ type: "semantic", ...fields });
    });
    it("rejects agent-level labels from JavaScript callers", () => {
        const options = { client: setup().client, labels: { team: "support" } };
        expect(() => new Agent(options)).toThrow("Pass labels to createSession() or call()");
    });
    it("collects unsupported fields before any network call", () => {
        const { client, fetch } = setup();
        const agent = new Agent({
            client,
            pipelineId: "old",
        });
        expect(() => agent.save()).toThrow(UnsupportedFieldError);
        expect(fetch).not.toHaveBeenCalled();
        try {
            agent.save();
        } catch (e) {
            expect((e as UnsupportedFieldError).fields).toEqual(expect.arrayContaining(["pipelineId"]));
        }
    });
    it("clears readable nested fields but excludes response metadata on update", async () => {
        const previous = saved({
            instructions: "old",
            pipeline: {
                mode: "cascaded",
                llm: { vendor: "openai", credential: { mode: "byok", source: "stored" }, params: { foo: 1, bar: 2 } },
            },
        });
        const desired = {
            agent_name: "New",
            pipeline: {
                mode: "cascaded" as const,
                llm: { vendor: "openai", credential: { mode: "managed" as const }, params: { bar: 2 } },
            },
        };
        expect(savePatch(previous as any, desired)).toEqual({
            agent_name: "New",
            instructions: null,
            pipeline: {
                mode: "cascaded",
                llm: {
                    vendor: "openai",
                    credential: { mode: "managed" },
                    headers: null,
                    params: { bar: 2, foo: null },
                },
            },
        });
        const { client, fetch } = setup([response(previous), response(saved())]);
        await new Agent({ client }).save({ name: "New", agentId: "agent-1" });
        expect(new Headers(request(fetch, 1).init.headers).get("If-Match")).toBe('"v1"');
        expect(body(fetch, 1)).not.toHaveProperty("create_ts");
    });
    it("keeps the stored agent name when updating without a name", async () => {
        const previous = saved();
        const { client, fetch } = setup([response(previous), response(saved())]);
        await new Agent({ client }).save({ agentId: "agent-1" });
        expect(body(fetch, 1).agent_name ?? "Test").toBe("Test");
    });
    it("resolves numbers across pages and retries one assignment conflict", async () => {
        const { client, fetch } = setup([
            response(saved()),
            response(page([number("other", "+14155550000")], "next")),
            response(page([number("num-1", "+1 (202) 555-0123")])),
            response(number()),
            response({ reason: "PreconditionFailed" }, 412),
            response(number(), 200, '"v2"'),
            response(number()),
            response(number()),
            response(number()),
        ]);
        const handle = await SavedAgent.get(client, "agent-1");
        await handle.assignNumber("+12025550123", { maxCallDurationSeconds: 900 });
        expect(body(fetch, 4)).toEqual({
            inbound: { agent_id: "agent-1", call_policy: { max_call_duration_ms: 900000 } },
        });
        expect(new Headers(request(fetch, 6).init.headers).get("If-Match")).toBe('"v2"');
        await handle.unassignNumber("num-1");
        expect(body(fetch, 8)).toEqual({ inbound: { agent_id: null } });
    });
    it("copies variable options and does not leak v3 settings into v2 configuration", async () => {
        const { client, fetch } = setup([response(saved(), 201), response(saved(), 201)]);
        const base = new Agent({ client });
        const options = ["yes", "no"];
        const configured = base.withVariable("choice", { type: "str", options });
        options.push("mutated");
        await configured.save();
        await base.save();
        expect(body(fetch).variables.choice.options).toEqual(["yes", "no"]);
        expect(body(fetch, 1)).not.toHaveProperty("variables");
    });
    it("clears arbitrary params named credential without diffing actual credentials", () => {
        const previous = saved({
            pipeline: {
                mode: "cascaded",
                llm: { credential: { mode: "byok", source: "server" }, params: { credential: { stale: true } } },
            },
        });
        const patch = savePatch(previous as any, {
            agent_name: "A",
            pipeline: {
                mode: "cascaded",
                llm: { credential: { mode: "byok", fields: { api_key: "fresh" } }, params: {} },
            },
        });
        expect(patch.pipeline).toMatchObject({
            llm: { params: { credential: null }, credential: { mode: "byok", fields: { api_key: "fresh" } } },
        });
        expect(JSON.stringify(patch)).not.toContain("source");
    });
    it("maps agent-level text greetings and validates playback", () => {
        const { client } = setup();
        const base = cascadedAgent({ client });
        const config = base
            .withGreeting("Hi", { on: "first_join", delayMs: 5000 })
            .withLlm(new OpenAI({ model: "gpt-4o-mini" }));
        expect(buildV3Agent(config.config, {}, "A").greeting).toEqual({
            mode: "text",
            text: "Hi",
            on: "first_join",
            delay_ms: 5000,
        });
        expect(buildV3Agent(config.withGreeting("New").config, {}, "A").greeting).toEqual({
            mode: "text",
            text: "New",
        });
        expect(base.greeting).toBeUndefined();
        expect(() => base.withGreeting("Hi", { delayMs: 5001 })).toThrow();
        expect(() => base.withGreeting("Hi", { on: "single_first" as never })).toThrow();
    });
    it("omits silence by default and rejects unsupported timeouts and legacy parameters", () => {
        const { client } = setup();
        const base = cascadedAgent({ client });
        for (const timeoutMs of [-1, 60001, 0.5]) {
            const agent = base.withSilence({ timeoutMs, action: "speak", content: "Hello?" });
            expect(() => buildV3Agent(agent.config, {}, "A")).toThrow(/timeout_ms/);
        }
        expect(base.config.silence).toBeUndefined();
        expect(buildV3Agent(base.config, {}, "A").pipeline?.silence_config).toBeUndefined();
        const legacy = { client, parameters: { silence_config: { timeout_ms: 1234 } } };
        expect(() => buildV3Agent(legacy, {}, "A")).toThrow(/parameters/);
    });
    it("maps manual speech boundaries without RTM flags and keeps instructions on the agent", async () => {
        const { client, fetch } = setup([response(saved(), 201)]);
        const agent = cascadedAgent({ client })
            .withInstructions("Old")
            .withFillerWords({
                trigger: { responseWaitMs: 100 },
                content: { mode: "static", phrases: ["One moment."] },
            })
            .withSilence({ timeoutMs: 0, action: "think", content: "Help" })
            .withTurnDetection({
                startOfSpeech: { type: "manual" },
                endOfSpeech: { type: "manual" },
                interruption: { mode: "start_of_speech" },
            })
            .withInstructions("");
        await agent.save({ name: "Manual" });
        const request = body(fetch);
        expect(request.filler_words).toEqual({
            enabled: true,
            trigger: { mode: "fixed_time", response_wait_ms: 100 },
            content: { mode: "static", phrases: ["One moment."], selection_rule: "shuffle" },
        });
        expect(request.instructions).toBe("");
        expect(request.pipeline.silence_config).toEqual({
            enabled: true,
            timeout_ms: 0,
            action: "think",
            content: "Help",
        });
        expect(request.pipeline?.turn_detection).toEqual({
            start_of_speech: { type: "manual" },
            end_of_speech: { type: "manual" },
            interruption: { mode: "start_of_speech" },
        });
        expect(request).not.toHaveProperty("advanced_features");
        expect(request).not.toHaveProperty("parameters");
    });
    it("rejects unrepresentable settings before transport", () => {
        const { client } = setup();
        expect(() =>
            buildV3Agent({ client, ...stages, tts: { vendor: "elevenlabs", params: {}, skip_patterns: [1] } }, {}, "A"),
        ).toThrow(UnsupportedFieldError);
        expect(() =>
            buildV3Agent({ client, ...stages, llm: { template_variables: { name: "Ana" } } }, {}, "A"),
        ).toThrow(UnsupportedFieldError);
        for (const speechThreshold of [0, 1, 1.1])
            expect(() => buildV3Agent({ client, ...stages, turnDetection: { speechThreshold } }, {}, "A")).toThrow(
                UnsupportedFieldError,
            );
    });
    it("retains per-call auth and headers when loading latest without write conditions", async () => {
        const { client, fetch } = setup([response({ reason: "PreconditionFailed" }, 412), response(saved())]);
        const error = await client.agents
            .update(
                { id: "a", ifMatch: "stale" },
                {
                    authorization: "agora token=per-call",
                    headers: {
                        "X-Tenant": "tenant-1",
                        "If-Match": "stale",
                        "If-None-Match": "*",
                    },
                },
            )
            .catch((error) => error);
        await error.latest();
        const latest = request(fetch, 1);
        const headers = new Headers(latest.init.headers);
        expect(latest.init.method).toBe("GET");
        expect(headers.get("Authorization")).toBe("agora token=per-call");
        expect(headers.get("X-Tenant")).toBe("tenant-1");
        for (const name of ["If-Match", "If-None-Match", "Idempotency-Key"]) expect(headers.has(name)).toBe(false);
    });
    it("lists assigned numbers across project pages without fetching individual numbers", async () => {
        const owned1 = { ...number("owned-1"), inbound: { agent_id: "agent-1" } };
        const owned2 = { ...number("owned-2"), inbound: { agent_id: "agent-1" } };
        const { client, fetch } = setup([
            response(saved()),
            response(
                page(
                    [
                        owned1,
                        { ...number("other"), inbound: { agent_id: "agent-2" } },
                        { ...number("none"), inbound: null },
                    ],
                    "next",
                ),
            ),
            response(page([number("missing"), { ...number("unassigned"), inbound: { agent_id: null } }, owned2])),
        ]);
        const handle = await SavedAgent.get(client, "agent-1");
        expect(await handle.listNumbers()).toEqual([owned1, owned2]);
        expect(fetch).toHaveBeenCalledTimes(3);
        for (const index of [1, 2]) {
            const call = request(fetch, index);
            expect(call.init.method).toBe("GET");
            expect(new URL(call.url).pathname).toBe("/conversational-ai/v1/projects/app/numbers");
            expect(new URL(call.url).searchParams.get("limit")).toBe("100");
        }
        expect(new URL(request(fetch, 2).url).searchParams.get("cursor")).toBe("next");
    });
});

describe("configuration lifecycle", () => {
    it("keeps the fetched configuration deeply read-only without another request", async () => {
        const { client, fetch } = setup([response(saved({ messages: [{ role: "user", content: "Hi" }] }))]);
        const loaded = await SavedAgent.get(client, "agent-1");
        expect(Reflect.set(loaded, "data", {})).toBe(false);
        expect(Reflect.set(loaded.data, "agent_name", "Changed")).toBe(false);
        expect(Reflect.set(loaded.data.messages!, 0, {})).toBe(false);
        expect(Reflect.set(loaded.data.messages![0], "content", "Changed")).toBe(false);
        expect(loaded.data.messages![0].content).toBe("Hi");
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("forks one immutable configuration into a running session or a saved handle", async () => {
        const { client, fetch } = setup([
            response({ agent_session_id: "running-1", status: "RUNNING", create_ts: 1 }),
            response(saved()),
            response(saved()),
            response(saved({ greeting: { mode: "text", text: "Updated" } })),
            response(number()),
            response({ ...number(), inbound: { agent_id: "agent-1" } }),
            response(page([{ ...number(), inbound: { agent_id: "agent-1" } }])),
        ]);
        const config = new Agent({ client })
            .withLlm(
                new OpenAI({
                    apiKey: "inline-key",
                    url: "https://api.openai.com/v1/chat/completions",
                    model: "gpt-4o-mini",
                    instructions: "Help callers",
                }),
            )
            .withTts(new OpenAITTS({ voice: "alloy" }));
        const original = config.config;
        const session = config.createSession({ channel: "room", agentUid: "1", remoteUids: ["2"], token: "rtc-token" });
        expect(await session.start()).toBe("running-1");
        expect(request(fetch).url).toContain("/sessions/ephemeral");
        const options: SaveOptions = { name: "Support" };
        await expect(config.save(options)).rejects.toThrow();
        const persistedConfig = config.withLlm(
            new OpenAI({
                apiKey: secretRef("support", "key"),
                url: "https://api.openai.com/v1/chat/completions",
                model: "gpt-4o-mini",
                instructions: "Help callers",
            }),
        );
        const stored = await persistedConfig.save(options);
        expect(stored).toBeInstanceOf(SavedAgent);
        expect(stored.id).toBe("agent-1");
        expect(stored.raw).toBe(client.agents);
        const updated = await stored.update(persistedConfig.withGreeting("Updated"));
        expect(updated.id).toBe(stored.id);
        expect(updated.data.greeting).toEqual({ mode: "text", text: "Updated" });
        expect(stored.data.greeting).toBeUndefined();
        expect(body(fetch, 3).agent_name).toBe(stored.name);
        expect(body(fetch, 3).greeting).toEqual({ mode: "text", text: "Updated" });
        expect(new Headers(request(fetch, 3).init.headers).get("if-match")).toBe('"v1"');
        await updated.assignNumber("num-1");
        expect(body(fetch, 5).inbound.agent_id).toBe(stored.id);
        expect(await updated.listNumbers()).toHaveLength(1);
        expect(config.config).toEqual(original);
        expect(session.id).toBe("running-1");
        expect("start" in stored).toBe(false);
        expect(typeof stored.createSession).toBe("function");
    });
    it("shares provisioning resources and loads saved agents by ID", async () => {
        const { client, fetch } = setup([
            response({ name: "keys" }),
            response(number()),
            response(saved()),
            response(saved()),
        ]);
        expect(client).not.toHaveProperty("v3");
        expect(client.agents).not.toHaveProperty("start");
        await client.secrets.create({ name: "keys", secrets: { key: "secret" } });
        await client.numbers.create({ number: "+12025550123", sip_trunk: { hostname: "sip.example" } });
        const config = new Agent({ client });
        const created = await config.save({ name: "Support" });
        const loaded = await SavedAgent.get(client, created.id);
        expect(loaded).toBeInstanceOf(SavedAgent);
        expect(loaded.id).toBe(created.id);
        expect(String(fetch.mock.calls[3][0])).toMatch(/\/agents\/agent-1$/);
        expect(config).not.toHaveProperty("deploy");
        expect(fetch).toHaveBeenCalledTimes(4);
    });
    it("snapshots the save target while the current configuration is being fetched", async () => {
        const { client, fetch } = setup([response(saved())]);
        let releaseGet!: () => void;
        let getStarted!: () => void;
        const pendingGet = new Promise<void>((resolve) => {
            releaseGet = resolve;
        });
        const started = new Promise<void>((resolve) => {
            getStarted = resolve;
        });
        fetch.mockImplementationOnce(async () => {
            getStarted();
            await pendingGet;
            return response(saved(), 200, '"original-etag"');
        });
        const options: SaveOptions = { name: "Original", agentId: "agent-1" };
        const pendingSave = new Agent({ client }).save(options);
        await started;
        options.agentId = "different-agent";
        options.name = "Changed";
        releaseGet();
        await pendingSave;
        expect(request(fetch, 0).url).toMatch(/\/agents\/agent-1$/);
        expect(request(fetch, 1).url).toMatch(/\/agents\/agent-1$/);
        expect(request(fetch, 1).init.method).toBe("PATCH");
        expect(new Headers(request(fetch, 1).init.headers).get("if-match")).toBe('"original-etag"');
        expect(body(fetch, 1).agent_name).toBe("Original");
    });
    it("rejects cross-client updates before a request", async () => {
        const first = setup([response(saved())]);
        const second = setup();
        const stored = await new Agent({ client: first.client }).save({ name: "Support" });
        expect(() => stored.update(new Agent({ client: second.client }))).toThrow("same client");
        expect(first.fetch).toHaveBeenCalledTimes(1);
        expect(second.fetch).not.toHaveBeenCalled();
    });

    it("starts a saved identity, reads its real session ID, and stops with no body", async () => {
        const { client, fetch } = setup([
            response(saved()),
            response({ agent_session_id: "session/a", status: "running", created_at: 123 }, 201),
            response({
                agent_session_id: "session/a",
                status: "RUNNING",
                start_ts: 123,
                analysis: { result: { resolved: true } },
            }),
            response({ status: "stopped" }),
        ]);
        const stored = await SavedAgent.get(client, "agent-1");
        const options = {
            channel: "room",
            agentUid: "1002",
            remoteUids: ["1001"],
            name: "reference",
            labels: { owner: "test" },
            idleTimeout: 60,
            maxDuration: 120,
        };
        const session = stored.createSession(options);
        options.remoteUids.push("changed");
        options.labels.owner = "changed";
        expect(fetch).toHaveBeenCalledTimes(1);
        const started = vi.fn(),
            stopped = vi.fn();
        session.on("started", started);
        session.on("stopped", stopped);
        expect(await session.start()).toBe("session/a");
        expect(session.status).toBe("running");
        expect(session.id).toBe("session/a");
        expect(body(fetch, 1)).toEqual({
            agent_id: "agent-1",
            labels: { owner: "test" },
            transport: { type: "rtc", channel: "room", uid: "1002", subscribe_uids: ["1001"] },
            lifecycle: { idle_timeout_ms: 60000, max_duration_ms: 120000 },
        });
        expect(request(fetch, 1).url).toMatch(/\/sessions$/);
        const info = await session.getInfo();
        expect(info.agent_session_id).toBe("session/a");
        expect(info).not.toHaveProperty("agent_id");
        expect(request(fetch, 2).url).toMatch(/\/sessions\/session%2Fa$/);
        await session.stop();
        expect(request(fetch, 3).url).toMatch(/\/sessions\/session%2Fa:stop$/);
        expect(request(fetch, 3).init.body).toBeUndefined();
        expect(session.status).toBe("stopped");
        expect(started).toHaveBeenCalledOnce();
        expect(stopped).toHaveBeenCalledOnce();
    });
    it("automatically starts an unsaved configuration with secrets and variables inline", async () => {
        const { client, fetch } = setup([
            response({ agent_session_id: "ephemeral", status: "running", created_at: 123 }, 201),
            response({}),
        ]);
        const config = cascadedAgent({ client })
            .withInstructions("Help")
            .withFillerWords({
                enabled: false,
                trigger: { mode: "fixed_time", responseWaitMs: 10000 },
                content: { mode: "generated", instructions: "Be brief.", fallbackStrategy: "static" },
            })
            .withSilence({ timeoutMs: 60000, action: "speak", content: "Hello?" })
            .withTurnDetection({ interruption: { mode: "keywords", keywords: ["stop", "wait"] } })
            .withMessages([{ role: "user", content: "Hello" }])
            .withLlm(
                new OpenAI({
                    apiKey: secretRef("support", "key"),
                    failureMessage: "Please try again.",
                    maxHistory: 12,
                    url: "https://api.openai.com/v1/chat/completions",
                    model: "gpt-4o-mini",
                }),
            )
            .withVariable("resolved", { type: "bool" });
        const before = config.config;
        const session = config.createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] });
        expect(fetch).not.toHaveBeenCalled();
        expect(await session.start()).toBe("ephemeral");
        expect(request(fetch).url).toMatch(/\/sessions\/ephemeral$/);
        expect(body(fetch).agent.pipeline.turn_detection).toEqual({
            interruption: { mode: "keywords", keywords: ["stop", "wait"] },
        });
        expect(body(fetch).agent).not.toHaveProperty("interruption");
        expect(body(fetch).agent.filler_words).toEqual({
            enabled: false,
            trigger: { mode: "fixed_time", response_wait_ms: 10000 },
            content: { mode: "generated", instructions: "Be brief.", fallback_strategy: "static" },
        });
        expect(body(fetch).agent.pipeline.silence_config).toEqual({
            enabled: true,
            timeout_ms: 60000,
            action: "speak",
            content: "Hello?",
        });
        expect(body(fetch).agent).not.toHaveProperty("agent_name");
        expect(body(fetch)).not.toHaveProperty("agent_id");
        expect(body(fetch).agent).toMatchObject({
            instructions: "Help",
            messages: [{ role: "user", content: "Hello" }],
        });
        expect(body(fetch).agent.pipeline.llm).not.toHaveProperty("messages");
        expect(body(fetch).agent.pipeline.llm.failure_message).toBe("Please try again.");
        expect(body(fetch).agent).not.toHaveProperty("failure_message");
        expect(body(fetch).agent.pipeline.llm.max_history).toBe(12);
        expect(body(fetch).agent).not.toHaveProperty("max_history");
        expect(body(fetch).agent.variables).toEqual({ resolved: { type: "bool" } });
        expect(body(fetch).agent.pipeline.llm.credential.fields.api_key).toBe("$secrets.support.key");
        expect(config.config).toEqual(before);
        for (const call of [
            () => session.think("Hi"),
            () => session.getHistory(),
            () => session.getTurns(),
            () => session.getAllTurns(),
        ])
            await expect(call()).rejects.toBeInstanceOf(UnsupportedSessionOperationError);
        await expect(session.say("Hi", { priority: "INTERRUPT" } as never)).rejects.toThrow("ifBusy");
        expect(session.raw).toBe(client.sessions);
        expect(session).not.toHaveProperty("rawAgentManagement");
        expect(fetch).toHaveBeenCalledTimes(1);
        await session.stop();
    });
    it("does not retry session creation and preserves failures/events", async () => {
        const { client, fetch } = setup([response({ reason: "Busy" }, 503)]);
        const session = new Agent({ client })
            .withVariable("choice", { type: "bool" })
            .createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] });
        const error = vi.fn();
        session.on("error", error);
        await expect(session.start()).rejects.toMatchObject({ statusCode: 503 });
        expect(session.status).toBe("error");
        expect(session.id).toBeNull();
        expect(error).toHaveBeenCalledOnce();
        expect(fetch).toHaveBeenCalledTimes(1);
    });
    it("rejects unsupported session options without silently losing them", () => {
        const { client, fetch } = setup();
        const config = new Agent({ client }).withVariable("choice", { type: "bool" });
        for (const extra of [
            { preset: "x" },
            { pipelineId: "published" },
            { enableStringUid: true },
            { idleTimeout: -1 },
            { maxDuration: NaN },
        ]) {
            expect(() =>
                config.createSession({ channel: "room", agentUid: "1", remoteUids: ["2"], ...extra }),
            ).toThrow();
        }
        expect(fetch).not.toHaveBeenCalled();
    });
    it("treats a TaskNotFound stop response as an ended session", async () => {
        const { client, fetch } = setup([
            response({ agent_session_id: "s", status: "running", created_at: 1 }, 201),
            response({ reason: "TaskNotFound" }, 404),
        ]);
        const session = new Agent({ client })
            .withVariable("choice", { type: "bool" })
            .createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] });
        await session.start();
        await session.stop();
        expect(session.status).toBe("stopped");
        expect(fetch).toHaveBeenCalledTimes(2);
    });
});

describe("realtime profiles", () => {
    it("maps all BYOK vendors without moving the request to another gateway", async () => {
        const apiKey = secretRef("prod", "key");
        const fetch = vi.fn(async () => response(saved(), 201));
        const client = new AgoraClient({
            appId: "app",
            area: Area.US,
            customerId: "id",
            customerSecret: "secret",
            fetch,
            v3: { baseUrl: "https://gateway.example" },
        });
        for (const vendor of [
            new OpenAIRealtime({
                apiKey,
                tools: [
                    {
                        type: "function",
                        function: {
                            name: "lookup",
                            description: "Lookup",
                            parameters: { type: "object", properties: {} },
                        },
                        server: { method: "GET", url: "https://example.com" },
                    },
                ],
                mcpServers: [{ name: "catalog", endpoint: "https://example.com/mcp" }],
            }),
            new AzureOpenAIRealtime({ apiKey, url: "wss://example.com/realtime" }),
            new GeminiLive({ apiKey, model: "gemini-3.1-flash-live-preview" }),
            new VertexAI({ apiKey, model: "live", projectId: "p", location: "us-central1" }),
            new VertexAI({ adcCredentialsString: apiKey, model: "live", projectId: "p", location: "us-central1" }),
            new OpenAIGPTLive({ apiKey }),
            new XaiGrok({ apiKey }),
        ]) {
            await new Agent({ client }).withMllm(vendor).save({ name: "test" });
            const [url, init] = fetch.mock.calls.at(-1) as unknown as [string, RequestInit];
            expect(String(url)).toBe("https://gateway.example/conversational-ai/v1/projects/app/agents");
            const stage = JSON.parse(init.body as string).pipeline.mllm;
            expect(stage.vendor).toBe(vendor.toConfig().vendor);
            expect(Object.values(stage.credential.fields)).toEqual([apiKey]);
            expect(JSON.stringify(stage.params ?? {})).not.toContain(apiKey);
            if (["gemini", "vertexai"].includes(stage.vendor)) expect(stage).not.toHaveProperty("url");
            if (stage.vendor === "openai") {
                expect(stage.tools[0]).toMatchObject({ name: "lookup", execution: { mode: "sync" } });
                expect(stage.mcp_servers[0].transport).toBe("streamable_http");
            }
        }
    });
    it("preserves the inactive profile during save", () => {
        const previous = saved({
            pipeline: { mode: "cascaded", llm: { vendor: "openai" }, tts: { vendor: "minimax" } },
        });
        const pipeline = {
            mode: "realtime",
            mllm: { vendor: "openai", credential: { mode: "byok", fields: { api_key: "$secrets.prod.key" } } },
        } as const;
        expect(savePatch(previous, { agent_name: "test", pipeline }).pipeline).toEqual(pipeline);
    });
});
