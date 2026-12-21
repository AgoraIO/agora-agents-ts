import { describe, expect, test } from "vitest";
import { Agent } from "../../../src/agentkit/Agent.js";
import { OpenAI } from "../../../src/agentkit/vendors/llm.js";
import { DeepgramSTT } from "../../../src/agentkit/vendors/stt.js";
import { MiniMaxTTS, OpenAITTS } from "../../../src/agentkit/vendors/tts.js";

import { createClient } from "./session-client.js";

describe("Agent preset validation", () => {
    test.each(["deepgram_nova_3", "openai_gpt_4o_mini", "openai_tts_1"])("rejects legacy preset %s", async (preset) => {
        const { client, start } = createClient();
        await expect(async () =>
            new Agent({ client })
                .createSession({ channel: "channel", token: "token", agentUid: "1", remoteUids: ["100"], preset })
                .start(),
        ).rejects.toThrow(/preset/);
        expect(start).not.toHaveBeenCalled();
    });

    test("serializes managed credentials on each pipeline stage", async () => {
        const { client, start } = createClient();
        const agent = new Agent({ client })
            .withStt(new DeepgramSTT({ model: "nova-3", language: "en-US" }))
            .withLlm(new OpenAI({ model: "gpt-4o-mini" }))
            .withTts(new OpenAITTS({ voice: "alloy" }));

        const session = agent.createSession({
            channel: "channel",
            token: "token",
            agentUid: "1",
            remoteUids: ["100"],
        });

        await session.start();

        const request = start.mock.calls[0]?.[0];
        expect(request).not.toHaveProperty("preset");
        expect(request?.agent.pipeline.tts.credential).toEqual({ mode: "managed" });
        expect(request?.agent.pipeline.asr).toMatchObject({ model: "nova-3", language: "en-US" });
        expect(request?.agent.pipeline.tts?.params).toEqual({ voice: "alloy" });
    });

    test("keeps the MiniMax model and voice settings", async () => {
        const { client, start } = createClient();
        const agent = new Agent({ client })
            .withLlm(new OpenAI({ model: "gpt-4o-mini" }))
            .withTts(new MiniMaxTTS({ model: "speech-2.6-turbo", voiceId: "English_captivating_female1" }));

        const session = agent.createSession({
            channel: "channel",
            token: "token",
            agentUid: "1",
            remoteUids: ["100"],
        });

        await session.start();

        const request = start.mock.calls[0]?.[0];
        expect(request).not.toHaveProperty("preset");
        expect(request?.agent.pipeline.tts.credential).toEqual({ mode: "managed" });
        expect(request?.agent.pipeline.tts?.params).toEqual({
            model: "speech-2.6-turbo",
            voice_setting: { voice_id: "English_captivating_female1", speed: 1 },
        });
    });

    test("speech-02-turbo requires BYOK", () => {
        expect(() => new MiniMaxTTS({ model: "speech-02-turbo", voiceId: "English_captivating_female1" })).toThrow(
            "MiniMaxTTS requires key unless using a supported Agora-managed model",
        );
    });
});
