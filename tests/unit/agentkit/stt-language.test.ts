import { describe, expect, test } from "vitest";
import { AgoraClient } from "../../../src/AgoraPoolClient.js";
import { Agent } from "../../../src/agentkit/Agent.js";
import { QwenSTT } from "../../../src/agentkit/vendors/cn.js";
import { OpenAI } from "../../../src/agentkit/vendors/llm.js";
import {
    AmazonSTT,
    AssemblyAISTT,
    DeepgramSTT,
    ElevenLabsSTT,
    FishAudioSTT,
    GoogleSTT,
    OpenAISTT,
    RTZRSTT,
    SmallestAISTT,
    SpeechmaticsSTT,
    SpekoSTT,
} from "../../../src/agentkit/vendors/stt.js";
import { ElevenLabsTTS } from "../../../src/agentkit/vendors/tts.js";
import { Area } from "../../../src/core/domain/index.js";

const TEST_AGENT_CLIENT = new AgoraClient({
    area: Area.US,
    appId: "test-app-id",
    appCertificate: "test-app-certificate-01234567890",
});

const TEST_CN_AGENT_CLIENT = new AgoraClient({
    area: Area.CN,
    appId: "test-app-id",
    appCertificate: "test-app-certificate-01234567890",
});

function baseAgent() {
    return new Agent({ client: TEST_AGENT_CLIENT })
        .withLlm(
            new OpenAI({ apiKey: "llm-key", model: "gpt-4o-mini", url: "https://api.openai.com/v1/chat/completions" }),
        )
        .withTts(
            new ElevenLabsTTS({
                key: "tts-key",
                voiceId: "voice",
                modelId: "eleven_flash_v2_5",
                baseUrl: "wss://api.elevenlabs.io/v1",
            }),
        );
}

