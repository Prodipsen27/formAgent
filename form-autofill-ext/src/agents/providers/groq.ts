import { ChatGroq } from "@langchain/groq";
import { HumanMessage } from "@langchain/core/messages";
import type { LLMProvider } from "./types";

export const groq: LLMProvider = {
  name: "Groq",
  invoke: async (prompt: string): Promise<string> => {
    const apiKey = (import.meta as any).env?.VITE_GROQ_API_KEY;
    if (!apiKey) {
      throw new Error("No Groq API key found in env!");
    }

    const chat = new ChatGroq({
      apiKey: apiKey,
      model: "llama-3.3-70b-versatile",
    });

    const response = await chat.invoke([
      new HumanMessage(prompt)
    ]);

    return response.content.toString();
  },
  invokeStructured: async <T>(prompt: string, schema: any): Promise<T> => {
    const apiKey = (import.meta as any).env?.VITE_GROQ_API_KEY;
    if (!apiKey) {
      throw new Error("No Groq API key found in env!");
    }
    const chat = new ChatGroq({
      apiKey: apiKey,
      model: "llama-3.3-70b-versatile",
    });
    
    const structuredModel = chat.withStructuredOutput(schema, { method: "jsonMode", name: "extract" });
    const response = await structuredModel.invoke([
      new HumanMessage(prompt)
    ]);
    return response as T;
  }
};
