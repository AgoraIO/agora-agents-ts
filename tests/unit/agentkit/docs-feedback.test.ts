import { describe, expect, it, vi } from "vitest";
import * as tokenModule from "../../../src/agentkit/token.js";
import {
    Agent,
    AgoraClient,
    AmazonBedrock,
    Area,
    AresSTT,
    AssemblyAISTT,
    DeepgramSTT,
    Gemini,
    GenericAvatar,
    HeyGenAvatar,
    MiniMaxTTS,
    OpenAI,
    SarvamSTT,
    SavedAgent,
    SpeechmaticsSTT,
    secretRef,
} from "../../../src/index.js";

const response = (data: unknown) =>
    new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", ETag: '"1"' } });
function setup(credentials = false, basic = false) {
    const fetch = vi.fn(async () =>
        response({
            agent_id: "saved",
            agent_name: "Support",
            agent_session_id: "session",
            status: "RUNNING",
            create_ts: 1,
        }),
    );
    const client = new AgoraClient({
        area: Area.US,
        appId: credentials ? "a".repeat(32) : "app",
        ...(basic ? { customerId: "id", customerSecret: "secret" } : { authToken: "token" }),
        ...(credentials ? { appCertificate: "b".repeat(32) } : {}),
        fetch,
    });
    return { client, fetch };
}
const body = (fetch: ReturnType<typeof vi.fn>, i = 0) => JSON.parse(fetch.mock.calls[i][1].body);
describe("Platform docs feedback", () => {
    it("defaults OpenAI vendor and lets the service validate new managed models", async () => {
        const { client, fetch } = setup();
        const agent = new Agent({ client }).withLlm(new OpenAI({ model: "gpt-5.6-luna" }));
        const saved = await agent.save();
        expect(body(fetch).pipeline.llm).toMatchObject({
            vendor: "openai",
            model: "gpt-5.6-luna",
            credential: { mode: "managed" },
        });
        await agent.createSession({ channel: "room", remoteUids: ["2"], idleTimeout: 30 }).start();
        expect(String(fetch.mock.calls[1][0])).toContain("/sessions/ephemeral");
        expect(body(fetch, 1)).toHaveProperty("agent");
        expect(body(fetch, 1)).not.toHaveProperty("agent_id");
        await saved.createSession({ channel: "room", remoteUids: ["2"] }).start();
        expect(String(fetch.mock.calls[2][0])).toMatch(/\/sessions$/);
        expect(body(fetch, 2).agent_id).toBe("saved");
        expect(body(fetch, 2)).not.toHaveProperty("agent");
        expect(body(fetch, 1).lifecycle).toEqual({ idle_timeout_ms: 30000 });
    });
    it.each([undefined, "https://gemini.example/stream"])(
        "maps Gemini credentials without placing secret refs in URLs: %s",
        async (url) => {
            const { client, fetch } = setup();
            await new Agent({ client })
                .withLlm(new Gemini({ apiKey: secretRef("models", "gemini"), model: "gemini-flash", url }))
                .save();
            const llm = body(fetch).pipeline.llm;
            expect(llm.vendor).toBe("gemini");
            expect(llm.credential.fields.api_key).toBe("$secrets.models.gemini");
            expect(llm.url).not.toContain("key=");
            expect(llm.url).not.toContain("$secrets");
        },
    );
    it("supports Bedrock API keys and rejects mixed credentials", async () => {
        const { client, fetch } = setup();
        await new Agent({ client })
            .withLlm(new AmazonBedrock({ apiKey: secretRef("aws", "key"), region: "us-east-1", model: "model" }))
            .save();
        expect(body(fetch).pipeline.llm).toMatchObject({
            vendor: "amazon",
            credential: { fields: { api_key: "$secrets.aws.key" } },
        });
        expect(
            () =>
                new AmazonBedrock({
                    apiKey: "key",
                    accessKey: "id",
                    secretKey: "secret",
                    region: "us-east-1",
                    model: "m",
                }),
        ).toThrow("not both");
    });
    it("maps ARES keywords and default language", async () => {
        const { client, fetch } = setup();
        await new Agent({ client }).withStt(new AresSTT({ keywords: ["Agora"] })).save();
        expect(body(fetch).pipeline.asr).toMatchObject({
            vendor: "ares",
            language: "en-US",
            params: { keywords: ["Agora"] },
        });
    });
    it("preserves vendor language and promotes endpoint aliases", async () => {
        for (const [stt, language, url] of [
            [new DeepgramSTT({ apiKey: secretRef("asr", "key"), model: "nova-3", language: "fr" }), "fr", undefined],
            [new SarvamSTT({ apiKey: secretRef("asr", "key"), language: "hi-IN" }), "hi-IN", undefined],
            [
                new AssemblyAISTT({
                    apiKey: secretRef("asr", "key"),
                    language: "en",
                    ws_url: "wss://assembly.example",
                }),
                "en",
                "wss://assembly.example",
            ],
            [
                new SpeechmaticsSTT({ key: secretRef("asr", "key"), language: "en", uri: "wss://speech.example" }),
                "en",
                "wss://speech.example",
            ],
        ] as const) {
            const { client, fetch } = setup();
            await new Agent({ client }).withStt(stt).save();
            const asr = body(fetch).pipeline.asr;
            expect(asr.language).toBe(language);
            expect(asr.params?.language).toBe(asr.vendor === "deepgram" ? undefined : language);
            expect(asr.url).toBe(url);
        }
    });
    it("preserves MiniMax nested extras and typed voice/audio settings", async () => {
        const { client, fetch } = setup();
        await new Agent({ client })
            .withTts(
                new MiniMaxTTS({
                    model: "speech-2.8-turbo",
                    voiceId: "voice",
                    speed: 1.2,
                    sampleRate: 24000,
                    additionalParams: {
                        voice_setting: { emotion: "happy", speed: 0.5 },
                        audio_setting: { format: "pcm" },
                    },
                }),
            )
            .save();
        expect(body(fetch).pipeline.tts.params).toMatchObject({
            voice_setting: { voice_id: "voice", speed: 1.2, emotion: "happy" },
            audio_setting: { sample_rate: 24000, format: "pcm" },
        });
    });
    it("keeps generic avatar endpoints in params and maps HeyGen to LiveAvatar", async () => {
        const { client, fetch } = setup();
        await new Agent({ client })
            .withAvatar(
                new GenericAvatar({
                    apiKey: secretRef("avatar", "key"),
                    apiBaseUrl: "https://avatar.example",
                    avatarId: "avatar",
                    agoraUid: "3",
                }),
            )
            .save();
        expect(body(fetch).pipeline.avatar.params.api_base_url).toBe("https://avatar.example");
        expect(body(fetch).pipeline.avatar.url).toBeUndefined();
        await new Agent({ client })
            .withAvatar(new HeyGenAvatar({ apiKey: secretRef("avatar", "key"), avatarId: "avatar", agoraUid: "3" }))
            .save();
        expect(body(fetch, 1).pipeline.avatar.vendor).toBe("liveavatar");
    });
    it("generates a fixed-UID RTC token, preserves explicit tokens, and leaves automatic UID to the server", async () => {
        const { client, fetch } = setup(true);
        const agent = new Agent({ client });
        await agent.createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] }).start();
        expect(body(fetch).transport.token).toMatch(/^007/);
        await agent.createSession({ channel: "room", agentUid: "1", remoteUids: ["2"], token: "provided" }).start();
        expect(body(fetch, 1).transport.token).toBe("provided");
        await agent.createSession({ channel: "room", remoteUids: ["2"] }).start();
        expect(body(fetch, 2).transport.token).toBeUndefined();
    });
    it("rejects the legacy audio scenario parameter before sending", () => {
        const { client, fetch } = setup();
        // @ts-expect-error JavaScript callers may still pass the old parameter.
        const agent = new Agent({ client }).withParameters({ audio_scenario: "chorus" });
        expect(() => agent.createSession({ channel: "room", remoteUids: ["2"] })).toThrow("parameters.audio_scenario");
        expect(fetch).not.toHaveBeenCalled();
    });
    it("defaults graceful stop only when configured on RTC sessions or calls", async () => {
        const { client, fetch } = setup(false, true);
        const saved = await SavedAgent.get(client, "saved");
        const rtc = { channel: "room", remoteUids: ["2"] };
        const phone = { from: "12345678-1234-1234-1234-123456789abc", to: "+12025550123" };
        for (const owner of [saved, new Agent({ client })]) {
            for (const gracefulStop of [
                undefined,
                {},
                { timeout_ms: 0 },
                { enabled: true },
                { enabled: false, timeout_ms: 10000 },
            ]) {
                if (gracefulStop) Object.freeze(gracefulStop);
                for (const session of [
                    owner.createSession({ ...rtc, gracefulStop }),
                    owner.call({ ...phone, gracefulStop }),
                ]) {
                    await session.start();
                    const request = body(fetch, fetch.mock.calls.length - 1);
                    if (gracefulStop)
                        expect(request.lifecycle.graceful_stop).toEqual({ enabled: true, ...gracefulStop });
                    else expect(request.lifecycle?.graceful_stop).toBeUndefined();
                }
            }
        }
    });
    it("keeps retention local to each saved or ephemeral session", async () => {
        const { client, fetch } = setup(false, true);
        const saved = await SavedAgent.get(client, "saved");
        const rtc = { channel: "room", remoteUids: ["2"] };
        const phone = { from: "12345678-1234-1234-1234-123456789abc", to: "+12025550123" };
        for (const owner of [saved, new Agent({ client })]) {
            for (const retention of ["none", undefined, "30_days"] as const) {
                const policy = retention ? { dataPolicy: { retention } } : {};
                for (const session of [
                    owner.createSession({ ...rtc, ...policy }),
                    owner.call({ ...phone, ...policy }),
                ]) {
                    await session.start();
                    const request = body(fetch, fetch.mock.calls.length - 1);
                    if (retention) expect(request.data_policy).toEqual({ retention });
                    else expect(request).not.toHaveProperty("data_policy");
                    expect(request.agent ?? {}).not.toHaveProperty("data_policy");
                }
            }
        }
    });
    it("accepts encryption only on the current RTC session", async () => {
        const { client, fetch } = setup(false, true);
        const legacy = { client, rtc: { encryption_mode: 5, encryption_key: "key" } };
        expect(() => new Agent(legacy)).toThrow("Pass encryption to createSession()");
        const saved = await SavedAgent.get(client, "saved");
        const rtc = { channel: "room", remoteUids: ["2"] };
        const encryption = { mode: "aes_128_gcm", key: "key" } as const;
        for (const [index, owner] of [saved, new Agent({ client })].entries()) {
            await owner.createSession({ ...rtc, encryption }).start();
            const request = body(fetch, 1 + index * 2);
            expect(request.transport.encryption).toEqual(encryption);
            expect(request.agent ?? {}).not.toHaveProperty("rtc");
            expect(request.agent ?? {}).not.toHaveProperty("encryption");
            await owner.createSession(rtc).start();
            expect(body(fetch, 2 + index * 2).transport).not.toHaveProperty("encryption");
            const mixed = { from: "number", to: "+12025550123", encryption };
            expect(() => owner.call(mixed)).toThrow("encryption");
        }
    });
    it("scopes audio scenario to each RTC transport", async () => {
        const { client, fetch } = setup(false, true);
        const saved = await SavedAgent.get(client, "saved");
        const rtc = { channel: "room", remoteUids: ["2"] };
        for (const [index, owner] of [saved, new Agent({ client })].entries()) {
            await owner.createSession({ ...rtc, audioScenario: "chorus" }).start();
            expect(body(fetch, 1 + index * 2).transport.audio_scenario).toBe("chorus");
            await owner.createSession(rtc).start();
            expect(body(fetch, 2 + index * 2).transport).not.toHaveProperty("audio_scenario");
            const mixed = { from: "number", to: "+12025550123", audioScenario: "chorus" };
            expect(() => owner.call(mixed)).toThrow("audioScenario");
        }
    });
    it("creates saved and unsaved outbound calls and accepts full inbound end-call policy", async () => {
        const { client, fetch } = setup(false, true);
        const saved = await SavedAgent.get(client, "saved");
        const opts = {
            from: "12345678-1234-1234-1234-123456789abc",
            to: "+12025550123",
            labels: { team: "support" },
            callPolicy: { max_ring_duration_ms: 30000 },
        };
        await saved.call(opts).start();
        expect(body(fetch, 1).transport).toEqual({
            type: "telephony",
            from: opts.from,
            to: opts.to,
            call_policy: opts.callPolicy,
        });
        await new Agent({ client }).call(opts).start();
        expect(body(fetch, 1).labels).toEqual(opts.labels);
        expect(body(fetch, 2).labels).toEqual(opts.labels);
        expect(body(fetch, 2).agent).not.toHaveProperty("labels");
        expect(String(fetch.mock.calls[2][0])).toContain("sessions/ephemeral");
        await saved.assignNumber("number", { callPolicy: { end_call: { on_user_request: true } } });
        expect(body(fetch, 4).inbound.call_policy.end_call).toEqual({ on_user_request: true });
    });
    it("retains optional session analysis and both secret-key metadata shapes", async () => {
        const { client, fetch } = setup();
        fetch.mockResolvedValueOnce(
            response({
                agent_session_id: "session",
                start_ts: 1,
                status: "STOPPED",
                analysis: { status: "completed", complete_ts: 2, result: { resolved: true } },
            }),
        );
        const info = await client.sessions.get({ agentSessionId: "session" });
        expect(info.analysis?.result).toEqual({ resolved: true });
        for (const keys of [["llm"], [{ key: "llm", create_ts: 1, update_ts: 2 }]]) {
            fetch.mockResolvedValueOnce(response({ name: "models", keys, create_ts: 1, update_ts: 2 }));
            expect((await client.secrets.get({ name: "models" })).keys).toEqual(keys);
        }
        fetch.mockResolvedValueOnce(response({ key: "llm", create_ts: 1, update_ts: 2 }));
        expect((await client.secrets.setKey({ name: "models", key: "llm", value: "new" })).update_ts).toBe(2);
    });
    it("reuses a generated RTC token and idempotency key after a failed first start", async () => {
        const { client, fetch } = setup(true);
        fetch.mockResolvedValueOnce(new Response(JSON.stringify({ reason: "TemporaryFailure" }), { status: 503 }));
        const session = new Agent({ client }).createSession({
            channel: "room",
            agentUid: "1",
            remoteUids: ["2"],
            idempotencyKey: "same-request",
        });
        expect(fetch).not.toHaveBeenCalled();
        await expect(session.start()).rejects.toThrow();
        await session.start();
        expect(body(fetch, 0)).toEqual(body(fetch, 1));
        expect(new Headers(fetch.mock.calls[1][1].headers).get("idempotency-key")).toBe("same-request");
    });
    it.each([
        ["4294967295", true],
        ["4294967296", false],
        ["9007199254740993", false],
    ] as const)("preserves numeric UID %s without rounding", async (uid, generated) => {
        const { client, fetch } = setup(true);
        await new Agent({ client }).createSession({ channel: "room", agentUid: uid, remoteUids: ["2"] }).start();
        expect(body(fetch).transport.uid).toBe(uid);
        if (generated) expect(body(fetch).transport.token).toMatch(/^007/);
        else expect(body(fetch).transport.token).toBeUndefined();
    });
    it.each([undefined, "https://gemini.example/stream?key=old"])(
        "strips Gemini query keys with a custom vendor: %s",
        async (url) => {
            const { client, fetch } = setup();
            await new Agent({ client })
                .withLlm(
                    new Gemini({ apiKey: secretRef("models", "gemini"), model: "gemini-flash", vendor: "custom", url }),
                )
                .save();
            const llm = body(fetch).pipeline.llm;
            expect(llm.vendor).toBe("custom");
            expect(llm.url).not.toContain("key=");
            expect(llm.url).not.toContain("%24secrets");
            expect(llm.credential.fields.api_key).toBe("$secrets.models.gemini");
        },
    );
    it("refreshes generated tokens for new unkeyed sessions while preserving retry payloads", async () => {
        const { client, fetch } = setup(true);
        let count = 0;
        const signing = vi.spyOn(tokenModule, "generateConvoAIToken").mockImplementation(() => `generated-${++count}`);
        try {
            const session = new Agent({ client }).createSession({
                channel: "room",
                agentUid: "1",
                remoteUids: ["2"],
            });
            await session.start();
            await session.stop();
            fetch.mockResolvedValueOnce(new Response(JSON.stringify({ reason: "TemporaryFailure" }), { status: 503 }));
            await expect(session.start()).rejects.toThrow();
            await session.start();
            expect(body(fetch, 0).transport.token).toBe("generated-1");
            expect(body(fetch, 2).transport.token).toBe("generated-2");
            expect(body(fetch, 3).transport.token).toBe("generated-2");
        } finally {
            signing.mockRestore();
        }
    });
    it("rejects mixed RTC and phone options before replacing transport placeholders", () => {
        const { client, fetch } = setup();
        const config = new Agent({ client });
        const saved = new SavedAgent(client, { agent_id: "saved", agent_name: "Support" } as never, '"1"');
        for (const handle of [config, saved])
            for (const extra of [{ channel: "room" }, { remoteUids: ["2"] }, { expiresIn: 60 }]) {
                expect(() => handle.call({ from: "number", to: "+12025550123", ...extra } as never)).toThrow(
                    "RTC option",
                );
            }
        expect(fetch).not.toHaveBeenCalled();
    });
});

it("rejects PSTN operations before HTTP with RTC-only credentials", async () => {
    const fetch = vi.fn();
    const client = new AgoraClient({ area: Area.US, appId: "a".repeat(32), appCertificate: "b".repeat(32), fetch });
    const phone = { from: "12345678-1234-1234-1234-123456789abc", to: "+12025550123" };
    const hint = /customerId and customerSecret/;
    await expect(new Agent({ client }).call(phone).start()).rejects.toThrow(hint);
    await expect(
        client.sessions.start({ agent_id: "saved", transport: { type: "telephony", ...phone } }),
    ).rejects.toThrow(hint);
    await expect(client.numbers.list()).rejects.toThrow(hint);
    await expect(client.campaigns.list()).rejects.toThrow(hint);
    expect(fetch).not.toHaveBeenCalled();
});
