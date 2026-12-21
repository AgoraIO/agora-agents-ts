import { describe, expect, test } from "vitest";
import { requiredPreviewFeatures } from "../../../src/agentkit/index.js";
import {
    buildGeminiPreviewConfig,
    OpenAIGPTLive as PreviewOpenAIGPTLive,
} from "../../../src/agentkit/preview/vendors.js";
import {
    GeminiLiveModels as ProductionGeminiLiveModels,
    OpenAIGPTLive as ProductionOpenAIGPTLive,
} from "../../../src/agentkit/vendors/mllm.js";
import {
    GeminiLiveModels,
    GeminiSTT,
    GeminiSTTModels,
    OpenAIGPTLive,
    PREVIEW_FEATURE_HEADER,
    PreviewFeatures,
} from "../../../src/index.js";

describe("preview public API compatibility", () => {
    test("retains the legacy package-root exports", () => {
        expect(GeminiSTT).toBeTypeOf("function");
        expect(GeminiSTTModels.Transcribe35Live).toBe("gemini-3.5-transcribe-live");
        expect(OpenAIGPTLive).toBe(ProductionOpenAIGPTLive);
        expect(PreviewOpenAIGPTLive).toBe(ProductionOpenAIGPTLive);
        expect(GeminiLiveModels).toBe(ProductionGeminiLiveModels);
        expect(PREVIEW_FEATURE_HEADER).toBe("agora-feature");
        expect(PreviewFeatures.GeminiLive).toBe("gemini-live");
    });

    test("does not route production Gemini through preview", () => {
        const properties = { asr: { vendor: "gemini" } };
        expect(requiredPreviewFeatures(properties)).toEqual([]);
    });

    test("automatically routes legacy GPT Live configs through production", () => {
        const properties = {
            mllm: { vendor: "openai_gpt_live" },
        };
        expect(requiredPreviewFeatures(properties)).toEqual([]);
    });

    test("automatically routes Gemini 3.8 configs through production", () => {
        const properties = {
            mllm: { vendor: "gemini", params: { model: GeminiLiveModels.Live38 } },
        };
        expect(requiredPreviewFeatures(properties)).toEqual([]);
        expect(buildGeminiPreviewConfig({ apiKey: "key" })).toMatchObject({
            vendor: "gemini",
            params: { model: GeminiLiveModels.Live38 },
        });
    });
});
