import { describe, expect, test, vi } from "vitest";
import { AgoraClient } from "../../../src/AgoraPoolClient.js";
import { Agent } from "../../../src/agentkit/Agent.js";
import {
    applyPreviewShape,
    GEMINI_EAP_MLLM_MODELS,
    GEMINI_LIVE_MODEL_TABLE,
    GEMINI_MLLM_URL,
    GEMINI_PREVIEW_MLLM_MODELS,
    GeminiLiveModels,
    PREVIEW_API_BASE_URL,
    requiredPreviewFeatures,
} from "../../../src/agentkit/preview/index.js";
import {
    GeminiLive,
    type GeminiLiveModelRow,
    type GeminiLiveOptions,
    GeminiThinkingLevels,
    resolveGeminiLiveModel,
} from "../../../src/agentkit/vendors/mllm.js";
import type * as Agora from "../../../src/api/index.js";
import { Area } from "../../../src/core/domain/index.js";

const API_KEY = "test-google-api-key";
const PREVIEW_MODELS = [GeminiLiveModels.Live4, GeminiLiveModels.Live4Translate, GeminiLiveModels.Live1];
const THINKING_PREVIEW_MODELS = [GeminiLiveModels.Live4, GeminiLiveModels.Live1];

function setup(options: Omit<GeminiLiveOptions, "apiKey">, configure: (agent: Agent) => Agent = (agent) => agent) {
    const fetchMock = vi
        .fn<typeof fetch>()
        .mockImplementation(
            async () => new Response(JSON.stringify({ agent_id: "agent-1", data: { list: [] } }), { status: 200 }),
        );
    const client = new AgoraClient({
        area: Area.US,
        appId: "0".repeat(32),
        appCertificate: "1".repeat(32),
        fetch: fetchMock,
    });
    const session = configure(new Agent({ client }))
        .withMllm(new GeminiLive({ apiKey: API_KEY, ...options }))
        .createSession({ name: "preview-agent", channel: "preview-channel", agentUid: "1", remoteUids: ["100"] });
    return { client, fetchMock, session };
}

interface JoinBody {
    properties: Record<string, unknown> & {
        token: unknown;
        parameters: Record<string, unknown>;
        mllm: Record<string, unknown> & { params: Record<string, unknown> };
    };
}

/** Starts a session and returns the join URL, gate header, and body with the token and model masked. */
async function startAndCapture(
    options: Omit<GeminiLiveOptions, "apiKey">,
    configure?: (agent: Agent) => Agent,
): Promise<{ url: string; feature: string | null; body: JoinBody; model: unknown }> {
    const { fetchMock, session } = setup(options, configure);
    await session.start();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    const body: JoinBody = JSON.parse(String(init?.body));
    expect(typeof body.properties.token).toBe("string");
    body.properties.token = "<token>";
    const model = body.properties.mllm.params.model;
    body.properties.mllm.params.model = "<model>";
    return { url: String(url), feature: new Headers(init?.headers).get("agora-feature"), body, model };
}

/** Adds rows to the shared model table for one test and removes them afterwards. */
async function withTableRows(rows: Record<string, GeminiLiveModelRow>, run: () => Promise<void>): Promise<void> {
    const table = GEMINI_LIVE_MODEL_TABLE as Record<string, GeminiLiveModelRow>;
    Object.assign(table, rows);
    try {
        await run();
    } finally {
        for (const model of Object.keys(rows)) delete table[model];
    }
}

