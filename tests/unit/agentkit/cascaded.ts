import type { AgentOptions } from "../../../src/index.js";
import { Agent, OpenAI, OpenAITTS } from "../../../src/index.js";

const llm = new OpenAI({ model: "gpt-4o-mini" });
const tts = new OpenAITTS({ voice: "alloy" });

/** The stages that every cascaded pipeline needs, for direct builder calls. */
export const stages = { llm: llm.toConfig(), tts: tts.toConfig() };

/** The same stages as sent to the API. */
export const wireStages = {
    llm: { vendor: "openai", model: "gpt-4o-mini", credential: { mode: "managed" as const } },
    tts: { vendor: "openai", credential: { mode: "managed" as const } },
};

/** An agent with managed LLM and TTS stages. A test overrides the ones it covers. */
export function cascadedAgent(options: AgentOptions) {
    return new Agent(options).withLlm(llm).withTts(tts);
}
