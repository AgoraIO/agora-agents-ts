/**
 * Clean type aliases for the Agora Conversational AI SDK.
 * These provide shorter, more intuitive names for the verbose Fern-generated types.
 */

import type {
    AgentThinkAgentManagementResponse,
    AmazonTtsParams as AmazonTtsParamsType,
    AmazonTts as AmazonTtsType,
    Asr,
    AsrLanguage,
    CartesiaTtsParams as CartesiaTtsParamsType,
    CartesiaTts as CartesiaTtsType,
    ElevenLabsTtsParams as ElevenLabsTtsParamsType,
    ElevenLabsTts as ElevenLabsTtsType,
    FishAudioTtsParams as FishAudioTtsParamsType,
    FishAudioTts as FishAudioTtsType,
    GeminiAsrParams as GeminiAsrParamsType,
    GenericHttpTtsParams as GenericTtsParamsType,
    GenericHttpTts as GenericTtsType,
    GetHistoryAgentsResponse,
    GetTurnsAgentsResponse,
    GoogleTtsParams as GoogleTtsParamsType,
    GoogleTts as GoogleTtsType,
    GradiumTtsParams as GradiumTtsParamsType,
    GradiumTts as GradiumTtsType,
    Llm,
    LlmToolExecution as LlmToolExecutionType,
    LlmToolFunction as LlmToolFunctionType,
    LlmToolServer as LlmToolServerType,
    LlmTool as LlmToolType,
    McpServer as McpServerType,
    MicrosoftTtsParams as MicrosoftTtsParamsType,
    MicrosoftTts as MicrosoftTtsType,
    MinimaxTtsParams as MinimaxTtsParamsType,
    MinimaxTts as MinimaxTtsType,
    MistralTtsParams as MistralTtsParamsType,
    MistralTts as MistralTtsType,
    Mllm,
    MllmTurnDetection,
    MllmTurnDetection as MllmTurnDetectionNS,
    MurfTtsParams as MurfTtsParamsType,
    MurfTts as MurfTtsType,
    OpenAiTtsParams as OpenAiTtsParamsType,
    OpenAiTts as OpenAiTtsType,
    RimeTtsParams as RimeTtsParamsType,
    RimeTts as RimeTtsType,
    RtzrAsrParams as RtzrAsrParamsType,
    RtzrAsr as RtzrAsrType,
    SarvamTtsParams as SarvamTtsParamsType,
    SarvamTts as SarvamTtsType,
    SmallestAiAsrParams as SmallestAiAsrParamsType,
    SmallestAiAsr as SmallestAiAsrType,
    SmallestAiTtsParams as SmallestAiTtsParamsType,
    SmallestAiTts as SmallestAiTtsType,
    SpatiusAvatarParams as SpatiusAvatarParamsType,
    SpeakAgentsRequest,
    StartAgentsRequest,
    Tts,
    TypecastTtsParams as TypecastTtsParamsType,
    TypecastTts as TypecastTtsType,
    UpdateAgentsRequest,
    XAiAsrParams as XAiAsrParamsType,
    XAiAsr as XAiAsrType,
    XAiTtsParams as XAiTtsParamsType,
    XAiTts as XAiTtsType,
} from "../api/index.js";
import type { AgentThinkAgentManagementRequest } from "../api/resources/agentManagement/client/requests/AgentThinkAgentManagementRequest.js";
import type { PresetInput } from "./presets.js";

// =============================================================================
// Core Configuration Types
// =============================================================================

/** LLM request style (openai, gemini, anthropic, dify) */
export type LlmStyle = Llm.Style;

/**
 * STT/ASR (Speech-to-Text) configuration with vendor-specific typed parameters.
 * This discriminated union provides type safety and auto-complete for vendor params.
 * When using shorthand strings or minimal configs, the untyped variant is available.
 */
