/** Internal adapter for session identities, without mixing them with running-agent IDs. */
import type { AgoraClient } from "../AgoraPoolClient.js";
import type { BaseRequestOptions } from "../BaseClient.js";
import { registerV3ErrorClass, V3Error, V3ValidationError } from "../v3/errors.js";
import { validateSessionStart } from "../v3/session-lifecycle.js";
import type { AgentCreateRequest, SessionStartOptions, TelephonyTransport } from "../v3/types.js";
import type { Agent } from "./Agent.js";
import { AgentSession } from "./AgentSession.js";
import { debugFetch } from "./debug.js";
import { ExpiresIn, generateConvoAIToken } from "./token.js";
import type {
    AgentConfigUpdate,
    CallOptions,
    InjectOptions,
    SayOptions,
    SessionActionReceipt,
    SessionHistory,
    SessionInfo,
    SessionOptions,
} from "./types.js";

export interface SessionBackend {
    /** `status` is the server's lowercase status, or its raw value when this SDK doesn't know it. */
    start?(): Promise<{ id: string; status: string }>;
    /** Set for phone sessions, where a repeated start dials again. */
    phone?: boolean;
    /** Set when starts carry an idempotency key. */
    keyed?: boolean;
    stop(id: string): Promise<{ status?: string } | undefined>;
    update(id: string, config: AgentConfigUpdate): Promise<void>;
    getInfo(id: string): Promise<SessionInfo>;
    speak(id: string, text: string, options?: SayOptions): Promise<SessionActionReceipt>;
    inject(id: string, text: string, options?: InjectOptions): Promise<SessionActionReceipt>;
    interrupt(id: string): Promise<SessionActionReceipt>;
    history(id: string, options?: BaseRequestOptions): Promise<SessionHistory>;
}
/** The operation is not available on a v3 Platform session. A {@link V3ValidationError}. */
export class UnsupportedSessionOperationError extends V3ValidationError {
    constructor(operation: string, hint?: string) {
        super(
            `${operation} is not supported by this session backend; start, stop, getInfo, update, say, inject, interrupt and history are available${hint ? `. ${hint}` : ""}`,
        );
        this.name = "UnsupportedSessionOperationError";
    }
}
function actionOptions(options: object | undefined, label: string): Record<string, unknown> {
    if (options === undefined) return {};
    if (!options || typeof options !== "object" || Array.isArray(options))
        throw new V3ValidationError(`${label} options must be an object`);
    for (const key of Object.keys(options))
        if (!["ifBusy", "interruption"].includes(key))
            throw new V3ValidationError(`${label} does not support ${key}; use ifBusy or interruption`);
    const { ifBusy, interruption } = options as SayOptions | InjectOptions;
    return JSON.parse(JSON.stringify({ if_busy: ifBusy, interruption }));
}
registerV3ErrorClass(UnsupportedSessionOperationError, "UnsupportedSessionOperationError");
/** Validate mixed transports before replacing internal RTC placeholders. */
export function callSessionOptions(options: CallOptions): SessionOptions {
    for (const key of [
        "channel",
        "remoteUids",
        "agentUid",
        "token",
        "encryption",
        "audioScenario",
        "geofence",
        "enableStringUid",
        "expiresIn",
    ] as const) {
        if ((options as unknown as Record<string, unknown>)[key] !== undefined)
            throw new V3ValidationError(`Phone calls do not accept RTC option ${key}`);
    }
    return { ...options, channel: "", remoteUids: [] };
}

/** Reject session options that v3 removed. */
export function rejectRemovedOptions(options: SessionOptions): void {
    for (const key of ["clientReference", "client_reference", "enableStringUid", "preset", "pipelineId"] as const) {
        if (key in options && (options as unknown as Record<string, unknown>)[key] !== undefined)
            throw new V3ValidationError(`${key} is not supported by this session backend`);
    }
}

/** Send numeric UIDs as decimal strings without leading zeros, and other IDs unchanged. */
function canonicalUid(uid: string | number): string {
    const text = String(uid);
    return /^\d+$/.test(text) ? text.replace(/^0+(?=\d)/, "") : text;
}