describe("Gemini Live preview models", () => {
    test("GEMINI_EAP_MLLM_MODELS remains a deprecated alias of GEMINI_PREVIEW_MLLM_MODELS", () => {
        expect(GEMINI_EAP_MLLM_MODELS).toBe(GEMINI_PREVIEW_MLLM_MODELS);
    });

    test("the model table derives the preview set", () => {
        expect(GeminiLiveModels.Live4).toBe("gemini-4-live");
        expect(GeminiLiveModels.Live4Translate).toBe("gemini-4-live-translate");
        expect(GeminiLiveModels.Live1).toBe("models/gemini-live-1");
        expect([...GEMINI_PREVIEW_MLLM_MODELS].sort()).toEqual([...PREVIEW_MODELS].sort());
        expect(resolveGeminiLiveModel(GeminiLiveModels.Live4)).toEqual({ preview: true, extendedThinking: true });
        expect(resolveGeminiLiveModel(GeminiLiveModels.Live4Translate)).toEqual({ preview: true });
        expect(resolveGeminiLiveModel(GeminiLiveModels.Live1)).toEqual({ preview: true, extendedThinking: true });
        expect(resolveGeminiLiveModel("gemini-live-1")).toBeUndefined();
        expect(resolveGeminiLiveModel("models/gemini-live-duplex-1")).toBeUndefined();
        expect(resolveGeminiLiveModel(GeminiLiveModels.Live38)?.preview).toBe(false);
        expect(resolveGeminiLiveModel("models/gemini-2.0-flash-live-001")).toBeUndefined();
    });

    test.each(PREVIEW_MODELS)("%s goes to the preview host and sends the GA body", async (model) => {
        const configure = (agent: Agent) =>
            agent
                .withAdvancedFeatures({ enable_rtm: true })
                .withParameters({ data_channel: "rtm", enable_metrics: true, enable_error_message: true });
        const options = {
            instructions: "Be brief.",
            greetingMessage: "Hello",
            transcribeAgent: true,
            transcribeUser: true,
        };

        const previewRes = await startAndCapture({ ...options, model }, configure);
        const ga = await startAndCapture({ ...options, model: GeminiLiveModels.Live38 }, configure);

        expect(previewRes.url).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${"0".repeat(32)}/join`);
        expect(previewRes.feature).toBe("gemini");
        expect(ga.url.startsWith(PREVIEW_API_BASE_URL)).toBe(false);
        expect(ga.feature).toBeNull();
        expect(previewRes.model).toBe(model);
        expect(ga.model).toBe(GeminiLiveModels.Live38);
        expect(previewRes.body).toEqual(ga.body);
        expect(previewRes.body.properties.advanced_features).toEqual({ enable_rtm: true, enable_mllm: true });
        expect(previewRes.body.properties.mllm).not.toHaveProperty("enable");
        expect(previewRes.body.properties.parameters.audio_scenario).toBe("default");
        expect(previewRes.body.properties.mllm).toMatchObject({
            vendor: "gemini",
            url: GEMINI_MLLM_URL,
            api_key: API_KEY,
            greeting_message: "Hello",
            params: { voice: "Puck", instructions: "Be brief.", transcribe_agent: true, transcribe_user: true },
        });
    });

    test.each(PREVIEW_MODELS)("a minimal %s session matches a minimal GA session", async (model) => {
        const previewRes = await startAndCapture({ model });
        const ga = await startAndCapture({ model: GeminiLiveModels.Live38 });

        expect(previewRes.feature).toBe("gemini");
        expect(previewRes.body).toEqual(ga.body);
        expect(previewRes.body.properties).toEqual({
            channel: "preview-channel",
            token: "<token>",
            agent_rtc_uid: "1",
            remote_rtc_uids: ["100"],
            parameters: { audio_scenario: "default" },
            advanced_features: { enable_mllm: true },
            mllm: {
                vendor: "gemini",
                url: GEMINI_MLLM_URL,
                api_key: API_KEY,
                params: { model: "<model>", voice: "Puck" },
            },
        });
    });

    test("the table holds only the GA and gemini-4 models; retired preview code names are gone", () => {
        expect(Object.keys(GEMINI_LIVE_MODEL_TABLE).sort()).toEqual(
            [
                GeminiLiveModels.Live38,
                GeminiLiveModels.Live38ExtendedThinking,
                GeminiLiveModels.Live4,
                GeminiLiveModels.Live4Translate,
                GeminiLiveModels.Live1,
            ].sort(),
        );
        expect(Object.values(GeminiLiveModels).sort()).toEqual(Object.keys(GEMINI_LIVE_MODEL_TABLE).sort());
        expect(Object.keys(GeminiLiveModels).sort()).toEqual(
            ["Live38", "Live38ExtendedThinking", "Live4", "Live4Translate", "Live1"].sort(),
        );
    });

    describe.each(THINKING_PREVIEW_MODELS)("%s thinkingLevel", (model) => {
        test.each(GeminiThinkingLevels)("sends thinkingLevel %s as mllm.params.thinking_level", async (level) => {
            const previewRes = await startAndCapture({ model, thinkingLevel: level });

            expect(previewRes.url).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${"0".repeat(32)}/join`);
            expect(previewRes.feature).toBe("gemini");
            expect(previewRes.model).toBe(model);
            expect(previewRes.body.properties.mllm.params).toEqual({
                model: "<model>",
                voice: "Puck",
                thinking_level: level,
            });
            expect(previewRes.body.properties.mllm).not.toHaveProperty("thinking_level");
        });

        test("omits thinking_level when no thinkingLevel is set", async () => {
            const previewRes = await startAndCapture({ model });

            expect(previewRes.feature).toBe("gemini");
            expect(previewRes.body.properties.mllm.params).toEqual({ model: "<model>", voice: "Puck" });
            expect(previewRes.body.properties.mllm.params).not.toHaveProperty("thinking_level");
        });
    });

    test("gemini-4-live thinking_level matches the 3.8 Extended Thinking placement", () => {
        const live4 = new GeminiLive({ apiKey: API_KEY, model: GeminiLiveModels.Live4, thinkingLevel: "medium" });
        const ga = new GeminiLive({
            apiKey: API_KEY,
            model: GeminiLiveModels.Live38ExtendedThinking,
            thinkingLevel: "medium",
        });
        const { model: _a, ...live4Params } = live4.toConfig().params ?? {};
        const { model: _b, ...gaParams } = ga.toConfig().params ?? {};
        expect(live4Params).toEqual(gaParams);
        expect(live4Params.thinking_level).toBe("medium");
    });

    test("gemini-4-live-translate does not send thinking_level", () => {
        const config = new GeminiLive({
            apiKey: API_KEY,
            model: GeminiLiveModels.Live4Translate,
            thinkingLevel: "high",
            additionalParams: { thinking_level: "low" },
        }).toConfig();
        expect(config.params).not.toHaveProperty("thinking_level");
    });

    test("gemini-4-live-translate sends translate options on the preview route", async () => {
        const previewRes = await startAndCapture({
            model: GeminiLiveModels.Live4Translate,
            translateTo: "es",
            echoTargetLanguage: false,
        });

        expect(previewRes.url).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${"0".repeat(32)}/join`);
        expect(previewRes.feature).toBe("gemini");
        expect(previewRes.model).toBe("gemini-4-live-translate");
        expect(previewRes.body.properties.mllm.params).toEqual({
            model: "<model>",
            voice: "Puck",
            translate_to: "es",
            echo_target_language: false,
        });
    });

    test("translateTo and echoTargetLanguage are sent whenever set", () => {
        for (const model of [GeminiLiveModels.Live4Translate, GeminiLiveModels.Live38]) {
            const config = new GeminiLive({
                apiKey: API_KEY,
                model,
                translateTo: "es",
                echoTargetLanguage: false,
            }).toConfig();
            expect(config.params).toMatchObject({ translate_to: "es", echo_target_language: false });
            expect(config.url).toBe(GEMINI_MLLM_URL);
            expect(config.params?.voice).toBe("Puck");
        }
    });

    test("honours an explicit voice and URL", () => {
        const config = new GeminiLive({
            apiKey: API_KEY,
            model: GeminiLiveModels.Live4,
            voice: "Fola",
            url: "wss://example.test",
        }).toConfig();

        expect(config.url).toBe("wss://example.test");
        expect(config.params?.voice).toBe("Fola");
    });

    test("the session lifecycle stays on the preview route", async () => {
        const { client, fetchMock, session } = setup({ model: GeminiLiveModels.Live4 });

        await session.start();
        await session.say("hello");
        await session.interrupt();
        await session.getHistory();
        await session.stop();

        expect(fetchMock.mock.calls.length).toBe(5);
        for (const [url, init] of fetchMock.mock.calls) {
            expect(String(url).startsWith(`${PREVIEW_API_BASE_URL}/`)).toBe(true);
            expect(new Headers(init?.headers).get("agora-feature")).toBe("gemini");
        }

        await client.agents.list({ appid: "test-app-id-0123456789abcdefghij" });
        const [url, init] = fetchMock.mock.calls[5] ?? [];
        expect(String(url).startsWith(PREVIEW_API_BASE_URL)).toBe(false);
        expect(new Headers(init?.headers).get("agora-feature")).toBeNull();
    });

    test("routing is chosen by model name only", () => {
        const gemini = (vendor: string, model: string) =>
            ({ mllm: { vendor, params: { model } } }) as Agora.StartAgentsRequest.Properties;

        for (const model of PREVIEW_MODELS) {
            expect(requiredPreviewFeatures(gemini("gemini", model))).toEqual(["gemini"]);
        }
        expect(requiredPreviewFeatures(gemini("gemini", GeminiLiveModels.Live38))).toEqual([]);
        expect(requiredPreviewFeatures(gemini("gemini", "unknown-model"))).toEqual([]);
        expect(requiredPreviewFeatures(gemini("openai", GeminiLiveModels.Live4Translate))).toEqual([]);
        expect(requiredPreviewFeatures(gemini("gemini", "models/gemini-4-live"))).toEqual([]);
        expect(requiredPreviewFeatures(gemini("gemini", "gemini-live-1"))).toEqual([]);
        expect(requiredPreviewFeatures(gemini("gemini", "models/gemini-live-duplex-1"))).toEqual([]);
    });

    test("hand-written preview configs use the GA greeting normalization", () => {
        for (const model of [...PREVIEW_MODELS, GeminiLiveModels.Live38]) {
            const properties = {
                mllm: { vendor: "gemini", params: { model }, greeting: "Hi" },
            } as unknown as Agora.StartAgentsRequest.Properties;
            applyPreviewShape(properties);
            expect(properties.mllm).toEqual({ vendor: "gemini", params: { model }, greeting_message: "Hi" });
        }
    });
});

describe("Gemini Live model aliases", () => {
    test("an alias resolves to its target and cycles resolve to nothing", () => {
        const table: Record<string, GeminiLiveModelRow> = {
            "gemini-public": { preview: true },
            "code-name": { aliasOf: "gemini-public", deprecated: true },
            "alias-of-alias": { aliasOf: "code-name" },
            "cycle-a": { aliasOf: "cycle-b" },
            "cycle-b": { aliasOf: "cycle-a" },
            dangling: { aliasOf: "missing" },
        };
        expect(resolveGeminiLiveModel("code-name", table)).toEqual({ preview: true });
        expect(resolveGeminiLiveModel("alias-of-alias", table)).toEqual({ preview: true });
        expect(resolveGeminiLiveModel("cycle-a", table)).toBeUndefined();
        expect(resolveGeminiLiveModel("dangling", table)).toBeUndefined();
        expect(resolveGeminiLiveModel("toString", table)).toBeUndefined();
    });

    test("a deprecated code-name alias routes and builds identically to its public name", async () => {
        await withTableRows(
            {
                "gemini-live-public-test": { preview: true },
                "code-name-test": { aliasOf: "gemini-live-public-test", deprecated: true },
            },
            async () => {
                const options = { instructions: "Be brief.", transcribeUser: true, translateTo: "es" };
                const alias = await startAndCapture({ ...options, model: "code-name-test" });
                const target = await startAndCapture({ ...options, model: "gemini-live-public-test" });
                const previewRes = await startAndCapture({ ...options, model: GeminiLiveModels.Live4Translate });

                expect(alias.url).toBe(target.url);
                expect(alias.url.startsWith(`${PREVIEW_API_BASE_URL}/`)).toBe(true);
                expect(alias.feature).toBe("gemini");
                expect(target.feature).toBe("gemini");
                // The alias is sent as written.
                expect(alias.model).toBe("code-name-test");
                expect(alias.body).toEqual(target.body);
                expect(alias.body).toEqual(previewRes.body);
            },
        );
    });
});
