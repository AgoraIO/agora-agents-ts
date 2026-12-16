/**
 * Type-safe STT (Speech-to-Text) vendor classes.
 */

import { type DeepgramPresetModel, DeepgramPresetModels } from "../presets.js";
import type { SttConfig, TurnDetectionLanguage } from "../types.js";
import { BaseSTT, type SampleRate } from "./base.js";

function _requireString(value: unknown, field: string, vendor: string): asserts value is string {
    if (typeof value !== "string" || value.length === 0) {
        throw new Error(`${vendor} requires ${field}`);
    }
}

/** Constructor options for global Speko ASR. */
export interface SpekoSTTOptions {
    apiKey: string;
    /** Additional provider parameters. The explicit API key takes precedence. */
    additionalParams?: Record<string, unknown>;
}

/** Speko ASR for global deployments. */
export class SpekoSTT extends BaseSTT {
    constructor(private readonly options: SpekoSTTOptions) {
        super();
        _requireString(options.apiKey, "apiKey", "SpekoSTT");
    }

    toConfig(): SttConfig {
        return {
            vendor: "speko",
            params: { ...this.options.additionalParams, api_key: this.options.apiKey },
        };
    }
}

/** Constructor options for global ElevenLabs ASR. */
export interface ElevenLabsSTTOptions {
    apiKey: string;
    /** Additional provider parameters. Explicit options take precedence. */
    additionalParams?: Record<string, unknown>;
}

/** ElevenLabs ASR for global deployments. */
export class ElevenLabsSTT extends BaseSTT {
    constructor(private readonly options: ElevenLabsSTTOptions) {
        super();
        _requireString(options.apiKey, "apiKey", "ElevenLabsSTT");
    }

    toConfig(): SttConfig {
        return {
            vendor: "elevenlabs",
            params: { ...this.options.additionalParams, api_key: this.options.apiKey },
        };
    }
}

/** Constructor options for global Fish Audio ASR. */
export interface FishAudioSTTOptions {
    apiKey: string;
    /** Additional provider parameters. Explicit options take precedence. */
    additionalParams?: Record<string, unknown>;
}

/** Fish Audio ASR for global deployments. */
export class FishAudioSTT extends BaseSTT {
    constructor(private readonly options: FishAudioSTTOptions) {
        super();
        _requireString(options.apiKey, "apiKey", "FishAudioSTT");
    }

    toConfig(): SttConfig {
        return {
            vendor: "fishaudio",
            params: { ...this.options.additionalParams, api_key: this.options.apiKey },
        };
    }
}

function isDeepgramManagedModel(model: string | undefined): model is DeepgramPresetModel {
    return model !== undefined && DeepgramPresetModels.includes(model.trim().toLowerCase() as DeepgramPresetModel);
}

/**
 * Gemini transcription models.
 *
 * `TranscribeLive1` and `Transcribe1` are preview models that route to the preview endpoint.
 */
export const GeminiSTTModels = {
    Transcribe35Live: "gemini-3.5-transcribe-live",
    TranscribeLive1: "gemini-transcribe-live-1",
    Transcribe1: "gemini-transcribe-1",
} as const;

/** A Gemini transcription model. Known models autocomplete while newer model names remain accepted. */
export type GeminiSTTModel = (typeof GeminiSTTModels)[keyof typeof GeminiSTTModels] | (string & {});

const GEMINI_ASR_PREVIEW_MODELS: ReadonlySet<string> = new Set([
    GeminiSTTModels.TranscribeLive1,
    GeminiSTTModels.Transcribe1,
]);

export function isGeminiAsrPreviewModel(model: string): boolean {
    return GEMINI_ASR_PREVIEW_MODELS.has(model);
}

/** Transcription output mode for Gemini ASR. */
export const GeminiTranscriptionMode = {
    Smart: "SMART",
    Verbatim: "VERBATIM",
} as const;
export type GeminiTranscriptionMode = (typeof GeminiTranscriptionMode)[keyof typeof GeminiTranscriptionMode];

