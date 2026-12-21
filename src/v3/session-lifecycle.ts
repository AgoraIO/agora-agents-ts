/** Session lifecycle and action adapter for the v3 API contract.
 * Generated schema remains intact; this adapter validates requests, normalizes rollout start
 * responses (uppercase statuses, `created_at`) to the v3 `Session` and exposes the
 * `:stop`, `:speak`, `:inject` and `:interrupt` actions.
 */
import type { BaseRequestOptions } from "../BaseClient.js";
import type { HttpResponsePromise } from "../core/fetcher/HttpResponsePromise.js";
import { HttpResponsePromise as ResponsePromise } from "../core/fetcher/HttpResponsePromise.js";
import type { RawResponse } from "../core/fetcher/RawResponse.js";
import { V3ConnectionError, V3Error, V3ValidationError } from "./errors.js";
import type * as Schema from "./session-schema.js";
import { omit, segment, type V3Transport, validateIdempotencyKey } from "./transport.js";

export type SessionGeofence = {
    area: "global" | "north_america" | "europe" | "asia" | "india" | "japan";
    exclude_area?: "north_america" | "europe" | "asia" | "india" | "japan";
};
export type SessionTransport = (Schema.RtcTransport & { geofence?: SessionGeofence }) | Schema.TelephonyTransport;
export type SessionStartOptions = Omit<Schema.SessionCreate, "agent_id" | "client_reference" | "transport"> & {
    transport: SessionTransport;
    idempotencyKey?: string;
};
export type SessionStartRequest = SessionStartOptions & { agent_id: string };
export type EphemeralSessionStartRequest = Omit<
    Schema.PublicEphemeralSessionCreate,
    "client_reference" | "transport"
> & {
    transport: SessionTransport;
    idempotencyKey?: string;
};
/** Body of `POST /sessions/{agent_session_id}:speak`. */
export type SessionSpeakRequest = Schema.SpeakActionRequest;
/** Body of `POST /sessions/{agent_session_id}:inject`. */
export type SessionInjectRequest = Schema.InjectActionRequest;

const SESSION_STATUSES: readonly Schema.SessionStatus[] = [
    "idle",
    "starting",
    "running",
    "stopping",
    "stopped",
    "failed",
];
const BUSY = ["interrupt", "queue", "drop"];
const INTERRUPTION = ["inherit", "off"];
const MAX_UID = 2147483647;

function utf8Length(value: string): number {
    return new TextEncoder().encode(value).length;
}
function plainObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
function onlyKeys(value: Record<string, unknown>, allowed: string[], label: string): void {
    for (const key of Object.keys(value))
        if (!allowed.includes(key)) throw new V3ValidationError(`${label} does not accept ${key}`);
}

/** Lowercase a session status, accepting the rollout's uppercase spelling. */
export function normalizeSessionStatus(value: unknown): Schema.SessionStatus | undefined {
    const status = typeof value === "string" ? value.toLowerCase() : undefined;
    return SESSION_STATUSES.includes(status as Schema.SessionStatus) ? (status as Schema.SessionStatus) : undefined;
}

/** The session no longer exists or has ended. A 404 for the route itself says nothing about the session. */
export function isSessionEnded(error: unknown): boolean {
    if (!(error instanceof V3Error)) return false;
    if (error.statusCode === 404) return error.reason === undefined || error.reason === "TaskNotFound";
    return error.statusCode === 409 && error.reason === "TaskNotRunning";
}

/** A stop request found the session already stopping. */
export function isSessionStopping(error: unknown): boolean {
    return error instanceof V3Error && error.statusCode === 409 && error.reason === "TaskConflict";
}

/** The start request failed without telling us whether the service created a session. */
export function isAmbiguousStart(error: unknown): boolean {
    if (error instanceof V3ConnectionError) return true;
    return error instanceof V3Error && (error.statusCode === 504 || error.statusCode < 300);
}

