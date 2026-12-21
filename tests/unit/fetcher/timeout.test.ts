import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fetcher } from "../../../src/core/fetcher/Fetcher";
import { makeRequest } from "../../../src/core/fetcher/makeRequest";
import { getTimeoutSignal } from "../../../src/core/fetcher/signals";
import { AgoraClient, Area, V3ConnectionError, V3TimeoutError } from "../../../src/index.js";

// Node's undici fetch rejects with the abort reason itself rather than a generic
// AbortError. These tests model that behavior and also exercise the real fetch.
const rejectWithAbortReason = (_url: string, init: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
        if (init.signal?.aborted) reject(init.signal.reason);
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
    });

describe("fetcher timeouts", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("aborts the timeout signal with a TimeoutError DOMException", () => {
        vi.useFakeTimers();
        const { signal } = getTimeoutSignal(10);
        vi.advanceTimersByTime(10);
        expect(signal.reason).toBeInstanceOf(DOMException);
        expect(signal.reason).toBeInstanceOf(Error);
        expect((signal.reason as DOMException).name).toBe("TimeoutError");
    });

    it("classifies a fetch rejected with the abort reason as a timeout", async () => {
        const result = await fetcher({
            url: "https://example.test/slow",
            method: "GET",
            timeoutMs: 10,
            maxRetries: 0,
            fetchFn: rejectWithAbortReason,
        });
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error.reason).toBe("timeout");
    });

    it("keeps a caller abort distinct from a timeout", async () => {
        const controller = new AbortController();
        const pending = fetcher({
            url: "https://example.test/slow",
            method: "GET",
            timeoutMs: 60_000,
            maxRetries: 0,
            abortSignal: controller.signal,
            fetchFn: rejectWithAbortReason,
        });
        controller.abort();
        const result = await pending;
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error.reason).toBe("unknown");
    });

    it("clears the timeout timer when fetch rejects", async () => {
        vi.useFakeTimers();
        const clear = vi.spyOn(globalThis, "clearTimeout");
        const failure = new TypeError("fetch failed");
        await expect(
            makeRequest(() => Promise.reject(failure), "https://example.test", "GET", {}, undefined, 60_000),
        ).rejects.toBe(failure);
        expect(clear).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    it("clears the timeout timer when a caller abort rejects fetch", async () => {
        vi.useFakeTimers();
        const controller = new AbortController();
        const pending = makeRequest(
            rejectWithAbortReason,
            "https://example.test",
            "GET",
            {},
            undefined,
            60_000,
            controller.signal,
        );
        controller.abort();
        await expect(pending).rejects.toMatchObject({ name: "AbortError" });
        expect(vi.getTimerCount()).toBe(0);
    });

    it("clears the timeout timer when fetch resolves", async () => {
        vi.useFakeTimers();
        await makeRequest(async () => new Response("{}"), "https://example.test", "GET", {}, undefined, 60_000);
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe("v3 timeouts over the runtime's native fetch", () => {
    let server: Server;
    let baseUrl: string;

    beforeAll(async () => {
        // Accept requests but never respond, so only the client timeout can end them.
        server = createServer(() => {});
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });

    afterAll(async () => {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
    });

    it("surfaces a timeout as V3TimeoutError, not a plain V3ConnectionError", async () => {
        const client = new AgoraClient({
            area: Area.US,
            appId: "app",
            customerId: "id",
            customerSecret: "secret",
            v3: { baseUrl },
        });
        const error = await client.agents.get({ id: "a" }, { timeoutInSeconds: 0.05, maxRetries: 0 }).then(
            () => {
                throw new Error("expected a timeout");
            },
            (e: unknown) => e,
        );
        expect(error).toBeInstanceOf(V3TimeoutError);
        expect(error).toBeInstanceOf(V3ConnectionError);
        expect((error as V3TimeoutError).message).toBe("v3 request timed out after 50ms");
        expect(((error as V3TimeoutError).cause as Error).name).toBe("TimeoutError");
    });
});