/** Constructor options for Google Gemini STT. */
export interface GeminiSTTOptions {
    /** Google Gemini API key. */
    apiKey: string;
    /** Gemini transcription model. Defaults to `gemini-3.5-transcribe-live`. */
    model?: GeminiSTTModel;
    /** Language code for speech recognition (for example, `en-US`). */
    language?: string;
    /** Candidate transcription languages, serialized as `params.language_hints`. */
    languageHints?: readonly TurnDetectionLanguage[];
    /** @deprecated Use `languageHints` instead. */
    languageCodes?: readonly TurnDetectionLanguage[];
    /** Words and phrases used to bias recognition. */
    customVocabulary?: readonly string[];
    /** Audio sample rate in Hz. Defaults to 16000. */
    sampleRate?: SampleRate;
    /** Whether to include word-level timestamps. Cannot be true when custom vocabulary or SMART mode is used. */
    wordTimestamp?: boolean;
    /** Transcript cleanup mode. Defaults to VERBATIM when omitted. */
    mode?: GeminiTranscriptionMode;
    /** Whether to include speaker labels. Cannot be true when mode is SMART. */
    diarization?: boolean;
    /** Additional vendor-specific parameters. Explicit options take precedence. */
    additionalParams?: Record<string, unknown>;
}

/** Google Gemini STT vendor. */
export class GeminiSTT extends BaseSTT {
    private readonly options: GeminiSTTOptions;

    constructor(options: GeminiSTTOptions) {
        super();
        _requireString(options.apiKey, "apiKey", "GeminiSTT");
        const wordTimestamp = options.wordTimestamp === true;
        if ((options.customVocabulary?.length ?? 0) > 0 && wordTimestamp) {
            throw new Error("customVocabulary cannot be used with wordTimestamp=true");
        }
        const mode = options.mode ?? GeminiTranscriptionMode.Verbatim;
        if (mode !== GeminiTranscriptionMode.Smart && mode !== GeminiTranscriptionMode.Verbatim) {
            throw new Error("GeminiSTT Mode must be SMART or VERBATIM");
        }
        if (mode === GeminiTranscriptionMode.Smart) {
            if (wordTimestamp) {
                throw new Error("GeminiSTT Mode=SMART cannot be used with WordTimestamp=true");
            }
            if (options.diarization === true) {
                throw new Error("GeminiSTT Mode=SMART cannot be used with Diarization=true");
            }
        }
        this.options = options;
    }

    toConfig(): SttConfig {
        const {
            apiKey,
            model,
            language,
            languageHints,
            languageCodes,
            customVocabulary,
            sampleRate,
            wordTimestamp,
            mode,
            diarization,
            additionalParams,
        } = this.options;
        const resolvedLanguageHints = languageHints ?? languageCodes;
        const params = {
            ...additionalParams,
            api_key: apiKey,
            model: model === undefined ? GeminiSTTModels.Transcribe35Live : model,
            sample_rate: sampleRate === undefined ? 16000 : sampleRate,
            ...(language !== undefined && { language }),
            ...(resolvedLanguageHints !== undefined && {
                language_hints: [...resolvedLanguageHints],
            }),
            ...(customVocabulary !== undefined && { custom_vocabulary: [...customVocabulary] }),
            ...(wordTimestamp !== undefined && { word_timestamp: wordTimestamp }),
            ...(mode !== undefined && { mode }),
            ...(diarization !== undefined && { diarization }),
        };

        return {
            vendor: "gemini",
            params,
        };
    }
}

/**
 * Constructor options for Speechmatics STT.
 */
interface SpeechmaticsSTTCommonOptions {
    /** Language code (e.g., 'en', 'es', 'fr') */
    language: string;
    /** Model name */
    model?: string;
    /** Speechmatics streaming WebSocket URL (for example, wss://eu2.rt.speechmatics.com/v2) */
    uri?: string;
    /** Additional vendor-specific parameters */
    additionalParams?: Record<string, unknown>;
}

