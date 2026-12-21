import type { AgoraClient } from "../AgoraPoolClient.js";
import { Area } from "../core/domain/index.js";
import type { WithRawResponse } from "../core/fetcher/RawResponse.js";
import { contract } from "../v3/contract.js";
import { PreconditionFailedError, registerV3ErrorClass, V3Error, V3ValidationError } from "../v3/errors.js";
import { previewProviders } from "../v3/preview-features.js";
import type * as V3 from "../v3/types.js";
import type { Agent, AgentOptions } from "./Agent.js";
import type { AgentSession } from "./AgentSession.js";
import { callSessionOptions, createStoredSession } from "./session-backend.js";
import type { CallOptions, LlmConfig, MllmConfig, SessionOptions, SttConfig, TtsConfig } from "./types.js";

export type SecretRef = string & { readonly __secretRef: unique symbol };
export function secretRef(set: string, key: string): SecretRef {
    if (![set, key].every((v) => /^[A-Za-z0-9_]{1,64}$/.test(v)))
        throw new V3ValidationError("Secret names and keys must be 1–64 letters, digits or underscores");
    return `$secrets.${set}.${key}` as SecretRef;
}
/** A `secretRef()` value was used where only saved agents can resolve it. A {@link V3ValidationError}. */
export class SecretRefNotSupportedError extends V3ValidationError {
    constructor() {
        super("secretRef requires save()");
        this.name = "SecretRefNotSupportedError";
    }
}
/** The configuration uses fields the v3 API does not accept. A {@link V3ValidationError}. */
export class UnsupportedFieldError extends V3ValidationError {
    constructor(public readonly fields: string[]) {
        super(`Unsupported v3 fields: ${fields.join(", ")}`);
        this.name = "UnsupportedFieldError";
    }
}
/** A phone number given by E.164 value is not registered in the project. A {@link V3ValidationError}. */
export class NumberNotFoundError extends V3ValidationError {
    constructor(number: string, appid: string) {
        super(`Number ${number} not found in project ${appid}; create it first with client.numbers.create()`);
        this.name = "NumberNotFoundError";
    }
}
registerV3ErrorClass(SecretRefNotSupportedError, "SecretRefNotSupportedError");
registerV3ErrorClass(UnsupportedFieldError, "UnsupportedFieldError");
registerV3ErrorClass(NumberNotFoundError, "NumberNotFoundError");
export function assertNoSecretRefs(value: unknown): void {
    if (typeof value === "string" && value.startsWith("$secrets.")) throw new SecretRefNotSupportedError();
    if (value && typeof value === "object") for (const item of Object.values(value)) assertNoSecretRefs(item);
}
export type VariableDefinition = V3.Contract_VariableDefinition;
export function validateVariable(name: string, def: VariableDefinition): void {
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(name)) throw new V3ValidationError("Invalid v3 variable name");
    if (!["str", "int", "float", "bool", "date", "datetime"].includes(def.type))
        throw new V3ValidationError("Invalid v3 variable type");
    if (def.options && new Set(def.options.map((value) => JSON.stringify(value))).size !== def.options.length)
        throw new V3ValidationError("Variable options must be unique");
    if (def.extract && !def.description?.trim())
        throw new V3ValidationError("Extracted variables require a description");
    if (validateContract(def, contract.AgentRequest_VariableDefinition, `variables.${name}`).length)
        throw new V3ValidationError("Invalid v3 variable definition");
}
type Config = AgentOptions & {
    greetingOptions?: import("./types.js").GreetingOptions;
    llm?: LlmConfig;
    tts?: TtsConfig;
    silence?: import("./types.js").SilenceConfig;
    stt?: SttConfig;
    mllm?: MllmConfig;
};
// Mapping operates on the serialized v2 vendor configs, never on private vendor state.
type Map = Record<string, any>;
const clean = (value: Map): Map => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined));
function leftovers(value: Map, allowed: string[], path: string, errors: string[]): void {
    for (const [key, val] of Object.entries(value))
        if (val !== undefined && !allowed.includes(key)) errors.push(`${path}.${key}`);
}
const moved = ["template_variables", "turn_detection"];
export function toV3Module(
    config: object,
    kind: "mllm" | "asr" | "llm" | "tts" | "avatar",
    errors: string[] = [],
): Map {
    const c = { ...config } as Map,
        params = { ...c.params };
    const path = `pipeline.${kind}`;
    if (kind === "avatar" && c.vendor === "heygen") c.vendor = "liveavatar";
    if (kind === "asr" && c.keywords !== undefined) {
        params.keywords = c.keywords;
        delete c.keywords;
    }
    if (kind === "asr") {
        c.language ??= params.language ?? (c.vendor === "ares" ? "en-US" : undefined);
        if (["assemblyai", "google", "microsoft", "sarvam", "speechmatics"].includes(c.vendor)) {
            // These providers require their own language in addition to the interaction language.
            params.language ??= c.language;
        } else {
            delete params.language;
        }
    }
    if (kind === "llm" && (c.vendor === "gemini" || c.style === "gemini") && c.url) {
        // Legacy Gemini uses a query key; Platform credentials must never live in URLs.
        const url = new URL(c.url);
        const key = url.searchParams.get("key");
        if (key !== null) {
            c.api_key ??= key;
            url.searchParams.delete("key");
            c.url = url.toString();
        }
    }
    if (kind === "llm" && c.style === "bedrock") {
        c.vendor ??= "amazon";
        for (const key of ["access_key", "secret_key", "region"]) {
            if (c[key] !== undefined) {
                if (params[key] !== undefined && params[key] !== c[key]) errors.push(`${path}.params.${key}`);
                params[key] = c[key];
                delete c[key];
            }
        }
    }
    const allowed = {
        mllm: [
            "vendor",
            "url",
            "model",
            "headers",
            "max_history",
            "turn_detection",
            "input_modalities",
            "output_modalities",
            "tools",
            "mcp_servers",
        ],
        asr: ["vendor", "url", "language", "model"],
        llm: [
            "vendor",
            "url",
            "style",
            "model",
            "input_modalities",
            "output_modalities",
            "max_history",
            "failure_message",
            "mcp_servers",
            "tools",
            "headers",
        ],
        tts: ["vendor", "url", "headers", "skip_patterns"],
        avatar: ["vendor"],
    }[kind];
    const credentialMode = c.credential_mode;
    delete c.credential_mode;
    leftovers(c, [...allowed, ...moved, "api_key", "params", "enable", "_minimaxPresetModel"], path, errors);
    // Credential aliases are normalized to the selected provider's public fields.
    const fields: Map = {};
    const aliases: Record<string, string[]> =
        c.vendor === "rtzr" && kind === "asr"
            ? { client_id: ["client_id"], client_secret: ["client_secret"] }
            : c.vendor === "amazon" && kind === "asr"
              ? {
                    access_key_id: ["access_key_id", "aws_access_key_id"],
                    secret_access_key: ["secret_access_key", "aws_secret_access_key"],
                }
              : c.vendor === "amazon" && kind === "tts"
                ? {
                      aws_access_key_id: ["aws_access_key_id", "access_key_id"],
                      aws_secret_access_key: ["aws_secret_access_key", "secret_access_key"],
                  }
                : c.vendor === "amazon" &&
                    kind === "llm" &&
                    (params.access_key !== undefined || params.secret_key !== undefined)
                  ? { access_key: ["access_key"], secret_key: ["secret_key"] }
                  : c.vendor === "google" && kind === "asr"
                    ? { adc_credentials_string: ["adc_credentials_string", "api_key"] }
                    : c.vendor === "google" && kind === "tts"
                      ? { credentials: ["credentials", "adc_credentials_string", "api_key"] }
                      : c.vendor === "tencent" && kind === "tts"
                        ? { secret_id: ["secret_id"], secret_key: ["secret_key"] }
                        : c.vendor === "sarvam" && kind === "tts"
                          ? { api_subscription_key: ["api_subscription_key", "api_key"] }
                          : (kind === "asr" && ["microsoft", "speechmatics"].includes(c.vendor)) ||
                              (kind === "tts" &&
                                  ["elevenlabs", "microsoft", "minimax", "minimax_duplex"].includes(c.vendor))
                            ? { key: ["key", "api_key"] }
                            : kind === "avatar" && c.vendor === "sensetime"
                              ? { app_key: ["app_key", "api_key"] }
                              : kind === "avatar" && c.vendor === "spatius"
                                ? { spatius_api_key: ["spatius_api_key", "api_key"] }
                                : { api_key: ["api_key", "key"] };
    if (kind === "mllm" && c.vendor === "vertexai" && params.adc_credentials_string !== undefined) {
        fields.adc_credentials_string = params.adc_credentials_string;
        delete params.adc_credentials_string;
    }
    if (Object.keys(aliases).length > 1 && c.api_key !== undefined) errors.push(`${path}.credential`);
    for (const [field, keys] of Object.entries(aliases)) {
        const values = keys.map((key) => params[key]).filter((value) => value !== undefined);
        if (Object.keys(aliases).length === 1 && c.api_key !== undefined) values.push(c.api_key);
        if (new Set(values).size > 1) errors.push(`${path}.credential.fields.${field}`);
        if (values.length) fields[field] = values[0];
        for (const key of keys) delete params[key];
    }
    for (const key of [
        "api_key",
        "key",
        "api_subscription_key",
        "aws_access_key_id",
        "aws_secret_access_key",
        "access_key",
        "secret_id",
        "secret_key",
        "access_key_id",
        "secret_access_key",
        "adc_credentials_string",
        "credentials",
    ]) {
        if (params[key] !== undefined) errors.push(`${path}.params.${key}`);
    }
    const endpointAlias =
        kind === "asr"
            ? c.vendor === "assemblyai"
                ? "ws_url"
                : c.vendor === "speechmatics"
                  ? "uri"
                  : undefined
            : undefined;
    const url =
        kind === "avatar"
            ? undefined
            : (c.url ??
              (endpointAlias ? params[endpointAlias] : undefined) ??
              params.url ??
              params.base_url ??
              params.api_base_url);
    if (kind !== "avatar") {
        delete params.url;
        delete params.base_url;
        delete params.api_base_url;
        if (endpointAlias) delete params[endpointAlias];
    }
    const result = clean(Object.fromEntries(allowed.map((key) => [key, c[key]])));
    if (result.tools)
        result.tools = result.tools.map(({ function: fn, ...tool }: Map) => ({
            execution: { mode: "sync" },
            ...tool,
            ...fn,
        }));
    if (url !== undefined) result.url = url;
    if ((kind === "mllm" || kind === "llm" || kind === "asr") && params.model !== undefined) {
        result.model = c.model ?? params.model;
        delete params.model;
    }
    if (kind === "tts" && c._minimaxPresetModel !== undefined) params.model = c._minimaxPresetModel;
    if (kind === "avatar") {
        if (!["akool", "liveavatar", "anam", "generic", "sensetime", "spatius"].includes(c.vendor))
            errors.push(`${path}.vendor`);
        result.enabled = c.enable ?? true;
    } else if (c.enable === false) errors.push(`${path}.enable`);
    if (kind === "tts" && c.skip_patterns) {
        // The v2 numeric enum has no published mapping to the v3 names.
        errors.push(`${path}.skip_patterns`);
    }
    if (kind === "mllm") {
        // Realtime turn detection belongs to the pipeline; buildV3Agent moves it there.
        if (result.turn_detection !== undefined) result.turn_detection = realtimeTurns(result.turn_detection, errors);
        const fieldCount = Object.keys(fields).length;
        const knownGaMllm = ["openai", "azure", "gemini", "vertexai", "openai_gpt_live", "xai"].includes(c.vendor);
        if (knownGaMllm ? fieldCount !== 1 : fieldCount === 0) errors.push("pipeline.mllm.credential");
        if (["gemini", "vertexai"].includes(c.vendor) || !result.url) delete result.url;
        if (c.vendor === "azure" && !result.url) errors.push("pipeline.mllm.url");
    }
    result.credential = Object.keys(fields).length ? { mode: "byok", fields } : { mode: "managed" };
    if (credentialMode !== undefined && credentialMode !== result.credential.mode)
        errors.push(path + ".credential_mode");
    if (!Object.keys(fields).length) delete result.url;
    if (Object.keys(params).length) result.params = params;
    return result;
}
function turns(c: Map, errors: string[]): Map {
    leftovers(
        c,
        ["language", "speechThreshold", "startOfSpeech", "endOfSpeech", "interruption"],
        "turnDetection",
        errors,
    );
    const result = clean({ speech_threshold: c.speechThreshold }) as Map;
    for (const [name, key, fields] of [
        [
            "startOfSpeech",
            "start_of_speech",
            ["type", "interruptDurationMs", "speakingInterruptDurationMs", "prefixPaddingMs"],
        ],
        ["endOfSpeech", "end_of_speech", ["type", "silenceDurationMs", "maxWaitMs", "pauseStateEnabled"]],
        ["interruption", "interruption", ["mode", "keywords", "whenOff"]],
    ] as const) {
        const settings = c[name];
        if (settings === undefined) continue;
        if (!object(settings)) {
            errors.push("turnDetection." + name);
            continue;
        }
        leftovers(settings, [...fields], "turnDetection." + name, errors);
        result[key] = clean(
            Object.fromEntries(
                fields.map((field) => [
                    field.replace(/[A-Z]/g, (letter) => "_" + letter.toLowerCase()),
                    settings[field],
                ]),
            ),
        );
    }
    const wait = c.endOfSpeech?.maxWaitMs;
    if (wait !== undefined && wait !== -1 && wait < 500) errors.push("turnDetection.end_of_speech.max_wait_ms");
    return result;
}
const SENSITIVITY: Record<string, string> = {
    START_SENSITIVITY_HIGH: "high",
    START_SENSITIVITY_LOW: "low",
    END_SENSITIVITY_HIGH: "high",
    END_SENSITIVITY_LOW: "low",
};
/** Map a v2 `{mode, <mode>_config}` MLLM turn detection, or a v3 `{type}` value, to `RealtimeTurnDetection`. */
function realtimeTurns(value: unknown, errors: string[]): Map | undefined {
    if (!object(value)) {
        errors.push("pipeline.turn_detection");
        return undefined;
    }
    const turn = value as Map;
    if (!turn.mode && !turn.type) errors.push("pipeline.turn_detection.type");
    const result: Map = turn.mode ? { ...turn[`${turn.mode}_config`], type: turn.mode } : { ...turn };
    for (const key of ["start_of_speech_sensitivity", "end_of_speech_sensitivity"])
        if (typeof result[key] === "string") result[key] = SENSITIVITY[result[key]] ?? result[key].toLowerCase();
    return result;
}
function validateContract(value: any, schema: any, path: string): string[] {
    if (schema === true) return [];
    if (schema === false) return [path];
    if (schema.type === "null") return value === null ? [] : [path];
    if (schema.allOf) {
        const errors = schema.allOf.flatMap((branch: Map) => validateContract(value, branch, path));
        if (errors.length) return errors;
    }
    if (schema.not && validateContract(value, schema.not, path).length === 0) return [path];
    if (schema.if) {
        const branch = validateContract(value, schema.if, path).length === 0 ? schema.then : schema.else;
        if (branch) {
            const errors = validateContract(value, branch, path);
            if (errors.length) return errors;
        }
    }
    if (object(value) && schema.required?.some((key: string) => !(key in value))) return [path];
    if (schema.$ref) return validateContract(value, contract[schema.$ref.split("/").pop()], path);
    for (const union of ["oneOf", "anyOf"])
        if (schema[union]) {
            const variants = schema[union].map((branch: Map) => validateContract(value, branch, path));
            if (variants.some((errors: string[]) => errors.length === 0)) return [];
            return variants.sort((a: string[], b: string[]) => a.length - b.length)[0];
        }
    if (schema.const !== undefined && value !== schema.const) return [path];
    if (schema.enum && !schema.enum.includes(value)) return [path];
    if (Array.isArray(schema.type)) {
        return schema.type.some((type: string) => validateContract(value, { ...schema, type }, path).length === 0)
            ? []
            : [path];
    }
    if (schema.type === "string") {
        if (
            typeof value !== "string" ||
            (schema.minLength !== undefined && [...value].length < schema.minLength) ||
            (schema.maxLength !== undefined && [...value].length > schema.maxLength) ||
            (schema.pattern && !new RegExp(schema.pattern).test(value))
        )
            return [path];
    }
    if (schema.type === "boolean" && typeof value !== "boolean") return [path];
    if (
        ["number", "integer"].includes(schema.type) &&
        (typeof value !== "number" ||
            !Number.isFinite(value) ||
            (schema.type === "integer" && !Number.isInteger(value)))
    )
        return [path];
    if (
        (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) ||
        (schema.exclusiveMaximum !== undefined && value >= schema.exclusiveMaximum)
    )
        return [path];
    if (
        (schema.minimum !== undefined && value < schema.minimum) ||
        (schema.maximum !== undefined && value > schema.maximum)
    )
        return [path];
    if (schema.type === "array") {
        if (!Array.isArray(value)) return [path];
        if (
            (schema.minItems !== undefined && value.length < schema.minItems) ||
            (schema.maxItems !== undefined && value.length > schema.maxItems)
        )
            return [path];
        if (schema.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) return [path];
        return value.flatMap((v: unknown, i: number) => validateContract(v, schema.items ?? {}, `${path}[${i}]`));
    }
    if (schema.type === "object" || schema.properties) {
        if (!object(value)) return [path];
        const entries = Object.entries(value);
        if (
            (schema.minProperties !== undefined && entries.length < schema.minProperties) ||
            (schema.maxProperties !== undefined && entries.length > schema.maxProperties)
        )
            return [path];
        const errors = (schema.required ?? [])
            .filter((k: string) => value[k] === undefined)
            .map((k: string) => `${path}.${k}`);
        for (const [key, needed] of Object.entries<string[]>(schema.dependentRequired ?? {}))
            if (key in value) errors.push(...needed.filter((k) => !(k in value)).map((k) => `${path}.${k}`));
        for (const [key, v] of entries) {
            if (
                schema.propertyNames &&
                validateContract(key, { type: "string", ...schema.propertyNames }, `${path}.${key}`).length
            )
                errors.push(`${path}.${key}`);
            const child =
                schema.properties?.[key] ??
                Object.entries(schema.patternProperties ?? {}).find(([pattern]) => new RegExp(pattern).test(key))?.[1];
            if (child) errors.push(...validateContract(v, child as Map, `${path}.${key}`));
            else if (schema.additionalProperties === false) errors.push(`${path}.${key}`);
            else if (object(schema.additionalProperties))
                errors.push(...validateContract(v, schema.additionalProperties, `${path}.${key}`));
        }
        return errors;
    }
    return [];
}
/** An update may contain only the changed stages, so stand in for the ones that stay as saved. */
function withSavedStages<T extends { pipeline?: unknown }>(agent: T): T {
    if ((agent.pipeline as Map | undefined)?.mode !== "cascaded") return agent;
    const saved = { vendor: "openai", credential: { mode: "managed" } };
    return { ...agent, pipeline: { llm: saved, tts: saved, ...(agent.pipeline as Map) } };
}
/** Build the request body. Set `update` when it becomes a merge patch for a saved agent. */
export function buildV3Agent(
    config: Config,
    variables: Record<string, VariableDefinition>,
    name: string,
    update = false,
): V3.AgentCreateRequest {
    const errors: string[] = [];
    for (const key of ["sal", "pipelineId"] as const) if (config[key] !== undefined) errors.push(key);
    if ("parameters" in config) errors.push("parameters");
    const pipeline: Map = { mode: config.mllm ? "realtime" : "cascaded" };
    if (config.mllm) {
        if (config.stt || config.llm || config.tts || config.turnDetection)
            throw new UnsupportedFieldError([
                "realtime cannot include cascaded stages or cascaded turn detection; configure turn detection on the MLLM vendor",
            ]);
        const { turn_detection: turnDetection, ...mllm } = toV3Module(config.mllm, "mllm", errors);
        pipeline.mllm = mllm;
        if (turnDetection !== undefined) pipeline.turn_detection = turnDetection;
    }
    for (const [key, kind] of [
        ["stt", "asr"],
        ["llm", "llm"],
        ["tts", "tts"],
        ["avatar", "avatar"],
    ] as const)
        if (config[key]) pipeline[kind] = toV3Module(config[key]!, kind, errors);
    if (config.turnDetection?.language !== undefined) {
        // Language controls the interaction ASR, while provider-specific language
        // settings remain in params. Keep direct mapper callers lossless too.
        pipeline.asr ??= toV3Module({ vendor: config.client.area === Area.CN ? "fengming" : "ares" }, "asr", errors);
        pipeline.asr.language = config.turnDetection.language;
    }
    const vendor: Map = config.llm ?? {};
    const body: Map = { agent_name: name, pipeline };
    if (config.instructions !== undefined) body.instructions = config.instructions;
    if (config.messages !== undefined) body.messages = config.messages;
    const vars: Map = {};
    if (vendor.template_variables && Object.keys(vendor.template_variables).length)
        errors.push("llm.template_variables (v3 has no variable defaults)");
    Object.assign(vars, variables);
    for (const [key, value] of Object.entries(vars)) validateVariable(key, value as VariableDefinition);
    if (Object.keys(vars).length) body.variables = vars;
    if (config.greeting !== undefined) {
        body.greeting = clean({
            mode: "text",
            text: config.greeting,
            on: config.greetingOptions?.on,
            delay_ms: config.greetingOptions?.delayMs,
        });
    }
    const td = config.turnDetection;
    if (td) pipeline.turn_detection = turns(td, errors);
    if (config.silence) {
        const { timeoutMs, action, content } = config.silence;
        pipeline.silence_config = { enabled: true, timeout_ms: timeoutMs, action, content };
    }
    if (config.fillerWords) {
        const { enabled = true, trigger, content } = config.fillerWords;
        leftovers(config.fillerWords, ["enabled", "trigger", "content"], "fillerWords", errors);
        if (trigger) leftovers(trigger, ["mode", "responseWaitMs"], "fillerWords.trigger", errors);
        if (content)
            leftovers(
                content,
                content.mode === "static"
                    ? ["mode", "phrases", "selectionRule"]
                    : ["mode", "instructions", "fallbackStrategy"],
                "fillerWords.content",
                errors,
            );
        body.filler_words = clean({
            enabled,
            trigger: trigger && { mode: trigger.mode ?? "fixed_time", response_wait_ms: trigger.responseWaitMs },
            content:
                content &&
                (content.mode === "static"
                    ? {
                          mode: content.mode,
                          phrases: content.phrases,
                          selection_rule: content.selectionRule ?? "shuffle",
                      }
                    : clean({
                          mode: content.mode,
                          instructions: content.instructions,
                          fallback_strategy: content.fallbackStrategy,
                      })),
        });
    }
    if (Object.keys(pipeline).length === 1) delete body.pipeline;
    const { agent_name: _agentName, ...inline } = body;
    const missing = ["llm", "tts"].filter((stage) => body.pipeline?.mode === "cascaded" && !(stage in pipeline));
    if (missing.length && !update && !errors.length)
        throw new V3ValidationError(
            `A cascaded agent needs an LLM and a TTS vendor. Missing: ${missing.join(", ")}. Add ${missing.map((stage) => (stage === "llm" ? "withLlm()" : "withTts()")).join(" and ")}.`,
        );
    errors.push(
        ...validateContract(
            update ? withSavedStages(inline) : inline,
            { $ref: "#/components/schemas/PublicAgentInput" },
            "agent",
        ),
    );
    if (errors.length) throw new UnsupportedFieldError([...new Set(errors)]);
    return body as V3.AgentCreateRequest;
}
const mutable = ["agent_name", "instructions", "messages", "greeting", "variables", "pipeline", "filler_words"];
function object(v: unknown): v is Map {
    return !!v && typeof v === "object" && !Array.isArray(v);
}
function credentialFieldNames(kind: string, vendor?: string): string[] {
    if (kind === "asr" && vendor === "rtzr") return ["client_id", "client_secret"];
    if (kind === "asr" && vendor === "amazon") return ["access_key_id", "secret_access_key"];
    if (kind === "tts" && vendor === "amazon") return ["aws_access_key_id", "aws_secret_access_key"];
    if (kind === "llm" && vendor === "amazon") return ["api_key", "access_key", "secret_key"];
    if (kind === "mllm" && vendor === "vertexai") return ["api_key", "adc_credentials_string"];
    if (kind === "asr" && vendor === "google") return ["adc_credentials_string"];
    if (kind === "tts" && vendor === "google") return ["credentials"];
    if (kind === "tts" && vendor === "tencent") return ["secret_id", "secret_key"];
    if (kind === "tts" && vendor === "sarvam") return ["api_subscription_key"];
    if (
        (kind === "asr" && ["microsoft", "speechmatics"].includes(vendor ?? "")) ||
        (kind === "tts" && ["elevenlabs", "microsoft", "minimax", "minimax_duplex"].includes(vendor ?? ""))
    )
        return ["key"];
    if (kind === "avatar" && vendor === "sensetime") return ["app_key"];
    if (kind === "avatar" && vendor === "spatius") return ["spatius_api_key"];
    return ["api_key"];
}
/** Explicitly clear readable stale keys under standard JSON merge-patch semantics. */
export function savePatch(previous: V3.AgentResponse, desired: V3.AgentCreateRequest): V3.AgentPatchRequest {
    const merge = (old: Map, next: Map, path = ""): Map => {
        const module = /^pipeline\.(asr|llm|mllm|tts|avatar)$/.test(path);
        const result: Map = { ...next };
        for (const [key, value] of Object.entries(old)) {
            // Resolved credentials contain read-only metadata; never echo or diff it.
            if (key === "credential" && module) continue;
            // ResolvedTts.model is a read-only response field; TtsPatch rejects top-level model.
            if (path === "pipeline.tts" && key === "model") continue;
            // The pipeline is optional but non-nullable: omitting it keeps the saved pipeline.
            if (path === "" && key === "pipeline" && !(key in next)) continue;
            if (path === "pipeline") {
                // A cascaded pipeline always has these stages, so leaving one out keeps the saved one.
                if (["llm", "tts"].includes(key) && !(key in next)) continue;
                if (next.mode === "realtime" ? ["asr", "llm", "tts"].includes(key) : key === "mllm") continue;
                // A mode switch changes the shape of turn and silence settings, and each realtime
                // turn-detection type has its own fields, which the server clears when the type
                // changes. Send only the new settings in those cases.
                const switched = old.mode !== undefined && next.mode !== undefined && old.mode !== next.mode;
                const retyped =
                    next.mode === "realtime" && object(value) && object(next[key]) && value.type !== next[key].type;
                if ((key === "turn_detection" && (switched || retyped)) || (key === "silence_config" && switched)) {
                    if (!(key in next)) result[key] = null;
                    continue;
                }
            }
            // A field that is already null needs no clearing.
            if (!(key in next)) {
                if (value !== null) result[key] = null;
            } else if (object(value) && object(next[key]))
                result[key] = merge(value, next[key], path ? `${path}.${key}` : key);
        }
        // Provider headers are write-only, so the saved agent never shows them. Clear any that the new
        // configuration doesn't set, so they can't reach a different provider.
        if (/^pipeline\.(llm|tts|mllm)$/.test(path) && !("headers" in next)) result.headers = null;
        if (module && object(next.credential)) {
            if (next.credential.mode === "managed") {
                // Managed credentials have no fields. The v3 API rejects "fields": null on
                // PATCH /agents/{id}; {"mode":"managed"} replaces a previous BYOK credential whole.
                const { fields: _fields, ...managed } = next.credential;
                result.credential = managed;
            } else
                result.credential = {
                    ...next.credential,
                    fields: {
                        ...Object.fromEntries(
                            credentialFieldNames(path.split(".")[1]!, old.vendor)
                                .filter((key) => !(key in next.credential.fields))
                                .map((key) => [key, null]),
                        ),
                        ...next.credential.fields,
                    },
                };
        }
        return result;
    };
    return merge(Object.fromEntries(Object.entries(previous).filter(([key]) => mutable.includes(key))), desired);
}
function etag(response: WithRawResponse<unknown>): string {
    const tag = response.rawResponse.headers.get("ETag");
    if (!tag)
        throw new V3Error(response.rawResponse.status, response.data, response.rawResponse, {
            message: "v3 response is missing ETag",
        });
    return tag;
}
export interface SaveOptions {
    name?: string;
    agentId?: string;
}
export async function saveAgent(
    client: AgoraClient,
    body: V3.AgentCreateRequest,
    options: SaveOptions,
): Promise<SavedAgent> {
    const [preview] = previewProviders(body.pipeline);
    if (preview)
        throw new V3ValidationError(
            `${preview.name} is currently available for ephemeral sessions only. Use agent.createSession() to start a session without saving the agent.`,
        );
    const invalid = validateContract(
        options.agentId === undefined ? body : withSavedStages(body),
        contract.AgentRequest_AgentCreateInput,
        "agent",
    );
    if (invalid.length) throw new UnsupportedFieldError(invalid);
    for (const [kind, module] of Object.entries(body.pipeline ?? {})) {
        if (object(module) && "credential" in module && module.credential?.mode === "byok") {
            for (const value of Object.values(module.credential.fields ?? {}))
                if (typeof value !== "string" || !/^\$secrets\.[A-Za-z0-9_]{1,64}\.[A-Za-z0-9_]{1,64}$/.test(value))
                    throw new V3ValidationError(
                        `Saved ${kind} credentials require secretRef(); use an ephemeral session for inline credentials`,
                    );
        }
    }
    const agentId = options.agentId;
    let response: WithRawResponse<V3.AgentResponse>;
    if (agentId !== undefined) {
        const current = await client.agents.get({ id: agentId }).withRawResponse();
        // Saving without an explicit name keeps the stored name instead of a generated placeholder.
        const desired = options.name === undefined ? { ...body, agent_name: current.data.agent_name } : body;
        response = await client.agents
            .update({ ...savePatch(current.data, desired), id: agentId, ifMatch: etag(current) })
            .withRawResponse();
    } else response = await client.agents.create(body).withRawResponse();
    return new SavedAgent(client, response.data, etag(response));
}
export interface AssignNumberOptions {
    /** Maximum call length in seconds, converted to `max_call_duration_ms`. Use either this or `maxCallDurationMs`. */
    maxCallDurationSeconds?: number;
    /** Maximum call length in milliseconds (1000–259200000). */
    maxCallDurationMs?: number;
    maxSilenceDurationMs?: number;
    /** Full inbound policy, including end_call and transfer rules. Named duration options take precedence. */
    callPolicy?: V3.InboundCallPolicy;
}
type DeepReadonly<T> = { readonly [K in keyof T]: DeepReadonly<T[K]> };

