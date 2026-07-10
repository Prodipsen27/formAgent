import type { ClassificationResult } from "../types/field";

export async function getCachedClassification(key: string): Promise<ClassificationResult[] | null> {
  const result: any = await chrome.storage.session.get([key]);
  return result[key] ? result[key] as ClassificationResult[] : null;
}

export async function setCachedClassification(key: string, results: ClassificationResult[]): Promise<void> {
  await chrome.storage.session.set({ [key]: results });
}

export function generateCacheKey(fields: any[]): string {
  // Simple JSON stringify hash for now
  return "cache_" + JSON.stringify(fields);
}
