import { afterEach, describe, expect, it, vi } from "vitest";
import { Agent, AgoraClient, AmazonBedrock, AmazonTTS, Area, DeepgramSTT, redactSecrets } from "../../../src/index.js";

const SECRETS = ["secret-llm-access", "secret-llm-key", "secret-header", "secret-tts-access", "secret-tts-key"];

async function runSession(debug: boolean) {
    const logs: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...args) => {
        logs.push(args.map(String).join(" "));
    });
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(
        async () =>
            new Response(JSON.stringify({ agent_session_id: "run", status: "RUNNING", create_ts: 1 }), {
                status: 200,
            }),
    );
    const client = new AgoraClient({
        area: Area.US,
        appId: "abcdef0123456789abcdef0123456789",
        appCertificate: "1".repeat(32),
        fetch: fetchMock,
    });
    const session = new Agent({ client })
        .withStt(new DeepgramSTT({ model: "nova-3", language: "en" }))
        .withLlm(
            new AmazonBedrock({
                accessKey: "secret-llm-access",
                secretKey: "secret-llm-key",
                region: "us-east-1",
                model: "m",
                headers: { "X-Custom": "secret-header" },
            }),
        )
        .withTts(
            new AmazonTTS({
                accessKey: "secret-tts-access",
                secretKey: "secret-tts-key",
                region: "us-east-1",
                voiceId: "Joanna",
                engine: "neural",
            }),
        )
        .createSession({ channel: "demo", agentUid: "1", remoteUids: ["100"], debug });
    await session.start();
    await session.stop();
    return { output: logs.join("\n"), sent: String(fetchMock.mock.calls[0]?.[1]?.body) };
}

describe("session debug", () => {
    afterEach(() => vi.restoreAllMocks());

    it("prints every request without credentials", async () => {
        const { output, sent } = await runSession(true);
        expect(output).toContain(
            "[Agora Debug] POST https://agents.api.agora.io/v1/projects/[REDACTED]/sessions/ephemeral",
        );
        expect(output).toContain("/sessions/run");
        expect(output).toContain('"channel": "demo"');
        expect(output).toContain('"authorization": "agora [REDACTED]"');
        expect(output).not.toContain("abcdef0123456789abcdef0123456789");
        for (const secret of SECRETS) {
            expect(output).not.toContain(secret);
            expect(sent).toContain(secret);
        }
    });

    it("prints nothing when debug is off", async () => {
        expect((await runSession(false)).output).toBe("");
    });

    it("redacts names chosen by the caller", () => {
        expect(
            redactSecrets({
                aws_access_key_id: "a",
                aws_secret_access_key: "b",
                secret_key: "c",
                access_key: "d",
                api_subscription_key: "e",
                max_tokens: 5,
                secrets: { mine: "f", unset: "" },
                headers: { "X-Mine": "g" },
                credential: { mode: "byok", fields: { other: "h" } },
            }),
        ).toEqual({
            aws_access_key_id: "[REDACTED]",
            aws_secret_access_key: "[REDACTED]",
            secret_key: "[REDACTED]",
            access_key: "[REDACTED]",
            api_subscription_key: "[REDACTED]",
            max_tokens: 5,
            secrets: { mine: "[REDACTED]", unset: "" },
            headers: { "X-Mine": "[REDACTED]" },
            credential: { mode: "byok", fields: { other: "[REDACTED]" } },
        });
    });
});
