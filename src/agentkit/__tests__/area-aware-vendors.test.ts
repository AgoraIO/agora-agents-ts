import { AgoraClient } from "../../AgoraPoolClient.js";
import { Area } from "../../core/domain/index.js";
import {
    ElevenLabsSTT,
    FishAudioSTT,
    MiniMaxDuplexTTS,
    type MiniMaxDuplexTTSOptions,
    QwenSTT,
    SonioxTTS,
    SpekoLLM,
    SpekoSTT,
    SpekoTTS,
    type SpekoTTSOptions,
    StepFunSTT,
} from "../../index.js";
import { Agent } from "../Agent.js";
import type {
    CNLlmVendor,
    CNMllmVendor,
    CNSttVendor,
    CNTtsVendor,
    GlobalLlmVendor,
    GlobalMllmVendor,
    GlobalSttVendor,
    GlobalTtsVendor,
} from "../region-vendors.js";
import { AliyunLLM, FengmingSTT, MiniMaxCNTTS } from "../vendors/cn.js";
import { OpenAI } from "../vendors/llm.js";
import type { AzureOpenAIRealtimeOptions, AzureOpenAIRealtimeParams, QwenOmniOptions } from "../vendors/mllm.js";
import { AzureOpenAIRealtime, FishAudioRealtime, QwenOmni, RimePrism, SonioxOmnio } from "../vendors/mllm.js";
import { DeepgramSTT, GeminiSTT, RTZRSTT, SmallestAISTT } from "../vendors/stt.js";
import { GenericTTS, MiniMaxTTS, SmallestAITTS } from "../vendors/tts.js";

const client = new AgoraClient({
    area: Area.US,
    appId: "app-id",
    appCertificate: "app-certificate-0123456789abcdef",
});

new Agent({ client, turnDetection: { language: "en-US" } })
    .withStt(new DeepgramSTT({ model: "nova-3", language: "en-US" }))
    .withLlm(new OpenAI({ model: "gpt-5-mini" }))
    .withTts(new MiniMaxTTS({ model: "speech-2.6-turbo", voiceId: "English_captivating_female1" }))
    .createSession({
        name: "assistant",
        channel: "test-room",
        agentUid: "1",
        remoteUids: ["100"],
    });

