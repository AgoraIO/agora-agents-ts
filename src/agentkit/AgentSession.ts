/**
 * AgentSession class - Manages the lifecycle of an agent session.
 *
 * This class provides a high-level interface for managing agent sessions,
 * including starting, stopping, and interacting with the agent.
 */

import type { AgoraClient } from "../AgoraPoolClient.js";
import type { BaseRequestOptions } from "../BaseClient.js";
import { V3ValidationError } from "../v3/errors.js";
import {
    isAmbiguousStart,
    isSessionEnded,
    isSessionStopping,
    normalizeSessionStatus,
} from "../v3/session-lifecycle.js";
import type { Agent } from "./Agent.js";
import type { AgoraArea } from "./area.js";
import type { PresetInput } from "./presets.js";
import { type SessionBackend, sessionControls, UnsupportedSessionOperationError } from "./session-backend.js";
import type {
    AgentConfigUpdate,
    ConversationHistory,
    ConversationTurns,
    GetTurnsOptions,
    InjectOptions,
    SayOptions,
    SessionActionReceipt,
    SessionHistory,
    SessionInfo,
    ThinkOptions,
    ThinkResponse,
} from "./types.js";

const KNOWN_STATUSES = ["idle", "starting", "running", "stopping", "stopped", "error"] as const;

/** Session statuses this SDK version understands. Use it for exhaustive checks. */
export type KnownAgentSessionStatus = (typeof KNOWN_STATUSES)[number];

/** A known status, or the raw value when the service reports one this SDK version doesn't know. */
export type AgentSessionStatus = KnownAgentSessionStatus | (string & {});

/** Narrow {@link AgentSession.status} to the known values, for example before an exhaustive `switch`. */
export function isKnownAgentSessionStatus(status: AgentSessionStatus): status is KnownAgentSessionStatus {
    return (KNOWN_STATUSES as readonly string[]).includes(status);
}

/**
 * Event types that can be emitted by AgentSession.
 *
 * `stopped` fires once for each `stop()` call that succeeds. The stop is asynchronous, so the
 * session can still be `stopping`. Check {@link AgentSession.status} or call
 * {@link AgentSession.getInfo} to confirm that it ended.
 */
export type AgentSessionEvent = "started" | "stopped" | "error";

/**
 * Event handler type.
 */
export type AgentSessionEventHandler<T = unknown> = (data: T) => void;

/**
 * Configuration options for creating an AgentSession.
 */
export interface AgentSessionOptions {
    /** The Agora client instance */
    client: AgoraClient<AgoraArea>;
    /** The agent configuration */
    agent?: Agent<number, AgoraArea>;
    /** @internal Transport adapter for stored/ephemeral session identities. */
    backend?: SessionBackend;
    /** The App ID */
    appId: string;
    /** The App Certificate — enables automatic RTC token generation when starting sessions */
    appCertificate?: string;
    /** Unique agent instance name (set via {@link Agent.createSession}) */
    name: string;
    /** The channel to join */
    channel: string;
    /** Authentication token for the channel. Omit to auto-generate (requires appCertificate). */
    token?: string;
    /** The agent's RTC UID */
    agentUid: string;
    /** Remote user UIDs to subscribe to */
    remoteUids: string[];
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
    /**
     * Optional logger for warnings. Defaults to console.warn.
     * Set to a no-op function to silence warnings.
     */
    warn?: (message: string) => void;
}

/**
 * AgentSession class for managing agent lifecycle and interactions.
 *
 * Use {@link Agent.createSession} to create a session — this is the recommended entry point.
 *
 * @example
 * ```typescript
 * import { AgoraClient, Area, Agent, OpenAI, ElevenLabsTTS, DeepgramSTT } from 'agora-agents';
 *
 * const client = new AgoraClient({
 *   area: Area.US,
 *   appId: '...',
 *   appCertificate: '...',
 * });
 *
 * const agent = new Agent({ client, instructions: 'You are a helpful voice assistant.' })
 *   .withLlm(new OpenAI({ apiKey: '...', model: 'gpt-4o-mini', url: 'https://api.openai.com/v1/chat/completions' }))
 *   .withTts(new ElevenLabsTTS({ key: '...', modelId: '...', voiceId: '...', baseUrl: 'wss://api.elevenlabs.io/v1', sampleRate: 24000 }))
 *   .withStt(new DeepgramSTT({ apiKey: '...', language: 'en-US' }));
 *
 * const session = agent.createSession({
 *   name: `conversation-${Date.now()}`,
 *   channel: `demo-channel-${Date.now()}`,
 *   agentUid: '1',
 *   remoteUids: ['100'],
 * });
 *
 * const agentId = await session.start();
 *
 * await session.say('Hello! How can I help you today?');
 * await session.stop();
 * ```
 */
