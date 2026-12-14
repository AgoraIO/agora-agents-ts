/**
 * Preview provider surface.
 *
 * Preview routing stays here while provider implementations can graduate to
 * the production vendor modules independently.
 */

export type { OpenAIGPTLiveOptions } from "../vendors/mllm.js";
export { OpenAIGPTLive } from "../vendors/mllm.js";
// The preview namespace keeps its historical names as production aliases.
export type { GeminiSTTModel, GeminiSTTOptions } from "../vendors/stt.js";
export { GeminiSTT, GeminiSTTModels, GeminiTranscriptionMode } from "../vendors/stt.js";
export type { GeminiTTSConfig, GeminiTTSModel, GeminiTTSOptions } from "../vendors/tts.js";
export { GeminiTTS, GeminiTTSModels } from "../vendors/tts.js";
export type { PreviewFeature, PreviewRoute } from "./client.js";
export {
    applyPreviewShape,
    createPreviewRoute,
    PREVIEW_API_BASE_URL,
    PREVIEW_FEATURE_HEADER,
    PreviewFeatures,
    previewRequestHeaders,
    requiredPreviewFeatures,
} from "./client.js";
export type {
    GeminiLiveModel,
    GeminiLiveModelRow,
    GeminiLiveModelSpec,
    GeminiLiveVoice,
    GeminiPreviewVoice,
    GeminiThinkingLevel,
} from "./vendors.js";
export {
    GEMINI_EAP_MLLM_MODELS,
    GEMINI_LIVE_MODEL_TABLE,
    GEMINI_MLLM_DEFAULT_MODEL,
    GEMINI_MLLM_URL,
    GEMINI_PREVIEW_MLLM_MODELS,
    GEMINI_PREVIEW_MLLM_URL,
    GeminiLiveModels,
    GeminiThinkingLevels,
} from "./vendors.js";
