const INITIAL_RETRY_DELAY = 1000; // in milliseconds
const MAX_RETRY_DELAY = 60000; // in milliseconds
const DEFAULT_MAX_RETRIES = 2;
const JITTER_FACTOR = 0.2; // 20% random jitter

function addPositiveJitter(delay: number): number {
    const jitterMultiplier = 1 + Math.random() * JITTER_FACTOR;
    return delay * jitterMultiplier;
}

function addSymmetricJitter(delay: number): number {
    const jitterMultiplier = 1 + (Math.random() - 0.5) * JITTER_FACTOR;
    return delay * jitterMultiplier;
}

function getRetryDelayFromHeaders(response: Response, retryAttempt: number): number {
    const retryAfter = response.headers.get("Retry-After");
    if (retryAfter) {
        const retryAfterSeconds = parseInt(retryAfter, 10);
        if (!Number.isNaN(retryAfterSeconds) && retryAfterSeconds > 0) {
            return Math.min(retryAfterSeconds * 1000, MAX_RETRY_DELAY);
        }

        const retryAfterDate = new Date(retryAfter);
        if (!Number.isNaN(retryAfterDate.getTime())) {
            const delay = retryAfterDate.getTime() - Date.now();
            if (delay > 0) {
                return Math.min(Math.max(delay, 0), MAX_RETRY_DELAY);
            }
        }
    }

    const rateLimitReset = response.headers.get("X-RateLimit-Reset");
    if (rateLimitReset) {
        const resetTime = parseInt(rateLimitReset, 10);
        if (!Number.isNaN(resetTime)) {
            const delay = resetTime * 1000 - Date.now();
            if (delay > 0) {
                return addPositiveJitter(Math.min(delay, MAX_RETRY_DELAY));
            }
        }
    }

    return addSymmetricJitter(Math.min(INITIAL_RETRY_DELAY * 2 ** retryAttempt, MAX_RETRY_DELAY));
}

function abortReason(abortSignal: AbortSignal): unknown {
    if (abortSignal.reason !== undefined) return abortSignal.reason;
    const error = new Error("The user aborted a request");
    error.name = "AbortError";
    return error;
}

/**
 * Waits `delay` ms, rejecting as soon as `abortSignal` aborts. The timer and
 * the abort listener are always released, so an abort leaks neither.
 */
function sleep(delay: number, abortSignal?: AbortSignal): Promise<void> {
    if (abortSignal == null) return new Promise((resolve) => setTimeout(resolve, delay));
    if (abortSignal.aborted) return Promise.reject(abortReason(abortSignal));
    return new Promise((resolve, reject) => {
        const onAbort = () => {
            clearTimeout(timer);
            reject(abortReason(abortSignal));
        };
        const timer = setTimeout(() => {
            abortSignal.removeEventListener("abort", onAbort);
            resolve();
        }, delay);
        abortSignal.addEventListener("abort", onAbort, { once: true });
    });
}

export async function requestWithRetries(
    requestFn: () => Promise<Response>,
    maxRetries: number = DEFAULT_MAX_RETRIES,
    abortSignal?: AbortSignal,
): Promise<Response> {
    let response: Response = await requestFn();

    for (let i = 0; i < maxRetries; ++i) {
        if ([408, 429].includes(response.status) || response.status >= 500) {
            const delay = getRetryDelayFromHeaders(response, i);

            // An abort during the back-off rejects at once and sends no further attempt.
            await sleep(delay, abortSignal);
            response = await requestFn();
        } else {
            break;
        }
    }
    return response!;
}
