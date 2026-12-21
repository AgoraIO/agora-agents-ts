import { fetcherImpl } from "../../../src/core/fetcher/Fetcher";
import { requestWithRetries } from "../../../src/core/fetcher/requestWithRetries";

// TS-0277: aborting during the retry back-off must reject at once, send no
// further attempt and leave no pending timer behind.
describe("requestWithRetries abort during back-off", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("rejects immediately with the abort reason and clears the retry timer", async () => {
        const requestFn = vi.fn(async () => new Response("", { status: 429, headers: { "Retry-After": "30" } }));
        const controller = new AbortController();
        const clearSpy = vi.spyOn(globalThis, "clearTimeout");

        const promise = requestWithRetries(requestFn, 2, controller.signal);
        const settled = promise.then(
            () => "resolved",
            (error: unknown) => error,
        );
        // Let the first attempt finish and the 30s back-off timer start.
        await vi.advanceTimersByTimeAsync(10);
        expect(requestFn).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(1);

        const reason = new Error("caller cancelled");
        controller.abort(reason);
        // No timer advancement: the rejection must not wait for the back-off.
        expect(await settled).toBe(reason);
        expect(clearSpy).toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
        expect(requestFn).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(60_000);
        expect(requestFn).toHaveBeenCalledTimes(1);
    });

    it("uses an AbortError when the signal aborts without a reason", async () => {
        const requestFn = vi.fn(async () => new Response("", { status: 503 }));
        const controller = new AbortController();
        const promise = requestWithRetries(requestFn, 3, controller.signal);
        const settled = promise.catch((error: unknown) => error);
        await vi.advanceTimersByTimeAsync(0);
        controller.abort();
        const error = (await settled) as Error;
        expect(error.name).toBe("AbortError");
        expect(vi.getTimerCount()).toBe(0);
        expect(requestFn).toHaveBeenCalledTimes(1);
    });

    it("does not wait or retry when the signal is already aborted after the first response", async () => {
        const controller = new AbortController();
        const requestFn = vi.fn(async () => {
            controller.abort(new Error("stop"));
            return new Response("", { status: 500 });
        });
        await expect(requestWithRetries(requestFn, 2, controller.signal)).rejects.toThrow("stop");
        expect(vi.getTimerCount()).toBe(0);
        expect(requestFn).toHaveBeenCalledTimes(1);
    });

    it("removes the abort listener after a completed back-off and still retries", async () => {
        const controller = new AbortController();
        const removeSpy = vi.spyOn(controller.signal, "removeEventListener");
        const requestFn = vi
            .fn<() => Promise<Response>>()
            .mockResolvedValueOnce(new Response("", { status: 429, headers: { "Retry-After": "1" } }))
            .mockResolvedValueOnce(new Response("", { status: 200 }));
        const promise = requestWithRetries(requestFn, 2, controller.signal);
        await vi.advanceTimersByTimeAsync(1_000);
        const response = await promise;
        expect(response.status).toBe(200);
        expect(requestFn).toHaveBeenCalledTimes(2);
        expect(removeSpy).toHaveBeenCalledWith("abort", expect.any(Function));
        expect(vi.getTimerCount()).toBe(0);
    });

    it("fetcherImpl passes its abortSignal so an abort during back-off ends the call", async () => {
        const originalFetch = global.fetch;
        const fetchMock = vi.fn(async () => new Response("", { status: 503, headers: { "Retry-After": "30" } }));
        global.fetch = fetchMock as unknown as typeof fetch;
        try {
            const controller = new AbortController();
            const result = fetcherImpl({
                url: "https://example.test/agents",
                method: "GET",
                maxRetries: 2,
                responseType: "json",
                abortSignal: controller.signal,
            });
            await vi.advanceTimersByTimeAsync(10);
            expect(fetchMock).toHaveBeenCalledTimes(1);
            controller.abort();
            const settled = await result;
            expect(settled.ok).toBe(false);
            if (!settled.ok)
                expect(settled.error).toEqual({ reason: "unknown", errorMessage: "The user aborted a request" });
            expect(vi.getTimerCount()).toBe(0);
            expect(fetchMock).toHaveBeenCalledTimes(1);
        } finally {
            global.fetch = originalFetch;
        }
    });
});