describe("STT language serialization", () => {
    test.each([ElevenLabsSTT, FishAudioSTT, QwenSTT, SpekoSTT])("%s rejects an empty API key", (Provider) => {
        expect(() => new Provider({ apiKey: "" })).toThrow("requires apiKey");
    });

    test("keeps STT language on vendor params and defaults turn_detection", () => {
        const properties = baseAgent()
            .withStt(new SpeechmaticsSTT({ apiKey: "stt-key", language: "en" }))
            .toProperties({
                channel: "channel",
                token: "token",
                agentUid: "1001",
                remoteUids: ["1002"],
            });

        expect(properties.asr).toMatchObject({
            vendor: "speechmatics",
            language: "en-US",
            params: {
                key: "stt-key",
                language: "en",
            },
        });
        expect(properties.turn_detection).toMatchObject({ language: "en-US" });
    });

    test("keeps bare Speechmatics language as a vendor param only", () => {
        const properties = baseAgent()
            .withStt(new SpeechmaticsSTT({ apiKey: "stt-key", language: "en" }))
            .toProperties({
                channel: "channel",
                token: "token",
                agentUid: "1001",
                remoteUids: ["1002"],
            });

        expect(properties.turn_detection).toMatchObject({ language: "en-US" });
        expect(properties.asr).toMatchObject({
            vendor: "speechmatics",
            language: "en-US",
            params: {
                key: "stt-key",
                language: "en",
            },
        });
    });

    test("uses turn detection language when it differs from provider language", () => {
        const properties = new Agent({ client: TEST_AGENT_CLIENT, turnDetection: { language: "fr-FR" } })
            .withLlm(
                new OpenAI({
                    apiKey: "llm-key",
                    model: "gpt-4o-mini",
                    url: "https://api.openai.com/v1/chat/completions",
                }),
            )
            .withTts(
                new ElevenLabsTTS({
                    key: "tts-key",
                    voiceId: "voice",
                    modelId: "eleven_flash_v2_5",
                    baseUrl: "wss://api.elevenlabs.io/v1",
                }),
            )
            .withStt(new SpeechmaticsSTT({ apiKey: "stt-key", language: "en" }))
            .toProperties({
                channel: "channel",
                token: "token",
                agentUid: "1001",
                remoteUids: ["1002"],
            });

        expect(properties.asr).toMatchObject({
            vendor: "speechmatics",
            language: "fr-FR",
            params: {
                language: "en",
            },
        });
        expect(properties.turn_detection).toMatchObject({ language: "fr-FR" });
    });

    test("rejects invalid turn detection language", () => {
        expect(() =>
            new Agent({ client: TEST_AGENT_CLIENT, turnDetection: { language: "xx" as never } })
                .withLlm(
                    new OpenAI({
                        apiKey: "llm-key",
                        model: "gpt-4o-mini",
                        url: "https://api.openai.com/v1/chat/completions",
                    }),
                )
                .withTts(
                    new ElevenLabsTTS({
                        key: "tts-key",
                        voiceId: "voice",
                        modelId: "eleven_flash_v2_5",
                        baseUrl: "wss://api.elevenlabs.io/v1",
                    }),
                )
                .toProperties({
                    channel: "channel",
                    token: "token",
                    agentUid: "1001",
                    remoteUids: ["1002"],
                }),
        ).toThrow("Invalid turnDetection.language: xx");
    });

    test("defaults to ares and keeps default interaction language outside CN when STT is omitted", () => {
        const properties = baseAgent().toProperties({
            channel: "channel",
            token: "token",
            agentUid: "1001",
            remoteUids: ["1002"],
        });

        expect(properties.asr).toEqual({ vendor: "ares", language: "en-US" });
        expect(properties.turn_detection).toEqual({ language: "en-US" });
    });

    test("defaults to fengming and keeps turn detection language for CN clients when STT is omitted", () => {
        const properties = new Agent({ client: TEST_CN_AGENT_CLIENT, turnDetection: { language: "zh-CN" } })
            .withLlm(
                new OpenAI({
                    apiKey: "llm-key",
                    model: "gpt-4o-mini",
                    url: "https://api.openai.com/v1/chat/completions",
                }),
            )
            .withTts(
                new ElevenLabsTTS({
                    key: "tts-key",
                    voiceId: "voice",
                    modelId: "eleven_flash_v2_5",
                    baseUrl: "wss://api.elevenlabs.io/v1",
                }),
            )
            .toProperties({
                channel: "channel",
                token: "token",
                agentUid: "1001",
                remoteUids: ["1002"],
            });

        expect(properties.asr).toEqual({ vendor: "fengming", language: "zh-CN" });
        expect(properties.turn_detection).toEqual({ language: "zh-CN" });
    });

    test("serializes documented provider params without promoting provider language", () => {
        const deepgramManaged = new DeepgramSTT({ model: "nova-3", language: "en-US" }).toConfig();
        expect(deepgramManaged).not.toHaveProperty("language");
        expect(deepgramManaged.params).toMatchObject({
            model: "nova-3",
            language: "en-US",
        });

        expect(() => new DeepgramSTT({ model: "enhanced" } as never)).toThrow(
            "DeepgramSTT requires apiKey unless using a supported Agora-managed model",
        );

        expect(new DeepgramSTT({ apiKey: "dg-key", language: "en" }).toConfig().params).toMatchObject({
            api_key: "dg-key",
            language: "en",
        });

        expect(() => new RTZRSTT({ clientId: "", clientSecret: "secret" })).toThrow("RTZRSTT requires clientId");

        expect(
            new OpenAISTT({
                apiKey: "openai-key",
                model: "gpt-4o-mini-transcribe",
                language: "en",
                prompt: "Transcribe English speech",
            }).toConfig().params,
        ).toEqual({
            api_key: "openai-key",
            input_audio_transcription: {
                model: "gpt-4o-mini-transcribe",
                language: "en",
                prompt: "Transcribe English speech",
            },
        });

        expect(() => new OpenAISTT({ apiKey: "openai-key", language: "en" }).toConfig()).toThrow(
            "OpenAISTT: inputAudioTranscription.prompt is required",
        );

        expect(() => new OpenAISTT({ apiKey: "openai-key", prompt: "Transcribe speech" }).toConfig()).toThrow(
            "OpenAISTT: inputAudioTranscription.language is required",
        );

        expect(
            new GoogleSTT({
                projectId: "project",
                location: "global",
                adcCredentialsString: "{}",
                language: "en-US",
                model: "long",
            }).toConfig().params,
        ).toMatchObject({
            project_id: "project",
            location: "global",
            adc_credentials_string: "{}",
            language: "en-US",
            model: "long",
        });

        expect(
            new AmazonSTT({
                accessKey: "access",
                secretKey: "secret",
                region: "us-east-1",
                language: "en-US",
            }).toConfig().params,
        ).toMatchObject({
            access_key_id: "access",
            secret_access_key: "secret",
            region: "us-east-1",
            language_code: "en-US",
        });

        const assemblyAiConfig = new AssemblyAISTT({
            apiKey: "assembly-key",
            language: "en-US",
            ws_url: "wss://example.test/ws",
        }).toConfig();
        expect(assemblyAiConfig).not.toHaveProperty("language");
        expect(assemblyAiConfig.params).toMatchObject({
            api_key: "assembly-key",
            language: "en-US",
            ws_url: "wss://example.test/ws",
        });
    });

    test("keeps AssemblyAI params nested and sources asr language from turn detection", () => {
        const properties = new Agent({ client: TEST_AGENT_CLIENT, turnDetection: { language: "fr-FR" } })
            .withLlm(
                new OpenAI({
                    apiKey: "llm-key",
                    model: "gpt-4o-mini",
                    url: "https://api.openai.com/v1/chat/completions",
                }),
            )
            .withTts(
                new ElevenLabsTTS({
                    key: "tts-key",
                    voiceId: "voice",
                    modelId: "eleven_flash_v2_5",
                    baseUrl: "wss://api.elevenlabs.io/v1",
                }),
            )
            .withStt(
                new AssemblyAISTT({
                    apiKey: "assembly-key",
                    language: "en-US",
                    ws_url: "wss://example.test/ws",
                }),
            )
            .toProperties({
                channel: "channel",
                token: "token",
                agentUid: "1001",
                remoteUids: ["1002"],
            });

        expect(properties.asr).toEqual({
            vendor: "assemblyai",
            language: "fr-FR",
            params: {
                api_key: "assembly-key",
                language: "en-US",
                ws_url: "wss://example.test/ws",
            },
        });
        expect(properties.turn_detection).toEqual({ language: "fr-FR" });
    });

    test("serializes Smallest AI provider params without promoting provider language", () => {
        expect(
            new SmallestAISTT({
                apiKey: "smallest-key",
                language: "zh",
                url: "wss://api.us.smallest.ai/waves/v1/stt/live",
                sampleRate: 16000,
                encoding: "linear16",
                wordTimestamps: true,
                sentenceTimestamps: true,
                diarize: true,
                vadEvents: true,
                endpointing: true,
                eouTimeoutMs: 480,
                format: true,
                finalizeOnWords: true,
                maxWords: "100",
                punctuate: true,
                capitalize: true,
                itnNormalize: true,
                fullTranscript: true,
                keywords: "Codex:2,Smallest AI:2",
                redactPii: false,
                redactPci: false,
            }).toConfig(),
        ).toEqual({
            vendor: "smallestai",
            params: {
                api_key: "smallest-key",
                language: "zh",
                url: "wss://api.us.smallest.ai/waves/v1/stt/live",
                sample_rate: 16000,
                encoding: "linear16",
                word_timestamps: "true",
                sentence_timestamps: "true",
                diarize: "true",
                vad_events: "true",
                endpointing: "true",
                eou_timeout_ms: 480,
                format: "true",
                finalize_on_words: "true",
                max_words: "100",
                punctuate: "true",
                capitalize: "true",
                itn_normalize: "true",
                full_transcript: "true",
                keywords: "Codex:2,Smallest AI:2",
                redact_pii: "false",
                redact_pci: "false",
            },
        });
        expect(() => new SmallestAISTT({ apiKey: "" })).toThrow("SmallestAISTT requires apiKey");
    });
});