export class AgentSession {
    private readonly _warn: (message: string) => void;
    private readonly _client: AgoraClient<AgoraArea>;
    private readonly _agent?: Agent<number, AgoraArea>;
    private readonly _backend: SessionBackend;
    private readonly _appId: string;
    private _agentId: string | null = null;
    private _status: AgentSessionStatus = "idle";
    /** The service confirmed that the session in `_agentId` ended. */
    private _ended = false;
    /** The last start failed without confirming whether it created a session. */
    private _startUnconfirmed = false;
    private _lifecycleRevision = 0;
    private _infoReadRevision = 0;
    private _pendingLifecycle: number | undefined;

    private _beginLifecycle(): number {
        const revision = ++this._lifecycleRevision;
        this._pendingLifecycle = revision;
        return revision;
    }

    private _finishLifecycle(revision: number | undefined): void {
        if (revision !== undefined && this._pendingLifecycle === revision) {
            this._pendingLifecycle = undefined;
            ++this._lifecycleRevision;
        }
    }

    private _eventHandlers: Map<AgentSessionEvent, Set<AgentSessionEventHandler>> = new Map();

    /** Retrieve a Platform session by agent_session_id. Retrieved handles cannot start another session. */
    static async get(client: AgoraClient<AgoraArea>, sessionId: string): Promise<AgentSession> {
        const session = new AgentSession({
            client,
            appId: client.appId,
            backend: sessionControls(client),
            name: sessionId,
            channel: "",
            agentUid: "",
            remoteUids: [],
        });
        session._agentId = sessionId;
        await session.getInfo();
        return session;
    }

    constructor(options: AgentSessionOptions) {
        this._warn = options.warn ?? console.warn;
        this._client = options.client;
        this._agent = options.agent;
        if (!options.backend) throw new Error("Use Agent.createSession or AgentSession.get to obtain a session");
        this._backend = options.backend;
        this._appId = options.appId;
    }

    /** Running session ID, distinct from the saved agent ID. */
    get id(): string | null {
        return this._agentId;
    }

    /**
     * The current session status. A status this SDK version doesn't know is returned as is.
     */
    get status(): AgentSessionStatus {
        return this._status;
    }

    /**
     * The agent configuration.
     */
    get agent(): Agent<number, AgoraArea> {
        if (!this._agent) throw new Error("No local configuration is available for this session");
        return this._agent;
    }

    /**
     * The App ID for this session.
     */
    get appId(): string {
        return this._appId;
    }

    /** Low-level operations for Platform sessions. */
    get raw(): AgoraClient["sessions"] {
        return this._client.sessions;
    }

    /** Apply a status reported by the service for the current session. */
    private _applyServerStatus(raw: string): void {
        const status = normalizeSessionStatus(raw);
        this._ended = status === "stopped" || status === "failed";
        this._status = status === "failed" ? "error" : (status ?? raw);
    }

    /**
     * Start a new session from the configured agent and transport.
     *
     * A handle can start again after its session ends. If the previous session is stopping, or a
     * `stop()` call failed, this checks that session first and throws while it is still active.
     * A new handle is never affected by earlier sessions.
     *
     * If a phone call's start times out, the call may still have been placed. Starting again
     * throws unless you set an `idempotencyKey`, so the SDK never dials twice by accident.
     */
    async start(): Promise<string> {
        const restartable = ["idle", "stopping", "stopped", "error"].includes(this._status);
        if (this._pendingLifecycle !== undefined || !restartable) {
            throw new Error(`Cannot start session in ${this._status} state`);
        }
        if (!this._backend.start) throw new Error("Cannot start a retrieved session");
        if (this._backend.keyed && this._agentId !== null) {
            throw new V3ValidationError(
                "This idempotency key already started a session; create a new handle with a new key for another session",
            );
        }
        if (this._startUnconfirmed && this._backend.phone && !this._backend.keyed) {
            throw new V3ValidationError(
                "The previous start failed without confirming whether the call was placed. List sessions to check " +
                    "before calling again, then use a new session handle. Set idempotencyKey to make starts safe to retry",
            );
        }

        const lifecycle = this._beginLifecycle();
        const needsCheck =
            this._agentId !== null && !this._ended && (this._status === "stopping" || this._status === "error");
        if (needsCheck) {
            try {
                await this._confirmPreviousEnded(this._agentId as string);
            } catch (error) {
                this._finishLifecycle(lifecycle);
                throw error;
            }
        }

        this._status = "starting";
        try {
            // The previous ID stays in place until the service returns a new one, so stop() can still reach it.
            const started = await this._backend.start();
            this._agentId = started.id;
            this._startUnconfirmed = false;
            // A new session reported as idle has not begun yet.
            if (normalizeSessionStatus(started.status) === "idle") {
                this._status = "starting";
                this._ended = false;
            } else this._applyServerStatus(started.status);
            this._finishLifecycle(lifecycle);
            this._emit("started", { agentId: this._agentId, sessionId: this._agentId });
            return this._agentId;
        } catch (error) {
            this._startUnconfirmed = isAmbiguousStart(error);
            this._status = "error";
            this._finishLifecycle(lifecycle);
            this._emit("error", error);
            throw error;
        }
    }

