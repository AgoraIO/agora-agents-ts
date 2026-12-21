import { describe, expect, expectTypeOf, it, vi } from "vitest";
import {
    Agent,
    AgentSession,
    AgoraClient,
    Area,
    type HistoryMessage,
    type SessionHistory,
    type SessionStatus,
    V3Error,
} from "../../../src/index.js";
import type * as V3Index from "../../../src/v3/index.js";
import type * as V3 from "../../../src/v3/types.js";

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", "Agora-Request-Id": "req-history", ...headers },
    });
function setup(replies: Response[] = []) {
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => replies.shift() ?? reply({}));
    const client = new AgoraClient({ area: Area.US, appId: "app", customerId: "id", customerSecret: "secret", fetch });
    return { client, fetch };
}
const call = (fetch: ReturnType<typeof vi.fn>, i = 0) => ({
    url: String(fetch.mock.calls[i][0]),
    init: fetch.mock.calls[i][1] as RequestInit,
});
const header = (init: RequestInit, name: string) => new Headers(init.headers).get(name);
const base = "https://preview.ai.agora.io/conversational-ai/v1/projects/app";
const id = "a".repeat(32);
const session = (extra: Record<string, unknown> = {}) => ({
    agent_session_id: id,
    status: "running",
    create_ts: 1737111452,
    start_ts: 1737111452,
    stop_ts: null,
    failure: null,
    ...extra,
});
/** A running conversation: greeting, a voice turn, a `:speak` line and an `:inject` turn. */
const conversation = {
    agent_session_id: id,
    status: "running",
    start_ts: 1737111452,
    items: [
        { role: "assistant", content: "Hi, how can I help?", turn_id: 1, speech_started_ms: 1737111452900 },
        {
            role: "user",
            content: "Is my order ready?",
            turn_id: 2,
            speech_started_ms: 1737111454100,
            speech_ended_ms: 1737111455500,
            audio_processing_delay_ms: 38,
        },
        { role: "assistant", content: "Let me check.", turn_id: 2 },
        { role: "assistant", content: "Your order is ready.", turn_id: 3 },
        { role: "user", content: "At the downtown store.", turn_id: 4 },
        { role: "assistant", content: "It is waiting at the downtown counter.", turn_id: 4 },
    ],
} satisfies SessionHistory;

