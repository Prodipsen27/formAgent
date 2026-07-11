import { ChatPromptTemplate } from "@langchain/core/prompts";
import { AgentRoster } from "./providers/registry";

export async function buildProfileFromDocument(text: string, docType: string): Promise<Record<string, string>> {
  const provider = AgentRoster.reasoning;
  if (!provider) {
    throw new Error("No reasoning provider configured for extraction.");
  }

  const prompt = `You are a data extraction assistant. Your task is to extract form-fillable fields from the following document text.
Document Type: {docType}

Extract relevant profile information. You must map the extracted data to the following exact standard keys when applicable:
- first_name
- middle_name
- last_name
- full_name
- father_name
- mother_name
- dob
- gender
- category
- nationality
- email
- phone
- aadhaar_number
- pan_number
- permanent_address
- state
- district
- city
- pincode
- marital_status

Return the result as a strict JSON object mapping these standard field keys to the extracted string values. Do NOT include markdown blocks, just the raw JSON object.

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
