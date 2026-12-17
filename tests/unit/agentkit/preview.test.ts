import { describe, expect, test, vi } from "vitest";
import { AgoraClient } from "../../../src/AgoraPoolClient.js";
import { Agent } from "../../../src/agentkit/Agent.js";
import { REDACTED, redactSecrets } from "../../../src/agentkit/debug.js";
import {
    applyPreviewShape,
    createPreviewRoute,
    GeminiLiveModels,
    GeminiSTT,
    OpenAIGPTLive,
    PREVIEW_API_BASE_URL,
    PreviewFeatures,
    previewRequestHeaders,
    requiredPreviewFeatures,
} from "../../../src/agentkit/preview/index.js";
import type { MllmConfig, TtsConfig } from "../../../src/agentkit/types.js";
import { BaseMLLM, BaseTTS } from "../../../src/agentkit/vendors/base.js";
import { Gemini, OpenAI } from "../../../src/agentkit/vendors/llm.js";
import {
    FISH_AUDIO_REALTIME_URL,
    FishAudioRealtime,
    FishAudioRealtimeModels,
    GEMINI_LIVE_DUPLEX_URL,
    GeminiLive,
    GeminiLiveDuplex,
    GeminiLiveDuplexModels,
    OpenAIRealtime,
    RIME_PRISM_URL,
    RimePrism,
    SONIOX_OMNIO_URL,
    SonioxOmnio,
    SonioxOmnioModels,
} from "../../../src/agentkit/vendors/mllm.js";
import { DeepgramSTT, FishAudioSTT, GeminiSTTModels } from "../../../src/agentkit/vendors/stt.js";
import { FishAudioTTS, GoogleTTS, GradiumTTS, MiniMaxTTS, RimeTTS } from "../../../src/agentkit/vendors/tts.js";
import type * as Agora from "../../../src/api/index.js";
import { Area } from "../../../src/core/domain/index.js";

const API_KEY = "AIza-test-key";
const GEMINI_ASR_PREVIEW_MODEL_IDS = ["gemini-transcribe-live-1", "gemini-transcribe-1"];

describe("Gemini 3.8 production MLLM routing", () => {
    test("rejects a blank API key at runtime", () => {
        expect(() => new GeminiLive({ apiKey: "  " })).toThrow("GeminiLive requires apiKey");
    });

    test("rejects an invalid thinking level at runtime", () => {
        expect(() => new GeminiLive({ apiKey: API_KEY, thinkingLevel: "invalid" as never })).toThrow(
            "GeminiLive thinkingLevel must be low, medium, or high",
        );
    });

    test("one class supports the public 3.8 model IDs", () => {
        expect(new GeminiLive({ apiKey: API_KEY, model: "  " }).toConfig().params?.model).toBe(GeminiLiveModels.Live38);
        for (const [model, thinkingLevel] of [
            [GeminiLiveModels.Live38, "medium"],
            [GeminiLiveModels.Live38ExtendedThinking, "medium"],
        ] as const) {
            const config = new GeminiLive({
                apiKey: API_KEY,
                model,
                thinkingLevel,
                additionalParams: { thinking_level: "high", api_key: "ignored-key" },
            }).toConfig();
            expect(config.api_key).toBe(API_KEY);
            expect((config.params as Record<string, unknown>).api_key).toBeUndefined();
            expect(config.params?.model).toBe(model);
            expect(config.params?.thinking_level).toBe(
                model === GeminiLiveModels.Live38ExtendedThinking ? thinkingLevel : undefined,
            );
            expect(requiredPreviewFeatures({ mllm: config } as Agora.StartAgentsRequest.Properties)).toEqual([]);
            expect(
                requiredPreviewFeatures({
                    mllm: { vendor: "gemini", params: { model } },
                } as Agora.StartAgentsRequest.Properties),
            ).toEqual([]);
        }
    });
    test("keeps Gemini and GPT Live on production routing", () => {
        for (const vendor of [
            new GeminiLive({ apiKey: API_KEY, model: GeminiLiveModels.Live38 }),
            new GeminiLive({ apiKey: API_KEY, model: GeminiLiveModels.Live38ExtendedThinking }),
        ]) {
            const properties = { mllm: vendor.toConfig() } as Agora.StartAgentsRequest.Properties;
            expect(requiredPreviewFeatures(properties)).toEqual([]);
        }
        const gpt = { mllm: new OpenAIGPTLive({ apiKey: API_KEY }).toConfig() } as Agora.StartAgentsRequest.Properties;
        expect(requiredPreviewFeatures(gpt)).toEqual([]);
    });

    test("keeps the builder greeting in Gemini's production wire field", () => {
        const properties = {
            mllm: {
                ...new GeminiLive({ apiKey: API_KEY, model: GeminiLiveModels.Live38 }).toConfig(),
                greeting_message: "Hello",
            },
        } as Agora.StartAgentsRequest.Properties;
        applyPreviewShape(properties);
        expect((properties.mllm as Record<string, unknown>).greeting).toBeUndefined();
        expect((properties.mllm as Record<string, unknown>).greeting_message).toBe("Hello");
    });

    test("normalizes the legacy preview greeting for production", () => {
        const properties = {
            mllm: {
                ...new GeminiLive({
                    apiKey: API_KEY,
                    model: GeminiLiveModels.Live38,
                }).toConfig(),
                greeting: "Hello",
                greeting_message: undefined,
            },
        } as Agora.StartAgentsRequest.Properties;
        applyPreviewShape(properties);
        expect((properties.mllm as Record<string, unknown>).greeting).toBeUndefined();
        expect((properties.mllm as Record<string, unknown>).greeting_message).toBe("Hello");
        expect((properties.mllm?.params as Record<string, unknown>).api_key).toBeUndefined();
    });
});

function createClient(fetchFn?: typeof fetch, headers?: Record<string, string>) {
    return new AgoraClient({
        area: Area.US,
        appId: "0".repeat(32),
        appCertificate: "1".repeat(32),
        ...(fetchFn && { fetch: fetchFn }),
        ...(headers && { headers }),
    });
}

function sessionOptions() {
    return { name: "preview-agent", channel: "preview-channel", agentUid: "1", remoteUids: ["100"] };
}

/**
 * Completes an agent with Gemini ASR, Gemini LLM, and Google TTS.
 */
function withGeminiAsr(agent: Agent, model?: string): Agent {
    return agent
        .withStt(new GeminiSTT({ apiKey: API_KEY, languageCodes: ["en-US"], model }))
        .withLlm(new Gemini({ apiKey: API_KEY, model: "gemini-2.0-flash" }))
        .withTts(
            new GoogleTTS({
                key: API_KEY,
                voiceName: "en-US-Chirp3-HD-Charon",
                languageCode: "en-US",
            }),
        );
}

