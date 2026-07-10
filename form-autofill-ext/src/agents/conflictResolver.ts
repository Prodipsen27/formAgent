import type { VerifiedField } from './fieldVerifier';
import type { RealUserProfile } from './profileStore';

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
  existing: RealUserProfile[string]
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
  existingProfile: RealUserProfile,
  newSourceName: string
): ResolverResult {
  const safe: VerifiedField[] = [];
  const conflicts: Conflict[] = [];

  for (const field of incomingFields) {
    const existing = existingProfile[field.key];

    // No existing value — safe to add directly
    if (!existing || !existing.value) {
      safe.push(field);
      continue;
    }

    const existingVal = String(existing.value);

    // Try automatic resolution
    const winner = tryAutoResolve(field, existing);

    if (winner !== null) {
      // Auto-resolved: if winner is 'new', it goes into safe; if 'existing', skip
      if (winner === 'new') {
        safe.push(field);
      }
      // Log the auto-resolution as a conflict (informational)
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
      // Genuine conflict — user must decide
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

  return { safe, conflicts };
}