export function createStoredSession(
    client: AgoraClient,
    options: SessionOptions,
    source: { agent_id: string } | { agent: Omit<AgentCreateRequest, "agent_name"> },
    config?: Agent,
    telephony?: TelephonyTransport,
): AgentSession {
    rejectRemovedOptions(options);
    const lifecycle: NonNullable<SessionStartOptions["lifecycle"]> = {};
    for (const [key, wire] of [
        ["idleTimeout", "idle_timeout_ms"],
        ["maxDuration", "max_duration_ms"],
    ] as const) {
        if (options[key] !== undefined) lifecycle[wire] = options[key]! * 1000;
    }
    const { gracefulStop } = options;
    if (gracefulStop !== undefined) {
        if (!gracefulStop || typeof gracefulStop !== "object" || Array.isArray(gracefulStop))
            throw new V3ValidationError("gracefulStop must be an object");
        const { enabled = true } = gracefulStop;
        if (typeof enabled !== "boolean") throw new V3ValidationError("gracefulStop.enabled must be a boolean");
        lifecycle.graceful_stop = { ...gracefulStop, enabled };
    }
    const payload = JSON.parse(
        JSON.stringify({
            ...source,
            values: options.values,
            idempotencyKey: options.idempotencyKey,
            data_policy: options.dataPolicy,
            labels: options.labels,
            transport: telephony ?? {
                type: "rtc",
                channel: options.channel,
                uid: options.agentUid,
                subscribe_uids: options.remoteUids,
                token: options.token,
                encryption: options.encryption,
                audio_scenario: options.audioScenario,
                geofence: options.geofence,
            },
            ...(Object.keys(lifecycle).length ? { lifecycle } : {}),
        }),
    );
    validateSessionStart(payload);
    if (!telephony) {
        // Decimal strings keep numeric RTC UIDs numeric on the server. Other strings select account mode.
        const { transport } = payload;
        if (transport.uid !== undefined) transport.uid = canonicalUid(transport.uid);
        transport.subscribe_uids = transport.subscribe_uids.map(canonicalUid);
    }
    if (
        options.expiresIn !== undefined &&
        (!Number.isInteger(options.expiresIn) || !Number.isFinite(options.expiresIn))
    )
        throw new V3ValidationError("expiresIn must be a whole number of seconds");
    if (
        telephony &&
        [options.agentUid, options.token, options.encryption, options.audioScenario, options.geofence].some(
            (value) => value !== undefined,
        )
    )
        throw new V3ValidationError("RTC options are not supported for phone calls");
    const expiry = options.expiresIn === undefined ? undefined : ExpiresIn.seconds(options.expiresIn);
    const signing =
        !telephony &&
        options.token === undefined &&
        client.appCertificate &&
        options.agentUid !== undefined &&
        !/^0+$/.test(String(options.agentUid))
            ? {
                  appId: client.appId,
                  appCertificate: client.appCertificate,
                  channel: options.channel,
                  uid: String(options.agentUid),
              }
            : undefined;
    const sessions = options.debug ? client._sessionsWithFetch(debugFetch) : client.sessions;
    let successfullyStarted = false;
    const backend: SessionBackend = {
        async start() {
            if (successfullyStarted) {
                // A new unkeyed session needs a fresh token. Failed starts retain
                // their request snapshot. AgentSession never repeats a completed keyed start.
                if (signing) delete payload.transport.token;
                successfullyStarted = false;
            }
            if (
                signing &&
                payload.transport.token === undefined &&
                (!/^\d+$/.test(signing.uid) ||
                    (Number.isSafeInteger(Number(signing.uid)) && Number(signing.uid) <= 4294967295))
            ) {
                // Larger numeric identities remain opaque; the service provisions
                // their token instead of coercing them through the local signer.
                // String accounts get the same RTC + RTM + ConvoAI token as numeric
                // UIDs: RTM is the session's only data channel.
                payload.transport.token = generateConvoAIToken({
                    appId: signing.appId,
                    appCertificate: signing.appCertificate,
                    channelName: signing.channel,
                    uid: /^\d+$/.test(signing.uid) ? Number(signing.uid) : signing.uid,
                    tokenExpire: expiry,
                });
            }
            const auth =
                signing && client.authMode === "app-credentials" && payload.transport.token
                    ? { authorization: `agora token="${payload.transport.token}"` }
                    : undefined;
            const { data: result } = await ("agent_id" in payload
                ? sessions.start(payload, auth)
                : sessions.startEphemeral(payload, auth)
            ).withRawResponse();
            successfullyStarted = true;
            return {
                id: result.agent_session_id,
                status: typeof result.status === "string" && result.status.trim() ? result.status : "running",
            };
        },
        phone: telephony !== undefined,
        keyed: payload.idempotencyKey !== undefined,
        ...sessionControls(sessions),
    };
    return new AgentSession({
        client,
        agent: config,
        backend,
        appId: client.appId,
        name: options.name ?? "session",
        ...options,
        agentUid: String(options.agentUid ?? "0"),
        remoteUids: options.remoteUids.map(String),
    });
}