export type SpeechmaticsSTTOptions = SpeechmaticsSTTCommonOptions &
    (
        | {
              /** Speechmatics API key */
              key: string;
              /** @deprecated Use `key` instead. This alias is normalized to the REST API's `key` field. */
              apiKey?: string;
          }
        | {
              key?: undefined;
              /** @deprecated Use `key` instead. This alias is normalized to the REST API's `key` field. */
              apiKey: string;
          }
    );

/**
 * Speechmatics STT vendor.
 *
 * @example
 * ```typescript
 * const stt = new SpeechmaticsSTT({
 *   key: process.env.SPEECHMATICS_API_KEY,
 *   language: 'en',
 * });
 * ```
 */
export class SpeechmaticsSTT extends BaseSTT {
    private readonly options: SpeechmaticsSTTOptions;

    constructor(options: SpeechmaticsSTTOptions) {
        super();
        this.options = options;
    }

    toConfig(): SttConfig {
        const { key, apiKey, language, model, uri, additionalParams } = this.options;
        const wireKey = key ?? apiKey;
        _requireString(wireKey, "key", "SpeechmaticsSTT");
        const params = {
            ...additionalParams,
            key: wireKey,
            language,
            ...(model !== undefined && { model }),
            ...(uri !== undefined && { uri }),
        };
        delete (params as Record<string, unknown>).api_key;

        return {
            vendor: "speechmatics",
            params,
        };
    }
}

/**
 * Constructor options for Deepgram STT.
 */
type DeepgramSTTCommonOptions = {
    /** Deepgram API key. Optional only for the Agora-managed `nova-2` and `nova-3` path. */
    apiKey?: string;
    /** Model to use (e.g., 'nova-2', 'enhanced', 'base') */
    model?: string;

    /** Language code (e.g., 'en-US', 'es', 'fr') */
    language?: string;
    /** Enable smart formatting */
    smartFormat?: boolean;
    /** Enable punctuation */
    punctuation?: boolean;
    /** Boost specialized terms and brands for Deepgram */
    keyterm?: string;
    /** Additional vendor-specific parameters */
    additionalParams?: Record<string, unknown>;
};

export type DeepgramSTTOptions =
    | (DeepgramSTTCommonOptions & {
          apiKey: string;
      })
    | (Omit<DeepgramSTTCommonOptions, "model"> & {
          apiKey?: undefined;
          model: DeepgramPresetModel;
      });

/**
 * Deepgram STT vendor.
 *
 * @example
 * ```typescript
 * const stt = new DeepgramSTT({
 *   apiKey: process.env.DEEPGRAM_API_KEY,
 *   model: 'nova-2',
 *   smartFormat: true,
 * });
 * ```
 */
export class DeepgramSTT extends BaseSTT {
    private readonly options: DeepgramSTTCommonOptions;

    constructor(options?: DeepgramSTTOptions) {
        super();
        if (!options?.apiKey && !isDeepgramManagedModel(options?.model)) {
            throw new Error("DeepgramSTT requires apiKey unless using a supported Agora-managed model");
        }
        this.options = options ?? {};
    }

    toConfig(): SttConfig {
        const { apiKey, model, language, smartFormat, punctuation, keyterm, additionalParams } = this.options;

        return {
            vendor: "deepgram",
            params: {
                // additionalParams spread first so that explicit fields always win.
                ...additionalParams,
                ...(apiKey && { api_key: apiKey }),
                ...(model && { model }),
                ...(language && { language }),
                ...(smartFormat !== undefined && { smart_format: smartFormat }),
                ...(punctuation !== undefined && { punctuation }),
                ...(keyterm && { keyterm }),
            },
        };
    }
}

/**
 * Constructor options for Microsoft Azure Speech STT.
 */
export interface MicrosoftSTTOptions {
    /** Microsoft Azure subscription key */
    key: string;
    /** Azure region (e.g., 'eastus', 'westus') */
    region: string;
    /** Language code (e.g., 'en-US', 'es-ES') */
    language: string;
    /** Additional vendor-specific parameters */
    additionalParams?: Record<string, unknown>;
}

