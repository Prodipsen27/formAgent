import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { HumanMessage } from "@langchain/core/messages";
import type { LLMProvider } from "./types";

export const gemini: LLMProvider = {
  name: "Gemini",
  invoke: async (prompt: string): Promise<string> => {
    const apiKey = import.meta.env.VITE_GOOGLE_API_KEY;
    if (!apiKey) {
      throw new Error("No Google API key found in env!");
    }

    const chat = new ChatGoogleGenerativeAI({
      apiKey: apiKey,
      model: "gemini-1.5-flash",
    });

    const response = await chat.invoke([
      new HumanMessage(prompt)
    ]);

    return response.content.toString();
  },
  invokeStructured: async <T>(prompt: string, schema: any): Promise<T> => {
    const apiKey = (import.meta as any).env?.VITE_GOOGLE_API_KEY;
    if (!apiKey) {
      throw new Error("No Google API key found in env!");
    }
    const chat = new ChatGoogleGenerativeAI({
      apiKey: apiKey,
      model: "gemini-1.5-flash",
    });
    const structuredModel = chat.withStructuredOutput(schema);
    const response = await structuredModel.invoke([
      new HumanMessage(prompt)
    ]);
    return response as T;
  }
};
