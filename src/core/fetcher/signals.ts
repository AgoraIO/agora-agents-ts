export function getTimeoutSignal(timeoutMs: number): { signal: AbortSignal; abortId: NodeJS.Timeout } {
    const controller = new AbortController();
    // Abort with a real error: fetch implementations such as Node's undici reject
    // with the abort reason itself, so a bare string would not look like a timeout.
    const abortId = setTimeout(
        () => controller.abort(new DOMException("The request timed out", "TimeoutError")),
        timeoutMs,
    );
    return { signal: controller.signal, abortId };
}

export function anySignal(...args: AbortSignal[] | [AbortSignal[]]): AbortSignal {
    const signals = (args.length === 1 && Array.isArray(args[0]) ? args[0] : args) as AbortSignal[];

    const controller = new AbortController();

    for (const signal of signals) {
        if (signal.aborted) {
            controller.abort((signal as any)?.reason);
            break;
        }

        signal.addEventListener("abort", () => controller.abort((signal as any)?.reason), {
            signal: controller.signal,
        });
    }

    return controller.signal;
}
