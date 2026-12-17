/**
 * Type-safe MLLM (Multimodal Large Language Model) vendor classes.
 *
 * MLLM vendors handle real-time audio end-to-end, bypassing the standard
 * ASR → LLM → TTS pipeline. Calling `agent.withMllm(vendor)` makes the start
 * request send `advanced_features.enable_mllm: true`. `mllm.enable` is never
 * sent, because its presence stops RTM `message.metrics` from being delivered.
 */

import type { MllmConfig, MllmTurnDetectionConfig } from "../types.js";
import { BaseCNMLLM, BaseMLLM, type BaseMllmOptions } from "./base.js";

function requireString(value: unknown, field: string, vendor: string): asserts value is string {
    if (typeof value !== "string" || value.length === 0) {
        throw new Error(`${vendor} requires ${field}`);
    }
}

function requireObject(value: unknown, field: string, vendor: string): asserts value is Record<string, unknown> {
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
        throw new Error(`${vendor} requires ${field}`);
    }
}

// =============================================================================
// Google Gemini Live (MLLM)
// =============================================================================

export const GeminiLiveModels = {
    /** Public ID for the low-latency voice model. */
    Live38: "models/gemini-3.8-live",
    /** Public ID for the reasoning voice model. */
    Live38ExtendedThinking: "models/gemini-3.8-live-extended-thinking",
    /** Gemini Live preview voice model. Accepts `thinkingLevel`. */
    Live4: "gemini-4-live",
    /** Gemini Live preview translation model. Set `translateTo` to use it. */
    Live4Translate: "gemini-4-live-translate",
    /** Gemini Live 1 preview voice model. Accepts `thinkingLevel`. */
    Live1: "models/gemini-live-1",
} as const;

/** How the SDK treats one Gemini Live model ID. */
export interface GeminiLiveModelSpec {
    /**
     * Served only by the preview endpoint. `AgentSession` routes these sessions
     * to the preview host with `agora-feature: gemini`. The start body is the
     * same as the GA body.
     */
    readonly preview: boolean;
    /** Accepts `thinkingLevel`, sent as `params.thinking_level`. */
    readonly extendedThinking?: boolean;
}

/** A row in {@link GEMINI_LIVE_MODEL_TABLE}: a model spec, or an alias of another row. */
export type GeminiLiveModelRow = GeminiLiveModelSpec | { readonly aliasOf: string; readonly deprecated?: boolean };

/**
 * Every Gemini Live model that uses the Gemini 3.8 builder path, keyed by the
 * model ID sent in `mllm.params.model`. This one table selects the builder
 * path, the production greeting normalization, and preview routing.
 *
 * A renamed model can keep its old ID as `{ aliasOf: "<new name>", deprecated: true }`.
 * An alias takes the target's spec, and the SDK sends the model ID the caller
 * wrote unchanged.
 *
 * Models missing from this table use the legacy Gemini path and the production
 * route.
 */
export const GEMINI_LIVE_MODEL_TABLE: Readonly<Record<string, GeminiLiveModelRow>> = {
    [GeminiLiveModels.Live38]: { preview: false },
    [GeminiLiveModels.Live38ExtendedThinking]: { preview: false, extendedThinking: true },
    [GeminiLiveModels.Live4]: { preview: true, extendedThinking: true },
    [GeminiLiveModels.Live4Translate]: { preview: true },
    [GeminiLiveModels.Live1]: { preview: true, extendedThinking: true },
};

/**
 * Looks up a model in a Gemini Live model table, following alias rows.
 * Returns `undefined` for models missing from the table.
 */
export function resolveGeminiLiveModel(
    model: string,
    table: Readonly<Record<string, GeminiLiveModelRow>> = GEMINI_LIVE_MODEL_TABLE,
): GeminiLiveModelSpec | undefined {
    const seen = new Set<string>();
    let id = model;
    let row = Object.getOwnPropertyDescriptor(table, id)?.value as GeminiLiveModelRow | undefined;
    while (row !== undefined && !seen.has(id)) {
        if (!("aliasOf" in row)) return row;
        seen.add(id);
        id = row.aliasOf;
        row = Object.getOwnPropertyDescriptor(table, id)?.value as GeminiLiveModelRow | undefined;
    }
    return undefined;
}

function geminiLiveModelsWhere(predicate: (spec: GeminiLiveModelSpec) => boolean): ReadonlySet<string> {
    return new Set(
        Object.keys(GEMINI_LIVE_MODEL_TABLE).filter((model) => {
            const spec = resolveGeminiLiveModel(model);
            return spec !== undefined && predicate(spec);
        }),
    );
}

/** Gemini Live preview models, served only by the preview endpoint. Derived from {@link GEMINI_LIVE_MODEL_TABLE}. */
export const GEMINI_PREVIEW_MLLM_MODELS: ReadonlySet<string> = geminiLiveModelsWhere((spec) => spec.preview);

/** @deprecated Use GEMINI_PREVIEW_MLLM_MODELS. */
export const GEMINI_EAP_MLLM_MODELS: ReadonlySet<string> = GEMINI_PREVIEW_MLLM_MODELS;

/** Gemini Live models served by the production endpoint. Derived from {@link GEMINI_LIVE_MODEL_TABLE}. */
export const PRODUCTION_GEMINI_MLLM_MODELS: ReadonlySet<string> = geminiLiveModelsWhere((spec) => !spec.preview);

/** The model Gemini Live sends by default. */
export const GEMINI_MLLM_DEFAULT_MODEL: string = GeminiLiveModels.Live38;

/** Default Gemini Developer API endpoint for Gemini 3.8 models. */
export const GEMINI_MLLM_URL = "https://generativelanguage.googleapis.com";

/** @deprecated Use {@link GEMINI_MLLM_URL}. */
export const GEMINI_PREVIEW_MLLM_URL: string = GEMINI_MLLM_URL;

/** A Gemini Live model. Known models autocomplete while future model IDs remain accepted. */
export type GeminiLiveModel = (typeof GeminiLiveModels)[keyof typeof GeminiLiveModels] | (string & {});

/** Reasoning budgets accepted by Gemini Extended Thinking. */
export const GeminiThinkingLevels = ["low", "medium", "high"] as const;

export type GeminiThinkingLevel = (typeof GeminiThinkingLevels)[number];

/** Known Gemini output voices; future voice names remain accepted. */
export type GeminiLiveVoice =
    | "Puck"
    | "Charon"
    | "Kore"
    | "Fenrir"
    | "Aoede"
    | "Leda"
    | "Orus"
    | "Zephyr"
    | "Fola"
    | (string & {});

/** @deprecated Use {@link GeminiLiveVoice}. */
export type GeminiPreviewVoice = GeminiLiveVoice;

// =============================================================================
// OpenAI GPT Live (MLLM)
// =============================================================================

export const OPENAI_GPT_LIVE_VENDOR = "openai_gpt_live" as const;

export function isOpenAIGPTLiveConfig(config: unknown): boolean {
    return (config as { vendor?: unknown } | null | undefined)?.vendor === OPENAI_GPT_LIVE_VENDOR;
}

