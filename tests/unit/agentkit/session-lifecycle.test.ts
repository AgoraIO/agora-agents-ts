import { describe, expect, it, vi } from "vitest";
import {
    Agent,
    AgentSession,
    AgoraClient,
    Area,
    isKnownAgentSessionStatus,
    type KnownAgentSessionStatus,
    V3ValidationError,
} from "../../../src/index.js";

type Step = { body?: unknown; status?: number } | Error;
const run = (status: string, id = "run-1"): Step => ({
    body: { agent_session_id: id, status, create_ts: 1 },
    status: 201,
});
const failure = (status: number, reason: string): Step => ({ status, body: { reason, detail: reason } });
const offline = () => new TypeError("fetch failed");

/** Each request consumes one step, so an unexpected request fails the test. */
function setup(...steps: Step[]) {
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const step = steps.shift();
        if (!step) throw new Error(`Unexpected request: ${init?.method} ${String(input)}`);
        if (step instanceof Error) throw step;
        return new Response(JSON.stringify(step.body ?? {}), {
            status: step.status ?? 200,
            headers: { "Content-Type": "application/json" },
        });
    });
    const client = new AgoraClient({ area: Area.US, appId: "app", customerId: "id", customerSecret: "secret", fetch });
    const calls = () =>
        fetch.mock.calls.map(
            ([url, init]) => `${init?.method} ${String(url).replace(/^.*\/projects\/app\/sessions/, "")}`,
        );
    return { client, fetch, calls };
}
const rtc = (client: AgoraClient, extra = {}) =>
    new Agent({ client }).createSession({ channel: "room", agentUid: "1", remoteUids: ["2"], ...extra });
const phone = (client: AgoraClient, extra = {}) =>
    new Agent({ client }).call({ from: "7c9e6679-7425-40de-944b-e07fc1f90ae7", to: "+12025550123", ...extra });
const START = "POST /ephemeral";
const STOP = "POST /run-1:stop";
const GET = "GET /run-1";

describe("stop", () => {
    it.each([
        ["running", 200, "stopping", "stopping"],
        ["running", 200, "stopped", "stopped"],
        ["starting", 200, "stopping", "stopping"],
        ["draining", 200, "stopping", "stopping"],
    ])("follows the response (%s, %s %s)", async (started, code, replied, expected) => {
        const { client } = setup(run(started), { status: code, body: { status: replied } });
        const session = rtc(client);
        const stopped = vi.fn();
        session.on("stopped", stopped);
        await session.start();
        await session.stop();
        expect(session.status).toBe(expected);
        expect(stopped).toHaveBeenCalledOnce();
    });

    it.each([
        [404, "TaskNotFound", "stopped"],
        [409, "TaskNotRunning", "stopped"],
        [409, "TaskConflict", "stopping"],
    ])("resolves on %s %s", async (code, reason, expected) => {
        const { client } = setup(run("running"), failure(code, reason), failure(code, reason));
        const session = rtc(client);
        const [stopped, error] = [vi.fn(), vi.fn()];
        session.on("stopped", stopped);
        session.on("error", error);
        await session.start();
        await session.stop();
        expect(session.status).toBe(expected);
        expect(stopped).toHaveBeenCalledOnce();
        expect(error).not.toHaveBeenCalled();
        await expect(client.stopAgent("run-1")).resolves.toBeUndefined();
    });

    it.each([
        ["504", failure(504, "TaskOperationTimeout")],
        ["429", failure(429, "ConcurrencyLimitExceeded")],
        ["a route 404", failure(404, "NotFound")],
        ["a network error", offline()],
        ["an abort", new DOMException("Aborted", "AbortError") as unknown as Error],
    ])("stays retryable after %s", async (_name, step) => {
        const { client, calls } = setup(run("running"), step, { body: { status: "stopping" } });
        const session = rtc(client);
        await session.start();
        await expect(session.stop()).rejects.toThrow();
        expect([session.status, session.id]).toEqual(["error", "run-1"]);
        await session.stop();
        expect(session.status).toBe("stopping");
        expect(calls()).toEqual([START, STOP, STOP]);
    });

    it("refuses to stop a session that never started or already ended", async () => {
        const { client } = setup(run("running"), { body: { status: "stopped" } });
        const session = rtc(client);
        await expect(session.stop()).rejects.toThrow("idle state");
        await session.start();
        await session.stop();
        await expect(session.stop()).rejects.toThrow("stopped state");
    });
});