    /** Throw if the previous session is still active. */
    private async _confirmPreviousEnded(id: string): Promise<void> {
        let status: string;
        try {
            status = (await this._backend.getInfo(id)).status ?? "unknown";
        } catch (error) {
            if (isSessionEnded(error)) {
                this._ended = true;
                return;
            }
            // The API rejects a second agent with the same RTC channel and UID, so an RTC start is safe to
            // try. A phone start would dial again.
            if (!this._backend.phone) return;
            throw new V3ValidationError(
                `Could not confirm that session ${id} ended, and starting again would place another call. ` +
                    "Retry, call stop() again, or use a new session handle",
                { cause: error },
            );
        }
        // An idle report doesn't settle anything, so keep the local state that allows stop().
        if (normalizeSessionStatus(status) !== "idle") this._applyServerStatus(status);
        if (this._ended) return;
        throw new V3ValidationError(
            `Session ${id} is still active (${status.toLowerCase()}). Call stop() again, or use a new session handle`,
        );
    }

    /**
     * Request an asynchronous stop. A session that has already ended, or is already stopping, counts as success.
     *
     * If the request fails, the handle keeps its session ID and `stop()` can be called again.
     */
    async stop(): Promise<void> {
        const failedWithoutSession = this._agentId === null && this._status === "error";
        if (this._pendingLifecycle !== undefined || this._ended || this._status === "idle" || failedWithoutSession) {
            throw new Error(`Cannot stop session in ${this._status} state`);
        }

        if (!this._agentId) {
            throw new Error("No session ID available");
        }

        const lifecycle = this._beginLifecycle();
        this._status = "stopping";

        try {
            const stopped = await this._backend.stop(this._agentId);
            const next = normalizeSessionStatus(stopped?.status);
            // Accepted stops finish asynchronously, so anything but a final status means it is still stopping.
            this._applyServerStatus(next === "stopped" || next === "failed" ? next : "stopping");
        } catch (error) {
            if (isSessionEnded(error)) this._applyServerStatus("stopped");
            else if (!isSessionStopping(error)) {
                this._status = "error";
                this._finishLifecycle(lifecycle);
                this._emit("error", error);
                throw error;
            }
        }
        this._finishLifecycle(lifecycle);
        this._emit("stopped", { agentId: this._agentId, sessionId: this._agentId });
    }

    private _activeId(operation: string): string {
        // During a restart the ID still names the previous session.
        if (this._pendingLifecycle !== undefined) throw new Error(`Cannot ${operation} in ${this._status} state`);
        if (this._status !== "running" && this._status !== "starting") {
            throw new Error(`Cannot ${operation} in ${this._status} state`);
        }
        if (!this._agentId) {
            throw new Error("No session ID available");
        }
        return this._agentId;
    }

    /**
     * Speak literal text through the agent's voice without calling the LLM
     * (`POST /sessions/{id}:speak`). Not supported for realtime pipelines.
     * A receipt confirms dispatch; retrying after a timeout may repeat the line.
     *
     * @param text - 1–512 UTF-8 bytes of non-blank text
     * @param options - Busy handling (`interrupt`, `queue` or `drop`) and interruption policy
     */
    async say(text: string, options?: SayOptions): Promise<SessionActionReceipt> {
        return this._backend.speak(this._activeId("say"), text, options);
    }

    /** Alias for {@link say}, matching `POST /sessions/{id}:speak`. */
    async speak(text: string, options?: SayOptions): Promise<SessionActionReceipt> {
        return this.say(text, options);
    }

    /**
     * Send one user message to the running conversation and speak the model's reply
     * (`POST /sessions/{id}:inject`). A receipt confirms dispatch.
     *
     * @param text - Non-blank user message
     * @param options - Busy handling (one policy or per-state rules) and interruption policy
     */
    async inject(text: string, options?: InjectOptions): Promise<SessionActionReceipt> {
        return this._backend.inject(this._activeId("inject"), text, options);
    }

