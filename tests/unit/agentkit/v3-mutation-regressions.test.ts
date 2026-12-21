import { describe, expect, it, vi } from "vitest";
import { savePatch } from "../../../src/agentkit/v3.js";
import {
    Agent,
    AgoraClient,
    Area,
    AresSTT,
    MiniMaxTTS,
    OpenAI,
    PreconditionFailedError,
    SavedAgent,
} from "../../../src/index.js";
import type * as V3 from "../../../src/v3/types.js";

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json", ETag: '"1"', "Agora-Request-Id": "req-mut", ...headers },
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
const body = (fetch: ReturnType<typeof vi.fn>, i = 0) => JSON.parse(call(fetch, i).init.body as string);
const base = "https://agents.api.agora.io/v1/projects/app";
const stale = () => reply({ detail: "stale etag", reason: "PreconditionFailed" }, 412);

// TS-12: PreconditionFailedError.latest() must reload the exact resource that failed.
describe("PreconditionFailedError.latest() reload path", () => {
    it("reloads the same agent with GET and returns the latest agent", async () => {
        const latest = { agent_id: "a1", agent_name: "Latest", create_ts: 1, update_ts: 2 };
        const { client, fetch } = setup([stale(), reply(latest, 200, { ETag: '"v2"' })]);
        const error = await client.agents.update({ id: "a1", ifMatch: '"v1"', instructions: "x" }).catch((e) => e);
        expect(error).toBeInstanceOf(PreconditionFailedError);
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(call(fetch, 0).init.method).toBe("PATCH");

        expect(await error.latest()).toEqual(latest);
        expect(fetch).toHaveBeenCalledTimes(2);
        const reload = call(fetch, 1);
        expect(reload.init.method).toBe("GET");
        expect(reload.url).toBe(`${base}/agents/a1`);
        expect(reload.init.body ?? undefined).toBeUndefined();
        const headers = new Headers(reload.init.headers);
        expect(headers.get("If-Match")).toBeNull();
        expect(headers.get("If-None-Match")).toBeNull();
    });

    it("reloads the owning secret set when a secret key write fails its precondition", async () => {
        const set = { name: "prod", keys: ["openai"], create_ts: 1, update_ts: 2 };
        const { client, fetch } = setup([stale(), reply(set)]);
        const error = await client.secrets
            .setKey({ name: "prod", key: "openai", ifMatch: '"v1"', value: "sk-new" } as never)
            .catch((e) => e);
        expect(error).toBeInstanceOf(PreconditionFailedError);
        expect(call(fetch, 0).url).toBe(`${base}/secrets/prod/keys/openai`);
        expect(await error.latest()).toEqual(set);
        expect(call(fetch, 1).init.method).toBe("GET");
        expect(call(fetch, 1).url).toBe(`${base}/secrets/prod`);
    });

    it("reloads the same secret set and number after a stale update", async () => {
        const set = { name: "prod", keys: [], create_ts: 1 };
        const secrets = setup([stale(), reply(set)]);
        const secretError = await secrets.client.secrets
            .update({ name: "prod", ifMatch: '"v1"' } as never)
            .catch((e) => e);
        expect(await secretError.latest()).toEqual(set);
        expect(call(secrets.fetch, 1).url).toBe(`${base}/secrets/prod`);

        const number = { number_id: "n1", number: "+12025550123", create_ts: 1 };
        const numbers = setup([stale(), reply(number)]);
        const numberError = await numbers.client.numbers.update({ id: "n1", ifMatch: '"v1"' } as never).catch((e) => e);
        expect(numberError).toBeInstanceOf(PreconditionFailedError);
        expect(await numberError.latest()).toEqual(number);
        expect(call(numbers.fetch, 1).init.method).toBe("GET");
        expect(call(numbers.fetch, 1).url).toBe(`${base}/numbers/n1`);
    });
});