/** GPT Live v3 options. */
export interface OpenAIGPTLiveOptions extends BaseMllmOptions {
    apiKey: string;
    /** Full WebSocket URL, used verbatim except OpenAI's legacy /v1/live route. */
    url?: string;
    /** @deprecated Use prompt. Serialized as prompt; an explicit prompt wins. */
    instructions?: string;
    greeting?: string;
    failureMessage?: string;
    inputModalities?: string[];
    outputModalities?: string[];
    messages?: Record<string, unknown>[];
    /** Additional provider fields; explicit options take precedence. */
    params?: Record<string, unknown>;
    /** @deprecated Unsupported in v3; setting this raises an error. */
    inputAudioTranscription?: Record<string, unknown>;
    /** @deprecated Ignored with a warning; v3 performs endpointing internally. */
    turnDetection?: MllmTurnDetectionConfig;
    /** Defaults to gpt-live-1. */
    model?: string;
    /** Output voice; provider default marin. Custom voice objects require PR #1522; use params after rollout. */
    voice?: string;
    /** Session instructions. */
    prompt?: string;
    /** Host when url is omitted; default wss://api.openai.com. */
    baseUrl?: string;
    /** WebSocket path; default /v1/live/sessions. */
    path?: string;
    /** Optional OpenAI-Alpha selector for preview contracts. Omitted by default. */
    alphaSelector?: string;
    /** Extra provider request headers as a JSON string; protocol headers win. */
    headers?: string;
    /** Assistant silence boundary in ms; provider default 600. Zero disables inference. */
    outputIdleEndMs?: number;
    /** Caller silence boundary in ms; provider default 1500. */
    inputIdleEndMs?: number;
    /** Speech amplitude threshold on the 16-bit scale; provider default 50. */
    outputSilencePeak?: number;
    /** Graph PCM sample rate; provider default 24000. */
    outputSampleRate?: number;
    /** Initial audio cushion; provider default 0. Negative disables pacing. */
    outputBufferMs?: number;
    /** Mic append batching in ms. Join default 0; extension class default 100. */
    inputBatchMs?: number;
    /** Advertise graph tools; provider default false. Does not control delegate built-ins. */
    toolEnabled?: boolean;
    /** Tool delegation mode; provider default responses. Fixed for the session. */
    delegation?: "client" | "responses";
    /** Tool delegate model; provider default gpt-5.6-sol. */
    responsesModel?: string;
    /** Interrupt playback on caller speech; provider default false. */
    interruptOnUserTurn?: boolean;
    /** Unmodelled v3 session fields. Cannot override model, delegation, audio, instructions or input. */
    sessionParams?: Record<string, unknown>;
}

export class OpenAIGPTLive extends BaseMLLM {
    constructor(private readonly options: OpenAIGPTLiveOptions) {
        super(options);
        if (!options.apiKey) throw new Error("OpenAIGPTLive requires apiKey");
    }

    toConfig(): MllmConfig {
        const o = this.options;
        const params: Record<string, unknown> = {
            model: "gpt-live-1",
            ...o.params,
            ...(o.instructions !== undefined && { prompt: o.instructions }),
            ...(o.model !== undefined && { model: o.model }),
            ...(o.voice !== undefined && { voice: o.voice }),
            ...(o.prompt !== undefined && { prompt: o.prompt }),
            ...(o.baseUrl !== undefined && { base_url: o.baseUrl }),
            ...(o.path !== undefined && { path: o.path }),
            ...(o.alphaSelector !== undefined && { alpha_selector: o.alphaSelector }),
            ...(o.headers !== undefined && { headers: o.headers }),
            ...(o.outputIdleEndMs !== undefined && { output_idle_end_ms: o.outputIdleEndMs }),
            ...(o.inputIdleEndMs !== undefined && { input_idle_end_ms: o.inputIdleEndMs }),
            ...(o.outputSilencePeak !== undefined && { output_silence_peak: o.outputSilencePeak }),
            ...(o.outputSampleRate !== undefined && { output_sample_rate: o.outputSampleRate }),
            ...(o.outputBufferMs !== undefined && { output_buffer_ms: o.outputBufferMs }),
            ...(o.inputBatchMs !== undefined && { input_batch_ms: o.inputBatchMs }),
            ...(o.toolEnabled !== undefined && { tool_enabled: o.toolEnabled }),
            ...(o.delegation !== undefined && { delegation: o.delegation }),
            ...(o.responsesModel !== undefined && { responses_model: o.responsesModel }),
            ...(o.interruptOnUserTurn !== undefined && { interrupt_on_user_turn: o.interruptOnUserTurn }),
            ...(o.sessionParams !== undefined && { session_params: o.sessionParams }),
        };
        if (o.inputAudioTranscription !== undefined || "input_audio_transcription" in params) {
            throw new Error("GPT Live v3 does not support input_audio_transcription");
        }
        if (o.turnDetection !== undefined || "turn_detection" in params) {
            console.warn("GPT Live v3 ignores turn_detection; endpointing is internal");
            delete params.turn_detection;
        }
        if (params.delegation !== undefined && params.delegation !== "client" && params.delegation !== "responses") {
            throw new Error("GPT Live delegation must be client or responses");
        }
        if (params.headers !== undefined) {
            let headers: unknown;
            try {
                headers = JSON.parse(String(params.headers));
            } catch {
                throw new Error("GPT Live headers must be a JSON object string");
            }
            if (headers === null || typeof headers !== "object" || Array.isArray(headers)) {
                throw new Error("GPT Live headers must be a JSON object string");
            }
        }
        const session = params.session_params === undefined ? {} : params.session_params;
        if (session === null || typeof session !== "object" || Array.isArray(session)) {
            throw new Error("GPT Live session_params must be an object");
        }
        for (const key of ["model", "delegation", "audio", "instructions", "input"]) {
            if (key in session) throw new Error(`GPT Live session_params cannot override ${key}`);
        }
        let url =
            o.url ||
            `${String(params.base_url ?? "wss://api.openai.com").replace(/\/+$/, "")}/${String(params.path ?? "/v1/live/sessions").replace(/^\/+/, "")}`;
        if (!/^wss?:\/\/[^/]/i.test(url)) {
            throw new Error("GPT Live url must be a full ws:// or wss:// endpoint");
        }
        let parsed: URL;
        try {
            parsed = new URL(url);
        } catch {
            throw new Error("GPT Live url must be a full ws:// or wss:// endpoint");
        }
        if ((parsed.protocol !== "ws:" && parsed.protocol !== "wss:") || !parsed.hostname) {
            throw new Error("GPT Live url must be a full ws:// or wss:// endpoint");
        }
        if (parsed.hostname === "api.openai.com" && parsed.pathname === "/v1/live") {
            parsed.pathname = "/v1/live/sessions";
            url = parsed.toString();
        }
        return {
            vendor: OPENAI_GPT_LIVE_VENDOR,
            api_key: o.apiKey,
            url,
            params,
            ...(o.greeting !== undefined && { greeting_message: o.greeting }),
            ...(o.failureMessage !== undefined && { failure_message: o.failureMessage }),
            ...(o.inputModalities !== undefined && { input_modalities: o.inputModalities }),
            ...(o.outputModalities !== undefined && { output_modalities: o.outputModalities }),
            ...(o.messages !== undefined && { messages: o.messages }),
            ...(this.mcpServers !== undefined && { mcp_servers: this.mcpServers }),
            ...(this.tools !== undefined && { tools: this.tools }),
        };
    }
}