describe("Gemini 3.5 Transcribe ASR (GA)", () => {
    test("serialises to the documented asr wire shape", () => {
        const properties = withGeminiAsr(new Agent({ client: createClient() })).toProperties({
            channel: "preview-channel",
            agentUid: "1",
            remoteUids: ["100"],
            token: "test-token",
        });

        // The top-level asr.language comes from turnDetection, not the vendor.
        expect(properties.asr).toEqual({
            vendor: "gemini",
            language: "en-US",
            params: {
                api_key: API_KEY,
                model: "gemini-3.5-transcribe-live",
                sample_rate: 16000,
                language_hints: ["en-US"],
            },
        });
    });

    test("allows overriding model, sample rate, and word timestamps", () => {
        const config = new GeminiSTT({
            apiKey: API_KEY,
            model: "not-a-real-model",
            sampleRate: 24000,
            wordTimestamp: false,
            additionalParams: { hotwords: ["Agora"] },
        }).toConfig();

        expect(config).toEqual({
            vendor: "gemini",
            params: {
                hotwords: ["Agora"],
                api_key: API_KEY,
                model: "not-a-real-model",
                sample_rate: 24000,
                word_timestamp: false,
            },
        });
    });

    test("emits no top-level language of its own", () => {
        // Every STT vendor leaves asr.language to the Agent, which derives it
        // from turnDetection.language. A vendor-level copy would be a no-op the
        // builder overwrites, so this one does not offer the option at all.
        const config = new GeminiSTT({ apiKey: API_KEY }).toConfig();

        expect(config).not.toHaveProperty("language");
        expect(config.params).not.toHaveProperty("language");
        // Nor does it invent language_hints — absent means auto-detect.
        expect(config.params).not.toHaveProperty("language_hints");
    });

    test("the Agent supplies asr.language from turnDetection", () => {
        const properties = withGeminiAsr(new Agent({ client: createClient() }))
            .withStt(new GeminiSTT({ apiKey: API_KEY }))
            .withTurnDetection({ language: "ja-JP" })
            .toProperties({ channel: "c", agentUid: "1", remoteUids: ["100"], token: "t" });

        expect((properties.asr as { language?: string }).language).toBe("ja-JP");
        expect(properties.turn_detection).toMatchObject({ language: "ja-JP" });
    });

    test("legacy languageCodes maps to GA language_hints", () => {
        const single = new GeminiSTT({ apiKey: API_KEY, languageCodes: ["es-ES"] }).toConfig();
        expect(single.params).toMatchObject({ language_hints: ["es-ES"] });

        const multiple = new GeminiSTT({
            apiKey: API_KEY,
            languageCodes: ["en-US", "es-ES"],
        }).toConfig();
        expect(multiple.params).toMatchObject({ language_hints: ["en-US", "es-ES"] });
    });

    test("an explicit empty languageCodes array still reaches the wire", () => {
        const config = new GeminiSTT({ apiKey: API_KEY, languageCodes: [] }).toConfig();

        // `[]` is the caller spelling auto-detect outright; both that and
        // omitting the field mean the same thing to the provider.
        expect(config.params).toMatchObject({ language_hints: [] });
    });

    test("customVocabulary is sent only when supplied", () => {
        const withVocab = new GeminiSTT({
            apiKey: API_KEY,
            customVocabulary: ["Agora", "Kubernetes"],
        }).toConfig();
        expect(withVocab.params).toMatchObject({ custom_vocabulary: ["Agora", "Kubernetes"] });
        expect(withVocab.params).not.toHaveProperty("word_timestamp");

        const withoutVocab = new GeminiSTT({ apiKey: API_KEY }).toConfig();
        expect(withoutVocab.params).not.toHaveProperty("custom_vocabulary");
    });

    test("wordTimestamp is sent only when explicitly supplied", () => {
        const withoutTimestamp = new GeminiSTT({ apiKey: API_KEY }).toConfig();
        expect(withoutTimestamp.params).not.toHaveProperty("word_timestamp");

        const withTimestamp = new GeminiSTT({ apiKey: API_KEY, wordTimestamp: true }).toConfig();
        expect(withTimestamp.params).toMatchObject({ word_timestamp: true });
    });

    test("rejects customVocabulary with enabled wordTimestamp", () => {
        expect(() =>
            new GeminiSTT({ apiKey: API_KEY, customVocabulary: ["Agora"], wordTimestamp: true }).toConfig(),
        ).toThrow("customVocabulary cannot be used with wordTimestamp=true");
    });

    test("allows customVocabulary with explicitly disabled wordTimestamp", () => {
        const config = new GeminiSTT({
            apiKey: API_KEY,
            customVocabulary: ["Agora"],
            wordTimestamp: false,
        }).toConfig();

        expect(config.params).toMatchObject({
            custom_vocabulary: ["Agora"],
            word_timestamp: false,
        });
    });

    test("rejects a missing api key", () => {
        expect(() => new GeminiSTT({ apiKey: "" })).toThrow("GeminiSTT requires apiKey");
    });
});

describe("session-scoped preview routing", () => {
    test.each(GEMINI_ASR_PREVIEW_MODEL_IDS)("keeps %s on the preview endpoint for the session", async (model) => {
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockImplementation(async () => new Response(JSON.stringify({ agent_id: "agent-1" }), { status: 200 }));
        const client = createClient(fetchMock);
        const session = withGeminiAsr(new Agent({ client }), model).createSession(sessionOptions());

        await session.start();
        await session.stop();

        expect(fetchMock).toHaveBeenCalledTimes(2);
        for (const [url, init] of fetchMock.mock.calls) {
            expect(String(url).startsWith(`${PREVIEW_API_BASE_URL}/`)).toBe(true);
            expect(new Headers(init?.headers).get("agora-feature")).toBe("gemini");
        }
        expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)).properties.asr).toEqual({
            vendor: "gemini",
            language: "en-US",
            params: { api_key: API_KEY, model, sample_rate: 16000, language_hints: ["en-US"] },
        });
    });

    test.each(["gemini-3.5-transcribe-live", "gemini-3.7-transcribe-live"])(
        "sends %s to the GA endpoint without a preview gate",
        async (model) => {
            const fetchMock = vi
                .fn<typeof fetch>()
                .mockImplementation(async () => new Response(JSON.stringify({ agent_id: "agent-1" }), { status: 200 }));

            const session = withGeminiAsr(new Agent({ client: createClient(fetchMock) }), model).createSession(
                sessionOptions(),
            );

            await session.start();

            expect(fetchMock).toHaveBeenCalledOnce();
            expect(String(fetchMock.mock.calls[0]?.[0]).startsWith(PREVIEW_API_BASE_URL)).toBe(false);

            const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
            expect(headers.get("agora-feature")).toBeNull();
        },
    );

    test("keeps the full Gemini ASR session lifecycle on the GA endpoint", async () => {
        // A fresh Response per call: a body can only be read once.
        const fetchMock = vi.fn<typeof fetch>().mockImplementation(
            async () =>
                // Superset body: satisfies the start, history, and paginated list shapes alike.
                new Response(JSON.stringify({ agent_id: "agent-1", data: { list: [] } }), { status: 200 }),
        );
        const client = createClient(fetchMock);

        const session = withGeminiAsr(new Agent({ client })).createSession(sessionOptions());

        await session.start();
        await session.say("hello");
        await session.interrupt();
        await session.getHistory();
        await session.stop();
        await client.agents.list({ appid: "test-app-id-0123456789abcdefghij" });
        await client.stopAgent("agent-2");

        expect(fetchMock.mock.calls.length).toBe(7);
        for (const [url, init] of fetchMock.mock.calls) {
            const headers = new Headers(init?.headers);
            expect(String(url).startsWith(PREVIEW_API_BASE_URL)).toBe(false);
            expect(headers.get("agora-feature")).toBeNull();
        }
    });

    test("GA routing preserves caller-supplied headers", async () => {
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockImplementation(async () => new Response(JSON.stringify({ agent_id: "agent-1" }), { status: 200 }));

        const client = createClient(fetchMock, { "agora-feature": "", "x-custom": "kept" });

        const session = withGeminiAsr(new Agent({ client })).createSession(sessionOptions());
        await session.start();
        await session.raw.get(
            { appid: "test-app-id-0123456789abcdefghij", agentId: "agent-1" },
            { headers: { "agora-feature": "" } },
        );

        for (const [, init] of fetchMock.mock.calls) {
            const headers = new Headers(init?.headers);
            expect(headers.get("agora-feature")).toBe("");
            expect(headers.get("x-custom")).toBe("kept");
        }
    });

    test("keeps GA sessions on the regional production endpoint", async () => {
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockResolvedValue(new Response(JSON.stringify({ agent_id: "agent-1" }), { status: 200 }));
        const client = createClient(fetchMock);
        const session = new Agent({ client })
            .withStt(new DeepgramSTT({ apiKey: "test" }))
            .withLlm(new OpenAI({ model: "gpt-5-mini" }))
            .withTts(new MiniMaxTTS({ model: "speech-2.6-turbo", voiceId: "v" }))
            .createSession(sessionOptions());

        await session.start();

        const [url, init] = fetchMock.mock.calls[0] ?? [];
        expect(String(url).startsWith(PREVIEW_API_BASE_URL)).toBe(false);
        expect(new Headers(init?.headers).get("agora-feature")).toBeNull();
    });
});