// The v3 API rejects "fields": null on PATCH /agents/{id}; managed credentials are {"mode":"managed"}.
describe("managed credentials on SavedAgent.update", () => {
    const byokSnapshot = {
        agent_id: "a1",
        agent_name: "Support",
        create_ts: 1,
        update_ts: 2,
        instructions: "Old",
        pipeline: {
            mode: "cascaded",
            asr: { vendor: "deepgram", credential: { mode: "byok", api_key_source: "secret" } },
            llm: { vendor: "openai", style: "openai", model: "gpt-4o", credential: { mode: "byok" } },
            tts: { vendor: "elevenlabs", credential: { mode: "byok" } },
        },
    };
    const managedAgent = (client: AgoraClient) =>
        new Agent({ client, instructions: "New" })
            .withStt(new AresSTT({}))
            .withLlm(new OpenAI({ model: "gpt-4o-mini" }))
            .withTts(new MiniMaxTTS({ model: "speech-2.6-turbo", voiceId: "English_captivating_female1" }));

    it("sends {mode: managed} without fields for ASR, LLM and TTS", async () => {
        const { client, fetch } = setup([reply(byokSnapshot), reply(byokSnapshot), reply(byokSnapshot)]);
        const saved = await SavedAgent.get(client, "a1");
        await saved.update(managedAgent(client));
        const patchIndex = fetch.mock.calls.findIndex(([, init]) => init?.method === "PATCH");
        expect(patchIndex).toBeGreaterThan(0);
        expect(call(fetch, patchIndex).url).toBe(`${base}/agents/a1`);
        const patch = body(fetch, patchIndex);
        for (const stage of ["asr", "llm", "tts"]) {
            expect(patch.pipeline[stage].credential).toEqual({ mode: "managed" });
        }
        expect(JSON.stringify(patch)).not.toContain('"fields":null');
        expect(new Headers(call(fetch, patchIndex).init.headers).get("If-Match")).toBe('"1"');
    });

    it.each(["asr", "llm", "tts", "mllm", "avatar"])("omits fields on a managed %s credential", (stage) => {
        const mode = stage === "mllm" ? "realtime" : "cascaded";
        const previous = {
            agent_id: "a1",
            agent_name: "Support",
            pipeline: { mode, [stage]: { vendor: "old", credential: { mode: "byok", has_api_key: true } } },
        } as unknown as V3.AgentResponse;
        for (const credential of [{ mode: "managed" }, { mode: "managed", fields: { api_key: "x" } }]) {
            const desired = {
                agent_name: "Support",
                pipeline: { mode, [stage]: { vendor: "new", credential } },
            } as unknown as V3.AgentCreateRequest;
            const patch = savePatch(previous, desired) as any;
            expect(patch.pipeline[stage].credential).toEqual({ mode: "managed" });
        }
    });

    it("still clears the previous vendor's write-only keys for BYOK", () => {
        const previous = {
            agent_id: "a1",
            agent_name: "Support",
            pipeline: { mode: "cascaded", tts: { vendor: "elevenlabs", credential: { mode: "byok" } } },
        } as unknown as V3.AgentResponse;
        const desired = {
            agent_name: "Support",
            pipeline: {
                mode: "cascaded",
                tts: {
                    vendor: "amazon",
                    credential: {
                        mode: "byok",
                        fields: { aws_access_key_id: "$secrets.p.id", aws_secret_access_key: "$secrets.p.key" },
                    },
                },
            },
        } as unknown as V3.AgentCreateRequest;
        expect((savePatch(previous, desired) as any).pipeline.tts.credential).toEqual({
            mode: "byok",
            fields: { key: null, aws_access_key_id: "$secrets.p.id", aws_secret_access_key: "$secrets.p.key" },
        });
    });

    it("does not mutate the desired managed credential", () => {
        const credential = { mode: "managed" as const, fields: { api_key: "x" } };
        const desired = {
            agent_name: "Support",
            pipeline: { mode: "cascaded", llm: { vendor: "openai", credential } },
        } as unknown as V3.AgentCreateRequest;
        savePatch({ agent_id: "a1", agent_name: "Support" } as unknown as V3.AgentResponse, desired);
        expect(credential).toEqual({ mode: "managed", fields: { api_key: "x" } });
    });
});

describe("realtime turn detection updates", () => {
    const patchTurns = (saved: object, turns?: object) => {
        const pipeline = (turn_detection?: object) => ({
            mode: "realtime",
            mllm: { vendor: "openai", credential: { mode: "byok", fields: { api_key: "$secrets.s.k" } } },
            ...(turn_detection && { turn_detection }),
        });
        const previous = { agent_id: "a1", agent_name: "A", pipeline: pipeline(saved) };
        const desired = { agent_name: "A", pipeline: pipeline(turns) };
        return (savePatch(previous as any, desired as any) as any).pipeline.turn_detection;
    };
    const saved = { type: "server_vad", threshold: 0.5, silence_duration_ms: 500, prefix_padding_ms: null };

    it("clears dropped fields of the same type", () => {
        expect(patchTurns(saved, { type: "server_vad", threshold: 0.7 })).toEqual({
            type: "server_vad",
            threshold: 0.7,
            silence_duration_ms: null,
        });
    });
    it("sends no nulls when nothing was dropped", () => {
        const same = { type: "server_vad", threshold: 0.5, silence_duration_ms: 500 };
        expect(patchTurns(saved, same)).toEqual(same);
    });
    it("sends only the new variant when the type changes", () => {
        expect(patchTurns(saved, { type: "semantic_vad" })).toEqual({ type: "semantic_vad" });
    });
    it("clears the whole setting when it is removed", () => {
        expect(patchTurns(saved)).toBeNull();
    });
});