describe("sessions.history", () => {
    it("reads GET /sessions/{id}/history and decodes greeting, voice, :speak and :inject turns", async () => {
        const { client, fetch } = setup([reply(conversation, 200, { "Cache-Control": "no-store" })]);
        const { data, rawResponse } = await client.sessions.history({ agentSessionId: id }).withRawResponse();

        expect(data).toEqual(conversation);
        expect(call(fetch).url).toBe(`${base}/sessions/${id}/history`);
        expect(call(fetch).init.method).toBe("GET");
        expect(call(fetch).init.body).toBeUndefined();
        expect(header(call(fetch).init, "Authorization")).toMatch(/^Basic /);
        expect(rawResponse.headers.get("Cache-Control")).toBe("no-store");
        expect(rawResponse.headers.get("Agora-Request-Id")).toBe("req-history");

        expect(data.start_ts).toBe(1737111452);
        expect(data.items.map((item) => item.role)).toEqual([
            "assistant",
            "user",
            "assistant",
            "assistant",
            "user",
            "assistant",
        ]);
        const [greeting, voice, voiceReply, spoken, injected] = data.items;
        expect(greeting.speech_ended_ms).toBeUndefined();
        expect(greeting).not.toHaveProperty("audio_processing_delay_ms");
        expect(voice).toMatchObject({ speech_started_ms: 1737111454100, speech_ended_ms: 1737111455500 });
        expect(voice.audio_processing_delay_ms).toBe(38);
        expect(voiceReply).not.toHaveProperty("speech_started_ms");
        expect(spoken.content).toBe("Your order is ready.");
        expect(injected).toEqual({ role: "user", content: "At the downtown store.", turn_id: 4 });
    });

    it("uses the project override and per-request options without retrying a 2xx", async () => {
        const { client, fetch } = setup([reply({ ...conversation, items: [] })]);
        await client.sessions.history(
            { appid: "other", agentSessionId: id },
            { headers: { "X-Trace": "t1" }, timeoutInSeconds: 5 },
        );
        expect(call(fetch).url).toBe(
            `https://preview.ai.agora.io/conversational-ai/v1/projects/other/sessions/${id}/history`,
        );
        expect(header(call(fetch).init, "X-Trace")).toBe("t1");
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("encodes the session ID as a single path segment", async () => {
        const { client, fetch } = setup([reply({ ...conversation, items: [] })]);
        await client.sessions.history({ agentSessionId: "a/b c" });
        expect(call(fetch).url).toBe(`${base}/sessions/a%2Fb%20c/history`);
    });

    it("returns an empty items array before the first committed message", async () => {
        const empty = { agent_session_id: id, status: "running", start_ts: 1737111452, items: [] };
        const { client } = setup([reply(empty)]);
        const history = await client.sessions.history({ agentSessionId: id });
        expect(history.items).toEqual([]);
        expect(Array.isArray(history.items)).toBe(true);
    });

    it("accepts a measured audio processing delay of 0 and omitted timing fields", async () => {
        const { client } = setup([
            reply({
                agent_session_id: id,
                status: "running",
                items: [
                    { role: "user", content: "Hello", audio_processing_delay_ms: 0 },
                    { role: "assistant", content: "Hi" },
                ],
            }),
        ]);
        const history = await client.sessions.history({ agentSessionId: id });
        expect(history.start_ts).toBeUndefined();
        expect(history.items[0].audio_processing_delay_ms).toBe(0);
        expect(history.items[0].turn_id).toBeUndefined();
        expect(history.items[1]).toEqual({ role: "assistant", content: "Hi" });
    });

    it.each(["running", "stopped", "failed"] as const)(
        "decodes status %s (terminal states are forward-compatible with retained history)",
        async (status) => {
            const { client } = setup([reply({ ...conversation, status })]);
            const history = await client.sessions.history({ agentSessionId: id });
            expect(history.status).toBe(status);
            expectTypeOf(history.status).toEqualTypeOf<SessionStatus>();
        },
    );

    it("keeps unknown additive response fields from later releases", async () => {
        const additive = {
            ...conversation,
            stop_ts: 1737111600,
            retention: { expires_ts: 1739703452 },
            items: [{ role: "user", content: "Hi", turn_id: 1, channel_uid: "42", language: "en-US" }],
        };
        const { client } = setup([reply(additive)]);
        const history = await client.sessions.history({ agentSessionId: id });
        expect(history).toEqual(additive);
        expect((history as Record<string, unknown>).stop_ts).toBe(1737111600);
        expect((history.items[0] as Record<string, unknown>).language).toBe("en-US");
    });

    it.each([
        [403, "HistoryDisabled", "This session does not allow history retrieval."],
        [404, "TaskNotFound", "No accessible session remains in this project. An erased session can also return 404."],
        [409, "TaskNotRunning", "This view is available only while the session is running."],
    ] as const)("raises V3Error for %i %s with request ID, detail and reason", async (status, reason, detail) => {
        const { client, fetch } = setup([reply({ reason, detail }, status, { "Agora-Request-Id": `req-${status}` })]);
        const error = await client.sessions.history({ agentSessionId: id }, { maxRetries: 3 }).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(V3Error);
        expect(error).toMatchObject({ statusCode: status, reason, detail, requestId: `req-${status}` });
        expect((error as V3Error).body).toEqual({ reason, detail });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("types the response with the Platform schema", () => {
        expectTypeOf<V3.SessionHistory>().toEqualTypeOf<SessionHistory>();
        expectTypeOf<V3Index.SessionHistory>().toEqualTypeOf<SessionHistory>();
        expectTypeOf<V3Index.HistoryMessage>().toEqualTypeOf<HistoryMessage>();
        expectTypeOf<SessionHistory["status"]>().toEqualTypeOf<SessionStatus>();
        expectTypeOf<SessionHistory["start_ts"]>().toEqualTypeOf<number | undefined>();
        expectTypeOf<SessionHistory["items"]>().toEqualTypeOf<HistoryMessage[]>();
        expectTypeOf<HistoryMessage["role"]>().toEqualTypeOf<"user" | "assistant">();
        expectTypeOf<HistoryMessage["audio_processing_delay_ms"]>().toEqualTypeOf<number | undefined>();
        expectTypeOf<V3.ErrorReason>().toMatchTypeOf<string>();
        expectTypeOf<"HistoryDisabled">().toMatchTypeOf<V3.ErrorReason>();
    });
});

describe("AgentSession.history", () => {
    it("delegates to sessions.history for the active session", async () => {
        const { client, fetch } = setup([reply(session(), 201), reply(conversation)]);
        const handle = new Agent({ client }).createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] });
        await handle.start();
        const history = await handle.history({ headers: { "X-Trace": "t2" } });
        expect(history).toEqual(conversation);
        expect(call(fetch, 1).url).toBe(`${base}/sessions/${id}/history`);
        expect(call(fetch, 1).init.method).toBe("GET");
        expect(header(call(fetch, 1).init, "X-Trace")).toBe("t2");
    });

    it("reads history for a session retrieved by ID", async () => {
        const { client, fetch } = setup([reply(session()), reply(conversation)]);
        const retrieved = await AgentSession.get(client, "run");
        await expect(retrieved.history()).resolves.toEqual(conversation);
        expect(call(fetch, 1).url).toBe(`${base}/sessions/run/history`);
    });

    it("rejects before the session starts without sending a request", async () => {
        const { client, fetch } = setup();
        const handle = new Agent({ client }).createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] });
        await expect(handle.history()).rejects.toThrow("before the session has started");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("leaves liveness to the server after stop and surfaces 409 TaskNotRunning", async () => {
        const { client, fetch } = setup([
            reply(session(), 201),
            reply(session({ status: "stopped", stop_ts: 1737111500 })),
            reply(
                { reason: "TaskNotRunning", detail: "This view is available only while the session is running." },
                409,
            ),
        ]);
        const handle = new Agent({ client }).createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] });
        await handle.start();
        await handle.stop();
        const error = await handle.history().catch((e: unknown) => e);
        expect(error).toBeInstanceOf(V3Error);
        expect(error).toMatchObject({ statusCode: 409, reason: "TaskNotRunning", requestId: "req-history" });
        expect(call(fetch, 2).url).toBe(`${base}/sessions/${id}/history`);
    });

    it("keeps the v2 getHistory() unsupported and points to history()", async () => {
        const { client } = setup();
        const handle = new Agent({ client }).createSession({ channel: "room", agentUid: "1", remoteUids: ["2"] });
        await expect(handle.getHistory()).rejects.toThrow("Use history()");
    });
});