/**
 * Microsoft Azure Speech STT vendor.
 *
 * @example
 * ```typescript
 * const stt = new MicrosoftSTT({
 *   key: process.env.AZURE_SPEECH_KEY,
 *   region: 'eastus',
 *   language: 'en-US',
 * });
 * ```
 */
export class MicrosoftSTT extends BaseSTT {
    private readonly options: MicrosoftSTTOptions;

    constructor(options: MicrosoftSTTOptions) {
        super();
        this.options = options;
    }

    toConfig(): SttConfig {
        const { key, region, language, additionalParams } = this.options;

        return {
            vendor: "microsoft",
            params: {
                // additionalParams spread first so that explicit fields always win.
                ...additionalParams,
                key,
                region,
                ...(language && { language }),
            },
        };
    }
}

/**
 * Constructor options for OpenAI Whisper STT.
 */
export interface OpenAISTTOptions {
    /** OpenAI API key */
    apiKey: string;
    /** Model to use (default: 'whisper-1') */
    model?: string;
    /** Language code */
    language?: string;
    /** Prompt that guides OpenAI transcription */
    prompt?: string;
    /** Full OpenAI input_audio_transcription override */
    inputAudioTranscription?: Record<string, unknown>;
    /** Additional vendor-specific parameters */
    additionalParams?: Record<string, unknown>;
}

/**
 * OpenAI Whisper STT vendor.
 *
 * @example
 * ```typescript
 * const stt = new OpenAISTT({
 *   apiKey: process.env.OPENAI_API_KEY,
 * });
 * ```
 */
export class OpenAISTT extends BaseSTT {
    private readonly options: OpenAISTTOptions;

    constructor(options: OpenAISTTOptions) {
        super();
        this.options = options;
    }

    toConfig(): SttConfig {
        const { apiKey, model, language, prompt, inputAudioTranscription, additionalParams } = this.options;
        const transcription: Record<string, unknown> = {
            model: "gpt-4o-mini-transcribe",
            ...inputAudioTranscription,
            ...(model && { model }),
            ...(prompt && { prompt }),
            ...(language && { language }),
        };
        if (!transcription.model) throw new Error("OpenAISTT: inputAudioTranscription.model is required");
        if (!transcription.prompt) throw new Error("OpenAISTT: inputAudioTranscription.prompt is required");
        if (!transcription.language) throw new Error("OpenAISTT: inputAudioTranscription.language is required");

        return {
            vendor: "openai",
            params: {
                // additionalParams spread first so that explicit fields always win.
                ...additionalParams,
                api_key: apiKey,
                input_audio_transcription: transcription,
            },
        };
    }
}

/**
 * Constructor options for Google Cloud Speech-to-Text STT.
 */
export interface GoogleSTTOptions {
    /** Google Cloud project ID where Speech-to-Text is enabled */
    projectId: string;
    /** Google Cloud region for the recognizer (for example, global) */
    location: string;
    /** Google service account credentials JSON string */
    adcCredentialsString: string;
    /** Language code (e.g., 'en-US', 'es-ES') */
    language: string;
    /** Recognition model to use */
    model?: string;
    /** Additional vendor-specific parameters */
    additionalParams?: Record<string, unknown>;
}

/**
 * Google Cloud Speech-to-Text STT vendor.
 *
 * @example
 * ```typescript
 * const stt = new GoogleSTT({
 *   projectId: process.env.GOOGLE_ASR_PROJECT_ID,
 *   location: 'global',
 *   adcCredentialsString: process.env.GOOGLE_APPLICATION_CREDENTIALS_STRING,
 *   language: 'en-US',
 * });
 * ```
 */
export class GoogleSTT extends BaseSTT {
    private readonly options: GoogleSTTOptions;

    constructor(options: GoogleSTTOptions) {
        super();
        this.options = options;
    }

    toConfig(): SttConfig {
        const { projectId, location, adcCredentialsString, language, model, additionalParams } = this.options;

        return {
            vendor: "google",
            params: {
                // additionalParams spread first so that explicit fields always win.
                ...additionalParams,
                project_id: projectId,
                location,
                adc_credentials_string: adcCredentialsString,
                ...(language && { language }),
                ...(model && { model }),
            },
        };
    }
}