describe("start after an earlier session", () => {
    const stopFailed = failure(504, "TaskOperationTimeout");
    const stopping: Step = { body: { status: "stopping" } };

    it("starts without an extra request once the session is known to have ended", async () => {
        const { client, calls } = setup(run("running"), { body: { status: "stopped" } }, run("running", "run-2"));
        const session = rtc(client);
        await session.start();
        await session.stop();
        expect(await session.start()).toBe("run-2");
        expect(calls()).toEqual([START, STOP, START]);
    });

    it.each([
        ["stopping", stopping, { body: { status: "stopped" } }],
        ["stopping", stopping, { body: { status: "FAILED" } }],
        ["error", stopFailed, failure(404, "TaskNotFound")],
    ] as [string, Step, Step][])("checks a session left %s and starts when it ended", async (local, stop, info) => {
        const { client, calls } = setup(run("running"), stop, info, run("running", "run-2"));
        const session = rtc(client);
        await session.start();
        await session.stop().catch(() => {});
        expect(session.status).toBe(local);
        expect(await session.start()).toBe("run-2");
        expect(session.id).toBe("run-2");
        expect(calls()).toEqual([START, STOP, GET, START]);
    });

    it.each(["running", "stopping", "draining", "idle"])("refuses while it is still %s", async (status) => {
        const { client, calls } = setup(run("running"), stopFailed, { body: { status } }, stopping);
        const session = rtc(client);
        await session.start();
        await expect(session.stop()).rejects.toThrow();
        const error = await session.start().catch((e: unknown) => e);
        expect(error).toBeInstanceOf(V3ValidationError);
        expect(String(error)).toMatch(/run-1.*stop\(\).*new session handle/);
        await session.stop();
        expect(calls()).toEqual([START, STOP, GET, STOP]);
    });

    it("lets the API decide for RTC when the check fails", async () => {
        const conflict = failure(409, "TaskConflict");
        const { client, calls } = setup(run("running"), stopFailed, offline(), conflict, stopping);
        const session = rtc(client);
        await session.start();
        await expect(session.stop()).rejects.toThrow();
        await expect(session.start()).rejects.toMatchObject({ statusCode: 409 });
        expect(session.id).toBe("run-1");
        await session.stop();
        expect(calls()).toEqual([START, STOP, GET, START, STOP]);
    });

    it("never redials when the check fails for a phone session", async () => {
        const { client, calls } = setup(run("running"), stopFailed, offline(), stopping);
        const session = phone(client);
        await session.start();
        await expect(session.stop()).rejects.toThrow();
        await expect(session.start()).rejects.toThrow("place another call");
        await session.stop();
        expect(calls()).toEqual([START, STOP, GET, STOP]);
    });

    it("leaves new handles alone", async () => {
        const { client, calls } = setup(run("running"), stopFailed, run("running", "run-2"));
        const session = rtc(client);
        await session.start();
        await expect(session.stop()).rejects.toThrow();
        expect(await rtc(client).start()).toBe("run-2");
        expect(calls()).toEqual([START, STOP, START]);
    });

    it("refuses a second start while the check is in flight", async () => {
        const { client } = setup(run("running"), stopping, { body: { status: "stopped" } }, run("running", "run-2"));
        const session = rtc(client);
        await session.start();
        await session.stop();
        const first = session.start();
        await expect(session.start()).rejects.toThrow("Cannot start");
        await expect(session.stop()).rejects.toThrow("Cannot stop");
        expect(await first).toBe("run-2");
    });
});

describe("first start with an unknown outcome", () => {
    it.each([
        ["504", failure(504, "TaskOperationTimeout")],
        ["a network error", offline()],
        ["an abort", new DOMException("Aborted", "AbortError") as unknown as Error],
        ["a 201 without an ID", { status: 201, body: {} }],
    ] as [string, Step][])("retries RTC but not an unkeyed call after %s", async (_name, step) => {
        const web = setup(step, run("running"));
        const session = rtc(web.client);
        await expect(session.start()).rejects.toThrow();
        expect(session.id).toBeNull();
        expect(await session.start()).toBe("run-1");

        const dial = setup(step);
        const call = phone(dial.client);
        await expect(call.start()).rejects.toThrow();
        await expect(call.start()).rejects.toThrow(/List sessions.*idempotencyKey/);
        expect(dial.calls()).toEqual([START]);
    });

    it("reuses the idempotency key when a keyed call is retried", async () => {
        const { client, fetch } = setup(offline(), run("running"));
        const call = phone(client, { idempotencyKey: "call-1" });
        await expect(call.start()).rejects.toThrow();
        expect(await call.start()).toBe("run-1");
        const sent = fetch.mock.calls.map(([, init]) => new Headers(init?.headers).get("Idempotency-Key"));
        expect(sent).toEqual(["call-1", "call-1"]);
        await expect(call.start()).rejects.toThrow("running state");
    });

    it("lets a rejected call start again", async () => {
        const { client } = setup(failure(503, "ResourceAllocationFailed"), run("running"));
        const call = phone(client);
        await expect(call.start()).rejects.toMatchObject({ statusCode: 503 });
        expect(await call.start()).toBe("run-1");
    });
});

