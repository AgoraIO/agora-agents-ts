/**
 * Historical `agentkit/preview` import path. Everything here is also exported from the package root.
 */

export type { PreviewFeature } from "../../v3/preview-features.js";
export { PREVIEW_FEATURE_HEADER, PreviewFeatures, requiredPreviewFeatures } from "../../v3/preview-features.js";
export type { OpenAIGPTLiveOptions } from "../vendors/mllm.js";
export { OpenAIGPTLive } from "../vendors/mllm.js";
// The preview namespace keeps its historical names as production aliases.
export type { GeminiSTTModel, GeminiSTTOptions } from "../vendors/stt.js";
export { GeminiSTT, GeminiSTTModels, GeminiTranscriptionMode } from "../vendors/stt.js";
export type { GeminiTTSConfig, GeminiTTSModel, GeminiTTSOptions } from "../vendors/tts.js";
export { GeminiTTS, GeminiTTSModels } from "../vendors/tts.js";
export type {
    GeminiLiveModel,
    GeminiLiveModelSpec,
    GeminiLiveVoice,
    GeminiPreviewVoice,
    GeminiThinkingLevel,
} from "./vendors.js";
export {
    GEMINI_LIVE_MODEL_TABLE,
    GEMINI_MLLM_DEFAULT_MODEL,
    GEMINI_MLLM_URL,
    GEMINI_PREVIEW_MLLM_MODELS,
    GEMINI_PREVIEW_MLLM_URL,
    GeminiLiveModels,
    GeminiThinkingLevels,
} from "./vendors.js";