describe("Fish Audio Realtime-1 Mini preview", () => {
    const url = "wss://api.fish.audio/v1/realtime";
    const model = "realtime-1-mini";
    const apiKey = "fish-test-key";
    const voice = "fish-voice-id";
    const mllm = { vendor: "openai", url, api_key: apiKey, params: { model, voice } } as const;

    function fetchForSession() {
        return vi
            .fn<typeof fetch>()
            .mockImplementation(
                async () => new Response(JSON.stringify({ agent_id: "agent-1", data: { list: [] } }), { status: 200 }),
            );
    }

    test("uses the Fish gate for the session lifecycle and by-ID operations", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        const session = new Agent({ client })
            .withMllm(new OpenAIRealtime({ apiKey, url, model, voice, inputAudioTranscription: {} }))
            .withAdvancedFeatures({ enable_rtm: true })
            .createSession(sessionOptions());

        const agentId = await session.start();
        await session.say("hello");
        await session.interrupt();
        await session.getHistory();
        await session.raw.get({ appid: client.appId, agentId }, { headers: { "Agora-Feature": "caller-value" } });
        await session.stop();
        await createPreviewRoute(client, [PreviewFeatures.FishAudio]).agents.stop({ appid: client.appId, agentId });

        expect(fetchMock).toHaveBeenCalledTimes(7);
        for (const [requestUrl, init] of fetchMock.mock.calls) {
            expect(String(requestUrl).startsWith(`${PREVIEW_API_BASE_URL}/`)).toBe(true);
            expect(new Headers(init?.headers).get("agora-feature")).toBe("fish-audio");
        }
        const [joinUrl, joinInit] = fetchMock.mock.calls[0] ?? [];
        expect(String(joinUrl)).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${client.appId}/join`);
        const { properties } = JSON.parse(String(joinInit?.body));
        expect(properties.mllm).toEqual({
            ...mllm,
            params: { ...mllm.params, input_audio_transcription: {} },
        });
        expect(properties.mllm.params.input_audio_transcription).toEqual({});
        expect(properties.advanced_features).toEqual({ enable_rtm: true, enable_mllm: true });
        expect(properties.parameters.data_channel).toBe("rtm");
    });

    test("FishAudioRealtime defaults match OpenAIRealtime with the Fish URL", () => {
        const config = new FishAudioRealtime({ apiKey, voice }).toConfig();
        expect(config).toEqual({
            vendor: "openai",
            api_key: apiKey,
            url,
            params: { model, voice, input_audio_transcription: {} },
        });
        expect(FISH_AUDIO_REALTIME_URL).toBe(url);
        expect(FishAudioRealtimeModels.Mini).toBe(model);
        expect(config).toEqual(
            new OpenAIRealtime({
                apiKey,
                url,
                model,
                voice,
                inputAudioTranscription: {},
            }).toConfig(),
        );
    });

    test("FishAudioRealtime overrides replace defaults, always send transcription, and match OpenAIRealtime", () => {
        const options = {
            apiKey,
            voice,
            greetingMessage: "Hi there",
            failureMessage: "Sorry",
            instructions: "Be brief",
            messages: [{ role: "user", content: "hello" }],
            params: { temperature: 0.5 },
        };
        const config = new FishAudioRealtime(options).toConfig();
        expect(config.greeting_message).toBe("Hi there");
        expect(config.messages).toEqual(options.messages);
        expect(config.params?.input_audio_transcription).toEqual({});
        expect(config).toEqual(new OpenAIRealtime({ ...options, url, model, inputAudioTranscription: {} }).toConfig());
    });

    test("FishAudioRealtime requires apiKey and voice", () => {
        expect(() => new FishAudioRealtime({ voice } as never)).toThrow("FishAudioRealtime requires apiKey");
        expect(() => new FishAudioRealtime({ apiKey } as never)).toThrow("FishAudioRealtime requires voice");
        expect(() => new FishAudioRealtime({ apiKey, voice: "" })).toThrow("FishAudioRealtime requires voice");
    });

    test("FishAudioRealtime sessions use the Fish gate and stop through the same route", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        const session = new Agent({ client })
            .withMllm(new FishAudioRealtime({ apiKey, voice }))
            .createSession(sessionOptions());

        await session.start();
        await session.stop();

        expect(fetchMock).toHaveBeenCalledTimes(2);
        for (const [requestUrl, init] of fetchMock.mock.calls) {
            expect(String(requestUrl).startsWith(`${PREVIEW_API_BASE_URL}/`)).toBe(true);
            expect(new Headers(init?.headers).get("agora-feature")).toBe("fish-audio");
        }
        const [, joinInit] = fetchMock.mock.calls[0] ?? [];
        const { mllm: sent } = JSON.parse(String(joinInit?.body)).properties;
        expect(sent.vendor).toBe("openai");
        expect(sent.params.input_audio_transcription).toEqual({});
    });

    test("FishAudioRealtime with a custom URL falls back to production (routing is body-based)", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        await new Agent({ client })
            .withMllm(new FishAudioRealtime({ apiKey, voice, url: "wss://custom.example/realtime" }))
            .createSession(sessionOptions())
            .start();

        const [requestUrl, init] = fetchMock.mock.calls[0] ?? [];
        expect(String(requestUrl).startsWith(PREVIEW_API_BASE_URL)).toBe(false);
        expect(new Headers(init?.headers).get("agora-feature")).toBeNull();
    });

    test("routes a hand-written MLLM config and preserves omitted transcription", async () => {
        class RawMllm extends BaseMLLM {
            toConfig(): MllmConfig {
                return mllm;
            }
        }

        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        await new Agent({ client }).withMllm(new RawMllm()).createSession(sessionOptions()).start();

        const [requestUrl, init] = fetchMock.mock.calls[0] ?? [];
        expect(String(requestUrl)).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${client.appId}/join`);
        expect(new Headers(init?.headers).get("agora-feature")).toBe("fish-audio");
        expect(JSON.parse(String(init?.body)).properties.mllm).toEqual(mllm);
    });

    test.each<Agora.Mllm>([
        { ...mllm, url: "wss://custom.example/realtime" },
        { ...mllm, url: `${url}?custom=true` },
        { vendor: "openai", params: { model } },
    ])("requires the exact Fish WebSocket URL for %j", (config) => {
        expect(requiredPreviewFeatures({ mllm: config })).toEqual([]);
    });

    test.each<Agora.Mllm>([
        { ...mllm, vendor: "gemini" },
        { url, params: { model } },
    ])("requires the OpenAI MLLM vendor for %j", (config) => {
        expect(requiredPreviewFeatures({ mllm: config })).toEqual([]);
    });

    test("keeps regional routing for other models and the Fish Audio ASR and TTS pipeline", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        const agent = new Agent({ client });

        await agent
            .withMllm(new OpenAIRealtime({ apiKey: "openai-test-key", model: "gpt-realtime" }))
            .createSession(sessionOptions())
            .start();
        await agent
            .withMllm(new OpenAIRealtime({ apiKey, url, model: "another-model" }))
            .createSession(sessionOptions())
            .start();
        await agent
            .withStt(new FishAudioSTT({ apiKey }))
            .withLlm(new OpenAI({ model: "gpt-5-mini" }))
            .withTts(new FishAudioTTS({ key: apiKey, referenceId: voice, backend: "speech-1.5" }))
            .createSession(sessionOptions())
            .start();

        expect(fetchMock).toHaveBeenCalledTimes(3);
        for (const [requestUrl, init] of fetchMock.mock.calls) {
            expect(String(requestUrl).startsWith(PREVIEW_API_BASE_URL)).toBe(false);
            expect(new Headers(init?.headers).get("agora-feature")).toBeNull();
        }
    });

    test("collects both feature flags from the resolved request body", () => {
        const features = requiredPreviewFeatures({
            asr: { vendor: "gemini", params: { model: "gemini-transcribe-live-1" } },
            mllm,
        } as Agora.StartAgentsRequest.Properties);
        expect(features).toEqual([PreviewFeatures.Gemini, PreviewFeatures.FishAudio]);
        expect(previewRequestHeaders(features)).toEqual({ "agora-feature": "gemini,fish-audio" });
    });
});