export type SttConfig =
    | {
          vendor: "elevenlabs" | "speko" | "fishaudio" | "qwen" | "stepfun";
          language?: TurnDetectionLanguage;
          params: Record<string, unknown>;
      }
    | {
          vendor: "fengming";
          language?: TurnDetectionLanguage;
          keywords?: string[];
          params?: Record<string, unknown>;
      }
    | { vendor: "tencent"; language?: TurnDetectionLanguage; params?: Record<string, unknown> }
    | { vendor: "xfyun"; language?: TurnDetectionLanguage; params?: Record<string, unknown> }
    | { vendor: "xfyun_bigmodel"; language?: TurnDetectionLanguage; params?: Record<string, unknown> }
    | { vendor: "xfyun_dialect"; language?: TurnDetectionLanguage; params?: Record<string, unknown> }
    | { vendor: "speechmatics"; language?: TurnDetectionLanguage; params: SpeechmaticsParams }
    | { vendor: "deepgram"; language?: TurnDetectionLanguage; params: DeepgramParams }
    | { vendor: "microsoft"; language?: TurnDetectionLanguage; params: MicrosoftAsrParams }
    | { vendor: "openai"; language?: TurnDetectionLanguage; params: OpenAiAsrParams }
    | { vendor: "google"; language?: TurnDetectionLanguage; params: GoogleAsrParams }
    | { vendor: "amazon"; language?: TurnDetectionLanguage; params: AmazonAsrParams }
    | { vendor: "assemblyai"; language?: TurnDetectionLanguage; params: AssemblyAiParams }
    | { vendor: "ares"; language?: TurnDetectionLanguage; keywords?: string[]; params?: AresParams }
    | { vendor: "sarvam"; language?: TurnDetectionLanguage; params: SarvamAsrParams }
    | { vendor: "rtzr"; language?: TurnDetectionLanguage; params: RtzrAsrParamsType }
    | { vendor: "xai"; language?: TurnDetectionLanguage; params: XAiAsrParams }
    | { vendor: "gemini"; language?: TurnDetectionLanguage; params: GeminiAsrParams }
    | Asr; // Fallback for shorthand/untyped configs

/** ASR configuration — alias for {@link SttConfig} (wire field: `asr`). */
export type AsrConfig = SttConfig;

/** Wire ASR vendor identifier (e.g. `"deepgram"`, `"fengming"`). */
export type AsrVendorName = string;

/** TTS (Text-to-Speech) configuration - discriminated union */
export type TtsConfig =
    | Tts
    | { vendor: "soniox" | "speko" | "minimax_duplex"; params: Record<string, unknown>; skip_patterns?: number[] };

/** Inline synchronous REST tool exposed to a standard text LLM. */
export type LlmTool = LlmToolType;
export type LlmToolExecution = LlmToolExecutionType;
export type LlmToolFunction = LlmToolFunctionType;
export type LlmToolServer = LlmToolServerType;

/** MLLM configuration, including extensible realtime vendor identifiers validated by Platform. */
export type MllmConfig = Omit<Mllm, "vendor"> & {
    vendor?: Mllm.Vendor | "openai_gpt_live" | (string & {});
    /** Non-sensitive WebSocket metadata headers (write-only). */
    headers?: Record<string, string>;
};

/** MLLM wire vendor name, including schema compatibility extensions. */
export type MllmVendor = Exclude<MllmConfig["vendor"], undefined>;

/** Avatar configuration */
export type AvatarConfig = StartAgentsRequest.Properties.Avatar;

/** Avatar vendor (akool, liveavatar, anam, generic, deprecated heygen) */
/** Wire avatar vendor identifier (e.g. `"liveavatar"`, `"sensetime"`, `"spatius"`). */
export type AvatarWireVendor = StartAgentsRequest.Properties.Avatar.Vendor;

/** BCP-47 language tag used by `turn_detection.language`. */
export type TurnDetectionLanguage = AsrLanguage;

export type StartOfSpeechConfig =
    | { type: "manual" }
    | {
          type: "semantic" | "vad";
          interruptDurationMs?: number;
          speakingInterruptDurationMs?: number;
          prefixPaddingMs?: number;
      };
export type EndOfSpeechConfig =
    | { type: "manual" }
    | { type: "vad"; silenceDurationMs?: number }
    | { type: "semantic"; silenceDurationMs?: number; maxWaitMs?: number; pauseStateEnabled?: boolean };
export type StartOfSpeechMode = StartOfSpeechConfig["type"];
export type EndOfSpeechMode = EndOfSpeechConfig["type"];

export interface TurnDetectionConfig {
    /** Sets pipeline.asr.language. */
    language?: TurnDetectionLanguage;
    speechThreshold?: number;
    startOfSpeech?: StartOfSpeechConfig;
    endOfSpeech?: EndOfSpeechConfig;
    interruption?:
        | { mode: "start_of_speech" }
        | { mode: "keywords"; keywords: string[] }
        | { mode: "off"; whenOff?: "append" | "ignore" };
}

