import { expect, it, vi } from "vitest";
import { AgentSession, AgoraClient, Area } from "../../../src/index.js";

function setup(status: string) {
    const requests: string[] = [];
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push(`${init?.method} ${new URL(String(input)).pathname}`);
        return Response.json(
            status === "missing"
                ? { reason: "TaskNotFound", detail: "unknown session" }
                : { agent_session_id: "run", status, create_ts: 1 },
            { status: status === "missing" ? 404 : 200 },
        );
    });
    const client = new AgoraClient({ area: Area.US, appId: "app", authToken: "token", fetch });
    return { client, requests };
}

it("retrieves and controls an existing run from a fresh client", async () => {
    const { client, requests } = setup("RUNNING");
    const session = await AgentSession.get(client, "run");
    expect(session.id).toBe("run");
    expect(session.status).toBe("running");
    await session.update({ token: "renewed" });
    await session.stop();
    const path = "/conversational-ai/v1/projects/app/sessions/run";
    expect(requests).toEqual([`GET ${path}`, `PATCH ${path}`, `POST ${path}:stop`]);
});

it.each([
    ["STOPPED", "stopped"],
    ["FAILED", "error"],
])("keeps %s sessions read-only", async (status, expected) => {
    const { client, requests } = setup(status);
    const session = await AgentSession.get(client, "run");
    expect(session.status).toBe(expected);
    await expect(session.start()).rejects.toThrow("retrieved");
    await expect(session.stop()).rejects.toThrow();
    await expect(session.update({ token: "renewed" })).rejects.toThrow();
    expect(requests).toHaveLength(1);
    expect((await session.getInfo()).status).toBe(status);
});

it("propagates missing sessions", async () => {
    const { client } = setup("missing");
    await expect(AgentSession.get(client, "run")).rejects.toMatchObject({ statusCode: 404 });
});
