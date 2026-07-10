import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage } from "@langchain/core/messages";
import type { LLMProvider } from "./types";

export const nvidia: LLMProvider = {
  name: "Nvidia",
  invoke: async (prompt: string): Promise<string> => {
    const apiKey = import.meta.env.VITE_NVIDIA_API_KEY;
    if (!apiKey) {
      throw new Error("No Nvidia API key found in env!");
    }

    const chat = new ChatOpenAI({
      apiKey: apiKey,
      modelName: "meta/llama3-70b-instruct",
      configuration: {
        baseURL: "https://integrate.api.nvidia.com/v1",
      }
    });

    const response = await chat.invoke([
      new HumanMessage(prompt)
    ]);

    return response.content.toString();
  }
};
