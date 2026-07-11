import type { VerifiedField } from './fieldVerifier';
import type { ProfileField } from './profileStore';

export interface Conflict {
  key: string;
  existingValue: string;
  existingSource: string;
  newValue: string;
  newSource: string;
  /** true if the system resolved this automatically without user input */
  autoResolved: boolean;
  /** which value won — only set when autoResolved=true */
  winner?: 'existing' | 'new';
}

export interface ResolverResult {
  /** Fields that can be committed directly (no conflict, or auto-resolved) */
  safe: VerifiedField[];
  /** Genuine conflicts that require user arbitration */
  conflicts: Conflict[];
}

// ---------------------------------------------------------------------------
// Semantic equality — are two string values "the same thing"?
// Handles date format differences, whitespace, casing
// ---------------------------------------------------------------------------
function semanticallyEqual(a: string, b: string): boolean {
  const normalize = (s: string) => s.trim().toLowerCase().replace(/[\s\/\-\.]/g, '');
  return normalize(a) === normalize(b);
}

// ---------------------------------------------------------------------------
// Auto-resolution rules
// Returns the winner if we can resolve without asking the user, else null
// ---------------------------------------------------------------------------
function tryAutoResolve(
  incoming: VerifiedField,
  existing: ProfileField
): 'existing' | 'new' | null {
  const existingVal = String(existing.value);
  const incomingVal = incoming.normalizedValue;

  // Rule 1: semantically equal → prefer incoming (it has been normalized)
  if (semanticallyEqual(existingVal, incomingVal)) {
    return 'new'; // uses the normalized form going forward
  }

  // Rule 2: existing confidence is low, incoming is high → prefer new
  const existingConf = (existing as any).confidence as string | undefined;
  if (incoming.confidence === 'high' && existingConf === 'low') {
    return 'new';
  }

  // Rule 3: incoming is malformed/suspect, existing is valid → keep existing
  if (incoming.status !== 'valid' && existingConf === 'high') {
    return 'existing';
  }

  // Can't auto-resolve — needs user input
  return null;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export function resolveConflicts(
  incomingFields: VerifiedField[],
  existingProfile: Record<string, ProfileField>,
  newSourceName: string
): ResolverResult {
  const safe: VerifiedField[] = [];
  const conflicts: Conflict[] = [];

  // 1. Process against the existing profile fields to find conflicts
  for (const field of incomingFields) {
    const existing = existingProfile[field.key];

    // No existing value -> safe to add directly without conflict
    if (!existing || !existing.value) {
      safe.push(field);
      continue;
    }

    const existingVal = String(existing.value);

    // Try automatic resolution since it is the same document source
    const winner = tryAutoResolve(field, existing);

    if (winner !== null) {
      if (winner === 'new') {
        safe.push(field);
      }
      conflicts.push({
        key: field.key,
        existingValue: existingVal,
        existingSource: existing.source_document,
        newValue: field.normalizedValue,
        newSource: newSourceName,
        autoResolved: true,
        winner,
      });
    } else {
      conflicts.push({
        key: field.key,
        existingValue: existingVal,
        existingSource: existing.source_document,
        newValue: field.normalizedValue,
        newSource: newSourceName,
        autoResolved: false,
      });
    }
  }

  // 2. Inner-document checks for AI confusion (only within the incoming fields)

  // Check A: Name consistency within the same document (first_name, last_name, full_name mismatch)
  const firstNameField = incomingFields.find(f => f.key === 'first_name');
  const lastNameField = incomingFields.find(f => f.key === 'last_name');
  const fullNameField = incomingFields.find(f => f.key === 'full_name');
  if (firstNameField && lastNameField && fullNameField) {
    const fn = firstNameField.normalizedValue.toLowerCase();
    const ln = lastNameField.normalizedValue.toLowerCase();
    const fullname = fullNameField.normalizedValue.toLowerCase();
    if (!fullname.includes(fn) || !fullname.includes(ln)) {
      conflicts.push({
        key: 'full_name',
        existingValue: `first_name: "${firstNameField.normalizedValue}", last_name: "${lastNameField.normalizedValue}"`,
        existingSource: newSourceName,
        newValue: fullNameField.normalizedValue,
        newSource: newSourceName,
        autoResolved: false,
      });
      // Remove from safe since it's a conflict
      const idx = safe.findIndex(f => f.key === 'full_name');
      if (idx !== -1) safe.splice(idx, 1);
    }
  }

  // Check B: Duplicated unique identifier values (AI mapping the same data to two different fields)
  const identifierKeys = ['aadhaar_number', 'pan', 'passport_number', 'phone', 'email', 'dob'];
  for (let i = 0; i < incomingFields.length; i++) {
    for (let j = i + 1; j < incomingFields.length; j++) {
      const f1 = incomingFields[i];
      const f2 = incomingFields[j];
      if (identifierKeys.includes(f1.key) && identifierKeys.includes(f2.key)) {
        if (f1.normalizedValue === f2.normalizedValue && f1.normalizedValue.trim() !== '') {
          conflicts.push({
            key: f1.key,
            existingValue: `${f2.key}: "${f2.normalizedValue}"`,
            existingSource: newSourceName,
            newValue: f1.normalizedValue,
            newSource: newSourceName,
            autoResolved: false,
          });
          // Remove from safe
          const idx = safe.findIndex(f => f.key === f1.key);
          if (idx !== -1) safe.splice(idx, 1);
        }
      }
    }
  }

  return { safe, conflicts };
}
