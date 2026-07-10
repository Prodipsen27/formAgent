import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage } from "@langchain/core/messages";
import type { LLMProvider } from "./types";

export const gpt4o: LLMProvider = {
  name: "GPT-4o",
  invoke: async (prompt: string): Promise<string> => {
    const apiKey = import.meta.env.VITE_GITHUB_TOKEN;
    if (!apiKey) {
      throw new Error("No Github token found in env!");
    }

    const chat = new ChatOpenAI({
      apiKey: apiKey,
      modelName: "gpt-4o-mini",
      configuration: {
        baseURL: "https://models.inference.ai.azure.com",
      }
    });

    const response = await chat.invoke([
      new HumanMessage(prompt)
    ]);

    return response.content.toString();
  },
  invokeStructured: async <T>(prompt: string, schema: any): Promise<T> => {
    const apiKey = (import.meta as any).env?.VITE_OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("No OpenAI API key found in env!");
    }
    const chat = new ChatOpenAI({
      apiKey: apiKey,
      modelName: "gpt-4o",
    });
    const structuredModel = chat.withStructuredOutput(schema);
    const response = await structuredModel.invoke([
      new HumanMessage(prompt)
    ]);
    return response as T;
  }
};