/**
 * Constructor options for Amazon Transcribe STT.
 */
export interface AmazonSTTOptions {
    /** AWS Access Key ID */
    accessKey: string;
    /** AWS Secret Access Key */
    secretKey: string;
    /** AWS region (e.g., 'us-east-1') */
    region: string;
    /** Language code */
    language: string;
    /** Additional vendor-specific parameters */
    additionalParams?: Record<string, unknown>;
}

/**
 * Amazon Transcribe STT vendor.
 *
 * @example
 * ```typescript
 * const stt = new AmazonSTT({
 *   accessKey: process.env.AWS_ACCESS_KEY_ID,
 *   secretKey: process.env.AWS_SECRET_ACCESS_KEY,
 *   region: 'us-east-1',
 *   language: 'en-US',
 * });
 * ```
 */
export class AmazonSTT extends BaseSTT {
    private readonly options: AmazonSTTOptions;

    constructor(options: AmazonSTTOptions) {
        super();
        this.options = options;
    }

    toConfig(): SttConfig {
        const { accessKey, secretKey, region, language, additionalParams } = this.options;

        return {
            vendor: "amazon",
            params: {
                // additionalParams spread first so that explicit fields always win.
                ...additionalParams,
                access_key_id: accessKey,
                secret_access_key: secretKey,
                region,
                ...(language && { language_code: language }),
            },
        };
    }
}

/**
 * Constructor options for AssemblyAI STT.
 */
export interface AssemblyAISTTOptions {
    /** AssemblyAI API key */
    apiKey: string;
    /** Language code */
    language: string;
    /** AssemblyAI streaming WebSocket URL */
    ws_url?: string;
    /** Additional vendor-specific parameters */
    additionalParams?: Record<string, unknown>;
}

/**
 * AssemblyAI STT vendor.
 *
 * @example
 * ```typescript
 * const stt = new AssemblyAISTT({
 *   apiKey: process.env.ASSEMBLYAI_API_KEY,
 *   language: 'en-US',
 * });
 * ```
 */
export class AssemblyAISTT extends BaseSTT {
    private readonly options: AssemblyAISTTOptions;

    constructor(options: AssemblyAISTTOptions) {
        super();
        this.options = options;
    }

    toConfig(): SttConfig {
        const { apiKey, language, ws_url, additionalParams } = this.options;

        return {
            vendor: "assemblyai",
            params: {
                // additionalParams spread first so that explicit fields always win.
                ...additionalParams,
                api_key: apiKey,
                ...(language && { language }),
                ...(ws_url && { ws_url }),
            },
        };
    }
}

/**
 * Constructor options for Agora ARES STT.
 */
export interface AresSTTOptions {
    /** Hotwords that improve recognition accuracy */
    keywords?: string[];
    /** Additional vendor-specific parameters */
    additionalParams?: Record<string, unknown>;
}

/**
 * Agora ARES (Adaptive Recognition Engine for Speech) STT vendor.
 *
 * @example
 * ```typescript
 * const stt = new AresSTT();
 * ```
 */
export class AresSTT extends BaseSTT {
    private readonly options: AresSTTOptions;

    constructor(options: AresSTTOptions = {}) {
        super();
        if (Object.keys(options.additionalParams ?? {}).includes("keywords")) {
            throw new Error("AresSTT additionalParams must not contain keywords; use the top-level keywords option");
        }
        this.options = options;
    }

    toConfig(): SttConfig {
        const { keywords, additionalParams } = this.options;
        const hasParams = additionalParams !== undefined && Object.keys(additionalParams).length > 0;

        return {
            vendor: "ares",
            ...(keywords !== undefined && { keywords }),
            ...(hasParams && { params: { ...additionalParams } }),
        };
    }
}

/**
 * Constructor options for Sarvam STT.
 */
export interface SarvamSTTOptions {
    /** Sarvam API key */
    apiKey: string;
    /** Language code (e.g., 'en', 'hi', 'ta') */
    language: string;
    /** Model name */
    model?: string;
    /** Additional vendor-specific parameters */
    additionalParams?: Record<string, unknown>;
}