describe("Soniox Omnio preview", () => {
    const url = "wss://interactions-rt.soniox.com/v1/interactions-websocket";
    const apiKey = "soniox-test-key";
    const systemPrompt = "You are a helpful voice assistant.";
    const greeting = "Hi, I'm Emma. How can I help?";
    const defaultMllm = {
        vendor: "soniox",
        url,
        api_key: apiKey,
        greeting_message: greeting,
        messages: [{ role: "system", content: systemPrompt }],
        params: { model: "omnio-v1", voice: "Emma" },
    };

    function fetchForSession() {
        return vi
            .fn<typeof fetch>()
            .mockImplementation(
                async () => new Response(JSON.stringify({ agent_id: "agent-1", data: { list: [] } }), { status: 200 }),
            );
    }

    test("exposes the Soniox constants", () => {
        expect(SONIOX_OMNIO_URL).toBe(url);
        expect(SonioxOmnioModels).toEqual({ V1: "omnio-v1" });
        expect(PreviewFeatures.SonioxOmnio).toBe("avatar-actions");
    });

    test("SonioxOmnio defaults produce the target body", () => {
        const config = new SonioxOmnio({ apiKey, instructions: systemPrompt, greetingMessage: greeting }).toConfig();
        expect(config).toEqual(defaultMllm);
        expect(config).not.toHaveProperty("enable");
        expect(config).not.toHaveProperty("turn_detection");
        expect(config.params).not.toHaveProperty("input_audio_transcription");
    });

    test("SonioxOmnio with only an API key sends the default model, voice, and URL", () => {
        expect(new SonioxOmnio({ apiKey }).toConfig()).toEqual({
            vendor: "soniox",
            url,
            api_key: apiKey,
            params: { model: "omnio-v1", voice: "Emma" },
        });
    });

    test("SonioxOmnio maps every option", () => {
        const tool = {
            name: "lookup_order",
            description: "Look up an order",
            parameters: { type: "object", properties: {} },
            execution: { type: "http", url: "https://tools.example/lookup" },
        } as never;
        const mcpServer = { name: "orders", endpoint: "https://mcp.example/mcp" } as never;
        const config = new SonioxOmnio({
            apiKey,
            model: SonioxOmnioModels.V1,
            voice: "Adrian",
            url: "wss://custom.example/omnio",
            instructions: systemPrompt,
            messages: [{ role: "user", content: "hello" }],
            greetingMessage: greeting,
            failureMessage: "Sorry, something went wrong.",
            singleLanguage: true,
            initialLanguage: "en",
            languageHints: ["en", "es"],
            speed: 1.1,
            params: { extra: 1, model: "ignored", voice: "ignored", speed: 0.5 },
            tools: [tool],
            mcpServers: [mcpServer],
        }).toConfig();
        expect(config).toEqual({
            vendor: "soniox",
            url: "wss://custom.example/omnio",
            api_key: apiKey,
            greeting_message: greeting,
            failure_message: "Sorry, something went wrong.",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: "hello" },
            ],
            params: {
                extra: 1,
                model: "omnio-v1",
                voice: "Adrian",
                single_language: true,
                initial_language: "en",
                language_hints: ["en", "es"],
                speed: 1.1,
            },
            tools: [tool],
            mcp_servers: [{ ...(mcpServer as object), transport: "streamable_http" }],
        });
    });

    test("SonioxOmnio requires apiKey", () => {
        expect(() => new SonioxOmnio({} as never)).toThrow("SonioxOmnio requires apiKey");
        expect(() => new SonioxOmnio({ apiKey: "" })).toThrow("SonioxOmnio requires apiKey");
        expect(() => new SonioxOmnio({ apiKey: "   " })).toThrow("SonioxOmnio requires apiKey");
    });

    test("SonioxOmnio rejects params.turn_detection", () => {
        expect(() => new SonioxOmnio({ apiKey, params: { turn_detection: { type: "server_vad" } } })).toThrow(
            "SonioxOmnio does not support params.turn_detection; Omnio handles turn-taking itself",
        );
    });

    test("SonioxOmnio rejects params.input_audio_transcription", () => {
        expect(() => new SonioxOmnio({ apiKey, params: { input_audio_transcription: {} } })).toThrow(
            "SonioxOmnio does not support params.input_audio_transcription",
        );
    });

    test.each(["", "   "])("SonioxOmnio uses the defaults for voice, model, and url %j", (value) => {
        expect(new SonioxOmnio({ apiKey, voice: value, model: value, url: value }).toConfig()).toEqual({
            vendor: "soniox",
            url,
            api_key: apiKey,
            params: { model: "omnio-v1", voice: "Emma" },
        });
    });

    test("SonioxOmnio omits messages when the list is empty and there are no instructions", () => {
        expect(new SonioxOmnio({ apiKey, messages: [] }).toConfig()).not.toHaveProperty("messages");
    });

    test("SonioxOmnio passes other params through unchanged", () => {
        const config = new SonioxOmnio({
            apiKey,
            params: { timezone: "Europe/Berlin", recognition_context: { terms: ["Agora"] }, max_duration_ms: 60000 },
        }).toConfig();
        expect(config.params).toEqual({
            timezone: "Europe/Berlin",
            recognition_context: { terms: ["Agora"] },
            max_duration_ms: 60000,
            model: "omnio-v1",
            voice: "Emma",
        });
    });

    test("SonioxOmnio sessions use the avatar-actions gate for every call", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        const session = new Agent({ client })
            .withMllm(new SonioxOmnio({ apiKey, instructions: systemPrompt, greetingMessage: greeting }))
            .withAdvancedFeatures({ enable_rtm: true })
            .createSession(sessionOptions());

        const agentId = await session.start();
        await session.say("hello");
        await session.interrupt();
        await session.getHistory();
        await session.raw.get({ appid: client.appId, agentId }, { headers: { "Agora-Feature": "caller-value" } });
        await session.stop();

        expect(fetchMock).toHaveBeenCalledTimes(6);
        for (const [requestUrl, init] of fetchMock.mock.calls) {
            expect(String(requestUrl).startsWith(`${PREVIEW_API_BASE_URL}/`)).toBe(true);
            expect(new Headers(init?.headers).get("agora-feature")).toBe("avatar-actions");
        }
        const [joinUrl, joinInit] = fetchMock.mock.calls[0] ?? [];
        expect(String(joinUrl)).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${client.appId}/join`);
        const { properties } = JSON.parse(String(joinInit?.body));
        expect(properties.mllm).toEqual(defaultMllm);
        expect(properties.advanced_features).toEqual({ enable_rtm: true, enable_mllm: true });
        expect(properties).not.toHaveProperty("asr");
        expect(properties).not.toHaveProperty("llm");
        expect(properties).not.toHaveProperty("tts");
        expect(properties).not.toHaveProperty("turn_detection");
    });

    test("routes a hand-written Soniox MLLM config", async () => {
        const raw = defaultMllm as unknown as MllmConfig;
        class RawMllm extends BaseMLLM {
            toConfig(): MllmConfig {
                return raw;
            }
        }

        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        await new Agent({ client }).withMllm(new RawMllm()).createSession(sessionOptions()).start();

        const [requestUrl, init] = fetchMock.mock.calls[0] ?? [];
        expect(String(requestUrl)).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${client.appId}/join`);
        expect(new Headers(init?.headers).get("agora-feature")).toBe("avatar-actions");
        expect(JSON.parse(String(init?.body)).properties.mllm).toEqual(defaultMllm);
    });

    test.each<unknown>([
        { vendor: "soniox", params: { model: "omnio-v1" } },
        { vendor: "soniox", params: { model: "unknown-model" } },
        { vendor: "soniox", params: {} },
        { vendor: "soniox" },
    ])("routes raw Soniox config %j to preview", (mllm) => {
        expect(requiredPreviewFeatures({ mllm } as Agora.StartAgentsRequest.Properties)).toEqual([
            PreviewFeatures.SonioxOmnio,
        ]);
    });

    test("leaves a non-Soniox vendor with an Omnio model off preview routing", () => {
        const mllm = { vendor: "openai", params: { model: "omnio-v1" } } as Agora.Mllm;
        expect(requiredPreviewFeatures({ mllm })).toEqual([]);
    });

    test("a Soniox config with an unknown model still routes to preview", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        await new Agent({ client })
            .withMllm(new SonioxOmnio({ apiKey, model: "unknown-model" }))
            .createSession(sessionOptions())
            .start();

        const [requestUrl, init] = fetchMock.mock.calls[0] ?? [];
        expect(String(requestUrl)).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${client.appId}/join`);
        expect(new Headers(init?.headers).get("agora-feature")).toBe("avatar-actions");
    });

    test("debug redaction hides the Soniox API key", () => {
        const redacted = redactSecrets({ properties: { mllm: defaultMllm } }) as {
            properties: { mllm: Record<string, unknown> };
        };
        expect(redacted.properties.mllm.api_key).toBe(REDACTED);
        expect(JSON.stringify(redacted)).not.toContain(apiKey);
    });
});

describe("Rime Prism preview", () => {
    const url = "wss://prism.api.rime.ai/v1/realtime";
    const apiKey = "rime-test-key";
    const systemPrompt = "You are a helpful voice assistant.";
    const greeting = "Hi, I'm Emma. How can I help?";
    const defaultMllm = {
        vendor: "rime",
        url,
        api_key: apiKey,
        greeting_message: greeting,
        messages: [{ role: "system", content: systemPrompt }],
        params: { voice: "aurora" },
        turn_detection: { mode: "server_vad" },
    };

    function fetchForSession() {
        return vi
            .fn<typeof fetch>()
            .mockImplementation(
                async () => new Response(JSON.stringify({ agent_id: "agent-1", data: { list: [] } }), { status: 200 }),
            );
    }

    test("exposes the Rime Prism constants", () => {
        expect(RIME_PRISM_URL).toBe(url);
        expect(PreviewFeatures.RimePrism).toBe("avatar-actions");
    });

    test("RimePrism with only an API key sends the exact default body", () => {
        expect(new RimePrism({ apiKey }).toConfig()).toEqual({
            vendor: "rime",
            url,
            api_key: apiKey,
            params: { voice: "aurora" },
            turn_detection: { mode: "server_vad" },
        });
    });

    test("RimePrism defaults produce the reference body", () => {
        const config = new RimePrism({ apiKey, instructions: systemPrompt, greetingMessage: greeting }).toConfig();
        expect(config).toEqual(defaultMllm);
        expect(config).not.toHaveProperty("enable");
    });

    test("RimePrism maps every option", () => {
        const tool = {
            name: "lookup_order",
            description: "Look up an order",
            parameters: { type: "object", properties: {} },
            execution: { type: "http", url: "https://tools.example/lookup" },
        } as never;
        const mcpServer = { name: "orders", endpoint: "https://mcp.example/mcp" } as never;
        const config = new RimePrism({
            apiKey,
            url: "wss://custom.example/prism",
            voice: "luna",
            instructions: systemPrompt,
            messages: [{ role: "user", content: "hello" }],
            greetingMessage: greeting,
            failureMessage: "Sorry, something went wrong.",
            turnDetection: { mode: "semantic_vad" },
            params: { extra: 1, voice: "ignored" },
            tools: [tool],
            mcpServers: [mcpServer],
        }).toConfig();
        expect(config).toEqual({
            vendor: "rime",
            url: "wss://custom.example/prism",
            api_key: apiKey,
            greeting_message: greeting,
            failure_message: "Sorry, something went wrong.",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: "hello" },
            ],
            params: { extra: 1, voice: "luna" },
            turn_detection: { mode: "semantic_vad" },
            tools: [tool],
            mcp_servers: [{ ...(mcpServer as object), transport: "streamable_http" }],
        });
    });

    test("RimePrism requires apiKey", () => {
        expect(() => new RimePrism({} as never)).toThrow("RimePrism requires apiKey");
        expect(() => new RimePrism({ apiKey: "" })).toThrow("RimePrism requires apiKey");
        expect(() => new RimePrism({ apiKey: "   " })).toThrow("RimePrism requires apiKey");
    });

    test.each(["", "   "])("RimePrism uses the defaults for voice and url %j", (value) => {
        expect(new RimePrism({ apiKey, voice: value, url: value }).toConfig()).toMatchObject({
            url,
            params: { voice: "aurora" },
        });
    });

    test("RimePrism puts instructions before messages and omits an empty list", () => {
        const config = new RimePrism({
            apiKey,
            instructions: "first",
            messages: [{ role: "user", content: "second" }],
        }).toConfig();
        expect(config.messages).toEqual([
            { role: "system", content: "first" },
            { role: "user", content: "second" },
        ]);
        expect(new RimePrism({ apiKey, messages: [] }).toConfig()).not.toHaveProperty("messages");
    });

    test("RimePrism typed voice wins over params.voice, which wins over the default", () => {
        const config = new RimePrism({ apiKey, voice: "luna", params: { voice: "other", extra: true } }).toConfig();
        expect(config.params).toEqual({ extra: true, voice: "luna" });
        expect(new RimePrism({ apiKey, params: { voice: "other" } }).toConfig().params).toEqual({ voice: "other" });
        expect(new RimePrism({ apiKey, params: { voice: "  " } }).toConfig().params).toEqual({ voice: "aurora" });
        expect(new RimePrism({ apiKey, voice: "  ", params: { voice: "x" } }).toConfig().params).toEqual({
            voice: "x",
        });
    });

    test("RimePrism sessions use the avatar-actions gate and send enable_mllm, not mllm.enable", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        const session = new Agent({ client })
            .withMllm(new RimePrism({ apiKey, instructions: systemPrompt, greetingMessage: greeting }))
            .withAdvancedFeatures({ enable_rtm: true })
            .withParameters({ data_channel: "rtm", mllm_direct_audio: true })
            .createSession(sessionOptions());

        const agentId = await session.start();
        await session.say("hello");
        await session.interrupt();
        await session.getHistory();
        await session.raw.get({ appid: client.appId, agentId }, { headers: { "Agora-Feature": "caller-value" } });
        await session.stop();

        expect(fetchMock).toHaveBeenCalledTimes(6);
        for (const [requestUrl, init] of fetchMock.mock.calls) {
            expect(String(requestUrl).startsWith(`${PREVIEW_API_BASE_URL}/`)).toBe(true);
            expect(new Headers(init?.headers).get("agora-feature")).toBe("avatar-actions");
        }
        const [joinUrl, joinInit] = fetchMock.mock.calls[0] ?? [];
        expect(String(joinUrl)).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${client.appId}/join`);
        const { properties } = JSON.parse(String(joinInit?.body));
        expect(properties.mllm).toEqual(defaultMllm);
        expect(properties.mllm).not.toHaveProperty("enable");
        expect(properties.advanced_features).toEqual({ enable_rtm: true, enable_mllm: true });
        expect(properties.parameters.mllm_direct_audio).toBe(true);
        expect(properties.parameters.data_channel).toBe("rtm");
    });

    test("mllm_direct_audio is sent only when set", async () => {
        const fetchMock = fetchForSession();
        await new Agent({ client: createClient(fetchMock) })
            .withMllm(new RimePrism({ apiKey }))
            .createSession(sessionOptions())
            .start();
        const { properties } = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
        expect(properties.parameters ?? {}).not.toHaveProperty("mllm_direct_audio");
    });

    test("the parameters constructor option reaches the start body", async () => {
        const fetchMock = fetchForSession();
        await new Agent({ client: createClient(fetchMock), parameters: { mllm_direct_audio: true } })
            .withMllm(new RimePrism({ apiKey }))
            .createSession(sessionOptions())
            .start();
        const { properties } = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
        expect(properties.parameters.mllm_direct_audio).toBe(true);
    });

    test("routes a hand-written Rime MLLM config", async () => {
        const raw = defaultMllm as unknown as MllmConfig;
        class RawMllm extends BaseMLLM {
            toConfig(): MllmConfig {
                return raw;
            }
        }

        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        await new Agent({ client }).withMllm(new RawMllm()).createSession(sessionOptions()).start();

        const [requestUrl, init] = fetchMock.mock.calls[0] ?? [];
        expect(String(requestUrl)).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${client.appId}/join`);
        expect(new Headers(init?.headers).get("agora-feature")).toBe("avatar-actions");
    });

    test.each<unknown>([
        { vendor: "rime" },
        { vendor: "rime", params: {} },
        { vendor: "rime", params: { voice: "x" } },
    ])("routes raw Rime config %j to preview", (mllm) => {
        expect(requiredPreviewFeatures({ mllm } as Agora.StartAgentsRequest.Properties)).toEqual([
            PreviewFeatures.RimePrism,
        ]);
    });

    test("a tts.vendor rime config does not route to preview", () => {
        const tts = { vendor: "rime", params: { api_key: "k", speaker: "s", modelId: "mist" } };
        expect(requiredPreviewFeatures({ tts } as unknown as Agora.StartAgentsRequest.Properties)).toEqual([]);
    });

    test("a session with RimeTTS stays on the production endpoint", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        await new Agent({ client })
            .withStt(new DeepgramSTT({ apiKey: "test" }))
            .withLlm(new OpenAI({ model: "gpt-5-mini" }))
            .withTts(new RimeTTS({ key: "rime-key", speaker: "speaker", modelId: "mist" }))
            .createSession(sessionOptions())
            .start();

        const [requestUrl, init] = fetchMock.mock.calls[0] ?? [];
        expect(String(requestUrl).startsWith(PREVIEW_API_BASE_URL)).toBe(false);
        expect(new Headers(init?.headers).get("agora-feature")).toBeNull();
    });

    test("debug redaction hides the Rime API key", () => {
        const redacted = redactSecrets({ properties: { mllm: defaultMllm } }) as {
            properties: { mllm: Record<string, unknown> };
        };
        expect(redacted.properties.mllm.api_key).toBe(REDACTED);
        expect(JSON.stringify(redacted)).not.toContain(apiKey);
    });
});

describe("Gradium two-voice preview", () => {
    const apiKey = "gradium-test-key";
    const speakers = [
        { name: "Harper", voiceId: "voice-harper" },
        { name: "Nolan", voiceId: "voice-nolan" },
    ];
    const twoVoiceTts = {
        vendor: "gradium",
        params: {
            api_key: apiKey,
            speakers: [
                { name: "Harper", voice_id: "voice-harper" },
                { name: "Nolan", voice_id: "voice-nolan" },
            ],
        },
    };

    function fetchForSession() {
        return vi
            .fn<typeof fetch>()
            .mockImplementation(
                async () => new Response(JSON.stringify({ agent_id: "agent-1", data: { list: [] } }), { status: 200 }),
            );
    }

    function cascade(agent: Agent): Agent {
        return agent.withStt(new DeepgramSTT({ apiKey: "test" })).withLlm(
            new OpenAI({
                model: "gpt-5-mini",
                systemMessages: [
                    {
                        role: "system",
                        content: "Write {Harper} or {Nolan} before each speaker's words.",
                    },
                ],
            }),
        );
    }

    test("exposes the Gradium speakers feature", () => {
        expect(PreviewFeatures.GradiumSpeakers).toBe("avatar-actions");
    });

    test("GradiumTTS with speakers sessions use the preview endpoint", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        const session = cascade(new Agent({ client }))
            .withTts(new GradiumTTS({ apiKey, speakers }))
            .createSession(sessionOptions());

        await session.start();
        await session.stop();

        expect(fetchMock).toHaveBeenCalledTimes(2);
        for (const [requestUrl, init] of fetchMock.mock.calls) {
            expect(String(requestUrl).startsWith(`${PREVIEW_API_BASE_URL}/`)).toBe(true);
            expect(new Headers(init?.headers).get("agora-feature")).toBe(PreviewFeatures.GradiumSpeakers);
        }
        const [joinUrl, joinInit] = fetchMock.mock.calls[0] ?? [];
        expect(String(joinUrl)).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${client.appId}/join`);
        const { properties } = JSON.parse(String(joinInit?.body));
        expect(properties.tts).toEqual(twoVoiceTts);
    });

    test("routes a hand-written two-voice Gradium TTS config", async () => {
        class RawTts extends BaseTTS {
            toConfig(): TtsConfig {
                return twoVoiceTts as unknown as TtsConfig;
            }
        }

        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        await cascade(new Agent({ client })).withTts(new RawTts()).createSession(sessionOptions()).start();

        const [requestUrl, init] = fetchMock.mock.calls[0] ?? [];
        expect(String(requestUrl)).toBe(`${PREVIEW_API_BASE_URL}/v2/projects/${client.appId}/join`);
        expect(new Headers(init?.headers).get("agora-feature")).toBe(PreviewFeatures.GradiumSpeakers);
    });

    test("routes raw two-voice Gradium config to preview", () => {
        expect(requiredPreviewFeatures({ tts: twoVoiceTts } as unknown as Agora.StartAgentsRequest.Properties)).toEqual(
            [PreviewFeatures.GradiumSpeakers],
        );
    });

    test.each<unknown>([
        { vendor: "gradium", params: { api_key: apiKey } },
        { vendor: "gradium", params: { api_key: apiKey, voice_id: "voice" } },
        { vendor: "gradium", params: { api_key: apiKey, speakers: [] } },
        { vendor: "gradium", params: { api_key: apiKey, speakers: "Harper" } },
        { vendor: "gradium" },
        { vendor: "rime", params: { speakers: [{ name: "Harper", voice_id: "v" }] } },
    ])("leaves %j on production routing", (tts) => {
        expect(requiredPreviewFeatures({ tts } as unknown as Agora.StartAgentsRequest.Properties)).toEqual([]);
    });

    test("a session with single-voice GradiumTTS stays on the production endpoint", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        await cascade(new Agent({ client }))
            .withTts(new GradiumTTS({ apiKey, voiceId: "voice" }))
            .createSession(sessionOptions())
            .start();

        const [requestUrl, init] = fetchMock.mock.calls[0] ?? [];
        expect(String(requestUrl).startsWith(PREVIEW_API_BASE_URL)).toBe(false);
        expect(new Headers(init?.headers).get("agora-feature")).toBeNull();
    });
});

