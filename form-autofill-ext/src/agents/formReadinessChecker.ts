import type { ClassificationResult, DOMFieldMeta } from '../types/field';
import type { RealUserProfile } from './profileStore';

/** One entry in the fill plan — a field the agent CAN fill */
export interface FillPlanEntry {
  field_id: string;
  maps_to: string;
  label: string;
  value: string;
  confidence: 'high' | 'medium' | 'low';
  source_doc: string;
}

/** One entry in the gap list — a field the agent CANNOT fill */
export interface MissingFieldEntry {
  field_id: string;
  maps_to: string;
  label: string;
  reason: string;
  /** Hint for which input widget to render in the panel */
  field_type: 'text' | 'file' | 'date' | 'number';
}

export interface FormReadinessResult {
  ready: boolean;
  fillPlan: FillPlanEntry[];
  missingFields: MissingFieldEntry[];
}

/**
 * Cross-references the LangGraph classifications against the stored user profile
 * to produce a fill plan and a list of missing fields.
 *
 * @param classifications  Output of the classify-fields graph node
 * @param domFields        Original DOM field metadata (for labels)
 * @param profile          The full user profile from profileStore
 */
export function checkFormReadiness(
  classifications: ClassificationResult[],
  domFields: DOMFieldMeta[],
  profile: RealUserProfile,
): FormReadinessResult {
  // Build a flat map: maps_to key → { value, source_doc, confidence }
  // We prefer higher-confidence sources. Scan all docs.
  const flatProfile = buildFlatProfile(profile);

  // Build a map of field_id → label for display
  const labelMap: Record<string, string> = {};
  for (const f of domFields) {
    labelMap[f.field_id] = f.label_text || f.field_id;
  }

  const fillPlan: FillPlanEntry[] = [];
  const missingFields: MissingFieldEntry[] = [];

  // Deduplicate: a single maps_to key may appear across multiple field_ids (e.g. full_name on two sections)
  const seenMapsTo = new Set<string>();

  for (const c of classifications) {
    // Skip file upload fields — they are handled separately by attachmentAgent
    const domMeta = domFields.find(f => f.field_id === c.field_id);
    if (domMeta?.field_kind === 'file_upload' || domMeta?.input_type === 'file') {
      continue;
    }

    // Skip ignored/unknown classifications
    if (!c.maps_to || c.maps_to === 'unknown' || c.maps_to === 'ignore') {
      continue;
    }

    const label = labelMap[c.field_id] || c.maps_to;
    const profileEntry = flatProfile[c.maps_to];

    if (profileEntry) {
      fillPlan.push({
        field_id: c.field_id,
        maps_to: c.maps_to,
        label,
        value: String(profileEntry.value),
        confidence: profileEntry.confidence,
        source_doc: profileEntry.source_doc,
      });
    } else {
      // Only report each semantic key as missing once
      if (!seenMapsTo.has(c.maps_to)) {
        seenMapsTo.add(c.maps_to);

        // Derive the best widget type from DOM metadata
        const fieldType = inferFieldType(domMeta, c.maps_to);

        missingFields.push({
          field_id: c.field_id,
          maps_to: c.maps_to,
          label,
          reason: 'No matching data found in your documents',
          field_type: fieldType,
        });
      }
    }
  }

  return {
    ready: missingFields.length === 0,
    fillPlan,
    missingFields,
  };
}

/** Merges all documents in the profile into a single flat map, keeping highest-confidence entry per key */
function buildFlatProfile(profile: RealUserProfile): Record<string, { value: string | number | boolean; confidence: 'high' | 'medium' | 'low'; source_doc: string }> {
  const CONFIDENCE_RANK: Record<string, number> = { high: 3, medium: 2, low: 1 };
  const flat: Record<string, { value: string | number | boolean; confidence: 'high' | 'medium' | 'low'; source_doc: string }> = {};

  for (const [docName, fields] of Object.entries(profile)) {
    for (const [key, fieldObj] of Object.entries(fields)) {
      if (!fieldObj.value && fieldObj.value !== 0 && fieldObj.value !== false) continue;
      const existing = flat[key];
      const newRank = CONFIDENCE_RANK[fieldObj.confidence] ?? 1;
      const existingRank = existing ? (CONFIDENCE_RANK[existing.confidence] ?? 1) : 0;
      if (!existing || newRank > existingRank) {
        flat[key] = {
          value: fieldObj.value,
          confidence: fieldObj.confidence,
          source_doc: docName,
        };
      }
    }
  }

  return flat;
}

/** Infer which input widget the panel should render for a missing field */
function inferFieldType(
  domMeta: DOMFieldMeta | undefined,
  mapsTo: string,
): 'text' | 'file' | 'date' | 'number' {
  if (domMeta?.input_type === 'file' || domMeta?.field_kind === 'file_upload') return 'file';
  if (domMeta?.input_type === 'date') return 'date';
  if (domMeta?.input_type === 'number') return 'number';

  // Semantic fallbacks from the maps_to key
  const DATE_KEYS = ['dob', 'date_of_birth', 'joining_date', 'passing_year'];
  const FILE_KEYS = ['photo', 'signature', 'marksheet_10th_upload', 'marksheet_12th_upload', 'resume'];
  const NUMBER_KEYS = ['pincode', 'phone', 'marks_10th', 'marks_12th', 'rank'];

  if (DATE_KEYS.includes(mapsTo)) return 'date';
  if (FILE_KEYS.includes(mapsTo)) return 'file';
  if (NUMBER_KEYS.includes(mapsTo)) return 'number';
  return 'text';
}
