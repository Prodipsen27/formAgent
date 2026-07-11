import type { DocType } from './documentClassifier';

export type FieldStatus = 'valid' | 'suspect' | 'malformed';
export type Confidence = 'high' | 'medium' | 'low';

export interface VerifiedField {
  key: string;
  rawValue: string;
  normalizedValue: string;
  confidence: Confidence;
  status: FieldStatus;
  issue?: string;
}

// ---------------------------------------------------------------------------
// Date normalization
// Understands: DD/MM/YYYY, MM-DD-YYYY, DD-MM-YYYY, YYYY-MM-DD, "15 Aug 1990"
// Returns ISO-8601 (YYYY-MM-DD) or null if unparseable
// ---------------------------------------------------------------------------
function normalizeDate(raw: string): string | null {
  const cleaned = raw.trim();

  // Already ISO
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned;

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = cleaned.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    const date = new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
    if (!isNaN(date.getTime())) return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // MM/DD/YYYY (US style — try as fallback)
  const mdy = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (mdy) {
    const [, m, d, y] = mdy;
    const date = new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
    if (!isNaN(date.getTime())) return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // "15 Aug 1990" or "15 August 1990"
  const textDate = new Date(cleaned);
  if (!isNaN(textDate.getTime())) {
    return textDate.toISOString().split('T')[0];
  }

  return null;
}

// ---------------------------------------------------------------------------
// Aadhaar checksum (Verhoeff algorithm — simplified implementation)
// ---------------------------------------------------------------------------
const VERHOEFF_D: number[][] = [
  [0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],
  [3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],
  [6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],
  [9,8,7,6,5,4,3,2,1,0],
];
const VERHOEFF_P: number[][] = [
  [0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],
  [8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],
  [2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8],
];
const VERHOEFF_INV = [0,4,3,2,1,9,8,7,6,5];

function verhoeffCheck(num: string): boolean {
  let c = 0;
  const digits = num.split('').reverse().map(Number);
  for (let i = 0; i < digits.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digits[i]]];
  }
  return c === 0;
}