describe("Gemini Live Duplex preview", () => {
    const apiKey = "google-test-key";
    const defaultMllm = {
        vendor: "gemini_duplex",
        url: "wss://generativelanguage.googleapis.com/v1beta/interactions/live",
        api_key: apiKey,
        params: { model: "models/gemini-live-duplex-1" },
        turn_detection: { mode: "server_vad" },
    };

    function fetchForSession() {
        return vi
            .fn<typeof fetch>()
            .mockImplementation(
                async () => new Response(JSON.stringify({ agent_id: "agent-1", data: { list: [] } }), { status: 200 }),
            );
    }

    test("exposes the constants", () => {
        expect(GeminiLiveDuplexModels).toEqual({ LiveDuplex1: "models/gemini-live-duplex-1" });
        expect(GEMINI_LIVE_DUPLEX_URL).toBe(defaultMllm.url);
    });

    test("a default instance sends the target body", () => {
        expect(new GeminiLiveDuplex({ apiKey }).toConfig()).toEqual(defaultMllm);
    });

    test("maps every option", () => {
        const config = new GeminiLiveDuplex({
            apiKey: ` ${apiKey} `,
            model: "models/other",
            url: "wss://example.test/live",
            voice: "Puck",
            language: "en-US",
            instructions: "Be brief.",
            thinkingLevel: "high",
            googleSearch: true,
            greetingMessage: "Hello",
            failureMessage: "Sorry",
            turnDetection: { mode: "server_vad" },
        }).toConfig();
        expect(config).toEqual({
            vendor: "gemini_duplex",
            url: "wss://example.test/live",
            api_key: apiKey,
            params: {
                model: "models/other",
                instructions: "Be brief.",
                voice: "Puck",
                language: "en-US",
                thinking_level: "high",
                google_search: true,
            },
            turn_detection: { mode: "server_vad" },
            greeting_message: "Hello",
            failure_message: "Sorry",
        });
    });

    test("omits google_search and thinking_level when unset, sends google_search false", () => {
        const params = new GeminiLiveDuplex({ apiKey }).toConfig().params ?? {};
        expect(params).not.toHaveProperty("google_search");
        expect(params).not.toHaveProperty("thinking_level");
        expect(new GeminiLiveDuplex({ apiKey, googleSearch: false }).toConfig().params?.google_search).toBe(false);
    });

    test.each(["low", "medium", "high"] as const)("thinkingLevel %s is sent as params.thinking_level", (level) => {
        expect(new GeminiLiveDuplex({ apiKey, thinkingLevel: level }).toConfig().params?.thinking_level).toBe(level);
    });

    test("requires apiKey and a valid thinkingLevel", () => {
        expect(() => new GeminiLiveDuplex({} as never)).toThrow("GeminiLiveDuplex requires apiKey");
        expect(() => new GeminiLiveDuplex({ apiKey: "  " })).toThrow("GeminiLiveDuplex requires apiKey");
        expect(() => new GeminiLiveDuplex({ apiKey, thinkingLevel: "max" as never })).toThrow("thinkingLevel");
    });

    test("turn_detection is always server_vad and other modes are rejected", () => {
        expect(new GeminiLiveDuplex({ apiKey }).toConfig().turn_detection).toEqual({ mode: "server_vad" });
        expect(
            new GeminiLiveDuplex({ apiKey, turnDetection: { mode: "server_vad" } }).toConfig().turn_detection,
        ).toEqual({
            mode: "server_vad",
        });
        for (const mode of ["agora_vad", "semantic_vad"] as const) {
            expect(() => new GeminiLiveDuplex({ apiKey, turnDetection: { mode } })).toThrow(
                `GeminiLiveDuplex only supports turnDetection mode server_vad, got ${mode}`,
            );
        }
        expect(() => new GeminiLiveDuplex({ apiKey, turnDetection: {} })).toThrow("server_vad");
    });

    test.each(["models/gemini-live-duplex-1", "gemini-live-duplex-1"])(
        "GeminiLive rejects %s and points to GeminiLiveDuplex",
        (model) => {
            expect(() => new GeminiLive({ apiKey, model })).toThrow("GeminiLiveDuplex");
        },
    );

    test("sessions use the gemini preview route for every call", async () => {
        const fetchMock = fetchForSession();
        const client = createClient(fetchMock);
        const session = new Agent({ client })
            .withMllm(new GeminiLiveDuplex({ apiKey }))
            .withAdvancedFeatures({ enable_rtm: true })
            .createSession(sessionOptions());

        const agentId = await session.start();
        await session.say("hello");
        await session.interrupt();
        await session.getHistory();
        await session.raw.get({ appid: client.appId, agentId }, { headers: { "Agora-Feature": "caller-value" } });
        await session.stop();

        expect(fetchMock).toHaveBeenCalledTimes(6);
        for (const [requestUrl, init] of fetchMock.mock.calls) {
            expect(String(requestUrl).startsWith(`${PREVIEW_API_BASE_URL}/`)).toBe(true);
            expect(new Headers(init?.headers).get("agora-feature")).toBe("gemini");
        }
        const [, joinInit] = fetchMock.mock.calls[0] ?? [];
        const { properties } = JSON.parse(String(joinInit?.body));
        expect(properties.mllm).toEqual(defaultMllm);
        expect(properties.advanced_features).toEqual({ enable_rtm: true, enable_mllm: true });
        expect(properties).not.toHaveProperty("asr");
        expect(properties).not.toHaveProperty("llm");
        expect(properties).not.toHaveProperty("tts");
    });

    test("routes a hand-written gemini_duplex config, whatever the model", () => {
        const properties = { mllm: { vendor: "gemini_duplex", params: { model: "anything" } } };
        expect(requiredPreviewFeatures(properties as unknown as Agora.StartAgentsRequest.Properties)).toEqual([
            PreviewFeatures.Gemini,
        ]);
    });
});