/** Reports whether a Fish Audio MLLM model requires the preview endpoint. */
export function isFishAudioRealtimePreviewModel(model: string): boolean {
    return model === "realtime-1-mini";
}

/**
 * Constructor options for OpenAI Realtime API.
 */
export interface OpenAIRealtimeOptions extends BaseMllmOptions {
    /** OpenAI API key */
    apiKey: string;
    /** Model name (e.g., 'gpt-4o-realtime-preview') */
    model?: string;
    /** Voice identifier for audio output */
    voice?: string;
    /** System instructions that define agent behavior */
    instructions?: string;
    /** Audio transcription settings */
    inputAudioTranscription?: Record<string, unknown>;
    /** WebSocket URL. Defaults to `wss://api.openai.com/v1/realtime` when omitted or empty. */
    url?: string;
    /** Agent greeting message */
    greetingMessage?: string;
    /** Input modalities (e.g., ['audio'], ['audio', 'text']) */
    inputModalities?: string[];
    /** Output modalities (e.g., ['text', 'audio']) */
    outputModalities?: string[];
    /** Conversation messages for short-term memory */
    messages?: Record<string, unknown>[];
    /** Additional MLLM parameters */
    params?: Record<string, unknown>;
    /** MLLM turn detection configuration. Overrides top-level turn_detection. */
    turnDetection?: MllmTurnDetectionConfig;
    /** Message played on failure */
    failureMessage?: string;
}

/**
 * OpenAI Realtime API MLLM vendor.
 *
 * @example
 * ```typescript
 * const client = new AgoraClient({ area: Area.US, appId: '...', appCertificate: '...' });
 * const agent = new Agent({ client })
 *   .withMllm(new OpenAIRealtime({
 *     apiKey: process.env.OPENAI_API_KEY,
 *     greetingMessage: 'Hello! How can I help you?',
 *   }));
 * ```
 */
export class OpenAIRealtime extends BaseMLLM {
    private readonly options: OpenAIRealtimeOptions;

    constructor(options: OpenAIRealtimeOptions) {
        super(options);
        this.options = options;
    }

    toConfig(): MllmConfig {
        const {
            apiKey,
            model,
            voice,
            instructions,
            inputAudioTranscription,
            url,
            greetingMessage,
            inputModalities,
            outputModalities,
            messages,
            params,
            turnDetection,
        } = this.options;

        // Build params only when there is something to include.
        // Previously `...(model && { params: ... })` silently dropped the
        // entire params object when model was undefined — fixed by checking
        // either field independently.
        const mergedParams = {
            ...(model !== undefined && { model }),
            ...params,
            ...(voice !== undefined && { voice }),
            ...(instructions !== undefined && { instructions }),
            ...(inputAudioTranscription !== undefined && { input_audio_transcription: inputAudioTranscription }),
        };
        const hasParams =
            model !== undefined ||
            params !== undefined ||
            voice !== undefined ||
            instructions !== undefined ||
            inputAudioTranscription !== undefined;

        return {
            vendor: "openai",
            api_key: apiKey,
            url: url || "wss://api.openai.com/v1/realtime",
            ...(hasParams && { params: mergedParams }),
            ...(greetingMessage && { greeting_message: greetingMessage }),
            ...(inputModalities && { input_modalities: inputModalities }),
            ...(outputModalities && { output_modalities: outputModalities }),
            ...(messages && { messages }),
            ...(this.options.failureMessage && { failure_message: this.options.failureMessage }),
            ...(turnDetection && { turn_detection: turnDetection }),
            ...(this.mcpServers !== undefined && { mcp_servers: this.mcpServers }),
            ...(this.tools !== undefined && { tools: this.tools }),
        };
    }
}

/** Fish Audio Realtime WebSocket endpoint. */
export const FISH_AUDIO_REALTIME_URL = "wss://api.fish.audio/v1/realtime";

/** Fish Audio Realtime model IDs. */
export const FishAudioRealtimeModels = {
    /** Realtime-1 Mini speech-to-speech model (preview). */
    Mini: "realtime-1-mini",
} as const;

/** The model FishAudioRealtime sends by default. */
const FISH_AUDIO_REALTIME_DEFAULT_MODEL: string = FishAudioRealtimeModels.Mini;

/**
 * The caller transcription FishAudioRealtime always sends. The empty object turns caller
 * transcripts on; Fish uses its own transcription model. The Agora start request needs the
 * object present until product makes transcription on by default.
 */
const FISH_AUDIO_REALTIME_DEFAULT_INPUT_TRANSCRIPTION: Readonly<Record<string, unknown>> = Object.freeze({});

/**
 * Constructor options for Fish Audio Realtime.
 */
export interface FishAudioRealtimeOptions
    extends Omit<OpenAIRealtimeOptions, "apiKey" | "voice" | "inputAudioTranscription"> {
    /** Fish Audio API key */
    apiKey: string;
    /** Fish voice ID */
    voice: string;
}

/**
 * Fish Audio Realtime-1 Mini speech-to-speech MLLM vendor (preview).
 *
 * Fish speaks the OpenAI Realtime protocol, so the request body is the same
 * as `OpenAIRealtime` with the Fish URL and model: `mllm.vendor` is `openai`.
 *
 * @example
 * ```typescript
 * const agent = new Agent({ client }).withMllm(new FishAudioRealtime({
 *   apiKey: process.env.FISH_API_KEY!,
 *   voice: 'fish-voice-id',
 * }));
 * ```
 */
export class FishAudioRealtime extends BaseMLLM {
    private readonly delegate: OpenAIRealtime;

    constructor(options: FishAudioRealtimeOptions) {
        super(options);
        requireString(options?.apiKey, "apiKey", "FishAudioRealtime");
        requireString(options.voice, "voice", "FishAudioRealtime");
        this.delegate = new OpenAIRealtime({
            ...options,
            model: options.model || FISH_AUDIO_REALTIME_DEFAULT_MODEL,
            url: options.url || FISH_AUDIO_REALTIME_URL,
            inputAudioTranscription: { ...FISH_AUDIO_REALTIME_DEFAULT_INPUT_TRANSCRIPTION },
        });
    }

    toConfig(): MllmConfig {
        return this.delegate.toConfig();
    }
}

// =============================================================================
// Soniox Omnio (MLLM)
// =============================================================================

/** Wire vendor name for Soniox Omnio. */
const SONIOX_OMNIO_VENDOR = "soniox";

/** Soniox Omnio WebSocket endpoint. */
export const SONIOX_OMNIO_URL = "wss://interactions-rt.soniox.com/v1/interactions-websocket";

