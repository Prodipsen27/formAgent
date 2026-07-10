import { ChatPromptTemplate } from "@langchain/core/prompts";
import { AgentRoster } from "./providers/registry";

export async function buildProfileFromDocument(text: string, docType: string): Promise<Record<string, string>> {
  const provider = AgentRoster.reasoning;
  if (!provider) {
    throw new Error("No reasoning provider configured for extraction.");
  }

  const prompt = `You are a data extraction assistant. Your task is to extract form-fillable fields from the following document text.
Document Type: {docType}

Extract relevant profile information such as full_name, first_name, last_name, dob, email, phone, address, ssn, university, degree, job_title, company, etc.

Return the result as a strict JSON object mapping standard field keys to the extracted string values. Do NOT include markdown blocks, just the raw JSON object.

Text to process:
{text}`;

  const formattedPrompt = await ChatPromptTemplate.fromTemplate(prompt).format({
    docType,
    text: text.substring(0, 10000) // Limit to avoid exceeding context lengths for large docs
  });

  const response = await provider.invoke(formattedPrompt);
  
  try {
    let jsonStr = response.trim();
    if (jsonStr.startsWith('\`\`\`json')) {
      jsonStr = jsonStr.replace(/^\`\`\`json\n?/, '').replace(/\n?\`\`\`$/, '');
    } else if (jsonStr.startsWith('\`\`\`')) {
      jsonStr = jsonStr.replace(/^\`\`\`\n?/, '').replace(/\n?\`\`\`$/, '');
    }
    return JSON.parse(jsonStr);
  } catch (e) {
    console.error("Failed to parse extraction JSON:", response);
    return {};
  }
}