/** SAL (Selective Attention Locking) configuration */
export type SalConfig = StartAgentsRequest.Properties.Sal;

/** SAL mode (locking, recognition) */
export type SalMode = StartAgentsRequest.Properties.Sal.SalMode;

/** Advanced features configuration */

/** Silence configuration */
export interface SilenceConfig {
    timeoutMs: number;
    action: SilenceAction;
    content: string;
}

/** Silence action */
export type SilenceAction = "speak" | "think";

/** MLLM turn-detection configuration (`mllm.turn_detection`) */
export type MllmTurnDetectionConfig = MllmTurnDetection;

/** MLLM turn-detection mode (`agora_vad` | `server_vad` | `semantic_vad`) */
export type MllmTurnDetectionMode = MllmTurnDetectionNS.Mode;

/** Options for `AgentSession.think()` */
export type ThinkOnListeningAction = AgentThinkAgentManagementRequest.OnListeningAction;
export type ThinkOnThinkingAction = AgentThinkAgentManagementRequest.OnThinkingAction;
export type ThinkOnSpeakingAction = AgentThinkAgentManagementRequest.OnSpeakingAction;

export interface ThinkOptions {
    on_listening_action?: ThinkOnListeningAction;
    on_thinking_action?: ThinkOnThinkingAction;
    on_speaking_action?: ThinkOnSpeakingAction;
    interruptable?: boolean;
    metadata?: Record<string, string>;
}

/** Response type for `AgentSession.think()` */
export type ThinkResponse = AgentThinkAgentManagementResponse;

/** Options for `AgentSession.getTurns()`. */
export interface GetTurnsOptions {
    /** Page number, starting from 1. */
    page_index?: number;
    /** Number of dialogue turns returned per page. */
    page_size?: number;
}

export type GeofenceArea = import("../v3/session-lifecycle.js").SessionGeofence["area"];
export type GeofenceExcludeArea = Exclude<GeofenceArea, "global">;

/** Play a short phrase while waiting for the agent's LLM. */
export interface FillerWordsConfig {
    /** Defaults to true when filler words are configured. */
    enabled?: boolean;
    trigger?: FillerWordsTrigger;
    content?: FillerWordsContent;
}

export interface FillerWordsTrigger {
    /** Defaults to fixed_time. */
    mode?: "fixed_time";
    /** Delay in milliseconds, from 100 to 10000. */
    responseWaitMs: number;
}

export type FillerWordsContentSelectionRule = "shuffle" | "round_robin";
export type FillerWordsContentStaticConfig = {
    mode: "static";
    phrases: readonly string[];
    selectionRule?: FillerWordsContentSelectionRule;
};
export type FillerWordsContentGeneratedConfig = {
    mode: "generated";
    instructions: string;
    fallbackStrategy?: "static";
};
export type FillerWordsContent = FillerWordsContentStaticConfig | FillerWordsContentGeneratedConfig;

/** Session metadata included in notification callbacks. */
export type Labels = Record<string, string>;

// =============================================================================
// LLM Sub-types
// =============================================================================

/** Playback options for an agent greeting. */
export interface GreetingOptions {
    on?: "each_join" | "first_join";
    delayMs?: number;
}

/** MCP server config item (`llm.mcp_servers[]` or `mllm.mcp_servers[]`) */
export type McpServer = McpServerType;
/** @deprecated Use {@link McpServer}. */
export type McpServersItem = McpServer & Record<string, unknown>;

// =============================================================================
// Agent Configuration (combines all the above)
// =============================================================================

/** Full agent configuration (alias for StartAgentsRequest.Properties) */
export type AgentConfig = StartAgentsRequest.Properties;

/** Agent configuration update (for runtime updates) */
export type AgentConfigUpdate = Omit<UpdateAgentsRequest.Properties, "mllm"> & {
    mllm?: import("../v3/types.js").SessionPipelinePatch["mllm"];
    messages?: import("../v3/types.js").Message[];
};

// =============================================================================
// Session Types
// =============================================================================

