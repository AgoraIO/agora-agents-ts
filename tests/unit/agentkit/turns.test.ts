import { describe, expect, expectTypeOf, test, vi } from "vitest";
import type { ConversationSessionTurn } from "../../../src/agentkit/types.js";
import type * as Agora from "../../../src/api/index.js";
import { Agent, AgoraClient, Area } from "../../../src/index.js";

const cases: { name: string; end: Agora.GetTurnsAgentsResponse.Turns.Item.End }[] = [
    { name: "normal completion", end: { type: "ok", metadata: { playback_duration_ms: 300 } } },
    {
        name: "interrupted playback",
        end: {
            type: "interrupted",
            metadata: {
                playback_duration_ms: 120,
                intended_playback_duration_ms: 300,
                caused_by: "start_of_speech",
            },
        },
    },
    {
        name: "zero durations",
        end: { type: "interrupted", metadata: { playback_duration_ms: 0, intended_playback_duration_ms: 0 } },
    },
    { name: "legacy response", end: { type: "interrupted", metadata: { caused_by: "api_interrupt" } } },
];

describe("turn playback metadata", () => {
    test("exposes optional intended duration through generated and AgentKit types", () => {
        expectTypeOf<
            Agora.GetTurnsAgentsResponse.Turns.Item.End.Metadata["intended_playback_duration_ms"]
        >().toEqualTypeOf<number | undefined>();
        expectTypeOf<
            NonNullable<NonNullable<ConversationSessionTurn["end"]>["metadata"]>
        >().toEqualTypeOf<Agora.GetTurnsAgentsResponse.Turns.Item.End.Metadata>();
    });

    test.each(cases)("accepts $name in generated playback metadata", ({ end }) => {
        const turn: ConversationSessionTurn = { turn_id: 1, end };
        expect(turn.end?.metadata).toEqual(end.metadata);
    });

    test("v3 rejects playback reads without calling legacy routes", async () => {
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockResolvedValue(
                new Response(JSON.stringify({ agent_session_id: "session", status: "RUNNING", create_ts: 1 })),
            );
        const client = new AgoraClient({
            area: Area.US,
            appId: "0".repeat(32),
            appCertificate: "1".repeat(32),
            fetch: fetchMock,
        });
        const session = new Agent({ client }).createSession({
            channel: "test",
            token: "rtc-token",
            agentUid: "1",
            remoteUids: ["100"],
        });
        await session.start();
        await expect(session.getTurns()).rejects.toThrow(/not supported/);
        await expect(session.getAllTurns()).rejects.toThrow(/not supported/);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
