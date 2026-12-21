import type { BaseClientOptions, BaseRequestOptions } from "../BaseClient.js";
import { validatePublicAuthorization } from "../core/auth/publicAuthorization.js";
import { fetcher } from "../core/fetcher/Fetcher.js";
import { HttpResponsePromise } from "../core/fetcher/HttpResponsePromise.js";
import { toRawResponse } from "../core/fetcher/RawResponse.js";
import { isInternalHeader } from "../core/publicHeaders.js";
import {
    AgoraV3Error,
    asValidation,
    IdempotencyKeyConflictError,
    PreconditionFailedError,
    V3ConfigurationError,
    V3ConnectionError,
    V3Error,
    V3TimeoutError,
    V3ValidationError,
} from "./errors.js";
import { PREVIEW_FEATURE_HEADER, previewFeatureHeader } from "./preview-features.js";

export { IdempotencyKeyConflictError, PreconditionFailedError, V3Error } from "./errors.js";

export interface V3Options {
    baseUrl?: string;
    headers?: Record<string, string>;
}
export function validateIdempotencyKey(value: string): void {
    if (typeof value !== "string" || !value.trim()) throw new V3ValidationError("Idempotency-Key must not be empty");
    if (!/^[\x21-\x7E]{1,256}$/.test(value))
        throw new V3ValidationError("Idempotency-Key must contain 1–256 printable ASCII characters without spaces");
}
export function segment(value: string): string {
    if (typeof value !== "string" || !value.trim())
        throw new V3ValidationError("v3 path identifiers must not be empty");
    if (value === "." || value === "..") throw new V3ValidationError("v3 path identifiers must not be dot segments");
    return encodeURIComponent(value);
}
/** Serialize a list query value as one comma-separated parameter (OpenAPI `style: form, explode: false`). */
export function csv(value: string | readonly string[] | undefined | null): string | undefined {
    if (value === undefined || value === null) return undefined;
    if (typeof value === "string") return value;
    if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || !item || item.includes(",")))
        throw new V3ValidationError("List filters must be non-empty strings without commas");
    return value.length ? value.join(",") : undefined;
}
export function omit(value: object, keys: string[]): object {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
}
/** Keep an active cursor scan bound to its original project, filters and headers. */
export function snapshotPagination<T extends object>(
    request: T | undefined,
    options?: BaseRequestOptions,
): { request: T; options: BaseRequestOptions | undefined } {
    return {
        request: { ...request } as T,
        options:
            options === undefined
                ? undefined
                : {
                      ...options,
                      headers: { ...options.headers },
                      queryParams: JSON.parse(JSON.stringify(options.queryParams ?? {})) as Record<string, unknown>,
                  },
    };
}