/** Options for creating a session via {@link Agent.createSession} */
export interface SessionOptions {
    /** Runtime values for declared template variables; selects ephemeral startup for inline builders. */
    values?: Record<string, string | number | boolean>;
    idempotencyKey?: string;
    labels?: Labels;
    maxDuration?: number;
    encryption?: import("../v3/session-schema.js").RtcEncryption;
    audioScenario?: import("../v3/types.js").RtcTransport["audio_scenario"];
    /** Not supported by the v3 API yet. A session start that sets it fails. */
    geofence?: import("../v3/session-lifecycle.js").SessionGeofence;
    /** Omit to disable. Providing an object enables graceful stop unless enabled is false. */
    gracefulStop?: import("../v3/session-schema.js").GracefulStop;
    /** Omit for 30-day retention. Setting retention to "none" also disables extraction. */
    dataPolicy?: import("../v3/session-schema.js").DataPolicy;
    /** Unique agent instance name sent to the Agora API. Omit to auto-generate `agent-{timestamp}`. */
    name?: string;
    /** The channel to join */
    channel: string;
    /** Authentication token for the channel. Omit to auto-generate (requires appCertificate on the session). */
    token?: string;
    /** The agent's RTC UID. Omit for server auto-assignment (legacy inline sessions use 0). */
    agentUid?: string | number;
    /** Remote user UIDs to subscribe to */
    remoteUids: (string | number)[];
    /** Idle timeout in seconds (0 = no auto-exit) */
    idleTimeout?: number;
    /** Whether to use string UIDs */
    enableStringUid?: boolean;
    /** Preset IDs to use as the base ASR/LLM/TTS configuration for this session */
    preset?: PresetInput;
    /** Published AI Studio pipeline ID to use as this session's base configuration. Overrides agent.pipelineId. */
    pipelineId?: string;
    /**
     * Token lifetime in seconds (default: 86400 = 24 hours, Agora maximum).
     * Only applies when the SDK auto-generates a token (i.e. no `token` is provided).
     * Valid range: 1–86400. Use `ExpiresIn.hours()` / `ExpiresIn.minutes()` for clarity.
     */
    expiresIn?: number;
    /** Enable debug logging of API requests */
    debug?: boolean;
    /** Optional warning logger. Defaults to console.warn. Set to a no-op to silence warnings. */
    warn?: (message: string) => void;
}

/** Outbound telephony options; from is a registered number ID, to is an E.164 number. */
export type CallOptions = Pick<
    SessionOptions,
    | "name"
    | "values"
    | "idempotencyKey"
    | "labels"
    | "maxDuration"
    | "idleTimeout"
    | "gracefulStop"
    | "dataPolicy"
    | "debug"
    | "warn"
> & {
    from: string;
    to: string;
    callPolicy?: import("../v3/types.js").CallPolicy;
};

/** Platform session status. The v3 API contract uses lowercase values. */
export type SessionStatus = import("../v3/types.js").SessionStatus;

/** Platform session from `GET /sessions/{agent_session_id}`, including optional extraction analysis. */
export type SessionInfo = import("../v3/types.js").SessionResponse;

/** Session list response */
export type SessionListResponse = import("../v3/types.js").SessionList;

/** Session summary (list item) */
export type SessionSummary = import("../v3/types.js").SessionSummary;

/** Receipt returned by the `:speak`, `:inject` and `:interrupt` session actions. */
export type SessionActionReceipt = import("../v3/types.js").SessionActionReceipt;

/**
 * Conversation history window from `GET /sessions/{agent_session_id}/history`.
 * Replace the previous view on each read; the runtime can merge entries and omit older turns.
 */
export type SessionHistory = import("../v3/types.js").SessionHistory;

/** A user or assistant message in {@link SessionHistory}. Timing fields appear only when measured. */
export type HistoryMessage = import("../v3/types.js").HistoryMessage;

// =============================================================================
// Conversation Types
// =============================================================================

/** Conversation history */
export type ConversationHistory = GetHistoryAgentsResponse;

/** Conversation turn */
export type ConversationTurn = GetHistoryAgentsResponse.Contents.Item;

/** Conversation role */
export type ConversationRole = GetHistoryAgentsResponse.Contents.Item.Role;

/** Conversation turn analytics response */
export type ConversationTurns = GetTurnsAgentsResponse;

/** Conversation turn analytics item */
export type ConversationSessionTurn = GetTurnsAgentsResponse.Turns.Item;

// =============================================================================
// Say/Speak Types
// =============================================================================