/** Existing sessions only need the project client and session ID. */
export function sessionControls(sessions: AgoraClient["sessions"]): SessionBackend {
    return {
        async stop(id) {
            return sessions.stop({ agentSessionId: id });
        },
        async update(id, config) {
            const input = config as Record<string, any>;
            if (!input || typeof input !== "object" || Array.isArray(input))
                throw new V3ValidationError("Invalid session update");
            for (const key of Object.keys(input))
                if (!["token", "messages", "llm", "mllm"].includes(key))
                    throw new V3ValidationError(`Unsupported session update field: ${key}`);
            if (input.messages !== undefined && input.llm?.system_messages !== undefined)
                throw new V3ValidationError("Provide messages or llm.system_messages, not both");
            const patch: Record<string, any> = {};
            if (input.token !== undefined) {
                if (typeof input.token !== "string" || !input.token)
                    throw new V3ValidationError("token must be a string");
                patch.transport = { token: input.token };
            }
            const overrides: Record<string, any> = {};
            const messages = input.messages ?? input.llm?.system_messages;
            if (messages !== undefined) {
                if (
                    !Array.isArray(messages) ||
                    messages.some(
                        (message: any) =>
                            !message ||
                            !["system", "user", "assistant"].includes(message.role) ||
                            typeof message.content !== "string" ||
                            Object.keys(message).some((key) => !["role", "content"].includes(key)),
                    )
                )
                    throw new V3ValidationError("Invalid session messages");
                overrides.messages = messages;
            }
            if (input.mllm !== undefined && input.llm !== undefined)
                throw new V3ValidationError("Choose either llm or mllm");
            for (const kind of ["llm", "mllm"])
                if (input[kind] !== undefined) {
                    const module = input[kind];
                    if (
                        !module ||
                        typeof module !== "object" ||
                        Array.isArray(module) ||
                        Object.keys(module).some(
                            (key) =>
                                !["params", ...(kind === "llm" ? ["system_messages"] : ["messages"])].includes(key),
                        )
                    )
                        throw new V3ValidationError(`Invalid ${kind} update`);
                    if (module.params !== undefined) {
                        if (!module.params || typeof module.params !== "object" || Array.isArray(module.params))
                            throw new V3ValidationError("params must be an object");
                        if (
                            Object.keys(module.params).some((key) =>
                                ["url", "base_url", "api_base_url", "endpoint"].includes(key.toLowerCase()),
                            )
                        )
                            throw new V3ValidationError("Runtime endpoint aliases are not mutable");
                        overrides.pipeline = { [kind]: { params: module.params } };
                    }
                    if (kind === "mllm" && module.messages !== undefined) {
                        overrides.pipeline ??= { mllm: {} };
                        overrides.pipeline.mllm.messages = module.messages;
                    }
                }
            if (Object.keys(overrides).length) patch.agent = { overrides };
            await sessions.update({ agentSessionId: id, ...patch });
        },
        async getInfo(id) {
            return sessions.get({ agentSessionId: id });
        },
        async speak(id, text, options) {
            return sessions.speak({ agentSessionId: id, text, ...actionOptions(options, "say") });
        },
        async inject(id, text, options) {
            return sessions.inject({
                agentSessionId: id,
                messages: [{ role: "user", content: text }],
                ...actionOptions(options, "inject"),
            });
        },
        async interrupt(id) {
            return sessions.interrupt({ agentSessionId: id });
        },
        async history(id, options) {
            return sessions.history({ agentSessionId: id }, options);
        },
    };
}
