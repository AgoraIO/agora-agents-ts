import { describe, expect, test } from "vitest";
import {
    AmazonTTS,
    CartesiaTTS,
    DeepgramTTS,
    ElevenLabsTTS,
    FishAudioTTS,
    GenericTTS,
    GoogleTTS,
    GradiumTTS,
    MicrosoftTTS,
    MiniMaxTTS,
    MistralTTS,
    MurfTTS,
    OpenAITTS,
    RimeTTS,
    SarvamTTS,
    SmallestAITTS,
} from "../../../src/agentkit/vendors/tts.js";
import {
    CredentialMode,
    type CredentialMode as CredentialModeType,
    SarvamTTSLanguage,
    type SarvamTTSLanguage as SarvamTTSLanguageType,
    SonioxTTS,
    SpekoTTS,
} from "../../../src/index.js";

describe("TTS vendor helpers", () => {
    test("Speko requires credentials and a positive sample rate", () => {
        expect(() => new SpekoTTS({ apiKey: "", sampleRate: 24000 })).toThrow("requires apiKey");
        expect(() => new SpekoTTS({ apiKey: "key", sampleRate: 0 })).toThrow("requires a positive sampleRate");
        expect(() => new SpekoTTS({ apiKey: "key", sampleRate: Number.POSITIVE_INFINITY })).toThrow(
            "requires a positive sampleRate",
        );
    });

    test("serializes provider params using the generated core shapes", () => {
        expect(
            new AmazonTTS({
                accessKey: "access",
                secretKey: "secret",
                region: "us-east-1",
                voiceId: "Joanna",
                engine: "neural",
            }).toConfig().params,
        ).toMatchObject({
            aws_access_key_id: "access",
            aws_secret_access_key: "secret",
            region_name: "us-east-1",
            voice: "Joanna",
            engine: "neural",
        });

        expect(
            new GoogleTTS({
                key: "{}",
                voiceName: "en-US-JennyNeural",
                languageCode: "en-US",
                sampleRate: 24000,
            }).toConfig().params,
        ).toMatchObject({
            credentials: "{}",
            VoiceSelectionParams: { name: "en-US-JennyNeural", language_code: "en-US" },
            AudioConfig: { sample_rate_hertz: 24000 },
        });

        expect(
            new CartesiaTTS({
                apiKey: "cartesia-key",
                voiceId: "voice",
                modelId: "sonic-2",
                sampleRate: 24000,
            }).toConfig().params,
        ).toMatchObject({
            api_key: "cartesia-key",
            model_id: "sonic-2",
            voice: { mode: "id", id: "voice" },
            output_format: { container: "raw", sample_rate: 24000 },
        });

        expect(new RimeTTS({ key: "rime-key", speaker: "speaker", modelId: "mist" }).toConfig().params).toMatchObject({
            api_key: "rime-key",
            speaker: "speaker",
            modelId: "mist",
        });

        expect(
            new FishAudioTTS({ key: "fish-key", referenceId: "ref", backend: "speech-1.5" }).toConfig().params,
        ).toMatchObject({
            api_key: "fish-key",
            reference_id: "ref",
            backend: "speech-1.5",
        });

        expect(
            new ElevenLabsTTS({
                key: "eleven-key",
                modelId: "eleven_flash_v2_5",
                voiceId: "voice",
                baseUrl: "wss://api.elevenlabs.io/v1",
            }).toConfig().params,
        ).toMatchObject({
            key: "eleven-key",
            base_url: "wss://api.elevenlabs.io/v1",
            model_id: "eleven_flash_v2_5",
            voice_id: "voice",
        });

        expect(
            new DeepgramTTS({
                apiKey: "deepgram-key",
                model: "aura-2-thalia-en",
                baseUrl: "wss://api.deepgram.com/v1/speak",
                sampleRate: 24000,
                additionalParams: { encoding: "linear16" },
            }).toConfig().params,
        ).toMatchObject({
            api_key: "deepgram-key",
            model: "aura-2-thalia-en",
            base_url: "wss://api.deepgram.com/v1/speak",
            sample_rate: 24000,
            encoding: "linear16",
        });

        expect(
            new GradiumTTS({
                apiKey: "gradium-key",
                url: "wss://api.gradium.ai/api/speech/tts",
                modelName: "default",
                voiceId: "voice",
                sampleRate: 24000,
                additionalParams: { output_format: "pcm" },
                skipPatterns: [1, 2],
            }).toConfig(),
        ).toEqual({
            vendor: "gradium",
            params: {
                output_format: "pcm",
                api_key: "gradium-key",
                url: "wss://api.gradium.ai/api/speech/tts",
                model_name: "default",
                voice_id: "voice",
                sample_rate: 24000,
            },
            skip_patterns: [1, 2],
        });

        expect(
            new MistralTTS({
                apiKey: "mistral-key",
                model: "voxtral-mini-tts-2603",
                voice: "voice",
                additionalParams: { response_format: "pcm" },
                skipPatterns: [1],
            }).toConfig(),
        ).toEqual({
            vendor: "mistral",
            params: {
                response_format: "pcm",
                api_key: "mistral-key",
                model: "voxtral-mini-tts-2603",
                voice: "voice",
            },
            skip_patterns: [1],
        });

        expect(
            new OpenAITTS({
                apiKey: "openai-key",
                voice: "coral",
                model: "gpt-4o-mini-tts",
                baseUrl: "https://api.openai.com/v1",
                instructions: "speak clearly",
            }).toConfig().params,
        ).toMatchObject({
            api_key: "openai-key",
            base_url: "https://api.openai.com/v1",
            model: "gpt-4o-mini-tts",
            voice: "coral",
            instructions: "speak clearly",
        });

        expect(new OpenAITTS({ voice: "coral" }).toConfig().params).toEqual({
            voice: "coral",
        });

        expect(
            new MiniMaxTTS({
                key: "minimax-key",
                groupId: "group",
                model: "speech-02-turbo",
                voiceId: "voice",
                url: "wss://api-uw.minimax.io/ws/v1/t2a_v2",
            }).toConfig().params,
        ).toMatchObject({
            key: "minimax-key",
            group_id: "group",
            model: "speech-02-turbo",
            voice_setting: { voice_id: "voice" },
            url: "wss://api-uw.minimax.io/ws/v1/t2a_v2",
        });

        expect(
            new MicrosoftTTS({ key: "ms-key", region: "eastus", voiceName: "en-US-JennyNeural" }).toConfig().params,
        ).toMatchObject({
            key: "ms-key",
            region: "eastus",
            voice_name: "en-US-JennyNeural",
        });

        const sarvamLanguage: SarvamTTSLanguageType = SarvamTTSLanguage.EnIn;
        expect(
            new SarvamTTS({
                key: "sarvam-key",
                speaker: "anushka",
                targetLanguageCode: sarvamLanguage,
                sampleRate: 24000,
                enablePreprocessing: true,
                model: "bulbul:v3",
                additionalParams: { model: "ignored-model", custom_flag: "custom-value" },
            }).toConfig().params,
        ).toMatchObject({
            api_subscription_key: "sarvam-key",
            speaker: "anushka",
            target_language_code: "en-IN",
            speech_sample_rate: 24000,
            enable_preprocessing: true,
            model: "bulbul:v3",
            custom_flag: "custom-value",
        });

        expect(
            new MurfTTS({
                key: "murf-key",
                voiceId: "Ariana",
                baseUrl: "wss://murf.example/ws",
                locale: "en-US",
                rate: 0,
                pitch: 0,
                model: "FALCON",
                sampleRate: 24000,
            }).toConfig().params,
        ).toMatchObject({
            api_key: "murf-key",
            base_url: "wss://murf.example/ws",
            voiceId: "Ariana",
            locale: "en-US",
            rate: 0,
            pitch: 0,
            model: "FALCON",
            sample_rate: 24000,
        });

        expect(new MurfTTS({ key: "murf-key" }).toConfig().params).toEqual({
            api_key: "murf-key",
        });
    });

    test("routes GenericTTS HTTP URLs and rejects unsupported protocols", () => {
        expect(new GenericTTS({ url: "https://tts.example.com/v1/audio/speech" }).toConfig()).toEqual({
            vendor: "generic_http",
            url: "https://tts.example.com/v1/audio/speech",
            params: {},
        });

        expect(() => new GenericTTS({ url: "wss://tts.example.com/v1/audio/speech" })).toThrow(
            "GenericTTS does not support the wss: protocol",
        );
        expect(() => new GenericTTS({ url: "tts.example.com/v1/audio/speech" })).toThrow(
            "GenericTTS requires url to be a valid absolute URL",
        );
    });

    test("serializes Gradium speakers in order", () => {
        expect(
            new GradiumTTS({
                apiKey: "gradium-key",
                speakers: [
                    { name: "Nolan", voiceId: "voice-nolan" },
                    { name: "Harper", voiceId: "voice-harper" },
                ],
            }).toConfig(),
        ).toEqual({
            vendor: "gradium",
            params: {
                api_key: "gradium-key",
                speakers: [
                    { name: "Nolan", voice_id: "voice-nolan" },
                    { name: "Harper", voice_id: "voice-harper" },
                ],
            },
        });
    });

    test("Gradium speakers win over additionalParams speakers", () => {
        const config = new GradiumTTS({
            apiKey: "gradium-key",
            speakers: [{ name: "Harper", voiceId: "voice-harper" }],
            additionalParams: { speakers: [{ name: "Other", voice_id: "other" }], output_format: "pcm" },
        }).toConfig();
        expect(config.params).toEqual({
            output_format: "pcm",
            api_key: "gradium-key",
            speakers: [{ name: "Harper", voice_id: "voice-harper" }],
        });
        expect(
            new GradiumTTS({
                apiKey: "gradium-key",
                additionalParams: { speakers: [{ name: "Raw", voice_id: "raw" }] },
            }).toConfig().params,
        ).toEqual({ api_key: "gradium-key", speakers: [{ name: "Raw", voice_id: "raw" }] });
    });

    test("rejects invalid Gradium speakers", () => {
        const apiKey = "gradium-key";
        const harper = { name: "Harper", voiceId: "voice-harper" };
        expect(() => new GradiumTTS({ apiKey, speakers: [] })).toThrow("GradiumTTS speakers must be a non-empty list");
        expect(() => new GradiumTTS({ apiKey, voiceId: "voice", speakers: [harper] })).toThrow(
            "GradiumTTS accepts voiceId or speakers, not both",
        );
        expect(() => new GradiumTTS({ apiKey, speakers: [harper, { name: "  ", voiceId: "v" }] })).toThrow(
            "GradiumTTS speakers[1] requires name",
        );
        expect(() => new GradiumTTS({ apiKey, speakers: [{ voiceId: "v" } as never] })).toThrow(
            "GradiumTTS speakers[0] requires name",
        );
        expect(() => new GradiumTTS({ apiKey, speakers: [{ name: "Nolan", voiceId: "" }] })).toThrow(
            "GradiumTTS speakers[0] requires voiceId",
        );
        expect(() => new GradiumTTS({ apiKey, speakers: [harper, { name: "Harper", voiceId: "other" }] })).toThrow(
            'GradiumTTS speaker name "Harper" is duplicated',
        );
        expect(() => new GradiumTTS({ apiKey, speakers: [{ name: "{Harper}", voiceId: "v" }] })).toThrow(
            'GradiumTTS speaker name "{Harper}" must not contain { or }',
        );
        expect(() => new GradiumTTS({ apiKey, speakers: [{ name: "Nol}an", voiceId: "v" }] })).toThrow(
            "must not contain { or }",
        );
        // Names are case-sensitive.
        expect(
            () => new GradiumTTS({ apiKey, speakers: [harper, { name: "harper", voiceId: "voice-2" }] }),
        ).not.toThrow();
    });

    test("rejects invalid managed and BYOK TTS shapes at runtime", () => {
        expect(() => new GradiumTTS({ apiKey: "" })).toThrow("GradiumTTS requires apiKey");
        expect(() => new MistralTTS({ apiKey: "" })).toThrow("MistralTTS requires apiKey");
        expect(() => new OpenAITTS({ voice: "alloy", model: "tts-1-hd" } as never)).toThrow(
            "OpenAITTS requires apiKey unless using the Agora-managed tts-1 model",
        );
        expect(() => new OpenAITTS({ apiKey: "openai-key", voice: "alloy", model: "tts-1-hd" } as never)).toThrow(
            "OpenAITTS requires baseUrl",
        );
        expect(() => new MiniMaxTTS({ model: "unsupported-model" } as never)).toThrow(
            "MiniMaxTTS requires key unless using a supported Agora-managed model",
        );
        expect(
            () =>
                new MiniMaxTTS({
                    key: "minimax-key",
                    groupId: "group",
                    model: "speech-02-turbo",
                    voiceId: "voice",
                } as never),
        ).toThrow("MiniMaxTTS requires url");
        expect(
            () =>
                new RimeTTS({
                    credentialMode: CredentialMode.Managed,
                    baseUrl: "wss://users.rime.ai/ws",
                } as never),
        ).toThrow("RimeTTS requires modelId");
        expect(() => new RimeTTS({ credentialMode: CredentialMode.Managed, modelId: "mist" } as never)).toThrow(
            "RimeTTS requires baseUrl",
        );
        expect(() => new RimeTTS({ key: "rime-key", speaker: "speaker" } as never)).toThrow("RimeTTS requires modelId");
        expect(() => new RimeTTS({ modelId: "mist" } as never)).toThrow("RimeTTS requires key");
        expect(() => new RimeTTS({ key: "rime-key", modelId: "mist" } as never)).toThrow("RimeTTS requires speaker");
    });

    test("serializes Rime credential modes", () => {
        const managedMode: CredentialModeType = CredentialMode.Managed;

        expect(
            new RimeTTS({
                credentialMode: managedMode,
                modelId: "mist",
                baseUrl: "wss://users.rime.ai/ws",
            }).toConfig(),
        ).toEqual({
            vendor: "rime",
            credential_mode: "managed",
            params: { modelId: "mist", base_url: "wss://users.rime.ai/ws" },
        });

        expect(
            new RimeTTS({
                credentialMode: CredentialMode.Byok,
                key: "rime-key",
                speaker: "speaker",
                modelId: "mist",
            }).toConfig(),
        ).toEqual({
            vendor: "rime",
            credential_mode: "byok",
            params: { api_key: "rime-key", speaker: "speaker", modelId: "mist" },
        });
    });

    test("serializes Smallest AI provider params", () => {
        expect(
            new SmallestAITTS({
                apiKey: "smallest-key",
                model: "lightning-v2",
                voiceId: "emily",
                sampleRate: 24000,
                speed: 1.1,
                language: "en",
                mathNotation: true,
                pronunciationDicts: ["products"],
                skipPatterns: [1, 2],
            }).toConfig(),
        ).toEqual({
            vendor: "smallestai",
            params: {
                api_key: "smallest-key",
                model: "lightning-v2",
                voice_id: "emily",
                sample_rate: 24000,
                speed: 1.1,
                language: "en",
                math_notation: true,
                pronunciation_dicts: ["products"],
            },
            skip_patterns: [1, 2],
        });
        expect(() => new SmallestAITTS({ apiKey: "" })).toThrow("SmallestAITTS requires apiKey");
    });
});

