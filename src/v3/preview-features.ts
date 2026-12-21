/**
 * Early access providers for ephemeral sessions.
 *
 * Platform makes an early access provider available when the ephemeral start request
 * carries its feature in the `agora-feature` header. The transport adds that header from
 * the request body, so callers configure nothing.
 *
 * To add a provider, add a rule to `RULES`. To move one to production, remove its rule.
 */

/** Request header that enables early access providers on an ephemeral start. */
export const PREVIEW_FEATURE_HEADER = "agora-feature";

/** Early access features, as sent in {@link PREVIEW_FEATURE_HEADER}. */
export const PreviewFeatures = {
    /** Gemini Live preview models, Gemini Live Duplex and Gemini ASR preview models. */
    Gemini: "gemini",
    /** Fish Audio Realtime-1 Mini speech-to-speech. */
    FishAudio: "fish-audio",
    /** Soniox Omnio speech-to-speech. */
    SonioxOmnio: "avatar-actions",
    /** Rime Prism speech-to-speech. */
    RimePrism: "avatar-actions",
    /** Gradium Full-Duplex TTS (`tts.params.speakers`). */
    GradiumSpeakers: "avatar-actions",
    /** @deprecated Gemini ASR, Live, and TTS production models need no feature. */
    GeminiLive: "gemini-live",
    /** @deprecated GPT Live needs no feature. */
    LiveModels: "live-models",
} as const;

/** An early access feature value. */
export type PreviewFeature = (typeof PreviewFeatures)[keyof typeof PreviewFeatures];

type Stage = { vendor?: unknown; url?: unknown; model?: unknown; params?: Record<string, unknown> };

interface PreviewRule {
    readonly feature: PreviewFeature;
    readonly stage: "asr" | "mllm" | "tts";
    readonly vendor: string;
    /** Name used in error messages. Defaults to the model ID. */
    readonly name?: string;
    /** Exact model IDs. Omit to match every model. */
    readonly models?: readonly string[];
    /** Exact endpoint. */
    readonly url?: string;
    /** Provider parameter that must be a non-empty list. */
    readonly listParam?: string;
}

/** Rules in the order their features are sent. */
const RULES: readonly PreviewRule[] = [
    {
        feature: PreviewFeatures.Gemini,
        stage: "asr",
        vendor: "gemini",
        models: ["gemini-transcribe-live-1", "gemini-transcribe-1"],
    },
    {
        feature: PreviewFeatures.Gemini,
        stage: "mllm",
        vendor: "gemini",
        models: ["gemini-4-live", "gemini-4-live-translate", "models/gemini-live-1"],
    },
    { feature: PreviewFeatures.Gemini, stage: "mllm", vendor: "gemini_duplex", name: "Gemini Live Duplex" },
    {
        feature: PreviewFeatures.FishAudio,
        stage: "mllm",
        vendor: "openai",
        name: "Fish Audio Realtime",
        models: ["realtime-1-mini"],
        url: "wss://api.fish.audio/v1/realtime",
    },
    { feature: PreviewFeatures.RimePrism, stage: "mllm", vendor: "rime", name: "Rime Prism" },
    { feature: PreviewFeatures.SonioxOmnio, stage: "mllm", vendor: "soniox", name: "Soniox Omnio" },
    {
        feature: PreviewFeatures.GradiumSpeakers,
        stage: "tts",
        vendor: "gradium",
        name: "Gradium Full-Duplex TTS",
        listParam: "speakers",
    },
];

function matches(rule: PreviewRule, stage: Stage | null | undefined): boolean {
    if (stage?.vendor !== rule.vendor) return false;
    if (rule.models && !rule.models.some((model) => model === (stage.model ?? stage.params?.model))) return false;
    if (rule.url !== undefined && stage.url !== rule.url) return false;
    if (rule.listParam === undefined) return true;
    const list = stage.params?.[rule.listParam];
    return Array.isArray(list) && list.length > 0;
}

/** Early access providers and models used by a v3 pipeline. */
export function previewProviders(pipeline: unknown): { name: string; feature: PreviewFeature }[] {
    const stages = (pipeline ?? {}) as Partial<Record<PreviewRule["stage"], Stage>>;
    return RULES.filter((rule) => matches(rule, stages[rule.stage])).map((rule) => {
        const stage = stages[rule.stage];
        return { name: rule.name ?? String(stage?.model ?? stage?.params?.model), feature: rule.feature };
    });
}

/** Features that a v3 pipeline needs, without duplicates, in the order they are sent. */
export function requiredPreviewFeatures(pipeline: unknown): PreviewFeature[] {
    return [...new Set(previewProviders(pipeline).map(({ feature }) => feature))];
}

/** Combine the features a pipeline needs with a header value supplied by the caller. */
export function previewFeatureHeader(pipeline: unknown, supplied?: string): string | undefined {
    const required = requiredPreviewFeatures(pipeline);
    if (!required.length) return supplied;
    const extra = (supplied ?? "").split(",").map((value) => value.trim());
    return [...new Set([...required, ...extra.filter(Boolean)])].join(",");
}
