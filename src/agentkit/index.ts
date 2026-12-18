/**
 * Agentkit layer for the Agora Conversational AI SDK.
 *
 * This module provides a cleaner, more ergonomic API on top of the
 * Fern-generated SDK types and methods.
 *
 * ## Maintenance Notes
 *
 * This agentkit is designed to minimize maintenance burden:
 *
 * 1. **Type aliases** (in types.ts) re-export Fern types directly.
 *    When Fern adds new fields, they're automatically available.
 *
 * 2. **The `raw` property** on AgentSession exposes the underlying
 *    Fern-generated AgentsClient. When Fern adds new endpoints,
 *    they're immediately available via `session.raw.newEndpoint()`.
 *
 * 3. **Convenience methods** (say, stop, interrupt, etc.) are the only
 *    parts that need manual updates when adding new sugar.
 */

// Re-export the underlying client type for advanced usage
export type { AgentsClient } from "../api/resources/agents/client/Client.js";
export type { AgentMessage, AgentOptions } from "./Agent.js";
// Core classes
export { Agent } from "./Agent.js";
export type {
    AgentSessionEvent,
    AgentSessionEventHandler,
    AgentSessionOptions,
} from "./AgentSession.js";
export { AgentSession } from "./AgentSession.js";
// Vendor-specific avatar types with strict constraints
export type {
    AkoolAvatarConfig,
    AnamAvatarConfig,
    GenericAvatarConfig,
    HeyGenAvatarConfig,
    LiveAvatarAvatarConfig,
    SensetimeAvatarConfig,
    SpatiusAvatarConfig,
    StrictAvatarConfig,
} from "./avatar-types.js";
export {
    isAkoolAvatar,
    isAnamAvatar,
    isAvatarTokenManaged,
    isGenericAvatar,
    isHeyGenAvatar,
    isLiveAvatarAvatar,
    isSensetimeAvatar,
    isSpatiusAvatar,
    toBaseAvatarConfig,
    validateAvatarConfig,
    validateTtsSampleRate,
} from "./avatar-types.js";
// Type-safe constants
export {
    AudioScenario,
    CredentialMode,
    DataChannel,
    FillerWordsSelectionRule,
    Geofence,
    MllmTurnDetectionModeAgoraVad,
    MllmTurnDetectionModeSemanticVad,
    MllmTurnDetectionModeServerVad,
    MllmTurnDetectionModeValues,
    SalModeValues,
    SilenceActionValues,
    SpeakPriorityAppend,
    SpeakPriorityIgnore,
    SpeakPriorityInterrupt,
    SpeakPriorityValues,
    ThinkOnListeningActionIgnore,
    ThinkOnListeningActionInject,
    ThinkOnListeningActionInterrupt,
    ThinkOnSpeakingActionIgnore,
    ThinkOnSpeakingActionInterrupt,
    ThinkOnThinkingActionIgnore,
    ThinkOnThinkingActionInterrupt,
} from "./constants.js";
export { REDACTED, redactHeadersForDebug, redactSecrets } from "./debug.js";
export type {
    AgentPreset,
    AsrPreset,
    DeepgramPresetModel,
    LlmPreset,
    MiniMaxPresetModel,
    OpenAIPresetModel,
    OpenAITtsPresetModel,
    PresetCategory,
    PresetInput,
    TtsPreset,
} from "./presets.js";
export { AgentPresets, normalizePresetInput } from "./presets.js";
// Preview endpoint routing and feature-gating compatibility surface.
export type { PreviewFeature, PreviewRoute } from "./preview/client.js";
export {
    createPreviewRoute,
    PREVIEW_API_BASE_URL,
    PREVIEW_FEATURE_HEADER,
    PreviewFeatures,
    previewRequestHeaders,
    requiredPreviewFeatures,
} from "./preview/client.js";
export type {
    AvatarVendor,
    CNAvatarVendor,
    CNLlmVendor,
    CNMllmVendor,
    CNSttVendor,
    CNTtsVendor,
    GlobalAvatarVendor,
    GlobalLlmVendor,
    GlobalMllmVendor,
    GlobalSttVendor,
    GlobalTtsVendor,
    LlmVendor,
    SttVendor,
    TtsVendor,
} from "./region-vendors.js";
export { UnsupportedSessionOperationError } from "./session-backend.js";
export type {
    GenerateClientTokenOptions,
    GenerateConvoAITokenOptions,
    GenerateTokenOptions,
} from "./token.js";
// Token generation
export {
    ExpiresIn,
    generateClientToken,
    generateConvoAIToken,
    generateRtcToken,
    MAX_EXPIRY_SECONDS,
} from "./token.js";
// Clean type aliases
export type {
    AdvancedFeatures,
    // Agent configuration
    AgentConfig,
    AgentConfigUpdate,
    AmazonTts,
    AmazonTtsParams,
    AsrConfig,
    AsrVendorName,
    AvatarConfig,
    AvatarWireVendor,
    CallOptions,
    CartesiaTts,
    CartesiaTtsParams,
    // Conversation types
    ConversationHistory,
    ConversationRole,
    ConversationSessionTurn,
    ConversationTurn,
    ConversationTurns,
    ElevenLabsTts,
    ElevenLabsTtsParams,
    EndOfSpeechConfig,
    EndOfSpeechMode,
    FillerWordsConfig,
    FillerWordsContent,
    FillerWordsContentGeneratedConfig,
    FillerWordsContentSelectionRule,
    FillerWordsContentStaticConfig,
    FillerWordsTrigger,
    FishAudioTts,
    FishAudioTtsParams,
    GeminiAsrParams,
    GenericTts,
    GenericTtsParams,
    GeofenceArea,
    GeofenceExcludeArea,
    GetTurnsOptions,
    GoogleTts,
    GoogleTtsParams,
    GradiumTts,
    GradiumTtsParams,
    Labels,
    // Core configuration types
    LlmConfig,
    GreetingOptions,
    LlmStyle,
    LlmTool,
    LlmToolExecution,
    LlmToolFunction,
    LlmToolServer,
    McpServer,
    McpServersItem,
    // TTS vendor-specific types
    MicrosoftTts,
    MicrosoftTtsParams,
    MinimaxTts,
    MinimaxTtsParams,
    MistralTts,
    MistralTtsParams,
    MllmConfig,
    MllmTurnDetectionConfig,
    MllmTurnDetectionMode,
    MllmVendor,
    MurfTts,
    MurfTtsParams,
    OpenAiTts,
    OpenAiTtsParams,
    ParametersDataChannel,
    RimeTts,
    RimeTtsParams,
    RtzrAsr,
    RtzrAsrParams,
    SalConfig,
    SalMode,
    SarvamTts,
    SarvamTtsParams,
    // Say/Speak types
    SayOptions,
    SessionInfo,
    SessionListResponse,
    // Session types
    SessionOptions,
    SessionParams,
    SessionParamsInput,
    SessionStatus,
    SessionSummary,
    SilenceAction,
    SilenceConfig,
    SmallestAiAsr,
    SmallestAiAsrParams,
    SmallestAiTts,
    SmallestAiTtsParams,
    SpatiusAvatarParams,
    SpeakConfig,
    SpeakPriority,
    StartOfSpeechConfig,
    StartOfSpeechMode,
    SttConfig,
    ThinkOnListeningAction,
    ThinkOnSpeakingAction,
    ThinkOnThinkingAction,
    ThinkOptions,
    ThinkResponse,
    TtsConfig,
    TurnDetectionConfig,
    TurnDetectionLanguage,
    TypecastTts,
    TypecastTtsParams,
    XAiAsr,
    XAiAsrParams,
    XAiTts,
    XAiTtsParams,
} from "./types.js";
export type { AssignNumberOptions, SaveOptions, SecretRef, VariableDefinition } from "./v3.js";
export {
    NumberNotFoundError,
    SavedAgent,
    SecretRefNotSupportedError,
    secretRef,
    UnsupportedFieldError,
} from "./v3.js";
export type {
    AkoolAvatarOptions,
    AnamAvatarOptions,
    GenericAvatarOptions,
    HeyGenAvatarOptions,
    LemonSliceOptions,
    LiveAvatarAvatarOptions,
    ProtofaceOptions,
    TavusOptions,
} from "./vendors/avatar.js";
// Avatar vendor classes
export {
    AkoolAvatar,
    AnamAvatar,
    GenericAvatar,
    HeyGenAvatar,
    LemonSlice,
    LiveAvatarAvatar,
    Protoface,
    Tavus,
} from "./vendors/avatar.js";
// Sample rate types
export type {
    AkoolSampleRate,
    CartesiaSampleRate,
    ElevenLabsSampleRate,
    HeyGenSampleRate,
    LiveAvatarSampleRate,
    MicrosoftSampleRate,
    SampleRate,
} from "./vendors/base.js";
// Base vendor classes
export {
    BaseAvatar,
    BaseCNAvatar,
    BaseCNLLM,
    BaseCNMLLM,
    BaseCNSTT,
    BaseCNTTS,
    BaseLLM,
    type BaseLlmOptions,
    BaseMLLM,
    type BaseMllmOptions,
    BaseSTT,
    BaseTTS,
    type GoogleTTSSampleRate,
} from "./vendors/base.js";
export type {
    AliyunLLMOptions,
    BytedanceDuplexTTSOptions,
    BytedanceLLMOptions,
    BytedanceTTSOptions,
    CosyVoiceTTSOptions,
    DeepSeekLLMOptions,
    FengmingSTTOptions,
    MicrosoftCNSampleRate,
    MicrosoftCNSTTOptions,
    MicrosoftCNTTSOptions,
    MiniMaxCNTTSOptions,
    MiniMaxDuplexTTSOptions,
    QwenSTTOptions,
    SensetimeAvatarOptions,
    SpatiusAvatarOptions,
    StepFunSTTOptions,
    StepFunTTSOptions,
    TencentLLMOptions,
    TencentSTTOptions,
    TencentTTSOptions,
    XfyunBigModelSTTOptions,
    XfyunDialectSTTOptions,
    XfyunSTTOptions,
} from "./vendors/cn.js";
export {
    AliyunLLM,
    BytedanceDuplexTTS,
    BytedanceLLM,
    BytedanceTTS,
    CosyVoiceTTS,
    DeepSeekLLM,
    FengmingSTT,
    MicrosoftCNSTT,
    MicrosoftCNTTS,
    MiniMaxCNTTS,
    MiniMaxDuplexTTS,
    QwenSTT,
    SensetimeAvatar,
    SpatiusAvatar,
    StepFunSTT,
    StepFunTTS,
    TencentLLM,
    TencentSTT,
    TencentTTS,
    XfyunBigModelSTT,
    XfyunDialectSTT,
    XfyunSTT,
} from "./vendors/cn.js";
export type {
    AmazonBedrockOptions,
    AnthropicOptions,
    AzureOpenAIOptions,
    CustomLLMOptions,
    DifyOptions,
    GeminiOptions,
    GroqOptions,
    OpenAIOptions,
    SpekoLLMOptions,
    VertexAILLMOptions,
} from "./vendors/llm.js";
// LLM vendor classes
export {
    AmazonBedrock,
    Anthropic,
    AzureOpenAI,
    CustomLLM,
    Dify,
    Gemini,
    Groq,
    OpenAI,
    SpekoLLM,
    VertexAILLM,
} from "./vendors/llm.js";
export type {
    AzureOpenAIRealtimeOptions,
    AzureOpenAIRealtimeParams,
    GeminiLiveModel,
    GeminiLiveOptions,
    GeminiLiveVoice,
    GeminiPreviewVoice,
    GeminiThinkingLevel,
    OpenAIGPTLiveOptions,
    OpenAIRealtimeOptions,
    QwenOmniOptions,
    VertexAIOptions,
    XaiGrokOptions,
} from "./vendors/mllm.js";
// MLLM vendor classes
export {
    AzureOpenAIRealtime,
    GEMINI_MLLM_DEFAULT_MODEL,
    GEMINI_MLLM_URL,
    GEMINI_PREVIEW_MLLM_URL,
    GeminiLive,
    GeminiLiveModels,
    GeminiThinkingLevels,
    OpenAIGPTLive,
    OpenAIRealtime,
    QwenOmni,
    VertexAI,
    XaiGrok,
} from "./vendors/mllm.js";
export type {
    AmazonSTTOptions,
    AresSTTOptions,
    AssemblyAISTTOptions,
    DeepgramSTTOptions,
    ElevenLabsSTTOptions,
    FishAudioSTTOptions,
    GeminiSTTModel,
    GeminiSTTOptions,
    GoogleSTTOptions,
    MicrosoftSTTOptions,
    OpenAISTTOptions,
    RTZRSTTOptions,
    SarvamSTTOptions,
    SmallestAISTTOptions,
    SpeechmaticsSTTOptions,
    SpekoSTTOptions,
    XAiSTTOptions,
} from "./vendors/stt.js";
// STT vendor classes
export {
    AmazonSTT,
    AresSTT,
    AssemblyAISTT,
    DeepgramSTT,
    ElevenLabsSTT,
    FishAudioSTT,
    GeminiSTT,
    GeminiSTTModels,
    GeminiTranscriptionMode,
    GoogleSTT,
    MicrosoftSTT,
    OpenAISTT,
    RTZRSTT,
    SarvamSTT,
    SmallestAISTT,
    SpeechmaticsSTT,
    SpekoSTT,
    XAiSTT,
} from "./vendors/stt.js";
export type {
    AmazonTTSOptions,
    CartesiaTTSOptions,
    DeepgramTTSOptions,
    ElevenLabsTTSOptions,
    FishAudioTTSOptions,
    GeminiTTSConfig,
    GeminiTTSModel,
    GeminiTTSOptions,
    GenericTTSOptions,
    GoogleTTSOptions,
    GradiumTTSOptions,
    MicrosoftTTSOptions,
    MiniMaxTTSOptions,
    MistralTTSOptions,
    MurfTTSOptions,
    OpenAITTSOptions,
    RimeTTSOptions,
    SarvamTTSOptions,
    SmallestAITTSOptions,
    SonioxTTSOptions,
    SpekoTTSOptions,
    TypecastTTSOptions,
    XAiTTSOptions,
} from "./vendors/tts.js";
// TTS vendor classes
export {
    AmazonTTS,
    CartesiaTTS,
    DeepgramTTS,
    ElevenLabsTTS,
    FishAudioTTS,
    GeminiTTS,
    GeminiTTSModels,
    GenericTTS,
    GoogleTTS,
    GradiumTTS,
    MicrosoftTTS,
    MiniMaxTTS,
    MistralTTS,
    MurfTTS,
    OpenAITTS,
    RimeTTS,
    SarvamTTS,
    SarvamTTSLanguage,
    SmallestAITTS,
    SonioxTTS,
    SpekoTTS,
    TypecastTTS,
    XAiTTS,
} from "./vendors/tts.js";
