import { describe, expect, test } from "vitest";
import { Agent } from "../../../src/agentkit/Agent.js";
import { OpenAI } from "../../../src/agentkit/vendors/llm.js";
import { OpenAITTS } from "../../../src/agentkit/vendors/tts.js";
import { createClient } from "./session-client.js";

describe("legacy pipeline IDs", () => {
    test.each(["agent", "session", "both"])("rejects an ID on %s before dispatch", async (source) => {
        for (const stages of [0, 1, 2]) {
            const { client, start } = createClient();
            let agent = new Agent({ client, ...(source === "session" ? {} : { pipelineId: "studio-id" }) });
            if (stages > 0) agent = agent.withLlm(new OpenAI({ model: "gpt-4o-mini" }));
            if (stages > 1) agent = agent.withTts(new OpenAITTS({ voice: "alloy" }));
            await expect(async () =>
                agent
                    .createSession({
                        channel: "test",
                        token: "rtc",
                        agentUid: "1",
                        remoteUids: ["100"],
                        ...(source === "agent" ? {} : { pipelineId: "override" }),
                    })
                    .start(),
            ).rejects.toThrow(/pipelineId/);
            expect(start).not.toHaveBeenCalled();
        }
    });
});