/** Options for {@link AgentSession.say}, sent to `POST /sessions/{id}:speak`. */
export interface SayOptions {
    /** What to do if the agent is already active. The server default is `interrupt`. */
    ifBusy?: import("../v3/types.js").SpeakIfBusy;
    /** `inherit` follows the session interruption policy; `off` prevents caller speech from cutting this line off. */
    interruption?: import("../v3/types.js").ActionInterruptionPolicy;
}

/** Options for {@link AgentSession.inject}, sent to `POST /sessions/{id}:inject`. */
export interface InjectOptions {
    /** One policy for every state, or per-state rules (`listening` also accepts `merge`). */
    ifBusy?: import("../v3/types.js").InjectIfBusy;
    /** `inherit` follows the session interruption policy; `off` prevents caller speech from cutting off the reply. */
    interruption?: import("../v3/types.js").ActionInterruptionPolicy;
}

/** Speak priority */
export type SpeakPriority = SpeakAgentsRequest.Priority;

// =============================================================================
// LLM Vendor-Specific Parameter Types
// =============================================================================

/**
 * OpenAI-style LLM parameters
 * Used for: OpenAI, Azure OpenAI, and OpenAI-compatible APIs
 * @see https://docs.agora.io/en/conversational-ai/models/llm/overview
 */
export interface OpenAiLlmParams {
    /** Model name (e.g., 'gpt-4o-mini', 'gpt-4', 'gpt-3.5-turbo') */
    model: string;
    /** Maximum number of tokens to generate */
    max_tokens?: number;
    /** Reasoning effort for models that support it, such as Speko. */
    reasoning_effort?: string;
    /** Temperature for response randomness (0-2) */
    temperature?: number;
    /** Top-p nucleus sampling parameter */
    top_p?: number;
    /** Number of completions to generate */
    n?: number;
    /** Presence penalty (-2.0 to 2.0) */
    presence_penalty?: number;
    /** Frequency penalty (-2.0 to 2.0) */
    frequency_penalty?: number;
    /** Additional OpenAI-specific parameters */
    [key: string]: unknown;
}

/**
 * Gemini-style LLM parameters
 * Used for: Google Gemini and Vertex AI
 * @see https://docs.agora.io/en/conversational-ai/models/llm/overview
 */
export interface GeminiLlmParams {
    /** Model name (e.g., 'gemini-pro', 'gemini-1.5-flash') */
    model: string;
    /** Maximum number of output tokens */
    maxOutputTokens?: number;
    /** Temperature for response randomness (0-2) */
    temperature?: number;
    /** Top-p nucleus sampling parameter */
    topP?: number;
    /** Top-k sampling parameter */
    topK?: number;
    /** Google Cloud project ID (for Vertex AI) */
    project_id?: string;
    /** Google Cloud location (for Vertex AI) */
    location?: string;
    /** Additional Gemini-specific parameters */
    [key: string]: unknown;
}

/**
 * Anthropic-style LLM parameters
 * Used for: Anthropic Claude models
 * @see https://docs.agora.io/en/conversational-ai/models/llm/overview
 */
export interface AnthropicLlmParams {
    /** Model name (e.g., 'claude-3-5-sonnet-20241022', 'claude-3-opus-20240229') */
    model: string;
    /** Maximum number of tokens to generate */
    max_tokens?: number;
    /** Temperature for response randomness (0-1) */
    temperature?: number;
    /** Top-p nucleus sampling parameter */
    top_p?: number;
    /** Top-k sampling parameter */
    top_k?: number;
    /** Additional Anthropic-specific parameters */
    [key: string]: unknown;
}

/**
 * Dify-style LLM parameters
 * Used for: Dify workflow API
 * @see https://docs.agora.io/en/conversational-ai/models/llm/overview
 */
export interface DifyLlmParams {
    /** Dify user identifier */
    user?: string;
    /** Conversation ID for continuing a conversation */
    conversation_id?: string;
    /** Additional Dify-specific parameters */
    [key: string]: unknown;
}

/**
 * Common LLM configuration fields shared across all vendors
 */
