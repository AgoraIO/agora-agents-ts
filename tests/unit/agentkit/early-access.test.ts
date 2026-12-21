import { describe, expect, it, vi } from "vitest";
import {
    Agent,
    AgoraClient,
    Area,
    DeepgramSTT,
    FishAudioRealtime,
    GEMINI_LIVE_MODEL_TABLE,
    GEMINI_PREVIEW_MLLM_MODELS,
    GeminiLive,
    GeminiLiveDuplex,
    GeminiLiveModels,
    GeminiSTT,
    GeminiSTTModels,
    GradiumTTS,
    OpenAI,
    OpenAIRealtime,
    QwenOmni,
    RimePrism,
    RimeTTS,
    requiredPreviewFeatures,
    SavedAgent,
    SonioxOmnio,
    secretRef,
    V3ValidationError,
} from "../../../src/index.js";

type Client = AgoraClient;
const FISH_URL = "wss://api.fish.audio/v1/realtime";
const transport = { type: "rtc" as const, channel: "room", uid: "1", subscribe_uids: ["2"] };
const options = { channel: "room", agentUid: "1", remoteUids: ["2"] };
const speakers = [
    { name: "Harper", voiceId: "v1" },
    { name: "Nolan", voiceId: "v2" },
];

function setup(headers?: Record<string, string>, area: Area = Area.US) {
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const started = init?.method === "POST" && /\/sessions(\/ephemeral)?$/.test(String(input));
        return new Response(
            JSON.stringify({
                agent_session_id: "run",
                status: String(input).endsWith(":stop") ? "stopping" : "running",
                create_ts: 1,
                items: [],
            }),
            { status: started ? 201 : 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
        );
    });
    const client = new AgoraClient({
        area,
        appId: "app",
        customerId: "id",
        customerSecret: "secret",
        fetch,
        headers,
        // The CN region has no default host.
        ...(area === Area.CN && { v3: { baseUrl: "https://cn.example" } }),
    } as ConstructorParameters<typeof AgoraClient>[0]);
    const feature = (index = 0) => new Headers(fetch.mock.calls[index]?.[1]?.headers).get("agora-feature");
    const pipeline = (index = 0) => JSON.parse(String(fetch.mock.calls[index]?.[1]?.body)).agent.pipeline;
    return { client, fetch, feature, pipeline };
}
const agent = (client: Client) => new Agent({ client }).withInstructions("Help the caller.");
const cascade = (client: Client, stt: any, tts: any) =>
    agent(client)
        .withStt(stt)
        .withLlm(new OpenAI({ apiKey: "k", url: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini" }))
        .withTts(tts);
const deepgram = () => new DeepgramSTT({ apiKey: "k", model: "nova-3" });
const rimeTts = () => new RimeTTS({ key: "k", speaker: "astra", modelId: "mistv2" });
const twoSpeakers = () => new GradiumTTS({ apiKey: "k", speakers });

const EARLY_ACCESS: [string, string, (client: Client) => Agent<any, any>][] = [
    ["Rime Prism", "avatar-actions", (c) => agent(c).withMllm(new RimePrism({ apiKey: "k" }))],
    ["Soniox Omnio", "avatar-actions", (c) => agent(c).withMllm(new SonioxOmnio({ apiKey: "k", model: "next" }))],
    ["Gemini Live Duplex", "gemini", (c) => agent(c).withMllm(new GeminiLiveDuplex({ apiKey: "k", model: "next" }))],
    ["Fish Audio Realtime", "fish-audio", (c) => agent(c).withMllm(new FishAudioRealtime({ apiKey: "k", voice: "v" }))],
    ...[GeminiLiveModels.Live4, GeminiLiveModels.Live4Translate, GeminiLiveModels.Live1].map(
        (model): (typeof EARLY_ACCESS)[number] => [
            model,
            "gemini",
            (c) => agent(c).withMllm(new GeminiLive({ apiKey: "k", model })),
        ],
    ),
    ...[GeminiSTTModels.TranscribeLive1, GeminiSTTModels.Transcribe1].map((model): (typeof EARLY_ACCESS)[number] => [
        model,
        "gemini",
        (c) => cascade(c, new GeminiSTT({ apiKey: "k", model }), rimeTts()),
    ]),
    ["Gradium Full-Duplex TTS", "avatar-actions", (c) => cascade(c, deepgram(), twoSpeakers())],
];

const PRODUCTION: [string, (client: Client) => Agent<any, any>][] = [
    ["OpenAI Realtime", (c) => agent(c).withMllm(new OpenAIRealtime({ apiKey: "k", model: "gpt-realtime" }))],
    ["Gemini 3.8", (c) => agent(c).withMllm(new GeminiLive({ apiKey: "k" }))],
    ["an unknown Gemini model", (c) => agent(c).withMllm(new GeminiLive({ apiKey: "k", model: "gemini-4-live-x" }))],
    ["Gemini STT", (c) => cascade(c, new GeminiSTT({ apiKey: "k" }), rimeTts())],
    ["Rime TTS", (c) => cascade(c, deepgram(), rimeTts())],
    ["single-voice Gradium", (c) => cascade(c, deepgram(), new GradiumTTS({ apiKey: "k", voiceId: "v1" }))],
    [
        "another Fish endpoint",
        (c) => agent(c).withMllm(new FishAudioRealtime({ apiKey: "k", voice: "v", url: `${FISH_URL}/` })),
    ],
    ["another Fish model", (c) => agent(c).withMllm(new FishAudioRealtime({ apiKey: "k", voice: "v", model: "x" }))],
];

describe("early access header", () => {
    it.each(EARLY_ACCESS)("is sent for %s on the start request only", async (_name, expected, build) => {
        const { client, fetch, feature } = setup();
        const session = build(client).createSession(options);
        await session.start();
        await session.getInfo();
        await session.say("Hi");
        await session.inject("Hi");
        await session.interrupt();
        await session.update({ messages: [{ role: "user", content: "Hi" }] } as never);
        await client.sessions.history({ agentSessionId: "run" });
        await client.sessions.list();
        await session.stop();
        await client.sessions.start({ agent_id: "saved", transport });
        expect(feature()).toBe(expected);
        expect(fetch).toHaveBeenCalledTimes(10);
        for (const [index, [url]] of fetch.mock.calls.entries()) {
            expect(String(url)).toMatch(/^https:\/\/agents\.api\.agora\.io\/v1\/projects\/app\/sessions/);
            if (index) expect(feature(index)).toBeNull();
        }
        expect(String(fetch.mock.calls[0]![0])).toMatch(/\/sessions\/ephemeral$/);
    });

    it.each(PRODUCTION)("is not sent for %s", async (_name, build) => {
        const { client, feature } = setup();
        await build(client).createSession(options).start();
        expect(feature()).toBeNull();
    });

    it("combines and orders several features", async () => {
        const { client, feature } = setup();
        await cascade(client, new GeminiSTT({ apiKey: "k", model: GeminiSTTModels.Transcribe1 }), twoSpeakers())
            .createSession(options)
            .start();
        expect(feature()).toBe("gemini,avatar-actions");
    });

    it("covers raw low-level bodies and leaves provider parameters alone", async () => {
        const { client, feature, pipeline } = setup();
        const params = { flag: false, n: 0, list: [], nested: { a: [] } };
        const start = (mllm: object) =>
            client.sessions.startEphemeral({
                agent: {
                    pipeline: {
                        mode: "realtime",
                        mllm: { credential: { mode: "byok", fields: { api_key: "k" } }, ...mllm } as never,
                    },
                },
                transport,
            });
        await start({ vendor: "acme", params });
        await start({ vendor: "rime", params });
        await start({ vendor: "gemini", params: { model: "gemini-4-live" } });
        await start({ vendor: "openai", url: FISH_URL, model: "realtime-1-mini" });
        expect([0, 1, 2, 3].map(feature)).toEqual([null, "avatar-actions", "gemini", "fish-audio"]);
        expect(pipeline(0).mllm.params).toEqual(params);
        expect(pipeline(1).mllm.params).toEqual(params);
    });

    it("adds to a value supplied by the caller without changing shared headers", async () => {
        const headers = { "Agora-Feature": "custom, gemini" };
        const { client, feature } = setup(headers);
        await agent(client)
            .withMllm(new RimePrism({ apiKey: "k" }))
            .createSession(options)
            .start();
        await agent(client)
            .withMllm(new OpenAIRealtime({ apiKey: "k" }))
            .createSession(options)
            .start();
        expect(feature(0)).toBe("avatar-actions,custom,gemini");
        expect(feature(1)).toBe("custom, gemini");
        expect(headers).toEqual({ "Agora-Feature": "custom, gemini" });
    });

    it("stays separate between concurrent sessions on one client", async () => {
        const { client, fetch } = setup();
        await Promise.all(
            [
                new RimePrism({ apiKey: "k" }),
                new OpenAIRealtime({ apiKey: "k" }),
                new GeminiLiveDuplex({ apiKey: "k" }),
            ].map((vendor) => agent(client).withMllm(vendor).createSession(options).start()),
        );
        const sent = Object.fromEntries(
            fetch.mock.calls.map(([, init]) => [
                JSON.parse(String(init?.body)).agent.pipeline.mllm.vendor,
                new Headers(init?.headers).get("agora-feature"),
            ]),
        );
        expect(sent).toEqual({ rime: "avatar-actions", openai: null, gemini_duplex: "gemini" });
    });

    it("is sent again when the caller retries", async () => {
        const { client, fetch, feature } = setup();
        fetch.mockResolvedValueOnce(new Response(JSON.stringify({ reason: "Busy" }), { status: 503 }));
        const session = agent(client)
            .withMllm(new RimePrism({ apiKey: "k" }))
            .createSession(options);
        await expect(session.start()).rejects.toMatchObject({ statusCode: 503 });
        expect(fetch).toHaveBeenCalledTimes(1);
        await session.start();
        expect([feature(0), feature(1)]).toEqual(["avatar-actions", "avatar-actions"]);
        expect(fetch.mock.calls[1]![0]).toBe(fetch.mock.calls[0]![0]);
    });
});

describe("saving", () => {
    it.each(EARLY_ACCESS)("rejects %s before any request", async (name, _feature, build) => {
        const { client, fetch } = setup();
        const config = build(client);
        const message = `${name} is currently available for ephemeral sessions only. Use agent.createSession() to start a session without saving the agent.`;
        const saved = new SavedAgent(client, { agent_id: "a", agent_name: "A" } as never, '"1"');
        for (const save of [() => config.save({ name: "A" }), () => saved.update(config)]) {
            const error = await (async () => save())().catch((e: unknown) => e);
            expect(error).toBeInstanceOf(V3ValidationError);
            expect((error as Error).message).toBe(message);
        }
        expect(fetch).not.toHaveBeenCalled();
    });

    it("still saves production providers and allows low-level creation", async () => {
        const { client, fetch, feature } = setup();
        await agent(client)
            .withMllm(new OpenAIRealtime({ apiKey: secretRef("set", "key"), model: "gpt-realtime" }))
            .save({ name: "A" });
        await client.agents.create({
            agent_name: "B",
            pipeline: {
                mode: "realtime",
                mllm: { vendor: "rime", credential: { mode: "byok", fields: { api_key: secretRef("set", "key") } } },
            },
        });
        expect(fetch).toHaveBeenCalledTimes(2);
        expect([feature(0), feature(1)]).toEqual([null, null]);
    });
});

describe("restored providers", () => {
    const sent = async (vendor: any, area: Area = Area.US) => {
        const { client, pipeline } = setup(undefined, area);
        await agent(client).withMllm(vendor).createSession(options).start();
        return pipeline();
    };
    const credential = { mode: "byok", fields: { api_key: "k" } };

    it("maps Rime Prism", async () => {
        expect(await sent(new RimePrism({ apiKey: "k", params: { flag: false, list: [] } }))).toEqual({
            mode: "realtime",
            mllm: {
                vendor: "rime",
                url: "wss://prism.api.rime.ai/v1/realtime",
                credential,
                params: { flag: false, list: [], voice: "aurora" },
            },
            turn_detection: { type: "server_vad" },
        });
    });

    it("maps Soniox Omnio", async () => {
        const vendor = new SonioxOmnio({
            apiKey: "k",
            singleLanguage: false,
            initialLanguage: "en",
            languageHints: [],
            speed: 0.7,
        });
        expect(await sent(vendor)).toEqual({
            mode: "realtime",
            mllm: {
                vendor: "soniox",
                model: "omnio-v1",
                url: "wss://interactions-rt.soniox.com/v1/interactions-websocket",
                credential,
                params: {
                    voice: "Emma",
                    single_language: false,
                    initial_language: "en",
                    language_hints: [],
                    speed: 0.7,
                },
            },
        });
        expect(() => new SonioxOmnio({ apiKey: "k", params: { turn_detection: {} } })).toThrow("turn-taking");
    });

    it("maps Gemini Live Duplex", async () => {
        const vendor = new GeminiLiveDuplex({ apiKey: "k", voice: "Puck", thinkingLevel: "low", googleSearch: false });
        expect(await sent(vendor)).toEqual({
            mode: "realtime",
            mllm: {
                vendor: "gemini_duplex",
                model: "models/gemini-live-duplex-1",
                url: "wss://generativelanguage.googleapis.com/v1beta/interactions/live",
                credential,
                params: { voice: "Puck", thinking_level: "low", google_search: false },
            },
            turn_detection: { type: "server_vad" },
        });
        expect(() => new GeminiLiveDuplex({ apiKey: "k", turnDetection: { mode: "agora_vad" } })).toThrow("server_vad");
        expect(() => new GeminiLive({ apiKey: "k", model: "models/gemini-live-duplex-1" })).toThrow("GeminiLiveDuplex");
    });

    it("maps Fish Audio Realtime with caller transcription on", async () => {
        expect((await sent(new FishAudioRealtime({ apiKey: "k", voice: "v" }))).mllm).toEqual({
            vendor: "openai",
            model: "realtime-1-mini",
            url: FISH_URL,
            credential,
            params: { voice: "v", input_audio_transcription: {} },
        });
    });

    it("maps Gemini Live preview options", async () => {
        const live = new GeminiLive({ apiKey: "k", model: GeminiLiveModels.Live4, thinkingLevel: "high" });
        expect((await sent(live)).mllm).toMatchObject({
            model: "gemini-4-live",
            params: { voice: "Puck", thinking_level: "high" },
        });
        const translate = new GeminiLive({
            apiKey: "k",
            model: GeminiLiveModels.Live4Translate,
            thinkingLevel: "high",
            translateTo: "es",
            echoTargetLanguage: false,
        });
        expect((await sent(translate)).mllm.params).toEqual({
            voice: "Puck",
            translate_to: "es",
            echo_target_language: false,
        });
        expect([...GEMINI_PREVIEW_MLLM_MODELS]).toEqual([
            "gemini-4-live",
            "gemini-4-live-translate",
            "models/gemini-live-1",
        ]);
        expect(GEMINI_LIVE_MODEL_TABLE[GeminiLiveModels.Live38]).toEqual({ preview: false });
    });

    it("sends Qwen Omni without an early access feature", async () => {
        const vendor = new QwenOmni({
            apiKey: "k",
            model: "qwen3.5-omni-plus-realtime",
            url: "wss://dashscope.aliyuncs.com/api-ws/v1/realtime",
        });
        const pipeline = await sent(vendor, Area.CN);
        expect(pipeline.mllm).toMatchObject({ vendor: "qwen_omni", credential });
        expect(requiredPreviewFeatures(pipeline)).toEqual([]);
    });
});
