import { afterEach, describe, expect, it, vi } from "vitest";
import {
    Agent,
    AgentSession,
    AgoraClient,
    Area,
    DeepgramSTT,
    MiniMaxDuplexTTS,
    OpenAI,
    OpenAITTS,
    SavedAgent,
    V3ConfigurationError,
} from "../../../src/index.js";

const session = { agent_session_id: "s1", status: "running", create_ts: 1 };
const options = { channel: "room", agentUid: "1", remoteUids: ["2"] };

function setup(extra: { area?: Area.US | Area.CN; v3?: { baseUrl: string } } = {}) {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
        Response.json(session, { status: 201 }),
    );
    const client = new AgoraClient({ appId: "app", customerId: "id", customerSecret: "secret", fetch, ...extra });
    return { client, fetch, url: () => String(fetch.mock.calls[0]?.[0]) };
}

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("region", () => {
    it("defaults to the global API and the global speech recognition vendor", async () => {
        const { client, fetch, url } = setup();
        expect(client.area).toBe(Area.US);
        await new Agent({ client, turnDetection: { language: "en-US" } })
            .withLlm(new OpenAI({ model: "gpt-4o-mini" }))
            .withTts(new OpenAITTS({ voice: "alloy" }))
            .createSession(options)
            .start();
        expect(url()).toBe("https://agents.api.agora.io/v1/projects/app/sessions/ephemeral");
        expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body)).agent.pipeline.asr.vendor).toBe("ares");
    });

    it("accepts global vendors when the area is omitted", () => {
        const { client } = setup();
        expect(new Agent({ client }).withStt(new DeepgramSTT({ model: "nova-3" })).stt).toBeDefined();
    });

    it.each<[string, (client: AgoraClient) => Promise<unknown>]>([
        ["agents", (client) => client.agents.list()],
        ["sessions", (client) => client.sessions.get({ agentSessionId: "s1" })],
        ["secrets", (client) => client.secrets.create({ name: "s", secrets: { k: "v" } })],
        ["numbers", (client) => client.numbers.list()],
        ["campaigns", (client) => client.campaigns.list()],
        ["listAll", (client) => client.sessions.listAll().next()],
        ["stopAgent", (client) => client.stopAgent("s1")],
        ["SavedAgent.get", (client) => SavedAgent.get(client, "a1")],
        ["AgentSession.get", (client) => AgentSession.get(client, "s1")],
        ["start", (client) => new Agent({ client }).createSession(options).start()],
        ["save", (client) => new Agent({ client }).save({ name: "A" })],
        [
            "call",
            (client) =>
                new Agent({ client })
                    .call({ from: "7c9e6679-7425-40de-944b-e07fc1f90ae7", to: "+12025550123" })
                    .start(),
        ],
    ])("fails in the CN region before any request (%s)", async (_name, run) => {
        const { client, fetch } = setup({ area: Area.CN });
        const error = await run(client).catch((reason: unknown) => reason);
        expect(error).toBeInstanceOf(V3ConfigurationError);
        expect((error as Error).message).toBe(
            "The v3 API supports global regions only, so Area.CN isn't available yet. Use SDK v2.21, or set a v3 base URL.",
        );
        expect(fetch).not.toHaveBeenCalled();
    });

    it.each(["option", "environment"])("uses a base URL from the %s in the CN region", async (source) => {
        const baseUrl = "https://cn.example";
        if (source === "environment") vi.stubEnv("AGORA_AGENTS_V3_BASE_URL", baseUrl);
        const { client, fetch, url } = setup({ area: Area.CN, ...(source === "option" && { v3: { baseUrl } }) });
        await new Agent({ client, turnDetection: { language: "zh-CN" } })
            .withLlm(new OpenAI({ model: "gpt-4o-mini" }))
            .withTts(new MiniMaxDuplexTTS({ key: "k", model: "m", voiceSetting: { voice_id: "v" } }))
            .createSession(options)
            .start();
        expect(url()).toBe(`${baseUrl}/conversational-ai/v1/projects/app/sessions/ephemeral`);
        const { pipeline } = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body)).agent;
        expect(pipeline.asr.vendor).toBe("fengming");
        expect(pipeline.tts.vendor).toBe("minimax_duplex");
    });
});