interface BaseLlmConfig {
    /** The LLM callback address */
    url: string;
    /** The LLM API key */
    api_key?: string;
    /** Maximum conversation history to cache */
    max_history?: number;
    /** Input modalities (e.g., ["text"], ["text", "image"]) */
    input_modalities?: string[];
    /** Output modalities (e.g., ["text"], ["audio"], ["text", "audio"]) */
    output_modalities?: string[];
    /** Failure message when LLM call fails */
    failure_message?: string;
    /** LLM provider (e.g., 'azure', 'custom') */
    vendor?: string;
    /** Key-value pairs injected into messages via `{{variable_name}}` syntax */
    template_variables?: Record<string, string>;
    /** MCP server configurations enabling the agent to call tools from external services */
    mcp_servers?: McpServersItem[];
    /** Inline synchronous REST tools exposed to the LLM for function calling */
    tools?: LlmTool[];
}

/**
 * LLM (Large Language Model) configuration with vendor-specific typed parameters.
 * This discriminated union provides type safety and auto-complete based on the style.
 */
export type LlmConfig =
    | (BaseLlmConfig & { style: "openai"; params: OpenAiLlmParams })
    | (BaseLlmConfig & { style: "gemini"; params: GeminiLlmParams })
    | (BaseLlmConfig & { style: "anthropic"; params: AnthropicLlmParams })
    | (BaseLlmConfig & { style: "dify"; params: DifyLlmParams })
    | (BaseLlmConfig & { style?: undefined; params?: Record<string, unknown> })
    | Llm; // Fallback for shorthand configs

// =============================================================================
// STT/ASR Vendor-Specific Parameter Types
// =============================================================================

/**
 * Speechmatics STT parameters
 * @see https://docs.agora.io/en/conversational-ai/models/asr/speechmatics
 */
export interface SpeechmaticsParams {
    /** Speechmatics API key for authentication (required) */
    key: string;
    /** @deprecated The REST API expects `key`; use `key` instead. */
    api_key?: string;
    /** Language code for transcription (e.g., 'en', 'es', 'fr') (required) */
    language: string;
    /** Speechmatics streaming WebSocket URL */
    uri?: string;
    /** Additional Speechmatics-specific parameters passed directly to Speechmatics API */
    [key: string]: unknown;
}

/**
 * Deepgram STT parameters
 * @see https://docs.agora.io/en/conversational-ai/models/asr/deepgram
 */
export interface DeepgramParams {
    /** Deepgram API key */
    api_key?: string;
    /** @deprecated Use `api_key` instead. AgentKit normalizes this alias before sending. */
    key?: string;
    /** Model to use (e.g., 'nova-2', 'enhanced', 'base') */
    model?: string;
    /** Language code (e.g., 'en-US', 'es', 'fr') */
    language?: string;
    /** Enable smart formatting */
    smart_format?: boolean;
    /** Enable punctuation */
    punctuation?: boolean;
    /** Additional Deepgram-specific parameters */
    [key: string]: unknown;
}

/**
 * Microsoft Azure Speech STT parameters
 * @see https://docs.agora.io/en/conversational-ai/models/asr/microsoft
 */
export interface MicrosoftAsrParams {
    /** Microsoft Azure subscription key (required) */
    key: string;
    /** Azure region (e.g., 'eastus', 'westus') (required) */
    region: string;
    /** Language code (e.g., 'en-US', 'es-ES') */
    language?: string;
    /** Additional Microsoft Azure Speech-specific parameters */
    [key: string]: unknown;
}

/**
 * OpenAI Whisper STT parameters
 * @see https://docs.agora.io/en/conversational-ai/models/asr/openai
 */
export interface OpenAiAsrParams {
    /** OpenAI API key (required) */
    api_key: string;
    /** OpenAI transcription settings */
    input_audio_transcription?: {
        model?: string;
        prompt?: string;
        language?: string;
        [key: string]: unknown;
    };
    /** Additional OpenAI-specific parameters */
    [key: string]: unknown;
}

/**
 * Google Cloud Speech-to-Text parameters
 * @see https://docs.agora.io/en/conversational-ai/models/asr/google
 */
export interface GoogleAsrParams {
    /** Google Cloud project ID where Speech-to-Text is enabled (required) */
    project_id: string;
    /** Google Cloud region for the recognizer (required) */
    location: string;
    /** Google service account credentials JSON string (required) */
    adc_credentials_string: string;
    /** Language code (e.g., 'en-US', 'es-ES') */
    language?: string;
    /** Recognition model to use */
    model?: string;
    /** Additional Google Speech-to-Text parameters */
    [key: string]: unknown;
}