/** Soniox Omnio model IDs. */
export const SonioxOmnioModels = {
    /** Omnio v1 speech-to-speech model. The default. */
    V1: "omnio-v1",
} as const;

/** A Soniox Omnio model. Known models autocomplete while future model IDs remain accepted. */
export type SonioxOmnioModel = (typeof SonioxOmnioModels)[keyof typeof SonioxOmnioModels] | (string & {});

/** The model SonioxOmnio sends by default. */
const SONIOX_OMNIO_DEFAULT_MODEL: string = SonioxOmnioModels.V1;

/** The voice SonioxOmnio sends by default. */
const SONIOX_OMNIO_DEFAULT_VOICE = "Emma";

/** `params` keys SonioxOmnio rejects because Omnio handles them itself. */
const SONIOX_OMNIO_UNSUPPORTED_PARAMS: Record<string, string> = {
    turn_detection: "Omnio handles turn-taking itself",
    input_audio_transcription: "Omnio transcribes the caller with its own model",
};

/** Returns the trimmed value, or `fallback` when the value is missing, empty, or whitespace-only. */
function stringOrDefault(value: string | undefined, fallback: string): string {
    return value?.trim() || fallback;
}

/**
 * Constructor options for Soniox Omnio.
 *
 * Omnio decides the end of each turn itself and transcribes the caller with its
 * own model, so there is no `turnDetection` or `inputAudioTranscription` option,
 * and `params.turn_detection` or `params.input_audio_transcription` throws.
 */
export interface SonioxOmnioOptions extends BaseMllmOptions {
    /** Soniox API key */
    apiKey: string;
    /** Output voice. Defaults to `Emma` when omitted, empty, or whitespace-only. */
    voice?: string;
    /** Model ID. Defaults to `omnio-v1` (`SonioxOmnioModels.V1`) when omitted, empty, or whitespace-only. */
    model?: SonioxOmnioModel;
    /** WebSocket URL. Defaults to {@link SONIOX_OMNIO_URL} when omitted, empty, or whitespace-only. */
    url?: string;
    /** Optional system prompt. Sent as the first `mllm.messages` entry with role `system`. */
    instructions?: string;
    /** Conversation messages for short-term memory. Sent after `instructions`. */
    messages?: Record<string, unknown>[];
    /** Agent greeting message */
    greetingMessage?: string;
    /** Message played on failure */
    failureMessage?: string;
    /** Keep the whole call in the initial language. Sent as `params.single_language`. */
    singleLanguage?: boolean;
    /** Language code the call starts in, for example `en`. Sent as `params.initial_language`. */
    initialLanguage?: string;
    /** Language codes the caller is likely to speak. Sent as `params.language_hints`. */
    languageHints?: string[];
    /**
     * Speech speed, from 0.7 to 1.3. Sent as `params.speed`. Soniox rejects other
     * values; the SDK does not check the range.
     */
    speed?: number;
    /**
     * Additional Soniox Omnio session fields, sent in `mllm.params` unchanged.
     * Typed options win on conflict. Soniox ignores fields it does not recognise,
     * so check spelling against https://docs.soniox.com/omnio/configuration.
     */
    params?: Record<string, unknown>;
}

/**
 * Soniox Omnio speech-to-speech MLLM vendor.
 *
 * Sends `mllm.vendor: "soniox"`. Soniox Omnio is served through Agora's preview
 * endpoint: `AgentSession` routes these sessions to the preview host with
 * `agora-feature: avatar-actions`.
 *
 * @example
 * ```typescript
 * const agent = new Agent({ client }).withMllm(new SonioxOmnio({
 *   apiKey: process.env.SONIOX_API_KEY!,
 *   instructions: 'You are a helpful voice assistant.',
 *   greetingMessage: "Hi, I'm Emma. How can I help?",
 * }));
 * ```
 */
export class SonioxOmnio extends BaseMLLM {
    private readonly options: SonioxOmnioOptions;

    constructor(options: SonioxOmnioOptions) {
        super(options);
        if (typeof options?.apiKey !== "string" || !options.apiKey.trim()) {
            throw new Error("SonioxOmnio requires apiKey");
        }
        for (const [key, reason] of Object.entries(SONIOX_OMNIO_UNSUPPORTED_PARAMS)) {
            if (options.params != null && key in options.params) {
                throw new Error(`SonioxOmnio does not support params.${key}; ${reason}`);
            }
        }
        this.options = options;
    }

    toConfig(): MllmConfig {
        const o = this.options;
        const messages = [
            ...(o.instructions !== undefined ? [{ role: "system", content: o.instructions }] : []),
            ...(o.messages ?? []),
        ];
        const params: Record<string, unknown> = {
            ...o.params,
            model: stringOrDefault(o.model, SONIOX_OMNIO_DEFAULT_MODEL),
            voice: stringOrDefault(o.voice, SONIOX_OMNIO_DEFAULT_VOICE),
            ...(o.singleLanguage !== undefined && { single_language: o.singleLanguage }),
            ...(o.initialLanguage !== undefined && { initial_language: o.initialLanguage }),
            ...(o.languageHints !== undefined && { language_hints: o.languageHints }),
            ...(o.speed !== undefined && { speed: o.speed }),
        };
        return {
            vendor: SONIOX_OMNIO_VENDOR,
            url: stringOrDefault(o.url, SONIOX_OMNIO_URL),
            api_key: o.apiKey,
            ...(o.greetingMessage !== undefined && { greeting_message: o.greetingMessage }),
            ...(o.failureMessage !== undefined && { failure_message: o.failureMessage }),
            ...(messages.length > 0 && { messages }),
            params,
            ...(this.mcpServers !== undefined && { mcp_servers: this.mcpServers }),
            ...(this.tools !== undefined && { tools: this.tools }),
        };
    }
}

// =============================================================================
// Rime Prism (MLLM)
// =============================================================================

/** Wire vendor name for Rime Prism. */
const RIME_PRISM_VENDOR = "rime";

/** Rime Prism WebSocket endpoint. */
export const RIME_PRISM_URL = "wss://prism.api.rime.ai/v1/realtime";

/** The voice RimePrism sends by default. */
const RIME_PRISM_DEFAULT_VOICE = "aurora";

/**
 * Constructor options for Rime Prism.
 *
 * Prism waits for the caller to finish speaking. Short backchannels such as
 * "mm-hm" do not cut its reply; an explicit interruption such as "wait, stop" does.
 */