describe("preview feature detection", () => {
    test.each(GEMINI_ASR_PREVIEW_MODEL_IDS)("routes raw Gemini ASR %s by model ID", (model) => {
        const properties = {
            asr: { vendor: "gemini", params: { model } },
            mllm: { vendor: "gemini", params: { model: GeminiLiveModels.Live4 } },
        } as Agora.StartAgentsRequest.Properties;
        expect(requiredPreviewFeatures({ asr: properties.asr })).toEqual([PreviewFeatures.Gemini]);
        expect(requiredPreviewFeatures({ mllm: properties.mllm })).toEqual([PreviewFeatures.Gemini]);
        const features = requiredPreviewFeatures(properties);
        expect(features).toEqual([PreviewFeatures.Gemini]);
        expect(previewRequestHeaders(features)).toEqual({ "agora-feature": "gemini" });
    });

    test("exposes named constants for the Gemini ASR preview models", () => {
        expect(GeminiSTTModels.TranscribeLive1).toBe("gemini-transcribe-live-1");
        expect(GeminiSTTModels.Transcribe1).toBe("gemini-transcribe-1");
        for (const model of [GeminiSTTModels.TranscribeLive1, GeminiSTTModels.Transcribe1]) {
            const asr = withGeminiAsr(new Agent({ client: createClient() }), model).toProperties({
                channel: "preview-channel",
                agentUid: "1",
                remoteUids: ["100"],
                token: "test-token",
            }).asr;
            expect(requiredPreviewFeatures({ asr })).toEqual([PreviewFeatures.Gemini]);
        }
    });

    test("leaves the GA Gemini ASR vendor off preview routing", () => {
        expect(
            requiredPreviewFeatures({ asr: { vendor: "gemini" } } as unknown as Agora.StartAgentsRequest.Properties),
        ).toEqual([]);
    });

    test.each([123, { id: "gemini-transcribe-live-1" }, "models/gemini-transcribe-live-1"])(
        "leaves unlisted or malformed Gemini ASR model %j off preview routing",
        (model) => {
            const properties = {
                asr: { vendor: "gemini", params: { model } },
            } as unknown as Agora.StartAgentsRequest.Properties;
            expect(requiredPreviewFeatures(properties)).toEqual([]);
        },
    );

    test("leaves a GA pipeline alone", () => {
        expect(
            requiredPreviewFeatures({
                asr: { vendor: "microsoft", params: { model: "gemini-transcribe-live-1" } },
            } as unknown as Agora.StartAgentsRequest.Properties),
        ).toEqual([]);
    });

    test("standard AgoraClient accepts Gemini ASR", async () => {
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockResolvedValue(new Response(JSON.stringify({ agent_id: "agent-1" }), { status: 200 }));
        const session = withGeminiAsr(new Agent({ client: createClient(fetchMock) })).createSession(sessionOptions());

        await expect(session.start()).resolves.toBe("agent-1");
    });
});

