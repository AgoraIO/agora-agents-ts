/**
 * Compile-time type checks for the preview providers.
 *
 * This file is type-checked by `tsc` (it is under `src`), not executed by
 * vitest. A regression here fails `pnpm build`.
 */

import { AgoraClient } from "../../AgoraPoolClient.js";
import type { Tts as GeneratedTts } from "../../api/index.js";
import { Area } from "../../core/domain/index.js";
import { Agent } from "../Agent.js";
import type { GeminiTTSConfig as LegacyGeminiTTSConfig } from "../preview/gemini-tts.js";
import { GeminiSTT, GeminiTTS, OpenAIGPTLive } from "../preview/index.js";
import type { MllmVendor, SttConfig, TtsConfig } from "../types.js";
import { FishAudioRealtime, OpenAIRealtime, SonioxOmnio, SonioxOmnioModels } from "../vendors/mllm.js";
import type { GeminiTTSConfig, GeminiTTSOptions } from "../vendors/tts.js";

const CLIENT = new AgoraClient({
    area: Area.US,
    appId: "test-app-id",
    appCertificate: "test-app-certificate-01234567890",
});

const _gptLiveVendorName: MllmVendor = "openai_gpt_live";
const _sonioxVendorName: MllmVendor = "soniox";
const _rimeVendorName: MllmVendor = "rime";

// ============================================
// ✅ VALID CONFIGURATIONS
// ============================================

function _validTranscribeStt(): Agent {
    return new Agent({ client: CLIENT }).withStt(
        new GeminiSTT({
            apiKey: "test",
            model: "gemini-3.5-transcribe-live",
            languageCodes: ["en-US"],
            customVocabulary: ["Agora"],
            sampleRate: 16000,
            wordTimestamp: false,
        }),
    );
}

function _validOpenAIGPTLive(): Agent {
    return new Agent({ client: CLIENT }).withMllm(
        new OpenAIGPTLive({
            apiKey: "test",
            greeting: "Hello from GPT Live",
        }),
    );
}

function _openAIRealtimeCannotSelectGPTLive(): OpenAIRealtime {
    // @ts-expect-error - GPT Live has a separate vendor helper.
    return new OpenAIRealtime({ apiKey: "test", mode: "live" });
}

function _fishAudioRealtimeRequiresVoice(): FishAudioRealtime {
    // @ts-expect-error - voice is required.
    return new FishAudioRealtime({ apiKey: "test" });
}

function _fishAudioRealtimeHidesInputTranscription(): FishAudioRealtime {
    // @ts-expect-error - Fish ignores the transcription model, so the option is not exposed.
    return new FishAudioRealtime({ apiKey: "test", voice: "v", inputAudioTranscription: { model: "x" } });
}

function _validSonioxOmnio(): Agent {
    return new Agent({ client: CLIENT }).withMllm(
        new SonioxOmnio({
            apiKey: "test",
            model: SonioxOmnioModels.V1,
            voice: "Emma",
            instructions: "Be brief",
            singleLanguage: true,
            initialLanguage: "en",
            languageHints: ["en"],
            speed: 1.0,
        }),
    );
}

function _sonioxOmnioRequiresApiKey(): SonioxOmnio {
    // @ts-expect-error - apiKey is required.
    return new SonioxOmnio({ voice: "Emma" });
}

function _sonioxOmnioHasNoTurnDetection(): SonioxOmnio {
    // @ts-expect-error - Omnio decides the end of turn itself.
    return new SonioxOmnio({ apiKey: "test", turnDetection: { mode: "server_vad" } });
}

function _sonioxOmnioHasNoInputTranscription(): SonioxOmnio {
    // @ts-expect-error - Omnio transcribes the caller with its own model.
    return new SonioxOmnio({ apiKey: "test", inputAudioTranscription: {} });
}

/** The preview ASR variant is part of `SttConfig`, so hand-written configs type-check too. */
const _handWrittenAsr: SttConfig = {
    vendor: "gemini",
    language: "en-US",
    params: {
        api_key: "test",
        model: "gemini-3.5-transcribe-live",
        sample_rate: 16000,
        language_codes: ["en-US"],
        custom_vocabulary: ["Agora"],
        word_timestamp: false,
    },
};

// ============================================
// ❌ INVALID CONFIGURATIONS
// ============================================

/** The API key is required — it is the only credential these providers accept. */
function _transcribeRequiresApiKey(): GeminiSTT {
    // @ts-expect-error - apiKey is required
    return new GeminiSTT({ languageCodes: ["en-US"] });
}

/** ASR params must carry a model; the preview gateway rejects a bare vendor. */
// @ts-expect-error - params.model is required
const _asrRequiresModel: SttConfig = {
    vendor: "gemini",
    params: { api_key: "test" },
};

// Gemini TTS must remain accurately typed before crossing the generated wire boundary.
function _geminiTtsTypes(): void {
    const options: GeminiTTSOptions = { apiKey: "test", model: "future-tts-model" };
    const vendor = new GeminiTTS(options);
    const config: GeminiTTSConfig = vendor.toConfig();
    const generated: GeneratedTts = vendor.toConfig();
    const legacyConfig: LegacyGeminiTTSConfig = config;
    const name: "gemini" = config.vendor;
    const key: string = config.params.api_key;
    const typed: TtsConfig = {
        vendor: "gemini",
        params: { api_key: key, model: "gemini-3.8-flash-tts", voice: "Puck" },
    };
    const agent = new Agent({ client: CLIENT }).withTts(vendor);
    if (agent.tts?.vendor === "gemini") {
        const style: string | undefined = agent.tts.params.style;
        void style;
    }
    void name;
    void typed;
    void legacyConfig;
    void generated;
}