export interface RimePrismOptions extends BaseMllmOptions {
    /** Rime API key */
    apiKey: string;
    /** WebSocket URL. Defaults to {@link RIME_PRISM_URL} when omitted, empty, or whitespace-only. */
    url?: string;
    /** Output voice, sent as `params.voice`. Defaults to `aurora` when neither `voice` nor `params.voice` is set. */
    voice?: string;
    /** Optional system prompt. Sent as the first `mllm.messages` entry with role `system`. */
    instructions?: string;
    /** Conversation messages for short-term memory. Sent after `instructions`. */
    messages?: Record<string, unknown>[];
    /** Agent greeting message */
    greetingMessage?: string;
    /** Message played on failure */
    failureMessage?: string;
    /**
     * Turn-detection configuration, sent as `mllm.turn_detection`. Defaults to
     * `{ mode: "server_vad" }`. The session parameter `mllm_direct_audio` only
     * applies with `server_vad`.
     */
    turnDetection?: MllmTurnDetectionConfig;
    /**
     * Additional Rime Prism session fields, merged into `mllm.params`.
     * Typed options win on conflict.
     */
    params?: Record<string, unknown>;
}

/**
 * Rime Prism speech-to-speech MLLM vendor.
 *
 * Sends `mllm.vendor: "rime"`. Rime Prism is served through Agora's preview
 * endpoint: `AgentSession` routes these sessions to the preview host with
 * `agora-feature: avatar-actions`.
 *
 * To send caller audio straight to Prism for lower latency, set the session
 * parameter `mllm_direct_audio` with `agent.withParameters({ mllm_direct_audio: true })`.
 *
 * @example
 * ```typescript
 * const agent = new Agent({ client })
 *   .withMllm(new RimePrism({
 *     apiKey: process.env.RIME_API_KEY!,
 *     instructions: 'You are a helpful voice assistant.',
 *     greetingMessage: "Hi, I'm Emma. How can I help?",
 *   }))
 *   .withParameters({ mllm_direct_audio: true });
 * ```
 */
export class RimePrism extends BaseMLLM {
    private readonly options: RimePrismOptions;

    constructor(options: RimePrismOptions) {
        super(options);
        if (typeof options?.apiKey !== "string" || !options.apiKey.trim()) {
            throw new Error("RimePrism requires apiKey");
        }
        this.options = options;
    }

    toConfig(): MllmConfig {
        const o = this.options;
        const messages = [
            ...(o.instructions !== undefined ? [{ role: "system", content: o.instructions }] : []),
            ...(o.messages ?? []),
        ];
        return {
            vendor: RIME_PRISM_VENDOR,
            url: stringOrDefault(o.url, RIME_PRISM_URL),
            api_key: o.apiKey,
            ...(o.greetingMessage !== undefined && { greeting_message: o.greetingMessage }),
            ...(o.failureMessage !== undefined && { failure_message: o.failureMessage }),
            ...(messages.length > 0 && { messages }),
            params: {
                ...o.params,
                voice: stringOrDefault(
                    o.voice,
                    stringOrDefault(
                        typeof o.params?.voice === "string" ? o.params.voice : undefined,
                        RIME_PRISM_DEFAULT_VOICE,
                    ),
                ),
            },
            turn_detection: o.turnDetection ?? { mode: "server_vad" },
            ...(this.mcpServers !== undefined && { mcp_servers: this.mcpServers }),
            ...(this.tools !== undefined && { tools: this.tools }),
        } as MllmConfig;
    }
}

/** Parameters accepted by Azure OpenAI Realtime. */
export interface AzureOpenAIRealtimeParams {
    /** System instructions that define agent behavior */
    instructions?: string;
    /** Model or deployment model identifier */
    model?: string;
    /** Voice identifier for audio output */
    voice?: string;
}

/** Constructor options for Azure OpenAI Realtime API. */
export interface AzureOpenAIRealtimeOptions extends BaseMllmOptions {
    /** Azure OpenAI API key */
    apiKey: string;
    /** Azure OpenAI Realtime WebSocket URL, including deployment routing when required */
    url: string;
    /** Model or deployment model identifier */
    model?: string;
    /** Voice identifier for audio output */
    voice?: string;
    /** System instructions that define agent behavior */
    instructions?: string;
    /** Number of conversation history messages cached by the MLLM */
    maxHistory?: number;
    /** Agent greeting message */
    greetingMessage?: string;
    /** Output modalities (e.g., ['text', 'audio']) */
    outputModalities?: string[];
    /** Conversation messages for short-term memory */
    messages?: Record<string, unknown>[];
    /** Azure Realtime model parameters */
    params?: AzureOpenAIRealtimeParams;
    /** Required MLLM turn detection configuration. Overrides top-level turn_detection. */
    turnDetection: MllmTurnDetectionConfig;
}

/**
 * Azure OpenAI Realtime MLLM vendor for global deployments.
 *
 * @example
 * ```typescript
 * const agent = new Agent({ client }).withMllm(new AzureOpenAIRealtime({
 *   apiKey: process.env.AZURE_OPENAI_API_KEY,
 *   url: 'wss://example.openai.azure.com/openai/realtime',
 *   model: 'gpt-4o-realtime-preview',
 *   maxHistory: 32,
 *   turnDetection: { mode: 'server_vad' },
 * }));
 * ```
 */
export class AzureOpenAIRealtime extends BaseMLLM {
    private readonly options: AzureOpenAIRealtimeOptions;

    constructor(options: AzureOpenAIRealtimeOptions) {
        super(options);
        requireString(options.apiKey, "apiKey", "AzureOpenAIRealtime");
        requireString(options.url, "url", "AzureOpenAIRealtime");
        requireObject(options.turnDetection, "turnDetection", "AzureOpenAIRealtime");
        this.options = options;
    }

    toConfig(): MllmConfig {
        const {
            apiKey,
            url,
            model,
            voice,
            instructions,
            maxHistory,
            greetingMessage,
            outputModalities,
            messages,
            params,
            turnDetection,
        } = this.options;
        const mergedParams = {
            ...(params?.model !== undefined && { model: params.model }),
            ...(params?.voice !== undefined && { voice: params.voice }),
            ...(params?.instructions !== undefined && { instructions: params.instructions }),
            ...(model !== undefined && { model }),
            ...(voice !== undefined && { voice }),
            ...(instructions !== undefined && { instructions }),
        };
        const hasParams = Object.keys(mergedParams).length > 0;

        return {
            vendor: "azure",
            api_key: apiKey,
            url,
            ...(hasParams && { params: mergedParams }),
            ...(maxHistory !== undefined && { max_history: maxHistory }),
            ...(greetingMessage && { greeting_message: greetingMessage }),
            ...(outputModalities && { output_modalities: outputModalities }),
            ...(messages && { messages }),
            turn_detection: turnDetection,
            ...(this.mcpServers !== undefined && { mcp_servers: this.mcpServers }),
            ...(this.tools !== undefined && { tools: this.tools }),
        };
    }
}

/**
 * Constructor options for Google Gemini Live (direct API, non-Vertex AI).
 */