function freezeJson<T>(value: T): DeepReadonly<T> {
    if (value !== null && typeof value === "object") {
        for (const child of Object.values(value)) freezeJson(child);
        Object.freeze(value);
    }
    return value;
}

export class SavedAgent {
    readonly #snapshot: DeepReadonly<V3.AgentResponse>;

    /** Read-only response from save, get or update. Access never sends a request. */
    get data(): DeepReadonly<V3.AgentResponse> {
        return this.#snapshot;
    }

    readonly id: string;
    readonly name: string;
    readonly raw: AgoraClient["agents"];
    constructor(
        private readonly client: AgoraClient,
        data: V3.AgentResponse,
        public readonly etag: string,
    ) {
        this.#snapshot = freezeJson(structuredClone(data));
        this.id = data.agent_id;
        this.name = data.agent_name;
        this.raw = client.agents;
    }
    static async get(client: AgoraClient, agentId: string): Promise<SavedAgent> {
        const response = await client.agents.get({ id: agentId }).withRawResponse();
        return new SavedAgent(client, response.data, etag(response));
    }
    createSession(options: SessionOptions): AgentSession {
        return createStoredSession(this.client, options, { agent_id: this.id });
    }
    /** Create an outbound phone-call session using this saved agent. */
    call(options: CallOptions): AgentSession {
        return createStoredSession(this.client, callSessionOptions(options), { agent_id: this.id }, undefined, {
            type: "telephony",
            from: options.from,
            to: options.to,
            call_policy: options.callPolicy,
        });
    }
    /** Save a revised configuration to this stored identity, preserving its name by default. */
    update(config: Agent, options: { name?: string } = {}): Promise<SavedAgent> {
        if (config.config.client !== this.client) {
            throw new V3ValidationError("SavedAgent.update requires a configuration bound to the same client");
        }
        return config.save({ agentId: this.id, name: options.name ?? this.name });
    }
    async delete(): Promise<void> {
        await this.raw.delete({ id: this.id });
    }
    /** Scan project number pages and return numbers assigned to this stored agent. */
    async listNumbers(): Promise<V3.NumberResponse[]> {
        const assigned: V3.NumberResponse[] = [];
        for await (const number of this.client.numbers.listAll({ limit: 100 })) {
            if (number.inbound?.agent_id === this.id) assigned.push(number);
        }
        return assigned;
    }
    assignNumber(number: string | V3.NumberResponse, options: AssignNumberOptions = {}): Promise<V3.NumberResponse> {
        return this.setNumber(number, this.id, options);
    }
    unassignNumber(number: string | V3.NumberResponse): Promise<V3.NumberResponse> {
        return this.setNumber(number, null);
    }
    private async setNumber(
        number: string | V3.NumberResponse,
        agent: string | null,
        options: AssignNumberOptions = {},
    ): Promise<V3.NumberResponse> {
        if (options.maxCallDurationSeconds !== undefined && options.maxCallDurationMs !== undefined)
            throw new V3ValidationError("Use maxCallDurationSeconds or maxCallDurationMs, not both");
        const seconds = options.maxCallDurationSeconds;
        if (seconds !== undefined && (!Number.isFinite(seconds) || seconds <= 0))
            throw new V3ValidationError("maxCallDurationSeconds must be a positive number");
        const policy = clean({
            ...options.callPolicy,
            max_call_duration_ms:
                options.maxCallDurationMs ??
                (seconds === undefined ? undefined : Math.round(seconds * 1000)) ??
                options.callPolicy?.max_call_duration_ms,
            max_silence_duration_ms: options.maxSilenceDurationMs ?? options.callPolicy?.max_silence_duration_ms,
        });
        let id: string | undefined;
        if (typeof number === "object") id = number.number_id;
        else if (number.startsWith("+")) {
            const normalize = (v: string) => v.replace(/[\s().-]/g, "");
            let found: V3.NumberResponse | undefined;
            for await (const candidate of this.client.numbers.listAll({ limit: 100 }))
                if (candidate.number && normalize(candidate.number) === normalize(number)) {
                    found = candidate;
                    break;
                }
            if (!found) throw new NumberNotFoundError(number, this.client.appId);
            id = found.number_id;
        } else id = number;
        if (!id) throw new V3ValidationError("Number assignment requires a number_id");
        for (let attempt = 0; ; attempt++) {
            const current = await this.client.numbers.get({ id }).withRawResponse();
            if (agent === null) {
                const currentInbound = current.data.inbound as
                    | { agent_id?: string | null; agent?: string | null }
                    | null
                    | undefined;
                const assigned = currentInbound?.agent_id ?? currentInbound?.agent ?? null;
                if (assigned !== null && assigned !== this.id) {
                    throw new PreconditionFailedError(
                        {
                            reason: "PreconditionFailed",
                            detail: `Number ${id} is assigned to agent ${assigned}, not ${this.id}`,
                        },
                        current.rawResponse,
                        () => this.client.numbers.get({ id }),
                    );
                }
            }
            try {
                return await this.client.numbers.update({
                    id,
                    ifMatch: etag(current),
                    inbound: {
                        agent_id: agent,
                        ...(agent !== null ? { call_policy: policy } : {}),
                    },
                });
            } catch (error) {
                if (!(error instanceof PreconditionFailedError) || attempt >= 1) throw error;
            }
        }
    }
}
