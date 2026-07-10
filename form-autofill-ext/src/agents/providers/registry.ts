import { gemini } from "./gemini";
import { gpt4o } from "./gpt4o";
import { nvidia } from "./nvidia";
import { groq } from "./groq";
import { deepseek } from "./deepseek";

export const AgentRoster = {
  // Groq for complex reasoning (Nvidia model returned 404)
  reasoning: groq,
  
  // GPT-4o for tasks requiring vision/multimodal capabilities
  vision: gpt4o,
  
  // Gemini for web search / large context tasks
  webSearch: gemini,
  
  // Groq for ultra-fast, simple structured extractions
  fastExtraction: groq,

  // DeepSeek for code/logic specific tasks
  coder: deepseek
};