describe("turn detection multi-language", () => {
    const sessionOptions = { channel: "channel", token: "token", agentUid: "1001", remoteUids: ["1002"] };

    test("joins a language list into a comma-separated asr.language and falls back to silence VAD", () => {
        const properties = baseAgent()
            .withTurnDetection({ language: ["en-US", "es-ES", "fr-FR"] })
            .toProperties(sessionOptions);

        expect(properties.asr).toMatchObject({ vendor: "ares", language: "en-US,es-ES,fr-FR" });
        expect(properties.turn_detection).toMatchObject({
            language: "en-US,es-ES,fr-FR",
            config: { end_of_speech: { mode: "vad" } },
        });
    });

    test("keeps caller VAD settings and removes duplicate languages", () => {
        const properties = baseAgent()
            .withTurnDetection({
                language: ["en-US", "hi-IN", "en-US"],
                config: {
                    speech_threshold: 0.5,
                    end_of_speech: { mode: "vad", vad_config: { silence_duration_ms: 640 } },
                },
            })
            .toProperties(sessionOptions);

        expect(properties.asr).toMatchObject({ language: "en-US,hi-IN" });
        expect(properties.turn_detection).toMatchObject({
            language: "en-US,hi-IN",
            config: { speech_threshold: 0.5, end_of_speech: { mode: "vad", vad_config: { silence_duration_ms: 640 } } },
        });
    });

    test("a one-item list behaves like a single language", () => {
        const properties = baseAgent()
            .withTurnDetection({ language: ["ja-JP"] })
            .toProperties(sessionOptions);

        expect(properties.asr).toMatchObject({ language: "ja-JP" });
        expect(properties.turn_detection?.config).toBeUndefined();
    });

    test("allows semantic EoS with one English or Chinese language", () => {
        const properties = baseAgent()
            .withTurnDetection({ language: "zh-CN", config: { end_of_speech: { mode: "semantic" } } })
            .toProperties(sessionOptions);

        expect(properties.asr).toMatchObject({ language: "zh-CN" });
        expect(properties.turn_detection).toMatchObject({ config: { end_of_speech: { mode: "semantic" } } });
    });

    test("rejects a language list with semantic EoS at runtime", () => {
        const agent = baseAgent().withTurnDetection({
            language: ["en-US", "zh-CN"],
            config: { end_of_speech: { mode: "semantic" } },
        } as never);

        expect(() => agent.toProperties(sessionOptions)).toThrow(/cannot be a list/);
    });

    test("rejects semantic EoS with a non English or Chinese language at runtime", () => {
        const agent = baseAgent().withTurnDetection({
            language: "fr-FR",
            config: { end_of_speech: { mode: "semantic" } },
        } as never);

        expect(() => agent.toProperties(sessionOptions)).toThrow(/only English and Chinese/);
    });

    test("rejects empty and unknown language lists", () => {
        expect(() =>
            baseAgent()
                .withTurnDetection({ language: [] as never })
                .toProperties(sessionOptions),
        ).toThrow(/must not be an empty list/);
        expect(() =>
            baseAgent()
                .withTurnDetection({ language: ["en-US", "xx-XX" as never] })
                .toProperties(sessionOptions),
        ).toThrow(/Invalid turnDetection.language: xx-XX/);
    });
});