describe("start response", () => {
    it("keeps the ID and raw value of an unknown status", async () => {
        const { client } = setup(run("queued"), { body: { status: "stopping" } });
        const session = rtc(client);
        expect(await session.start()).toBe("run-1");
        expect(session.status).toBe("queued");
        await expect(session.start()).rejects.toThrow("queued state");
        await session.stop();
        expect(session.status).toBe("stopping");
    });

    it("keeps the ID when status or create_ts is missing", async () => {
        const { client } = setup({ status: 201, body: { agent_session_id: "run-1" } });
        const session = rtc(client);
        expect(await session.start()).toBe("run-1");
        expect(session.status).toBe("running");
    });

    it("treats a failed start as ended", async () => {
        const { client, calls } = setup(run("failed"), run("running", "run-2"));
        const session = rtc(client);
        expect(await session.start()).toBe("run-1");
        expect([session.status, session.id]).toEqual(["error", "run-1"]);
        await expect(session.stop()).rejects.toThrow("error state");
        expect(await session.start()).toBe("run-2");
        expect(calls()).toEqual([START, START]);
    });

    it("exposes unknown statuses on retrieved handles", async () => {
        const { client } = setup({ body: { status: "queued" } }, { body: { status: "stopped" } });
        const session = await AgentSession.get(client, "run-1");
        expect(session.status).toBe("queued");
        await session.stop();
        expect(session.status).toBe("stopped");
    });

    it("supports exhaustive checks on known statuses", () => {
        const label = (status: KnownAgentSessionStatus): string => {
            switch (status) {
                case "idle":
                case "starting":
                case "running":
                case "stopping":
                    return "open";
                case "stopped":
                case "error":
                    return "closed";
                default:
                    return status satisfies never;
            }
        };
        const { client } = setup();
        const { status } = rtc(client);
        expect(isKnownAgentSessionStatus(status) && label(status)).toBe("open");
        expect(isKnownAgentSessionStatus("queued")).toBe(false);
    });
});

describe("server idle", () => {
    it("is a starting session that can be stopped but not started again", async () => {
        const { client, calls } = setup(run("idle"), { body: { status: "idle" } }, { body: { status: "stopping" } });
        const session = rtc(client);
        expect(session.status).toBe("idle");
        await session.start();
        expect(session.status).toBe("starting");
        await session.getInfo();
        expect(session.status).toBe("starting");
        await expect(session.start()).rejects.toThrow("starting");
        await session.stop();
        expect(session.status).toBe("stopping");
        expect(calls()).toEqual([START, GET, STOP]);
    });

    it("applies to retrieved handles", async () => {
        const { client } = setup({ body: { status: "idle" } }, { body: { status: "stopped" } });
        const session = await AgentSession.get(client, "run-1");
        expect(session.status).toBe("starting");
        await session.stop();
        expect(session.status).toBe("stopped");
    });

    it("leaves early actions and updates to the API", async () => {
        const { client, calls } = setup(run("idle"), {}, {}, {}, failure(409, "TaskNotRunning"));
        const session = rtc(client);
        await session.start();
        await session.say("Hi");
        await session.inject("Hi");
        await session.interrupt();
        await expect(session.update({ messages: [] })).rejects.toMatchObject({ reason: "TaskNotRunning" });
        expect(calls().at(-1)).toBe("PATCH /run-1");
        expect(session.status).toBe("starting");
    });
});

describe("user IDs", () => {
    it.each([
        [1002, 1001, "1002", "1001"],
        ["1002", "1001", "1002", "1001"],
        ["0042", "007", "42", "7"],
        [0, 1001, "0", "1001"],
        [undefined, 1001, undefined, "1001"],
        ["agent-bot", "user-01", "agent-bot", "user-01"],
    ])("sends %s and %s as strings", async (agentUid, remoteUid, uid, subscriber) => {
        const { client, fetch } = setup(run("running"));
        await rtc(client, { agentUid, remoteUids: [remoteUid] }).start();
        const { transport } = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
        expect(transport.uid).toBe(uid);
        expect(transport.subscribe_uids).toEqual([subscriber]);
    });
});