// Area and provider may differ.
new Agent({ client }).withStt(new FengmingSTT());
new Agent({ client }).withLlm(
    new AliyunLLM({ url: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", model: "qwen-plus" }),
);
new Agent({ client }).withTts(
    new MiniMaxCNTTS({ key: "minimax-key", model: "speech-01-turbo", voiceSetting: { voice_id: "female-shaonv" } }),
);
const globalGenericTts: GlobalTtsVendor = new GenericTTS({ url: "https://tts.example.com/v1/audio/speech" });
new Agent({ client }).withTts(globalGenericTts);
const globalGeminiStt: GlobalSttVendor = new GeminiSTT({
    apiKey: "gemini-key",
    model: "gemini-3.7-transcribe-live",
    language: "en-US",
});
new Agent({ client }).withStt(globalGeminiStt);
const globalSmallestStt: GlobalSttVendor = new SmallestAISTT({ apiKey: "smallest-key" });
const globalElevenLabsStt: GlobalSttVendor = new ElevenLabsSTT({ apiKey: "elevenlabs-key" });
const globalFishAudioStt: GlobalSttVendor = new FishAudioSTT({ apiKey: "fish-key" });
const cnQwenStt: CNSttVendor = new QwenSTT({ apiKey: "qwen-key" });
new Agent({ client }).withStt(globalElevenLabsStt).withStt(globalFishAudioStt).withStt(cnQwenStt);

// @ts-expect-error ElevenLabs ASR is a global provider.
const _invalidCnElevenLabsStt: CNSttVendor = new ElevenLabsSTT({ apiKey: "key" });
// @ts-expect-error Fish Audio ASR is a global provider.
const _invalidCnFishAudioStt: CNSttVendor = new FishAudioSTT({ apiKey: "key" });
// @ts-expect-error Qwen ASR is a mainland China provider.
const _invalidGlobalQwenStt: GlobalSttVendor = new QwenSTT({ apiKey: "key" });
const globalRtzrStt: GlobalSttVendor = new RTZRSTT({ clientId: "rtzr-client", clientSecret: "rtzr-secret" });
const globalSmallestTts: GlobalTtsVendor = new SmallestAITTS({ apiKey: "smallest-key" });
new Agent({ client }).withStt(globalSmallestStt).withStt(globalRtzrStt).withTts(globalSmallestTts);
const globalMllm: GlobalMllmVendor = new AzureOpenAIRealtime({
    apiKey: "azure-key",
    url: "wss://example.openai.azure.com/openai/realtime",
    turnDetection: { mode: "server_vad" },
});
new Agent({ client }).withMllm(globalMllm);
const globalFishMllm: GlobalMllmVendor = new FishAudioRealtime({ apiKey: "fish-key", voice: "fish-voice" });
new Agent({ client }).withMllm(globalFishMllm);
const globalSonioxMllm: GlobalMllmVendor = new SonioxOmnio({ apiKey: "soniox-key" });
new Agent({ client }).withMllm(globalSonioxMllm);
const globalRimeMllm: GlobalMllmVendor = new RimePrism({ apiKey: "rime-key" });
new Agent({ client }).withMllm(globalRimeMllm);

type Assert<T extends true> = T;
type IsExact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type IsRequired<T, K extends keyof T> = Pick<T, K> extends Required<Pick<T, K>> ? true : false;
type _AzureOptionsExposeOnlySupportedFields = Assert<
    IsExact<
        keyof AzureOpenAIRealtimeOptions,
        | "apiKey"
        | "url"
        | "model"
        | "voice"
        | "instructions"
        | "maxHistory"
        | "greetingMessage"
        | "outputModalities"
        | "messages"
        | "params"
        | "turnDetection"
        | "mcpServers"
        | "tools"
    >
>;
type _AzureParamsExposeOnlySupportedFields = Assert<
    IsExact<keyof AzureOpenAIRealtimeParams, "instructions" | "model" | "voice">
>;
type _AzureTurnDetectionIsRequired = Assert<IsRequired<AzureOpenAIRealtimeOptions, "turnDetection">>;
type _QwenUrlIsRequired = Assert<IsRequired<QwenOmniOptions, "url">>;
type _QwenTurnDetectionIsOptional = Assert<IsExact<IsRequired<QwenOmniOptions, "turnDetection">, false>>;

// @ts-expect-error Smallest AI STT is a global vendor.
const _invalidCnSmallestStt: CNSttVendor = new SmallestAISTT({ apiKey: "smallest-key" });
// @ts-expect-error RTZR STT is a global vendor.
const _invalidCnRtzrStt: CNSttVendor = new RTZRSTT({ clientId: "rtzr-client", clientSecret: "rtzr-secret" });
// @ts-expect-error Smallest AI TTS is a global vendor.
const _invalidCnSmallestTts: CNTtsVendor = new SmallestAITTS({ apiKey: "smallest-key" });

// @ts-expect-error Qwen Omni is a Chinese mainland MLLM vendor.
const _invalidGlobalMllm: GlobalMllmVendor = new QwenOmni({
    apiKey: "key",
    model: "qwen3.5-omni-plus-realtime",
    url: "wss://dashscope.aliyuncs.com/api-ws/v1/realtime",
    turnDetection: { mode: "server_vad" },
});

{
    const client = new AgoraClient({
        area: Area.CN,
        appId: "app-id",
        appCertificate: "app-certificate-0123456789abcdef",
    });

    new Agent({ client, turnDetection: { language: "zh-CN" } })
        .withStt(new FengmingSTT())
        .withLlm(
            new AliyunLLM({
                url: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
                model: "qwen-plus",
            }),
        )
        .withTts(
            new MiniMaxCNTTS({
                key: "minimax-key",
                model: "speech-01-turbo",
                voiceSetting: { voice_id: "female-shaonv" },
                audioSetting: { sample_rate: 16000 },
            }),
        )
        .createSession({
            name: "assistant",
            channel: "cn-room",
            agentUid: "1",
            remoteUids: ["100"],
        });

    new Agent({ client }).withStt(new DeepgramSTT({ model: "nova-3", language: "en-US" }));
    new Agent({ client }).withLlm(new OpenAI({ model: "gpt-5-mini" }));
    new Agent({ client }).withTts(
        new MiniMaxTTS({ model: "speech-2.6-turbo", voiceId: "English_captivating_female1" }),
    );
    const cnGenericTts: CNTtsVendor = new GenericTTS({ url: "https://tts.example.cn/v1/audio/speech" });
    new Agent({ client }).withTts(cnGenericTts);
    const cnMllm: CNMllmVendor = new QwenOmni({
        apiKey: "key",
        model: "qwen3.5-omni-plus-realtime",
        url: "wss://dashscope.aliyuncs.com/api-ws/v1/realtime",
    });
    new Agent({ client }).withMllm(cnMllm);
    // @ts-expect-error Fish Audio Realtime is a global MLLM vendor.
    const _invalidCnFishMllm: CNMllmVendor = new FishAudioRealtime({ apiKey: "fish-key", voice: "fish-voice" });
    // @ts-expect-error Soniox Omnio is a global MLLM vendor.
    const _invalidCnSonioxMllm: CNMllmVendor = new SonioxOmnio({ apiKey: "soniox-key" });
    // @ts-expect-error Rime Prism is a global MLLM vendor.
    const _invalidCnRimeMllm: CNMllmVendor = new RimePrism({ apiKey: "rime-key" });
    // @ts-expect-error Azure OpenAI Realtime is a global MLLM vendor.
    const _invalidCnMllm: CNMllmVendor = new AzureOpenAIRealtime({
        apiKey: "azure-key",
        url: "wss://example.openai.azure.com/openai/realtime",
        turnDetection: { mode: "server_vad" },
    });
}

new Agent({ client }).withStt(new DeepgramSTT({ model: "nova-3", language: "en-US" }));

function checkSpeechVendorTypes() {
    const duplex = new MiniMaxDuplexTTS({ key: "k", model: "m", voiceSetting: { voice_id: "v" } });
    const cnTts: CNTtsVendor = duplex;
    const cnStt: CNSttVendor = new StepFunSTT({ apiKey: "k" });
    const globalTts: GlobalTtsVendor = new SonioxTTS({ apiKey: "k" });
    // @ts-expect-error MiniMax duplex currently has only a CN variant.
    const invalidGlobalTts: GlobalTtsVendor = duplex;
    // @ts-expect-error StepFun ASR is a CN vendor.
    const invalidGlobalStt: GlobalSttVendor = cnStt;
    // @ts-expect-error Duplex requires a voice setting; timber weights do not replace it.
    const missingVoice: MiniMaxDuplexTTSOptions = { key: "k", model: "m" };
    return { cnTts, cnStt, globalTts, invalidGlobalTts, invalidGlobalStt, missingVoice };
}

void checkSpeechVendorTypes;

const spekoStt: GlobalSttVendor = new SpekoSTT({ apiKey: "speko-key" });
const spekoLlm: GlobalLlmVendor = new SpekoLLM({ apiKey: "speko-key" });
const spekoTts: GlobalTtsVendor<24000> = new SpekoTTS({ apiKey: "speko-key", sampleRate: 24000 });
new Agent({ client }).withStt(spekoStt).withLlm(spekoLlm).withTts(spekoTts);

// @ts-expect-error Speko STT is a global vendor.
const _invalidCnSpekoStt: CNSttVendor = spekoStt;
// @ts-expect-error Speko LLM is a global vendor.
const _invalidCnSpekoLlm: CNLlmVendor = spekoLlm;
// @ts-expect-error Speko TTS is a global vendor.
const _invalidCnSpekoTts: CNTtsVendor = spekoTts;
// @ts-expect-error Speko TTS requires a sample rate.
const _invalidSpekoTtsOptions: SpekoTTSOptions = { apiKey: "speko-key" };