/**
 * Amazon Transcribe STT parameters
 * @see https://docs.agora.io/en/conversational-ai/models/asr/amazon
 */
export interface AmazonAsrParams {
    /** AWS Access Key ID (required) */
    access_key_id: string;
    /** AWS Secret Access Key (required) */
    secret_access_key: string;
    /** AWS region (e.g., 'us-east-1') (required) */
    region: string;
    /** Language code */
    language_code?: string;
    /** Additional Amazon Transcribe parameters */
    [key: string]: unknown;
}

/**
 * AssemblyAI STT parameters
 * @see https://docs.agora.io/en/conversational-ai/models/asr/assemblyai
 */
export interface AssemblyAiParams {
    /** AssemblyAI API key (required) */
    api_key: string;
    /** Language code */
    language?: string;
    /** AssemblyAI streaming WebSocket URL */
    ws_url?: string;
    /** Additional AssemblyAI-specific parameters */
    [key: string]: unknown;
}

/**
 * Agora ARES (Adaptive Recognition Engine for Speech) parameters
 * @see https://docs.agora.io/en/conversational-ai/models/asr/ares
 */
export interface AresParams {
    /** Additional ARES-specific parameters */
    [key: string]: unknown;
}

/**
 * Sarvam Speech-to-Text parameters (Beta)
 * @see https://docs.agora.io/en/conversational-ai/models/asr/sarvam
 */
export interface SarvamAsrParams {
    /** Sarvam API key */
    api_key: string;
    /** Language code (e.g., 'en', 'hi', 'ta') */
    language?: string;
    /** Additional Sarvam-specific parameters */
    [key: string]: unknown;
}

/**
 * xAI STT parameters
 * @see https://docs.agora.io/en/conversational-ai/models/asr/overview
 */
export type XAiAsr = XAiAsrType;
export type XAiAsrParams = XAiAsrParamsType;
export type SmallestAiAsr = SmallestAiAsrType;
export type SmallestAiAsrParams = SmallestAiAsrParamsType;
export type RtzrAsr = RtzrAsrType;
export type RtzrAsrParams = RtzrAsrParamsType;

/** Google Gemini STT parameters generated from the API schema. */
export type GeminiAsrParams = GeminiAsrParamsType;

// =============================================================================
// TTS Vendor-Specific Types (re-exports for convenience)
// =============================================================================

export type MicrosoftTts = MicrosoftTtsType;
export type MicrosoftTtsParams = MicrosoftTtsParamsType;
export type ElevenLabsTts = ElevenLabsTtsType;
export type ElevenLabsTtsParams = ElevenLabsTtsParamsType;
export type CartesiaTts = CartesiaTtsType;
export type CartesiaTtsParams = CartesiaTtsParamsType;
export type OpenAiTts = OpenAiTtsType;
export type OpenAiTtsParams = OpenAiTtsParamsType;
export type RimeTts = RimeTtsType;
export type RimeTtsParams = RimeTtsParamsType;
export type FishAudioTts = FishAudioTtsType;
export type FishAudioTtsParams = FishAudioTtsParamsType;
export type GenericTts = GenericTtsType;
export type GenericTtsParams = GenericTtsParamsType;
export type GoogleTts = GoogleTtsType;
export type GoogleTtsParams = GoogleTtsParamsType;
export type GradiumTts = GradiumTtsType;
export type GradiumTtsParams = GradiumTtsParamsType;
export type AmazonTts = AmazonTtsType;
export type AmazonTtsParams = AmazonTtsParamsType;
export type MinimaxTts = MinimaxTtsType;
export type MinimaxTtsParams = MinimaxTtsParamsType;
export type MistralTts = MistralTtsType;
export type MistralTtsParams = MistralTtsParamsType;
export type MurfTts = MurfTtsType;
export type MurfTtsParams = MurfTtsParamsType;
export type SarvamTts = SarvamTtsType;
export type SarvamTtsParams = SarvamTtsParamsType;
export type XAiTts = XAiTtsType;
export type XAiTtsParams = XAiTtsParamsType;
export type SmallestAiTts = SmallestAiTtsType;
export type SmallestAiTtsParams = SmallestAiTtsParamsType;
export type TypecastTts = TypecastTtsType;
export type TypecastTtsParams = TypecastTtsParamsType;
export type SpatiusAvatarParams = SpatiusAvatarParamsType;