export interface GeminiLiveOptions extends BaseMllmOptions {
    /** Google API key */
    apiKey: string;
    /** Model name (e.g., 'gemini-live-2.5-flash') */
    model?: GeminiLiveModel;
    /** Sent only for models/gemini-3.8-live-extended-thinking, gemini-4-live and models/gemini-live-1. */
    thinkingLevel?: GeminiThinkingLevel;
    /** Languages for Gemini 3.8, sent as params.language_codes. */
    languageCodes?: readonly string[];
    /**
     * Switches the session to speech translation, sent as params.translate_to
     * whenever set. The Gemini Live preview `gemini-4-live-translate` model uses it. Codes are a vendor allow-list that the SDK does not
     * validate: `es` and `pt-BR` work, `es-ES` does not. A rejected code closes
     * the session mid-stream with a 1007.
     */
    translateTo?: string;
    /** Sent as params.echo_target_language whenever set. Used with `translateTo`. */
    echoTargetLanguage?: boolean;
    /** Endpoint override; Gemini 3.8 defaults to the Developer API host. */
    url?: string;
    /** System instructions for the model */
    instructions?: string;
    /** Voice name (e.g., 'Aoede', 'Charon') */
    voice?: GeminiLiveVoice;
    affectiveDialog?: boolean;
    proactiveAudio?: boolean;
    transcribeAgent?: boolean;
    transcribeUser?: boolean;
    httpOptions?: Record<string, unknown>;
    /** Agent greeting message */
    greetingMessage?: string;
    /** Input modalities (e.g., ['audio'], ['audio', 'text']) */
    inputModalities?: string[];
    /** Output modalities (e.g., ['text', 'audio']) */
    outputModalities?: string[];
    /** Conversation messages for short-term memory */
    messages?: Record<string, unknown>[];
    /** Additional MLLM parameters passed directly to the model */
    additionalParams?: Record<string, unknown>;
    /** MLLM turn detection configuration. Overrides top-level turn_detection. */
    turnDetection?: MllmTurnDetectionConfig;
    /** Message played on failure */
    failureMessage?: string;
}

/**
 * Google Gemini Live MLLM vendor (direct API, non-Vertex AI).
 *
 * Uses a Google API key. For Vertex AI / ADC credentials use {@link VertexAI} instead.
 *
 * @example
 * ```typescript
 * const client = new AgoraClient({ area: Area.US, appId: '...', appCertificate: '...' });
 * const agent = new Agent({ client })
 *   .withMllm(new GeminiLive({
 *     apiKey: process.env.GOOGLE_API_KEY,
 *     model: 'gemini-live-2.5-flash',
 *     greetingMessage: 'Hello! Gemini is listening.',
 *   }));
 * ```
 */
export class GeminiLive extends BaseMLLM {
    private readonly options: GeminiLiveOptions;

    constructor(options: GeminiLiveOptions) {
        super(options);
        if (!options.apiKey.trim()) {
            throw new Error("GeminiLive requires apiKey");
        }
        if (options.thinkingLevel !== undefined && !GeminiThinkingLevels.includes(options.thinkingLevel)) {
            throw new Error("GeminiLive thinkingLevel must be low, medium, or high");
        }
        const requestedModel = options.model?.trim();
        if (requestedModel === GeminiLiveDuplexModels.LiveDuplex1 || requestedModel === "gemini-live-duplex-1") {
            throw new Error(
                `GeminiLive does not support ${requestedModel}; it only works with the Interactions API. Use GeminiLiveDuplex instead`,
            );
        }
        this.options = { ...options, apiKey: options.apiKey.trim() };
    }

    toConfig(): MllmConfig {
        const {
            apiKey,
            model,
            url,
            instructions,
            voice,
            affectiveDialog,
            proactiveAudio,
            transcribeAgent,
            transcribeUser,
            httpOptions,
            greetingMessage,
            inputModalities,
            outputModalities,
            messages,
            additionalParams,
            turnDetection,
        } = this.options;

        const selectedModel = model?.trim() || GEMINI_MLLM_DEFAULT_MODEL;
        const spec = resolveGeminiLiveModel(selectedModel);
        const isGemini38 = spec !== undefined;
        const isExtendedThinking = spec?.extendedThinking === true;
        const params: Record<string, unknown> = {
            ...additionalParams,
            model: selectedModel,
            ...(instructions && { instructions }),
            ...((voice || isGemini38) && { voice: voice || "Puck" }),
            ...(isExtendedThinking &&
                this.options.thinkingLevel !== undefined && {
                    thinking_level: this.options.thinkingLevel,
                }),
            ...(isGemini38 && this.options.languageCodes && { language_codes: [...this.options.languageCodes] }),
            ...(this.options.translateTo && { translate_to: this.options.translateTo }),
            ...(this.options.echoTargetLanguage !== undefined && {
                echo_target_language: this.options.echoTargetLanguage,
            }),
            ...(affectiveDialog !== undefined && { affective_dialog: affectiveDialog }),
            ...(proactiveAudio !== undefined && { proactive_audio: proactiveAudio }),
            ...(transcribeAgent !== undefined && { transcribe_agent: transcribeAgent }),
            ...(transcribeUser !== undefined && { transcribe_user: transcribeUser }),
            ...(httpOptions && { http_options: httpOptions }),
        };
        if (isGemini38) {
            delete params.api_key;
            if (!isExtendedThinking) delete params.thinking_level;
        }

        return {
            vendor: "gemini",
            api_key: apiKey,
            url: url ?? (isGemini38 ? GEMINI_MLLM_URL : ""),
            params,
            ...(messages && { messages }),
            ...(greetingMessage && { greeting_message: greetingMessage }),
            ...(inputModalities && { input_modalities: inputModalities }),
            ...(outputModalities && { output_modalities: outputModalities }),
            ...(this.options.failureMessage && { failure_message: this.options.failureMessage }),
            ...(turnDetection && { turn_detection: turnDetection }),
            ...(this.mcpServers !== undefined && { mcp_servers: this.mcpServers }),
            ...(this.tools !== undefined && { tools: this.tools }),
        };
    }
}

// =============================================================================
// Google Gemini Live Duplex (MLLM)
// =============================================================================

/** Wire vendor name for Gemini Live Duplex. */
const GEMINI_LIVE_DUPLEX_VENDOR = "gemini_duplex";

/** Gemini Live Duplex Interactions API endpoint. The engine requires `mllm.url`. */
export const GEMINI_LIVE_DUPLEX_URL = "wss://generativelanguage.googleapis.com/v1beta/interactions/live";

/** Gemini Live Duplex model IDs. */
export const GeminiLiveDuplexModels = {
    /** Gemini Live Duplex 1 preview full-duplex voice model. The default. */
    LiveDuplex1: "models/gemini-live-duplex-1",
} as const;

/** A Gemini Live Duplex model. Known models autocomplete while other model IDs remain accepted. */
export type GeminiLiveDuplexModel =
    | (typeof GeminiLiveDuplexModels)[keyof typeof GeminiLiveDuplexModels]
    | (string & {});