// ---------------------------------------------------------------------------
// Per-field format validators keyed by canonical field name
// ---------------------------------------------------------------------------
const VALIDATORS: Record<string, (value: string) => { status: FieldStatus; normalizedValue: string; issue?: string }> = {
  aadhaar_number: (v) => {
    const digits = v.replace(/\s/g, '');
    if (!/^\d{12}$/.test(digits)) return { status: 'malformed', normalizedValue: v, issue: 'Aadhaar must be exactly 12 digits' };
    if (!verhoeffCheck(digits)) return { status: 'suspect', normalizedValue: digits, issue: 'Aadhaar checksum failed — may be transcription error' };
    return { status: 'valid', normalizedValue: digits };
  },

  pan_number: (v) => {
    const upper = v.trim().toUpperCase();
    if (!/^[A-Z]{5}\d{4}[A-Z]{1}$/.test(upper)) return { status: 'malformed', normalizedValue: v, issue: 'PAN must match format AAAAA9999A' };
    return { status: 'valid', normalizedValue: upper };
  },

  pan: (v) => {
    const upper = v.trim().toUpperCase();
    if (!/^[A-Z]{5}\d{4}[A-Z]{1}$/.test(upper)) return { status: 'malformed', normalizedValue: v, issue: 'PAN must match format AAAAA9999A' };
    return { status: 'valid', normalizedValue: upper };
  },

  passport_number: (v) => {
    const upper = v.trim().toUpperCase();
    if (!/^[A-Z]\d{7}$/.test(upper)) return { status: 'suspect', normalizedValue: upper, issue: 'Passport number format unexpected (expected A1234567)' };
    return { status: 'valid', normalizedValue: upper };
  },

  dob: (v) => {
    const normalized = normalizeDate(v);
    if (!normalized) return { status: 'malformed', normalizedValue: v, issue: 'Cannot parse date — check format' };
    const d = new Date(normalized);
    const today = new Date();
    if (d.getFullYear() < 1900 || d > today) return { status: 'suspect', normalizedValue: normalized, issue: 'Date of birth out of plausible range' };
    
    // Validation Agent: Underage check
    let age = today.getFullYear() - d.getFullYear();
    const m = today.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < d.getDate())) {
      age--;
    }
    if (age < 18) {
      return { status: 'suspect', normalizedValue: normalized, issue: 'Applicant is under 18 years of age' };
    }
    return { status: 'valid', normalizedValue: normalized };
  },

  obc_certificate_date: (v) => {
    const normalized = normalizeDate(v);
    if (!normalized) return { status: 'malformed', normalizedValue: v, issue: 'Cannot parse date' };
    const d = new Date(normalized);
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    if (d < oneYearAgo) return { status: 'suspect', normalizedValue: normalized, issue: 'OBC NCL Certificate may be expired (older than 1 year)' };
    return { status: 'valid', normalizedValue: normalized };
  },

  income_certificate_date: (v) => {
    const normalized = normalizeDate(v);
    if (!normalized) return { status: 'malformed', normalizedValue: v, issue: 'Cannot parse date' };
    const d = new Date(normalized);
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    if (d < oneYearAgo) return { status: 'suspect', normalizedValue: normalized, issue: 'Income Certificate may be expired (older than 1 year)' };
    return { status: 'valid', normalizedValue: normalized };
  },

  date_of_issue: (v) => {
    const normalized = normalizeDate(v);
    if (!normalized) return { status: 'malformed', normalizedValue: v, issue: 'Cannot parse date' };
    return { status: 'valid', normalizedValue: normalized };
  },

  date_of_expiry: (v) => {
    const normalized = normalizeDate(v);
    if (!normalized) return { status: 'malformed', normalizedValue: v, issue: 'Cannot parse date' };
    const d = new Date(normalized);
    if (d < new Date()) return { status: 'suspect', normalizedValue: normalized, issue: 'Document appears to be expired' };
    return { status: 'valid', normalizedValue: normalized };
  },

  email: (v) => {
    const trimmed = v.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return { status: 'malformed', normalizedValue: v, issue: 'Invalid email format' };
    return { status: 'valid', normalizedValue: trimmed };
  },

  phone: (v) => {
    const digits = v.replace(/[\s\-\(\)]/g, '');
    if (!/^\+?\d{10,15}$/.test(digits)) return { status: 'malformed', normalizedValue: v, issue: 'Phone must be 10-15 digits' };
    return { status: 'valid', normalizedValue: digits };
  },

  first_name: (v) => {
    if (/\d/.test(v)) return { status: 'suspect', normalizedValue: v, issue: 'Name contains digits — may be an extraction error' };
    if (v.trim().length < 2) return { status: 'suspect', normalizedValue: v, issue: 'Name too short' };
    return { status: 'valid', normalizedValue: v.trim() };
  },

  last_name: (v) => {
    if (/\d/.test(v)) return { status: 'suspect', normalizedValue: v, issue: 'Name contains digits — may be an extraction error' };
    return { status: 'valid', normalizedValue: v.trim() };
  },

  full_name: (v) => {
    if (/\d/.test(v)) return { status: 'suspect', normalizedValue: v, issue: 'Name contains digits — may be an extraction error' };
    if (v.trim().split(/\s+/).length < 2) return { status: 'suspect', normalizedValue: v.trim(), issue: 'Full name appears to be a single word' };
    return { status: 'valid', normalizedValue: v.trim() };
  },
};

// ---------------------------------------------------------------------------
// Confidence heuristic: longer values from reliable doc types score higher
// ---------------------------------------------------------------------------
function computeConfidence(key: string, status: FieldStatus, docType: DocType): Confidence {
  if (status === 'malformed') return 'low';
  if (status === 'suspect') return 'medium';

  const highConfidenceDocTypes: DocType[] = ['Aadhaar', 'PAN', 'Passport', 'DrivingLicence', 'VoterID'];
  if (highConfidenceDocTypes.includes(docType)) return 'high';
  return 'medium';
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export function verifyFields(
  rawFields: Record<string, string>,
  docType: DocType
): VerifiedField[] {
  const results: VerifiedField[] = [];

  for (const [key, rawValue] of Object.entries(rawFields)) {
    if (!rawValue || String(rawValue).trim() === '') continue;

    const validator = VALIDATORS[key];
    if (validator) {
      const { status, normalizedValue, issue } = validator(rawValue);
      results.push({
        key,
        rawValue,
        normalizedValue,
        confidence: computeConfidence(key, status, docType),
        status,
        issue,
      });
    } else {
      // No specific validator — accept as-is with medium confidence
      results.push({
        key,
        rawValue,
        normalizedValue: rawValue.trim(),
        confidence: 'medium',
        status: 'valid',
      });
    }
  }

  return results;
}
