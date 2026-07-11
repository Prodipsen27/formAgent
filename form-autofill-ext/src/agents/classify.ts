import { z } from "zod";
import type { DOMFieldMeta, ClassificationResult } from "../types/field";
import { buildLLMPayload } from "./payload";
import { AgentRoster } from "./providers/registry";
import { getCachedClassification, setCachedClassification, generateCacheKey } from "./cache";

const ClassificationSchema = z.object({
  classifications: z.array(
    z.object({
      field_id: z.string(),
      maps_to: z.string(),
      confidence: z.enum(["high", "medium", "low"])
    })
  )
});

export async function classifyFields(fields: DOMFieldMeta[], profileKeys: string[]): Promise<ClassificationResult[]> {
  const cacheKey = generateCacheKey(fields) + "_" + JSON.stringify(profileKeys);
  const cached = await getCachedClassification(cacheKey);
  if (cached) {
    console.log("Returning cached classification results");
    return cached;
  }

  const prompt = buildLLMPayload(fields, profileKeys);
  
  const providers = [
    AgentRoster.reasoning,     // Groq
    AgentRoster.coder,         // DeepSeek
    AgentRoster.webSearch      // Gemini
  ];

  let lastError: any = null;

  for (const provider of providers) {
    if (!provider.invokeStructured) continue;
    
    try {
      console.log(`Attempting classification with provider: ${provider.name}`);
      const response = await provider.invokeStructured<{ classifications: ClassificationResult[] }>(
        prompt, 
        ClassificationSchema
      );
      
      const results = response.classifications;
      await setCachedClassification(cacheKey, results);
      return results;
    } catch (error: any) {
      console.error(`Provider ${provider.name} failed:`, error);
      lastError = error;
      // If it's a 429 or rate limit, we naturally loop to the next provider
      // If it's another error (like parsing), we could either throw or fallback. We'll fallback to be safe.
    }
  }
  
  // If we exhausted all providers
  console.error("All AI providers exhausted. Last error:", lastError);
  throw new Error("ALL_PROVIDERS_EXHAUSTED");
}