function isReason(body: unknown, reason: string): boolean {
    return body !== null && typeof body === "object" && (body as { reason?: unknown }).reason === reason;
}
function nonJsonBody(body: unknown): string | undefined {
    if (body === null || typeof body !== "object") return undefined;
    const { ok, error, ...rest } = body as { ok?: unknown; error?: unknown };
    if (ok !== false || Object.keys(rest).length || error === null || typeof error !== "object") return undefined;
    const { reason, rawBody } = error as { reason?: unknown; rawBody?: unknown };
    return reason === "non-json" && typeof rawBody === "string" ? rawBody : undefined;
}
export class V3Transport {
    constructor(
        private readonly options: BaseClientOptions,
        private readonly appId: string,
        private readonly baseUrl: () => string,
        private readonly authorization: () => string,
        private readonly extraHeaders: Record<string, string> | undefined,
        private readonly basicAuth: boolean,
    ) {}
    /** Copy this transport with a wrapped `fetch`. */
    withFetch(wrap: (send: typeof fetch) => typeof fetch): V3Transport {
        const send = this.options.fetch ?? ((input, init) => fetch(input, init));
        return new V3Transport(
            { ...this.options, fetch: wrap(send) },
            this.appId,
            this.baseUrl,
            this.authorization,
            this.extraHeaders,
            this.basicAuth,
        );
    }
    request<T>(
        method: string,
        path: string,
        appid: string = this.appId,
        body?: unknown,
        query: Record<string, unknown> = {},
        headers: Record<string, string | null | undefined> = {},
        requestOptions: BaseRequestOptions = {},
        stripWriteHeaders = false,
    ): HttpResponsePromise<T> {
        // Snapshot JSON payload and option maps before any async auth/header suppliers run.
        const capturedHeaders = [this.options.headers, this.extraHeaders, headers].map((value) => ({ ...value }));
        const capturedOptions = { ...requestOptions, headers: { ...requestOptions.headers } };
        const run = async () => {
            for (const key of Object.keys(capturedOptions)) {
                if (
                    ["customerid", "customersecret", "clientid", "clientsecret", "username", "password"].includes(
                        key.replace(/_/g, "").toLowerCase(),
                    )
                )
                    throw new V3ValidationError(
                        `${key} is not supported; configure credentials on AgoraClient or use an authorization override`,
                    );
            }
            if (body && typeof body === "object" && "idempotencyKey" in body)
                throw new V3ValidationError("idempotencyKey is not supported by this operation");
            const bodySnapshot = body === undefined ? undefined : JSON.parse(JSON.stringify(body));
            const pstn =
                /^\/(numbers|campaigns)(\/|$)/.test(path) ||
                (method === "POST" &&
                    ["/sessions", "/sessions/ephemeral"].includes(path) &&
                    bodySnapshot?.transport?.type === "telephony");
            const pstnError =
                "PSTN operations require Basic authentication. Keep appId and configure customerId and customerSecret from Agora Console RESTful API keys. An App Certificate or token alone cannot be used.";
            if (pstn && !this.basicAuth) throw new V3ConfigurationError(pstnError);
            const runtime = bodySnapshot?.agent?.overrides?.pipeline;
            const immutableMllmParams = [
                "model",
                "api_key",
                "credential",
                "adc_credentials_string",
                "location",
                "project_id",
                "translate_to",
                "echo_target_language",
                "url",
                "base_url",
                "api_base_url",
                "endpoint",
                "http_options",
            ];
            const mutableMllmParams = new Set([
                "voice",
                "language",
                "input_audio_transcription",
                "transcribe_user",
                "transcribe_agent",
                "transcription_mode",
                "thinking_level",
                "media_resolution",
                "affective_dialog",
                "proactive_audio",
                "temperature",
                "speed",
                "max_tokens",
                "max_output_tokens",
                "sample_rate",
            ]);
            for (const key of Object.keys(runtime?.mllm?.params ?? {})) {
                if (immutableMllmParams.includes(key.toLowerCase()))
                    throw new V3ValidationError("Immutable realtime parameter");
                if (!mutableMllmParams.has(key))
                    throw new V3ValidationError(`Unsupported realtime session parameter: ${key}`);
            }
            if (runtime?.llm && runtime?.mllm) throw new V3ValidationError("Choose either llm or mllm");
            const pipelineContainer =
                (method === "POST" && path === "/agents") || (method === "PATCH" && path.startsWith("/agents/"))
                    ? bodySnapshot
                    : method === "POST" && path === "/sessions/ephemeral"
                      ? bodySnapshot?.agent
                      : undefined;
            if (pipelineContainer && typeof pipelineContainer === "object" && "pipeline" in pipelineContainer) {
                const candidate = pipelineContainer.pipeline;
                if (
                    candidate === null ||
                    typeof candidate !== "object" ||
                    Array.isArray(candidate) ||
                    Object.keys(candidate).length === 0
                )
                    throw new V3ValidationError(
                        "pipeline must be omitted when unset; null and empty objects are not allowed",
                    );
                if (
                    candidate.mllm &&
                    typeof candidate.mllm === "object" &&
                    !Array.isArray(candidate.mllm) &&
                    ("turn_detection" in candidate.mllm || "silence_config" in candidate.mllm)
                )
                    throw new V3ValidationError(
                        "turn_detection and silence_config belong on pipeline, not pipeline.mllm",
                    );
            }
            const knownGaMllmVendors = new Set(["openai", "azure", "gemini", "vertexai", "openai_gpt_live", "xai"]);
            for (const pipeline of [bodySnapshot?.pipeline, bodySnapshot?.agent?.pipeline]) {
                if (method !== "POST" || (!pipeline?.mllm && pipeline?.mode !== "realtime")) continue;
                const stage = pipeline.mllm;
                if (
                    pipeline.mode !== "realtime" ||
                    typeof stage?.vendor !== "string" ||
                    !stage.vendor.trim() ||
                    stage?.credential?.mode !== "byok" ||
                    ["asr", "tts", "llm"].some((key) => key in pipeline)
                )
                    throw new V3ValidationError("Invalid realtime pipeline");
                const fields = stage.credential.fields ?? {};
                const keys = Object.keys(fields);
                if (knownGaMllmVendors.has(stage.vendor)) {
                    if (
                        keys.length !== 1 ||
                        !(
                            keys[0] === "api_key" ||
                            (stage.vendor === "vertexai" && keys[0] === "adc_credentials_string")
                        )
                    )
                        throw new V3ValidationError("Expected one MLLM provider credential");
                } else if (keys.length === 0) {
                    throw new V3ValidationError("Expected at least one MLLM provider credential");
                }
                if (stage.vendor === "azure" && !stage.url)
                    throw new V3ValidationError("Azure requires a realtime endpoint");
                if (stage.url) {
                    let endpoint: URL;
                    try {
                        endpoint = new URL(stage.url);
                    } catch {
                        throw new V3ValidationError("Invalid realtime endpoint");
                    }
                    if (
                        ["gemini", "vertexai"].includes(stage.vendor) ||
                        endpoint.protocol !== "wss:" ||
                        endpoint.port ||
                        endpoint.username ||
                        endpoint.password
                    )
                        throw new V3ValidationError("Invalid realtime endpoint");
                }
                for (const key of keys) {
                    if (typeof fields[key] !== "string" || !fields[key])
                        throw new V3ValidationError("Empty MLLM credential");
                }
            }
            if (path === "/agents" || path.startsWith("/agents/")) {
                const fields = bodySnapshot?.pipeline?.mllm?.credential?.fields ?? {};
                for (const value of Object.values(fields)) {
                    if (
                        value !== null &&
                        (typeof value !== "string" ||
                            !/^\$secrets\.[A-Za-z0-9_]{1,64}\.[A-Za-z0-9_]{1,64}$/.test(value))
                    )
                        throw new V3ValidationError("Saved MLLM credentials require a secret reference");
                }
            }
            const querySnapshot = JSON.parse(JSON.stringify({ ...query, ...capturedOptions.queryParams }));
            if (method === "GET" && path === "/sessions" && querySnapshot.order !== undefined)
                throw new V3ValidationError("order is not supported on GET /sessions");
            requestOptions = capturedOptions;
            const resolved: Record<string, string> = {};
            for (const source of [
                capturedHeaders[0],
                { Authorization: this.authorization() },
                capturedHeaders[1],
                capturedHeaders[2],
                requestOptions.headers,
                requestOptions.authorization !== undefined
                    ? { Authorization: requestOptions.authorization }
                    : undefined,
            ]) {
                for (const [name, supplier] of Object.entries(source ?? {})) {
                    const key = name.toLowerCase();
                    if (stripWriteHeaders && ["if-match", "if-none-match", "idempotency-key"].includes(key)) continue;
                    const value = await (typeof supplier === "function" ? supplier() : supplier);
                    if (value == null) continue;
                    if (isInternalHeader(key))
                        throw new V3ValidationError(`${name} is an internal header and is not supported`);
                    if (key === "authorization") asValidation(() => validatePublicAuthorization(value));
                    if (key === "idempotency-key") validateIdempotencyKey(value);
                    if (
                        key === "idempotency-key" &&
                        !(
                            method === "POST" &&
                            (["/sessions", "/sessions/ephemeral", "/secrets", "/campaigns"].includes(path) ||
                                /^\/campaigns\/[^/]+:(pause|resume|cancel)$/.test(path))
                        )
                    )
                        throw new V3ValidationError(
                            "Idempotency-Key is only supported for session starts, secret set creation and campaign creation/actions",
                        );
                    resolved[key] = value;
                }
            }
            if (method === "POST" && path === "/sessions/ephemeral") {
                const features = previewFeatureHeader(bodySnapshot?.agent?.pipeline, resolved[PREVIEW_FEATURE_HEADER]);
                if (features !== undefined) resolved[PREVIEW_FEATURE_HEADER] = features;
            }
            if (pstn && !/^Basic /i.test(resolved.authorization ?? "")) throw new V3ConfigurationError(pstnError);
            // Observe the last attempt so failures keep their cause and late
            // failures after an HTTP response still surface as API errors.
            let attempt: { response?: Response; error?: unknown } = {};
            const baseFetch = this.options.fetch;
            const fetchFn: typeof fetch = async (input, init) => {
                attempt = {};
                try {
                    const result = await (baseFetch ?? fetch)(input, init);
                    attempt.response = result.ok ? result : result.clone();
                    return result;
                } catch (error) {
                    attempt.error = error;
                    throw error;
                }
            };
            const timeoutMs = (requestOptions.timeoutInSeconds ?? this.options.timeoutInSeconds ?? 60) * 1000;
            const base = this.baseUrl().replace(/\/+$/, "");
            const prefix = new URL(base).hostname === "agents.api.agora.io" ? "" : "/conversational-ai";
            const response = await fetcher<T>({
                url: `${base}${prefix}/v1/projects/${segment(appid)}${path}`,
                method,
                contentType: "application/json",
                requestType: "json",
                responseType: "json",
                body: bodySnapshot,
                queryParameters: querySnapshot,
                headers: resolved,
                timeoutMs,
                // Writes never retry automatically, including requests with explicit idempotency keys.
                maxRetries: method === "GET" ? (requestOptions.maxRetries ?? this.options.maxRetries ?? 2) : 0,
                abortSignal: requestOptions.abortSignal,
                fetchFn,
            });
            if (response.ok) {
                // The fetcher returns an undecodable 2xx body as a non-json marker
                // instead of failing; that violates the API contract.
                const marker = nonJsonBody(response.body);
                if (marker !== undefined)
                    throw new V3Error(response.rawResponse.status, marker, response.rawResponse, {
                        message: `v3 response is not valid JSON (${response.rawResponse.status})`,
                    });
                return { data: response.body, rawResponse: response.rawResponse };
            }
            const error = response.error;
            if (error.reason === "timeout")
                throw new V3TimeoutError(`v3 request timed out after ${timeoutMs}ms`, { cause: attempt.error });
            let status: number;
            let detail: unknown;
            let raw = response.rawResponse;
            if (error.reason === "status-code" || error.reason === "non-json") {
                status = error.statusCode;
                detail = error.reason === "status-code" ? error.body : error.rawBody;
            } else if (attempt.error === undefined && attempt.response !== undefined && !attempt.response.ok) {
                // The server answered, but its error body could not be decoded.
                status = attempt.response.status;
                raw = toRawResponse(attempt.response);
                detail = await attempt.response.text().catch(() => undefined);
            } else {
                // Errors raised by the SDK's own fetch wrappers keep their type.
                if (attempt.error instanceof AgoraV3Error) throw attempt.error;
                throw new V3ConnectionError(`v3 request failed: ${error.errorMessage}`, { cause: attempt.error });
            }
            if (status === 412)
                throw new PreconditionFailedError(detail, raw, () =>
                    this.request(
                        "GET",
                        path.includes("/keys/") ? path.split("/keys/")[0]! : path,
                        appid,
                        undefined,
                        {},
                        {},
                        requestOptions,
                        true,
                    ),
                );
            if (status === 409 && isReason(detail, "IdempotencyKeyConflict"))
                throw new IdempotencyKeyConflictError(detail, raw);
            throw new V3Error(status, detail, raw);
        };
        return HttpResponsePromise.fromPromise(run());
    }
}