/**
 * Sarvam STT vendor (Beta).
 *
 * @example
 * ```typescript
 * const stt = new SarvamSTT({
 *   apiKey: process.env.SARVAM_API_KEY,
 *   language: 'en',
 * });
 * ```
 */
export class SarvamSTT extends BaseSTT {
    private readonly options: SarvamSTTOptions;

    constructor(options: SarvamSTTOptions) {
        super();
        this.options = options;
    }

    toConfig(): SttConfig {
        const { apiKey, language, model, additionalParams } = this.options;

        return {
            vendor: "sarvam",
            params: {
                // additionalParams spread first so that explicit fields always win.
                ...additionalParams,
                api_key: apiKey,
                language,
                ...(model !== undefined && { model }),
            },
        };
    }
}

/** Constructor options for RTZR STT. */
export interface RTZRSTTOptions {
    /** RTZR client ID. */
    clientId: string;
    /** RTZR client secret. */
    clientSecret: string;
    /** RTZR API base URL. */
    apiBase?: string;
    /** RTZR recognition model name. */
    modelName?: string;
    /** Recognition language code. Defaults server-side to Korean (`ko`). */
    language?: string;
    /** Input audio sample rate in Hz. */
    sampleRate?: number;
    /** Input audio encoding. */
    encoding?: string;
    /** Whether to enable inverse text normalization. */
    useItn?: boolean;
    /** Whether to filter disfluencies such as stuttering. */
    useDisfluencyFilter?: boolean;
    /** Whether to filter profanity. */
    useProfanityFilter?: boolean;
    /** Whether to add punctuation to recognized text. */
    usePunctuation?: boolean;
    /** Keywords used to improve recognition accuracy. */
    keywords?: string[];
    /** Additional RTZR parameters. Explicit options take precedence. */
    additionalParams?: Partial<import("../types.js").RtzrAsrParams>;
}

/** RTZR streaming STT vendor. */
export class RTZRSTT extends BaseSTT {
    constructor(private readonly options: RTZRSTTOptions) {
        super();
        _requireString(options.clientId, "clientId", "RTZRSTT");
        _requireString(options.clientSecret, "clientSecret", "RTZRSTT");
    }

    toConfig(): SttConfig {
        const o = this.options;
        return {
            vendor: "rtzr",
            params: {
                ...o.additionalParams,
                client_id: o.clientId,
                client_secret: o.clientSecret,
                ...(o.apiBase !== undefined && { api_base: o.apiBase }),
                ...(o.modelName !== undefined && { model_name: o.modelName }),
                ...(o.language !== undefined && { language: o.language }),
                ...(o.sampleRate !== undefined && { sample_rate: o.sampleRate }),
                ...(o.encoding !== undefined && { encoding: o.encoding }),
                ...(o.useItn !== undefined && { use_itn: o.useItn }),
                ...(o.useDisfluencyFilter !== undefined && { use_disfluency_filter: o.useDisfluencyFilter }),
                ...(o.useProfanityFilter !== undefined && { use_profanity_filter: o.useProfanityFilter }),
                ...(o.usePunctuation !== undefined && { use_punctuation: o.usePunctuation }),
                ...(o.keywords !== undefined && { keywords: o.keywords }),
            },
        };
    }
}

/**
 * Constructor options for xAI STT.
 */
export interface XAiSTTOptions {
    /** xAI API key */
    apiKey: string;
    /** Language code for speech recognition */
    language?: string;
    /** WebSocket endpoint URL for the xAI streaming STT API */
    baseUrl?: string;
    /** Audio sample rate in Hz */
    sampleRate?: number;
    /** Additional vendor-specific parameters */
    additionalParams?: Record<string, unknown>;
}

/**
 * xAI STT vendor.
 *
 * @example
 * ```typescript
 * const stt = new XAiSTT({
 *   apiKey: process.env.XAI_API_KEY,
 *   language: 'en',
 * });
 * ```
 */
export class XAiSTT extends BaseSTT {
    private readonly options: XAiSTTOptions;