export function normalizeSessionStart(value: unknown, rawResponse: RawResponse): Schema.SessionStartResponse {
    const data = value as Record<string, unknown>;
    // The session exists once the response names it. Rejecting any other field would lose the only
    // handle to it, so unknown statuses and unexpected timestamps pass through unchanged.
    if (!data || typeof data.agent_session_id !== "string" || !data.agent_session_id.trim())
        throw new V3Error(rawResponse.status, value, rawResponse, {
            message: "Session start response is missing agent_session_id",
        });
    const { created_at: _createdAt, ...rest } = data;
    return {
        ...rest,
        agent_session_id: data.agent_session_id,
        status: normalizeSessionStatus(data.status) ?? data.status,
        create_ts: data.create_ts ?? data.created_at,
        stop_ts: (data.stop_ts as number | null | undefined) ?? null,
        failure: (data.failure as Schema.Failure | null | undefined) ?? null,
    } as Schema.SessionStartResponse;
}

export function validateSpeak(request: SessionSpeakRequest): void {
    if (!plainObject(request)) throw new V3ValidationError("speak requires a request object");
    onlyKeys(request, ["text", "if_busy", "interruption"], "speak");
    if (typeof request.text !== "string" || !/\S/.test(request.text))
        throw new V3ValidationError("speak text must not be blank");
    if (utf8Length(request.text) > 512) throw new V3ValidationError("speak text must be at most 512 UTF-8 bytes");
    if (request.if_busy !== undefined && !BUSY.includes(request.if_busy))
        throw new V3ValidationError("speak if_busy must be interrupt, queue or drop");
    if (request.interruption !== undefined && !INTERRUPTION.includes(request.interruption))
        throw new V3ValidationError("interruption must be inherit or off");
}