test("legacy GPT Live integration routes the full session to production without a feature gate", async () => {
    const fetchMock = vi
        .fn<typeof fetch>()
        .mockImplementation(
            async () => new Response(JSON.stringify({ agent_id: "agent-1", data: { list: [] } }), { status: 200 }),
        );
    const session = new Agent({ client: createClient(fetchMock) })
        .withMllm(new OpenAIGPTLive({ apiKey: "test", prompt: "Be brief", outputIdleEndMs: 0 }))
        .createSession(sessionOptions());
    await session.start();
    await session.say("hello");
    await session.interrupt();
    await session.getHistory();
    await session.stop();
    expect(fetchMock.mock.calls).toHaveLength(5);
    for (const [url, init] of fetchMock.mock.calls) {
        expect(String(url).startsWith(PREVIEW_API_BASE_URL)).toBe(false);
        expect(new Headers(init?.headers).get("agora-feature")).toBeNull();
    }
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.properties.mllm).not.toHaveProperty("enable");
    expect(body.properties.advanced_features).toEqual({ enable_mllm: true });
    expect(body.properties.mllm).toMatchObject({
        vendor: "openai_gpt_live",
        url: "wss://api.openai.com/v1/live/sessions",
        params: { model: "gpt-live-1", prompt: "Be brief", output_idle_end_ms: 0 },
    });
});