    constructor(options: XAiSTTOptions) {
        super();
        this.options = options;
    }

    toConfig(): SttConfig {
        const { apiKey, language, baseUrl, sampleRate, additionalParams } = this.options;

        return {
            vendor: "xai",
            params: {
                ...additionalParams,
                api_key: apiKey,
                ...(baseUrl !== undefined && { base_url: baseUrl }),
                ...(sampleRate !== undefined && { sample_rate: sampleRate }),
                ...(language !== undefined && { language }),
            },
        };
    }
}

/** Constructor options for Smallest AI STT. */
export interface SmallestAISTTOptions {
    /** Smallest AI API key. */
    apiKey: string;
    /** Language code for speech recognition. */
    language?: string;
    /** WebSocket endpoint for the Smallest AI streaming STT API. */
    url?: string;
    /** Input audio sample rate in Hz. */
    sampleRate?: number;
    /** Input audio encoding. */
    encoding?: string;
    /** Boolean options are serialized as `"true"` or `"false"` for the Smallest AI wire protocol. */
    wordTimestamps?: boolean;
    sentenceTimestamps?: boolean;
    diarize?: boolean;
    vadEvents?: boolean;
    endpointing?: boolean;
    /** End-of-utterance timeout in milliseconds. */
    eouTimeoutMs?: number;
    format?: boolean;
    finalizeOnWords?: boolean;
    /** Maximum number of words per result. */
    maxWords?: string;
    punctuate?: boolean;
    capitalize?: boolean;
    itnNormalize?: boolean;
    fullTranscript?: boolean;
    /** Comma-separated keyword boosts in `keyword:weight` format. */
    keywords?: string;
    redactPii?: boolean;
    redactPci?: boolean;
    /** Additional Smallest AI parameters. Explicit options take precedence. */
    additionalParams?: Partial<import("../types.js").SmallestAiAsrParams>;
}

/** Smallest AI streaming STT vendor. */
export class SmallestAISTT extends BaseSTT {
    constructor(private readonly options: SmallestAISTTOptions) {
        super();
        if (!options.apiKey) throw new Error("SmallestAISTT requires apiKey");
    }

    toConfig(): SttConfig {
        const o = this.options;
        return {
            vendor: "smallestai",
            params: {
                ...o.additionalParams,
                api_key: o.apiKey,
                ...(o.language !== undefined && { language: o.language }),
                ...(o.url !== undefined && { url: o.url }),
                ...(o.sampleRate !== undefined && { sample_rate: o.sampleRate }),
                ...(o.encoding !== undefined && { encoding: o.encoding }),
                ...(o.wordTimestamps !== undefined && { word_timestamps: String(o.wordTimestamps) }),
                ...(o.sentenceTimestamps !== undefined && { sentence_timestamps: String(o.sentenceTimestamps) }),
                ...(o.diarize !== undefined && { diarize: String(o.diarize) }),
                ...(o.vadEvents !== undefined && { vad_events: String(o.vadEvents) }),
                ...(o.endpointing !== undefined && { endpointing: String(o.endpointing) }),
                ...(o.eouTimeoutMs !== undefined && { eou_timeout_ms: o.eouTimeoutMs }),
                ...(o.format !== undefined && { format: String(o.format) }),
                ...(o.finalizeOnWords !== undefined && { finalize_on_words: String(o.finalizeOnWords) }),
                ...(o.maxWords !== undefined && { max_words: o.maxWords }),
                ...(o.punctuate !== undefined && { punctuate: String(o.punctuate) }),
                ...(o.capitalize !== undefined && { capitalize: String(o.capitalize) }),
                ...(o.itnNormalize !== undefined && { itn_normalize: String(o.itnNormalize) }),
                ...(o.fullTranscript !== undefined && { full_transcript: String(o.fullTranscript) }),
                ...(o.keywords !== undefined && { keywords: o.keywords }),
                ...(o.redactPii !== undefined && { redact_pii: String(o.redactPii) }),
                ...(o.redactPci !== undefined && { redact_pci: String(o.redactPci) }),
            },
        };
    }
}
