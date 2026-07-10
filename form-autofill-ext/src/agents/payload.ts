import type { DOMFieldMeta } from "../types/field";

export function buildLLMPayload(fields: DOMFieldMeta[]): string {
  return `You are an AI assistant that maps form fields to standard taxonomy values.

Standard Taxonomy Values (USE EXACTLY THESE STRINGS FOR maps_to):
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
- pincode
- marks_10th
- board_12th
- grad_university
- is_pwd
- is_ex_serviceman
- marital_status
- photo
- signature
- marksheet_10th_upload
- other (for anything that doesn't fit)

Please analyze the following form fields and map them to one of the exact standard taxonomy values listed above. Do NOT use category names like "identity" or "contact".
If a field label is in Hindi or a mix of Hindi and English (e.g., "पूरा नाम (Full Name)"), translate it mentally to English to find the correct mapping.
You must return ONLY a valid JSON object with a single key "classifications" containing an array of objects. No markdown formatting, no explanation.
Each object in the "classifications" array must have:
- field_id: string
- maps_to: string
- confidence: "high" | "medium" | "low"

Fields:
${JSON.stringify(fields, null, 2)}`;
}