    /**
     * Stop current speech or response generation without ending the session
     * (`POST /sessions/{id}:interrupt`, no body). Use {@link stop} to end the session.
     */
    async interrupt(): Promise<SessionActionReceipt> {
        return this._backend.interrupt(this._activeId("interrupt"));
    }

    /**
     * Read the session's conversation history (`GET /sessions/{id}/history`).
     *
     * Returns user and assistant messages, oldest first, read live from the runtime while the
     * session is running. Replace the previous view on each call rather than appending: the
     * runtime can merge entries and omit older turns. `items` is empty before the first committed
     * message. A session that has stopped returns `409 TaskNotRunning`, and a session started with
     * `data_policy.retention: "none"` returns `403 HistoryDisabled`; both throw `V3Error`.
     *
     * @param options - Per-request options such as `timeoutInSeconds`, `maxRetries` or `abortSignal`
     */
    async history(options?: BaseRequestOptions): Promise<SessionHistory> {
        if (!this._agentId) {
            throw new Error("Cannot read history before the session has started");
        }
        return this._backend.history(this._agentId, options);
    }

    /**
     * The v2 think action has no Platform equivalent. Use {@link inject} to send a user message.
     */
    async think(text: string, options?: ThinkOptions): Promise<ThinkResponse> {
        throw new UnsupportedSessionOperationError("think", "Use inject() to send a user message");
    }

    /**
     * Update the agent configuration at runtime.
     *
     * @param config - Partial configuration to update
     */
    async update(config: AgentConfigUpdate): Promise<void> {
        if (this._status !== "running") {
            throw new Error(`Cannot update in ${this._status} state`);
        }

        if (!this._agentId) {
            throw new Error("No session ID available");
        }

        await this._backend.update(this._agentId, config);
    }

    /**
     * Get the conversation history.
     *
     * @returns The conversation history
     */
    async getHistory(): Promise<ConversationHistory> {
        throw new UnsupportedSessionOperationError("getHistory", "Use history() to read the conversation");
    }

    /**
     * Get turn-by-turn analytics and timing details for this session.
     *
     * @returns The session's conversation turns
     */
    async getTurns(options?: GetTurnsOptions): Promise<ConversationTurns> {
        throw new UnsupportedSessionOperationError("getTurns");
    }

    /**
     * Get all turn analytics pages for this session.
     *
     * For very long sessions, prefer processing pages with `getTurns()` to avoid
     * holding all turn data in memory at once.
     */
    async getAllTurns(options?: Omit<GetTurnsOptions, "page_index">): Promise<ConversationTurns> {
        throw new UnsupportedSessionOperationError("getAllTurns");
    }

    /**
     * Get the current session info.
     *
     * @returns The session info
     */
    async getInfo(): Promise<SessionInfo> {
        if (!this._agentId) {
            throw new Error("No session ID available");
        }

        const id = this._agentId;
        const lifecycle = this._lifecycleRevision;
        const read = ++this._infoReadRevision;
        const info = await this._backend.getInfo(id);
        if (
            this._pendingLifecycle !== undefined ||
            lifecycle !== this._lifecycleRevision ||
            read !== this._infoReadRevision ||
            id !== this._agentId
        )
            return info;
        if (info.status) this._applyServerStatus(info.status);
        return info;
    }

    /**
     * Register an event handler.
     *
     * @param event - The event type
     * @param handler - The event handler
     */
    on<T = unknown>(event: AgentSessionEvent, handler: AgentSessionEventHandler<T>): void {
        if (!this._eventHandlers.has(event)) {
            this._eventHandlers.set(event, new Set());
        }
        this._eventHandlers.get(event)?.add(handler as AgentSessionEventHandler);
    }

    /**
     * Unregister an event handler.
     *
     * @param event - The event type
     * @param handler - The event handler
     */
    off<T = unknown>(event: AgentSessionEvent, handler: AgentSessionEventHandler<T>): void {
        const handlers = this._eventHandlers.get(event);
        if (handlers) {
            handlers.delete(handler as AgentSessionEventHandler);
        }
    }

    /**
     * Emit an event to all registered handlers.
     */
    private _emit<T>(event: AgentSessionEvent, data: T): void {
        const handlers = this._eventHandlers.get(event);
        if (handlers) {
            for (const handler of handlers) {
                try {
                    handler(data);
                } catch (err) {
                    this._warn(
                        `Unhandled error in '${event}' event handler: ${err instanceof Error ? err.message : String(err)}`,
                    );
                }
            }
        }
    }
}

function _parseNumericUid(uid: string, label: string): number {
    if (!/^\d+$/.test(uid)) {
        throw new Error(`${label} must be a numeric RTC UID when auto-generating a ConvoAI token`);
    }
    return Number(uid);
}
