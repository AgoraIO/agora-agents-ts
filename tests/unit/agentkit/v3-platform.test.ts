import { expect, it } from "vitest";
import { toV3Module } from "../../../src/agentkit/v3.js";
import {
    ElevenLabsSTT,
    FishAudioSTT,
    MiniMaxDuplexTTS,
    QwenSTT,
    SonioxTTS,
    SpekoLLM,
    SpekoSTT,
    SpekoTTS,
    StepFunSTT,
    secretRef,
} from "../../../src/index.js";
import { validateSessionStart } from "../../../src/v3/session-lifecycle.js";

it("keeps provider credentials out of stage params", () => {
    const apiKey = secretRef("prod", "key");
    for (const [stage, provider] of [
        ["asr", new ElevenLabsSTT({ apiKey })],
        ["asr", new FishAudioSTT({ apiKey })],
        ["asr", new SpekoSTT({ apiKey })],
        ["asr", new QwenSTT({ apiKey })],
        ["asr", new StepFunSTT({ apiKey })],
        ["llm", new SpekoLLM({ apiKey })],
        ["tts", new SpekoTTS({ apiKey, sampleRate: 24000 })],
        ["tts", new SonioxTTS({ apiKey, speed: 1.1 })],
        ["tts", new MiniMaxDuplexTTS({ key: apiKey, model: "speech-2.8-turbo", voiceSetting: { voice_id: "test" } })],
    ] as const) {
        const errors: string[] = [];
        const module = toV3Module(provider.toConfig(), stage, errors);
        expect(errors).toEqual([]);
        expect(module.credential).toEqual({
            mode: "byok",
            fields: provider instanceof MiniMaxDuplexTTS ? { key: apiKey } : { api_key: apiKey },
        });
        expect(JSON.stringify(module.params ?? {})).not.toContain(apiKey);
        if (provider instanceof SpekoLLM) expect(module.params.reasoning_effort).toBe("none");
    }
});

it("checks numeric RTC IDs and requires salt for GCM2", () => {
    const transport = { type: "rtc" as const, channel: "room", uid: 0, subscribe_uids: [2147483647] };
    validateSessionStart({ agent_id: "a", transport });
    for (const uid of [0, -1, 1.5, 2147483648, 4294967295])
        expect(() =>
            validateSessionStart({ agent_id: "a", transport: { ...transport, subscribe_uids: [uid] } }),
        ).toThrow();
    expect(() =>
        validateSessionStart({
            agent_id: "a",
            transport: { ...transport, encryption: { mode: "aes_128_gcm2", key: "key" } },
        }),
    ).toThrow(/salt/);
});

it("routes only preview Gemini ASR models through the legacy feature gate", async () => {
    const { requiredPreviewFeatures } = await import("../../../src/agentkit/preview/client.js");
    for (const model of ["gemini-transcribe-live-1", "gemini-transcribe-1", "gemini-3.5-transcribe-live"]) {
        const properties = { asr: { vendor: "gemini", params: { model } } } as Parameters<
            typeof requiredPreviewFeatures
        >[0];
        expect(requiredPreviewFeatures(properties)).toEqual(model === "gemini-3.5-transcribe-live" ? [] : ["gemini"]);
    }
});
