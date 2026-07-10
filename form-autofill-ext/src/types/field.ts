export interface DOMFieldMeta {
  field_id: string;
  label_text: string;
  input_type: string;
  field_kind?: 'text' | 'file_upload';
  section?: string;
  nearby_context?: string;
  section_index?: number;
}

export interface ClassificationResult {
  field_id: string;
  maps_to: string;
  confidence: "high" | "medium" | "low";
}