/** Constructor options for Gemini Live Duplex. */
export interface GeminiLiveDuplexOptions extends BaseMllmOptions {
    /** Google API key */
    apiKey: string;
    /** Model ID. Defaults to `models/gemini-live-duplex-1` (`GeminiLiveDuplexModels.LiveDuplex1`). */
    model?: GeminiLiveDuplexModel;
    /** WebSocket URL. Defaults to {@link GEMINI_LIVE_DUPLEX_URL}; always sent. */
    url?: string;
    /** Prebuilt voice name. Sent as `params.voice`. Custom voices are not supported. */
    voice?: string;
    /** Language code. Sent as `params.language`. The preview model supports English (en-US) only. */
    language?: string;
    /** System instructions for the model. Sent as `params.instructions`. */
    instructions?: string;
    /** Thinking level (`low`, `medium`, `high`). Sent as `params.thinking_level`; omitted when unset. */
    thinkingLevel?: GeminiThinkingLevel;
    /** Enables Google Search grounding. Sent as `params.google_search`; omitted when unset. */
    googleSearch?: boolean;
    /** Agent greeting message. Sent as `mllm.greeting_message`. */
    greetingMessage?: string;
    /** Message played on failure */
    failureMessage?: string;
    /** Additional MLLM parameters passed directly to the model. Typed options win on conflict. */
    additionalParams?: Record<string, unknown>;
    /** Turn detection. The model only supports `server_vad`; any other mode throws. It is always sent. */
    turnDetection?: MllmTurnDetectionConfig;
}

/**
 * Google Gemini Live Duplex 1 preview MLLM vendor (full-duplex voice model, Interactions API).
 *
 * Sends `mllm.vendor: "gemini_duplex"`. Sessions route to the preview host with
 * `agora-feature: gemini`. Limits: English (en-US) only, server VAD only, no
 * conversation history or text input, prebuilt voices only. It does not work through
 * {@link GeminiLive}.
 *
 * @example
 * ```typescript
 * const agent = new Agent({ client }).withMllm(new GeminiLiveDuplex({
 *   apiKey: process.env.GOOGLE_API_KEY!,
 *   instructions: 'You are a helpful voice assistant.',
 *   googleSearch: true,
 * }));
 * ```
 */
export class GeminiLiveDuplex extends BaseMLLM {
    private readonly options: GeminiLiveDuplexOptions;

    constructor(options: GeminiLiveDuplexOptions) {
        super(options);
        if (typeof options?.apiKey !== "string" || !options.apiKey.trim()) {
            throw new Error("GeminiLiveDuplex requires apiKey");
        }
        if (options.thinkingLevel !== undefined && !GeminiThinkingLevels.includes(options.thinkingLevel)) {
            throw new Error("GeminiLiveDuplex thinkingLevel must be low, medium, or high");
        }
        const mode = options.turnDetection?.mode;
        if (options.turnDetection !== undefined && mode !== "server_vad") {
            throw new Error(`GeminiLiveDuplex only supports turnDetection mode server_vad, got ${String(mode)}`);
        }
        this.options = { ...options, apiKey: options.apiKey.trim() };
    }

    toConfig(): MllmConfig {
        const o = this.options;
        const params: Record<string, unknown> = {
            ...o.additionalParams,
            model: o.model?.trim() || GeminiLiveDuplexModels.LiveDuplex1,
            ...(o.instructions && { instructions: o.instructions }),
            ...(o.voice && { voice: o.voice }),
            ...(o.language && { language: o.language }),
            ...(o.thinkingLevel !== undefined && { thinking_level: o.thinkingLevel }),
            ...(o.googleSearch !== undefined && { google_search: o.googleSearch }),
        };
        return {
            vendor: GEMINI_LIVE_DUPLEX_VENDOR,
            url: o.url?.trim() || GEMINI_LIVE_DUPLEX_URL,
            api_key: o.apiKey,
            params,
            turn_detection: { ...o.turnDetection, mode: "server_vad" },
            ...(o.greetingMessage && { greeting_message: o.greetingMessage }),
            ...(o.failureMessage && { failure_message: o.failureMessage }),
            ...(this.mcpServers !== undefined && { mcp_servers: this.mcpServers }),
            ...(this.tools !== undefined && { tools: this.tools }),
        };
    }
}

/**
 * Constructor options for Google Gemini Live (Vertex AI).
 */
export interface VertexAIOptions extends BaseMllmOptions {
    /** Model name (e.g., 'gemini-live-2.5-flash-preview-native-audio-09-2025') */
    model: string;
    /** WebSocket URL for real-time communication */
    url?: string;
    /** Google Cloud project ID */
    projectId: string;
    /** Google Cloud location/region */
    location: string;
    /** Application Default Credentials JSON string */
    adcCredentialsString: string;
    /** System instructions for the model */
    instructions?: string;
    /** Voice name (e.g., 'Aoede', 'Charon') */
    voice?: string;
    affectiveDialog?: boolean;
    proactiveAudio?: boolean;
    transcribeAgent?: boolean;
    transcribeUser?: boolean;
    httpOptions?: Record<string, unknown>;
    /** Agent greeting message */
    greetingMessage?: string;
    /** Input modalities (e.g., ['audio'], ['audio', 'text']) */
    inputModalities?: string[];
    /** Output modalities (e.g., ['text', 'audio']) */
    outputModalities?: string[];
    /** Conversation messages for short-term memory */
    messages?: Record<string, unknown>[];
    /** Additional MLLM parameters */
    additionalParams?: Record<string, unknown>;
    /** MLLM turn detection configuration. Overrides top-level turn_detection. */
    turnDetection?: MllmTurnDetectionConfig;
    /** Message played on failure */
    failureMessage?: string;
}

/**
 * Google Gemini Live (Vertex AI) MLLM vendor.
 *
 * @example
 * ```typescript
 * const client = new AgoraClient({ area: Area.US, appId: '...', appCertificate: '...' });
 * const agent = new Agent({ client })
 *   .withMllm(new VertexAI({
 *     model: 'gemini-live-2.5-flash-preview-native-audio-09-2025',
 *     projectId: process.env.GOOGLE_PROJECT_ID,
 *     location: 'us-central1',
 *     adcCredentialsString: process.env.GOOGLE_ADC_CREDENTIALS,
 *     instructions: 'You are a helpful voice assistant.',
 *     voice: 'Aoede',
 *     greetingMessage: 'Hello! Gemini is listening.',
 *   }));
 * ```
 */
export class VertexAI extends BaseMLLM {
    private readonly options: VertexAIOptions;

    constructor(options: VertexAIOptions) {
        super(options);
        this.options = options;
    }

    toConfig(): MllmConfig {
        const {
            model,
            url,
            projectId,
            location,
            adcCredentialsString,
            instructions,
            voice,
            affectiveDialog,
            proactiveAudio,
            transcribeAgent,
            transcribeUser,
            httpOptions,
            greetingMessage,
            inputModalities,
            outputModalities,
            messages,
            additionalParams,
            turnDetection,
        } = this.options;

        return {
            vendor: "vertexai",
            url: url ?? "",
            params: {
                // additionalParams spread first so that explicit fields always win.
                ...additionalParams,
                model,
                project_id: projectId,
                location,
                adc_credentials_string: adcCredentialsString,
                ...(instructions && { instructions }),
                ...(voice && { voice }),
                ...(affectiveDialog !== undefined && { affective_dialog: affectiveDialog }),
                ...(proactiveAudio !== undefined && { proactive_audio: proactiveAudio }),
                ...(transcribeAgent !== undefined && { transcribe_agent: transcribeAgent }),
                ...(transcribeUser !== undefined && { transcribe_user: transcribeUser }),
                ...(httpOptions && { http_options: httpOptions }),
            },
            ...(messages && { messages }),
            ...(greetingMessage && { greeting_message: greetingMessage }),
            ...(inputModalities && { input_modalities: inputModalities }),
            ...(outputModalities && { output_modalities: outputModalities }),
            ...(this.options.failureMessage && { failure_message: this.options.failureMessage }),
            ...(turnDetection && { turn_detection: turnDetection }),
            ...(this.mcpServers !== undefined && { mcp_servers: this.mcpServers }),
            ...(this.tools !== undefined && { tools: this.tools }),
        };
    }
}

