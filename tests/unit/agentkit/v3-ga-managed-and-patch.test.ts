import { describe, expect, it, vi } from "vitest";
import { inferLlmPreset, OpenAIPresetModels } from "../../../src/agentkit/presets.js";
import {
    Agent,
    AgentPresets,
    AgoraClient,
    Area,
    CartesiaTTS,
    DeepgramSTT,
    FishAudioTTS,
    MiniMaxTTS,
    OpenAI,
    SavedAgent,
} from "../../../src/index.js";

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", "Agora-Request-Id": "req-ga", ...headers },
    });

function setup(replies: Response[] = []) {
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => replies.shift() ?? reply({}));
    const client = new AgoraClient({ area: Area.US, appId: "app", customerId: "id", customerSecret: "secret", fetch });
    return { client, fetch };
}

describe("GA managed mode & SavedAgent.update patch alignment", () => {
    it("supports gpt-5.6-luna in managed OpenAI presets and v3 save", async () => {
        expect(OpenAIPresetModels).toContain("gpt-5.6-luna");
        expect(AgentPresets.llm.openaiGpt56Luna).toBe("openai_gpt_5_6_luna");

        const llm = new OpenAI({ model: "gpt-5.6-luna" });
        expect(inferLlmPreset(llm.toConfig())?.preset).toBe("openai_gpt_5_6_luna");

        const { client, fetch } = setup([
            reply({ agent_id: "3f6c2a9e-8d1b-4e7a-9c55-0b2f7d1e4a10", agent_name: "Luna agent" }, 201, {
                ETag: '"v1"',
            }),
        ]);

        const saved = await new Agent({ client })
            .withStt(new DeepgramSTT({ model: "nova-3", language: "en-US" }))
            .withLlm(llm)
            .withInstructions("Help concisely.")
            .withTts(new MiniMaxTTS({ model: "speech-2.6-turbo", voiceId: "English_captivating_female1" }))
            .save({ name: "Luna agent" });

        expect(saved.name).toBe("Luna agent");
        const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
        expect(body.pipeline.llm.credential).toEqual({ mode: "managed" });
        expect(body.pipeline.llm.model).toBe("gpt-5.6-luna");
        expect(body.pipeline.llm.url).toBeUndefined();
    });

    it.each([
        ["cartesia", () => new CartesiaTTS({ credentialMode: "managed", voiceId: "voice-123", modelId: "sonic-2" })],
        [
            "fishaudio",
            () => new FishAudioTTS({ credentialMode: "managed", referenceId: "ref-123", backend: "speech-1.5" }),
        ],
    ])("supports managed %s TTS on v3 save", async (expectedVendor, makeTts) => {
        const { client, fetch } = setup([
            reply({ agent_id: "3f6c2a9e-8d1b-4e7a-9c55-0b2f7d1e4a10", agent_name: `Managed ${expectedVendor}` }, 201, {
                ETag: '"v1"',
            }),
        ]);

        await new Agent({ client })
            .withStt(new DeepgramSTT({ model: "nova-3", language: "en-US" }))
            .withLlm(new OpenAI({ model: "gpt-5.6-luna" }))
            .withInstructions("Help concisely.")
            .withTts(makeTts())
            .save({ name: `Managed ${expectedVendor}` });

        const body = JSON.parse(String(fetch.mock.calls[0][1]?.body));
        expect(body.pipeline.tts.vendor).toBe(expectedVendor);
        expect(body.pipeline.tts.credential).toEqual({ mode: "managed" });
        expect(body.pipeline.tts.url).toBeUndefined();
    });

    it("omits read-only pipeline.tts.model when updating a SavedAgent", async () => {
        const storedAgent = {
            agent_id: "3f6c2a9e-8d1b-4e7a-9c55-0b2f7d1e4a10",
            agent_name: "Support agent",
            instructions: "Old instructions",
            create_ts: 1786543331,
            update_ts: 1787733713,
            pipeline: {
                mode: "cascaded",
                asr: { credential: { mode: "managed" }, vendor: "deepgram", model: "nova-3", language: "en-US" },
                llm: { credential: { mode: "managed" }, vendor: "openai", style: "openai", model: "gpt-4.1-mini" },
                tts: {
                    credential: { mode: "managed" },
                    vendor: "minimax",
                    model: "speech-2.6-turbo",
                    params: {
                        model: "speech-2.6-turbo",
                        voice_setting: { voice_id: "English_captivating_female1", speed: 1 },
                    },
                },
            },
        };

        const { client, fetch } = setup([
            reply(storedAgent, 200, { ETag: '"v1"' }),
            reply(storedAgent, 200, { ETag: '"v1"' }),
            reply({ ...storedAgent, instructions: "New instructions" }, 200, { ETag: '"v2"' }),
        ]);

        const saved = await SavedAgent.get(client, storedAgent.agent_id);
        const updated = await saved.update(
            new Agent({ client })
                .withStt(new DeepgramSTT({ model: "nova-3", language: "en-US" }))
                .withLlm(new OpenAI({ model: "gpt-4.1-mini" }))
                .withInstructions("New instructions")
                .withTts(new MiniMaxTTS({ model: "speech-2.6-turbo", voiceId: "English_captivating_female1" })),
        );

        expect(updated.etag).toBe('"v2"');
        const patchBody = JSON.parse(String(fetch.mock.calls[2][1]?.body));
        expect("model" in patchBody.pipeline.tts).toBe(false);
        expect(patchBody.pipeline.tts.params.model).toBe("speech-2.6-turbo");
    });
});
