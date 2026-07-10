export interface VaultEntry {
  name: string;
  blob: Blob;
  document_type?: string;
  timestamp: number;
}

export type AmbiguousMatch = {
  candidates: VaultEntry[];
};

export function matchUploadFieldToDocument(
  fieldMapping: string,
  vault: VaultEntry[]
): VaultEntry | AmbiguousMatch | null {
  const targetType = fieldMapping.toLowerCase().replace('_upload', '');
  
  if (targetType === 'other' || !targetType) return null;

  const candidates = vault.filter(
    doc => doc.document_type && doc.document_type.toLowerCase() === targetType
  );

  if (candidates.length === 1) {
    return candidates[0];
  } else if (candidates.length > 1) {
    return { candidates };
  } else {
    const partialCandidates = vault.filter(
      doc => doc.document_type && (
        doc.document_type.toLowerCase().includes(targetType) ||
        targetType.includes(doc.document_type.toLowerCase())
      )
    );
    if (partialCandidates.length === 1) return partialCandidates[0];
    if (partialCandidates.length > 1) return { candidates: partialCandidates };
    return null;
  }
}