describe("Soniox TTS", () => {
    test("Soniox maps all optional fields and explicit options win", () => {
        const tts = new SonioxTTS({
            apiKey: "k",
            baseUrl: "wss://tts.soniox.com",
            model: "model",
            language: "en",
            voice: "voice",
            sampleRate: 24000,
            speed: 0.7,
            reduceSilence: false,
            returnTimestamps: false,
            clientReferenceId: "ref",
            dump: false,
            skipPatterns: [1],
            additionalParams: { api_key: "overridden", reduce_silence: true, future_param: 42 },
        });
        expect(tts.areaScope).toBe("global");
        expect(tts.toConfig()).toEqual({
            vendor: "soniox",
            params: {
                api_key: "k",
                base_url: "wss://tts.soniox.com",
                model: "model",
                language: "en",
                voice: "voice",
                sample_rate: 24000,
                speed: 0.7,
                reduce_silence: false,
                return_timestamps: false,
                client_reference_id: "ref",
                dump: false,
                future_param: 42,
            },
            skip_patterns: [1],
        });
    });

    test("requires only an API key and omits optional fields", () => {
        expect(new SonioxTTS({ apiKey: "k" }).toConfig()).toEqual({ vendor: "soniox", params: { api_key: "k" } });
    });

    test("rejects an empty API key", () => {
        expect(() => new SonioxTTS({ apiKey: "" })).toThrow();
    });

    test.each([0.6, 1.4, Number.NaN])("rejects Soniox speed %s", (speed) => {
        expect(() => new SonioxTTS({ apiKey: "k", speed })).toThrow();
    });
});