/**
 * Constructor options for xAI Grok Realtime API.
 */
export interface XaiGrokOptions extends BaseMllmOptions {
    /** xAI API key */
    apiKey: string;
    /** WebSocket URL for real-time communication (defaults to xAI Realtime API) */
    url?: string;
    /** Voice identifier (e.g., 'eve', 'rex') */
    voice?: string;
    /** Language code (e.g., 'en') */
    language?: string;
    /** Audio sample rate in Hz (e.g., 24000) */
    sampleRate?: number;
    /** Agent greeting message */
    greetingMessage?: string;
    /** Message played on failure */
    failureMessage?: string;
    /** Input modalities (e.g., ['audio'], ['audio', 'text']) */
    inputModalities?: string[];
    /** Output modalities (e.g., ['audio'], ['text', 'audio']) */
    outputModalities?: string[];
    /** Conversation messages for short-term memory */
    messages?: Record<string, unknown>[];
    /** Additional MLLM parameters passed directly to xAI */
    params?: Record<string, unknown>;
    /** MLLM turn detection configuration. Overrides top-level turn_detection. */
    turnDetection?: MllmTurnDetectionConfig;
}

/**
 * xAI Grok MLLM vendor (`mllm.vendor`: `"xai"`).
 *
 * Uses the xAI Realtime API WebSocket URL by default. Do not name future xAI ASR/TTS
 * wrappers `XaiRealtime`; use `XaiSTT` / `XaiTTS` when those pipelines are added.
 *
 * @example
 * ```typescript
 * const client = new AgoraClient({ area: Area.US, appId: '...', appCertificate: '...' });
 * const agent = new Agent({ client })
 *   .withMllm(new XaiGrok({
 *     apiKey: process.env.XAI_API_KEY,
 *     voice: 'eve',
 *     language: 'en',
 *     sampleRate: 24000,
 *     greetingMessage: 'Hello, how can I help?',
 *   }));
 * ```
 */
export class XaiGrok extends BaseMLLM {
    private readonly options: XaiGrokOptions;

    constructor(options: XaiGrokOptions) {
        super(options);
        this.options = options;

        if (!options.apiKey) {
            throw new Error("XaiGrok requires apiKey");
        }
    }

    toConfig(): MllmConfig {
        const {
            apiKey,
            url = "wss://api.x.ai/v1/realtime",
            voice,
            language,
            sampleRate,
            greetingMessage,
            failureMessage,
            inputModalities,
            outputModalities,
            messages,
            params,
            turnDetection,
        } = this.options;

        return {
            vendor: "xai",
            api_key: apiKey,
            url,
            ...(messages && { messages }),
            params: {
                ...params,
                ...(voice && { voice }),
                ...(language && { language }),
                ...(sampleRate !== undefined && { sample_rate: sampleRate }),
            },
            ...(inputModalities && { input_modalities: inputModalities }),
            ...(outputModalities && { output_modalities: outputModalities }),
            ...(greetingMessage && { greeting_message: greetingMessage }),
            ...(failureMessage && { failure_message: failureMessage }),
            ...(turnDetection && { turn_detection: turnDetection }),
            ...(this.mcpServers !== undefined && { mcp_servers: this.mcpServers }),
            ...(this.tools !== undefined && { tools: this.tools }),
        };
    }
}

/** Constructor options for Alibaba Cloud Qwen Omni Realtime. */
export interface QwenOmniOptions extends BaseMllmOptions {
    /** Alibaba Cloud DashScope API key */
    apiKey: string;
    /** Qwen Omni model identifier */
    model: string;
    /** Qwen Omni Realtime WebSocket URL */
    url: string;
    /** Voice identifier for audio output */
    voice?: string;
    /** System instructions that define agent behavior */
    instructions?: string;
    /** Agent greeting message */
    greetingMessage?: string;
    /** Message played on failure */
    failureMessage?: string;
    /** Input modalities (e.g., ['audio'], ['audio', 'text']) */
    inputModalities?: string[];
    /** Output modalities (e.g., ['text', 'audio']) */
    outputModalities?: string[];
    /** Conversation messages for short-term memory */
    messages?: Record<string, unknown>[];
    /** Additional Qwen Omni parameters */
    params?: Record<string, unknown>;
    /** MLLM turn detection configuration. Overrides top-level turn_detection. */
    turnDetection?: MllmTurnDetectionConfig;
}

/**
 * Alibaba Cloud Qwen Omni Realtime MLLM vendor for Chinese mainland deployments.
 *
 * @example
 * ```typescript
 * const agent = new Agent({ client }).withMllm(new QwenOmni({
 *   apiKey: process.env.DASHSCOPE_API_KEY,
 *   model: 'qwen3.5-omni-plus-realtime',
 *   url: 'wss://dashscope.aliyuncs.com/api-ws/v1/realtime',
 *   greetingMessage: '你好，有什么可以帮你？',
 * }));
 * ```
 */
export class QwenOmni extends BaseCNMLLM {
    private readonly options: QwenOmniOptions;

    constructor(options: QwenOmniOptions) {
        super(options);
        requireString(options.apiKey, "apiKey", "QwenOmni");
        requireString(options.model, "model", "QwenOmni");
        requireString(options.url, "url", "QwenOmni");
        this.options = options;
    }

    toConfig(): MllmConfig {
        const {
            apiKey,
            model,
            url,
            voice,
            instructions,
            greetingMessage,
            failureMessage,
            inputModalities,
            outputModalities,
            messages,
            params,
            turnDetection,
        } = this.options;

        return {
            vendor: "qwen_omni",
            api_key: apiKey,
            url,
            params: {
                ...params,
                model,
                ...(voice !== undefined && { voice }),
                ...(instructions !== undefined && { instructions }),
            },
            ...(greetingMessage && { greeting_message: greetingMessage }),
            ...(failureMessage && { failure_message: failureMessage }),
            ...(inputModalities && { input_modalities: inputModalities }),
            ...(outputModalities && { output_modalities: outputModalities }),
            ...(messages && { messages }),
            ...(turnDetection && { turn_detection: turnDetection }),
            ...(this.mcpServers !== undefined && { mcp_servers: this.mcpServers }),
            ...(this.tools !== undefined && { tools: this.tools }),
        };
    }
}