export function validateInject(request: SessionInjectRequest): void {
    if (!plainObject(request)) throw new V3ValidationError("inject requires a request object");
    onlyKeys(request, ["messages", "if_busy", "interruption"], "inject");
    const messages = request.messages as unknown;
    if (!Array.isArray(messages) || messages.length !== 1)
        throw new V3ValidationError("inject requires exactly one user message");
    const [message] = messages as unknown[];
    if (!plainObject(message)) throw new V3ValidationError("inject requires exactly one user message");
    onlyKeys(message, ["role", "content"], "inject message");
    if (message.role !== "user") throw new V3ValidationError("inject message role must be user");
    if (typeof message.content !== "string" || !/\S/.test(message.content))
        throw new V3ValidationError("inject message content must not be blank");
    const busy = request.if_busy as unknown;
    if (busy !== undefined) {
        if (typeof busy === "string") {
            if (!BUSY.includes(busy)) throw new V3ValidationError("inject if_busy must be interrupt, queue or drop");
        } else if (plainObject(busy)) {
            onlyKeys(busy, ["listening", "thinking", "speaking"], "inject if_busy");
            for (const [state, allowed] of [
                ["listening", [...BUSY, "merge"]],
                ["thinking", BUSY],
                ["speaking", BUSY],
            ] as const)
                if (busy[state] !== undefined && !allowed.includes(busy[state] as string))
                    throw new V3ValidationError(`inject if_busy.${state} must be one of ${allowed.join(", ")}`);
        } else throw new V3ValidationError("inject if_busy must be a policy string or per-state object");
    }
    if (request.interruption !== undefined && !INTERRUPTION.includes(request.interruption))
        throw new V3ValidationError("interruption must be inherit or off");
}
function range(value: number | undefined, min: number, max: number, field: string): void {
    if (value !== undefined && (!Number.isInteger(value) || value < min || value > max))
        throw new V3ValidationError(`${field} must be an integer between ${min} and ${max}`);
}
export function validateSessionStart(request: SessionStartRequest | EphemeralSessionStartRequest): void {
    if ("client_reference" in request || "clientReference" in request)
        throw new V3ValidationError(
            "client_reference is being removed; use application-side correlation with the returned session ID",
        );
    if (request.idempotencyKey !== undefined) validateIdempotencyKey(request.idempotencyKey);
    const transport = request.transport;
    if (transport.type === "rtc") {
        if (typeof transport.channel !== "string" || !transport.channel || utf8Length(transport.channel) > 64)
            throw new V3ValidationError("channel must contain 1–64 UTF-8 bytes");
        const validUid = (value: unknown, min: number) =>
            typeof value === "number"
                ? Number.isInteger(value) && value >= min && value <= MAX_UID
                : typeof value === "string" && !!value.trim() && [...value].length <= 255;
        if (transport.uid !== undefined && !validUid(transport.uid, 0)) throw new V3ValidationError("Invalid RTC uid");
        if (
            !Array.isArray(transport.subscribe_uids) ||
            transport.subscribe_uids.length !== 1 ||
            !validUid(transport.subscribe_uids[0], 1) ||
            transport.subscribe_uids[0] === "*" ||
            /^0+$/.test(String(transport.subscribe_uids[0]))
        )
            throw new V3ValidationError("Exactly one non-wildcard subscriber UID is required");
        const numeric = (uid: string | number) => /^[0-9]+$/.test(String(uid));
        if (
            transport.uid !== undefined &&
            String(transport.uid) !== "0" &&
            numeric(transport.uid) !== numeric(transport.subscribe_uids[0]!)
        )
            throw new V3ValidationError("Agent and subscriber must use the same UID type");
        if (transport.audio_scenario !== undefined && !["aiserver", "chorus"].includes(transport.audio_scenario))
            throw new V3ValidationError("Invalid audio_scenario");
        if (transport.geofence !== undefined) {
            const areas = ["global", "north_america", "europe", "asia", "india", "japan"];
            const fence = transport.geofence;
            if (
                !areas.includes(fence.area) ||
                (fence.exclude_area !== undefined &&
                    (fence.area !== "global" || !areas.slice(1).includes(fence.exclude_area)))
            )
                throw new V3ValidationError("Invalid geofence: exclude_area requires global area");
        }
        if (transport.encryption) {
            if (
                ![
                    "aes_128_xts",
                    "aes_128_ecb",
                    "aes_256_xts",
                    "sm4_128_ecb",
                    "aes_128_gcm",
                    "aes_256_gcm",
                    "aes_128_gcm2",
                    "aes_256_gcm2",
                ].includes(transport.encryption.mode) ||
                !transport.encryption.key
            )
                throw new V3ValidationError("Invalid RTC encryption mode/key");
            if (transport.encryption.mode.endsWith("_gcm2") && !transport.encryption.salt)
                throw new V3ValidationError("RTC GCM2 requires salt");
            if (transport.encryption.salt != null && !/^[A-Za-z0-9+/]{43}=$/.test(transport.encryption.salt))
                throw new V3ValidationError("Invalid RTC encryption salt");
        }
    } else if (transport.type === "telephony") {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(transport.from))
            throw new V3ValidationError("telephony.from must be a registered number UUID");
        if (!/^\+[1-9][0-9]{1,14}$/.test(transport.to)) throw new V3ValidationError("telephony.to must be E.164");
    } else throw new V3ValidationError("Unsupported session transport");
    validateLifecycle(request.lifecycle);
    if (request.data_policy?.retention !== undefined && !["none", "30_days"].includes(request.data_policy.retention))
        throw new V3ValidationError("Invalid data_policy.retention");
    for (const [name, value] of Object.entries(request.values ?? {})) {
        if (
            !/^[a-z][a-z0-9_]{0,63}$/.test(name) ||
            !["string", "number", "boolean"].includes(typeof value) ||
            (typeof value === "number" && !Number.isFinite(value))
        )
            throw new V3ValidationError("Invalid session variable value");
    }
}
export class SessionLifecycleResource {
    constructor(protected transport: V3Transport) {}
    private startRequest(
        path: string,
        request: { appid?: string } & (SessionStartRequest | EphemeralSessionStartRequest),
        options?: BaseRequestOptions,
    ): HttpResponsePromise<Schema.SessionStartResponse> {
        validateSessionStart(request);
        const raw = this.transport.request<unknown>(
            "POST",
            path,
            request.appid,
            omit(request, ["appid", "idempotencyKey"]),
            {},
            { "Idempotency-Key": request.idempotencyKey },
            options,
        );
        return ResponsePromise.fromPromise(
            raw.withRawResponse().then(({ data, rawResponse }) => ({
                data: normalizeSessionStart(data, rawResponse),
                rawResponse,
            })),
        );
    }
    /** Start a saved agent. Returns the created `Session` (HTTP 201). */
    start(
        request: { appid?: string } & SessionStartRequest,
        options?: BaseRequestOptions,
    ): HttpResponsePromise<Schema.SessionStartResponse> {
        segment(request.agent_id);
        return this.startRequest("/sessions", request, options);
    }
    /** Start an inline agent configuration. Returns the created `Session` (HTTP 201). */
    startEphemeral(
        request: { appid?: string } & EphemeralSessionStartRequest,
        options?: BaseRequestOptions,
    ): HttpResponsePromise<Schema.SessionStartResponse> {
        return this.startRequest("/sessions/ephemeral", request, options);
    }
    update(
        request: Schema.SessionPatch & { appid?: string; agentSessionId: string },
        options?: BaseRequestOptions,
    ): HttpResponsePromise<Schema.SessionUpdateResponse> {
        return this.transport.request(
            "PATCH",
            `/sessions/${segment(request.agentSessionId)}`,
            request.appid,
            omit(request, ["appid", "agentSessionId"]),
            {},
            {},
            options,
        );
    }
    /** Request an asynchronous stop with no body. The returned session can still be `stopping`. */
    stop(
        request: { appid?: string; agentSessionId: string },
        options?: BaseRequestOptions,
    ): HttpResponsePromise<Schema.SessionStopResponse> {
        return this.action("stop", request, undefined, options);
    }
    /** Speak literal text through the agent's voice without calling the LLM (cascaded pipelines). */
    speak(
        request: { appid?: string; agentSessionId: string } & SessionSpeakRequest,
        options?: BaseRequestOptions,
    ): HttpResponsePromise<Schema.SessionActionReceipt> {
        segment(request.agentSessionId);
        validateSpeak(omit(request, ["appid", "agentSessionId"]) as SessionSpeakRequest);
        return this.action("speak", request, omit(request, ["appid", "agentSessionId"]), options);
    }
    /** Submit one user message to the running conversation and speak the model's reply. */
    inject(
        request: { appid?: string; agentSessionId: string } & SessionInjectRequest,
        options?: BaseRequestOptions,
    ): HttpResponsePromise<Schema.SessionActionReceipt> {
        segment(request.agentSessionId);
        validateInject(omit(request, ["appid", "agentSessionId"]) as SessionInjectRequest);
        return this.action("inject", request, omit(request, ["appid", "agentSessionId"]), options);
    }
    /** Stop current speech or response generation without ending the session. Sends no body. */
    interrupt(
        request: { appid?: string; agentSessionId: string },
        options?: BaseRequestOptions,
    ): HttpResponsePromise<Schema.SessionActionReceipt> {
        return this.action("interrupt", request, undefined, options);
    }
    private action<T>(
        name: "stop" | "speak" | "inject" | "interrupt",
        request: { appid?: string; agentSessionId: string },
        body: unknown,
        options?: BaseRequestOptions,
    ): HttpResponsePromise<T> {
        return this.transport.request<T>(
            "POST",
            `/sessions/${segment(request.agentSessionId)}:${name}`,
            request.appid,
            body,
            {},
            {},
            options,
        );
    }
}

export function validateLifecycle(lifecycle?: Schema.Lifecycle | null): void {
    if ((lifecycle?.idle_timeout_ms ?? 0) > (lifecycle?.max_duration_ms ?? 300000))
        throw new V3ValidationError("idle_timeout_ms exceeds max_duration_ms");
    range(lifecycle?.idle_timeout_ms, 0, 259200000, "idle_timeout_ms");
    range(lifecycle?.max_duration_ms, 1000, 259200000, "max_duration_ms");
    range(lifecycle?.graceful_stop?.timeout_ms, 0, 120000, "graceful_stop.timeout_ms");
}