test("Gemini 3.8 MLLM routes its full session through production", async () => {
    const fetchMock = vi
        .fn<typeof fetch>()
        .mockImplementation(
            async () => new Response(JSON.stringify({ agent_id: "agent-1", data: { list: [] } }), { status: 200 }),
        );
    const session = new Agent({ client: createClient(fetchMock, { "agora-feature": "wrong" }) })
        .withMllm(
            new GeminiLive({
                apiKey: API_KEY,
                model: GeminiLiveModels.Live38ExtendedThinking,
                thinkingLevel: "medium",
            }),
        )
        .withGreeting("Hello")
        .createSession(sessionOptions());
    await session.start();
    await session.say("hello");
    await session.interrupt();
    await session.getHistory();
    await session.stop();

    expect(fetchMock.mock.calls).toHaveLength(5);
    for (const [url, init] of fetchMock.mock.calls) {
        expect(String(url).startsWith(PREVIEW_API_BASE_URL)).toBe(false);
        expect(new Headers(init?.headers).get("agora-feature")).toBe("wrong");
    }
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.properties.mllm).toMatchObject({
        vendor: "gemini",
        api_key: API_KEY,
        greeting_message: "Hello",
        params: { model: "models/gemini-3.8-live-extended-thinking", thinking_level: "medium" },
    });
    expect(body.properties.mllm.params.api_key).toBeUndefined();
    expect(body.properties.mllm.greeting).toBeUndefined();
});

test("GPT Live v3 warns and drops agent-level turn detection", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
        const properties = new Agent({ client: createClient() })
            .withMllm(new OpenAIGPTLive({ apiKey: "test" }))
            .withTurnDetection({ language: "en-US" })
            .toProperties({
                channel: "preview-channel",
                agentUid: "1",
                remoteUids: ["100"],
                token: "test-token",
            });
        expect(properties).not.toHaveProperty("turn_detection");
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("ignores agent-level turn_detection"));
    } finally {
        warn.mockRestore();
    }
});
