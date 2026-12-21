import { expect, vi } from "vitest";
import { AgoraClient } from "../../../src/AgoraPoolClient.js";
import { Area } from "../../../src/core/domain/index.js";

export function createClient(area: Area = Area.US) {
    const start = vi.fn(
        (_body: Record<string, any>) =>
            new Response(JSON.stringify({ agent_session_id: "session-id", create_ts: 1, status: "running" }), {
                status: 201,
            }),
    );
    const client = new AgoraClient({
        appId: "a".repeat(32),
        appCertificate: "b".repeat(32),
        area,
        // The CN region has no default host.
        ...(area === Area.CN && { v3: { baseUrl: "https://cn.example" } }),
        fetch: async (url, init) => {
            expect(init?.method).toBe("POST");
            expect(String(url)).toMatch(/\/sessions\/ephemeral$/);
            return start(JSON.parse(String(init?.body)));
        },
    });
    return { client, start };
}
