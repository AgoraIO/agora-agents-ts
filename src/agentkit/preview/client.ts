/**
 * Preview endpoint routing.
 *
 * Preview providers are not served by the production Conversational AI gateway.
 * They live behind a single partner host and are gated by an `agora-feature`
 * header. AgentSession detects preview providers from its resolved request body
 * and binds that session to the preview host while ordinary AgoraClient calls
 * remain on the regional production endpoint.
 *
 * Preview registrations are temporary. When a provider ships on the production
 * gateway, remove its registration and move its class into the corresponding
 * production vendor module, retaining historical imports as aliases.
 */

import type { AgoraClient } from "../../AgoraPoolClient.js";
import type * as Agora from "../../api/index.js";
import { AgentManagementClient } from "../../api/resources/agentManagement/client/Client.js";
import { AgentsClient } from "../../api/resources/agents/client/Client.js";
import type { BaseClientOptions } from "../../BaseClient.js";
import { isFishAudioRealtimePreviewModel, resolveGeminiLiveModel } from "../vendors/mllm.js";
import { isGeminiAsrPreviewModel } from "../vendors/stt.js";

/** Base URL that serves the preview providers. */
export const PREVIEW_API_BASE_URL = "https://us-west-1-preview.ai.agora.io/api/conversational-ai-agent";

/**
 * Request header that opts a request into a preview provider family.
 *
 * This is the header the preview gateway routes on. A request that reaches the
 * gateway without it is not rejected — it is routed to the production
 * environment, where the preview providers do not exist.
 */
export const PREVIEW_FEATURE_HEADER = "agora-feature";

/**
 * Preview provider families. Each value is one entry in the
 * {@link PREVIEW_FEATURE_HEADER} header and gates a set of vendors on the
 * preview endpoint.
 */
export const PreviewFeatures = {
    /** Gemini Live preview models and Gemini Live Duplex. Also used by Gemini ASR preview models. */
    Gemini: "gemini",
    /** Fish Audio Realtime-1 Mini speech-to-speech. */
    FishAudio: "fish-audio",
    /** Soniox Omnio speech-to-speech. */
    SonioxOmnio: "avatar-actions",
    /** Rime Prism speech-to-speech. */
    RimePrism: "avatar-actions",
    /**
     * Gradium two-voice TTS (`tts.params.speakers`).
     * The header value is provisional and needs confirming with Agora.
     */
    GradiumSpeakers: "avatar-actions",
    /** @deprecated Gemini ASR, Live, and TTS now use the production endpoint. */
    GeminiLive: "gemini-live",
    /** @deprecated GPT Live now uses the production endpoint. */
    LiveModels: "live-models",
} as const;

/** A preview provider family gate value. */
export type PreviewFeature = (typeof PreviewFeatures)[keyof typeof PreviewFeatures];

/** Session-scoped clients bound to one resolved route. */
export interface PreviewRoute {
    readonly agents: AgentsClient;
    readonly agentManagement: AgentManagementClient;
    readonly baseUrl: string;
    readonly features: readonly PreviewFeature[];
}

/**
 * Pins the gate after any caller headers. This is also used for per-call auth
 * headers so a custom `agora-feature` value can never blank the session gate.
 */
export function previewRequestHeaders(
    features: readonly PreviewFeature[],
    headers?: Record<string, string>,
): Record<string, string> {
    return { ...headers, [PREVIEW_FEATURE_HEADER]: features.join(",") };
}

/** Build generated resource clients for one preview session. */
export function createPreviewRoute(client: AgoraClient, features: readonly PreviewFeature[]): PreviewRoute {
    const clientOptions = (client as unknown as { _options: BaseClientOptions })._options;
    const fetchFn = clientOptions.fetch ?? globalThis.fetch;
    const options: BaseClientOptions = {
        ...clientOptions,
        baseUrl: PREVIEW_API_BASE_URL,
        headers: previewRequestHeaders(features, clientOptions.headers as Record<string, string>),
        fetch: async (input, init) => {
            const headers = new Headers(init?.headers);
            headers.set(PREVIEW_FEATURE_HEADER, features.join(","));
            return fetchFn(input, { ...init, headers });
        },
    };
    return {
        agents: new AgentsClient(options),
        agentManagement: new AgentManagementClient(options),
        baseUrl: PREVIEW_API_BASE_URL,
        features: [...features],
    };
}

function geminiLiveModelSpec(properties: Agora.StartAgentsRequest.Properties) {
    const mllm = properties.mllm;
    const model = mllm?.params?.model;
    return mllm?.vendor === "gemini" && typeof model === "string" ? resolveGeminiLiveModel(model) : undefined;
}

/**
 * Returns the preview features required by the resolved start request, including
 * hand-written configs.
 */
export function requiredPreviewFeatures(properties: Agora.StartAgentsRequest.Properties): PreviewFeature[] {
    const features = new Set<PreviewFeature>();
    const asr = properties.asr;
    const asrModel = asr?.vendor === "gemini" ? asr.params?.model : undefined;
    if (typeof asrModel === "string" && isGeminiAsrPreviewModel(asrModel)) {
        features.add(PreviewFeatures.Gemini);
    }

    const mllm = properties.mllm;
    const mllmModel = mllm?.params?.model;
    if (geminiLiveModelSpec(properties)?.preview === true) {
        features.add(PreviewFeatures.Gemini);
    } else if (
        mllm?.vendor === "openai" &&
        mllm.url === "wss://api.fish.audio/v1/realtime" &&
        typeof mllmModel === "string" &&
        isFishAudioRealtimePreviewModel(mllmModel)
    ) {
        features.add(PreviewFeatures.FishAudio);
    } else if ((mllm?.vendor as string | undefined) === "gemini_duplex") {
        // Gemini Live Duplex is served only by the preview endpoint, whatever the model.
        features.add(PreviewFeatures.Gemini);
    } else if ((mllm?.vendor as string | undefined) === "soniox") {
        // Route every Soniox MLLM through the preview endpoint, whatever the model,
        // until Agora serves Soniox in production.
        features.add(PreviewFeatures.SonioxOmnio);
    } else if ((mllm?.vendor as string | undefined) === "rime") {
        // Route every Rime Prism MLLM through the preview endpoint. This checks
        // mllm.vendor only: tts.vendor "rime" (RimeTTS) is a production vendor.
        features.add(PreviewFeatures.RimePrism);
    }

    // Two-voice Gradium TTS is served only by the preview endpoint. Single-voice
    // Gradium (no speakers) stays on production.
    const tts = properties.tts as { vendor?: unknown; params?: { speakers?: unknown } } | undefined;
    if (tts?.vendor === "gradium" && Array.isArray(tts.params?.speakers) && tts.params.speakers.length > 0) {
        features.add(PreviewFeatures.GradiumSpeakers);
    }

    return [...features];
}

/**
 * Normalizes the historical Gemini preview greeting field for production.
 * Kept under its old name so callers importing this compatibility helper do
 * not need to change code when moving an existing request to production.
 */
export function applyPreviewShape(properties: Agora.StartAgentsRequest.Properties): void {
    // Applies to every model in GEMINI_LIVE_MODEL_TABLE, preview models included,
    // so a preview body stays identical to the GA body.
    const mllm = properties.mllm;
    if (!mllm || geminiLiveModelSpec(properties) === undefined) {
        return;
    }
    if (mllm.greeting_message === undefined && mllm.greeting !== undefined) {
        mllm.greeting_message = mllm.greeting;
    }
    delete mllm.greeting;
}
