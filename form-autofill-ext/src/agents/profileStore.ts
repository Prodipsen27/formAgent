export interface ProfileField {
  value: string | number | boolean;
  source_document: string;
  verified: boolean;
  confidence: 'high' | 'medium' | 'low';
  last_updated: number; // unix ms timestamp
}

export type RealUserProfile = Record<string, Record<string, ProfileField>>;

export async function getProfile(): Promise<RealUserProfile> {
  if (typeof chrome === 'undefined' || !chrome.storage) {
    return {};
  }
  return new Promise((resolve) => {
    chrome.storage.local.get(['userProfile'], (result: any) => {
      resolve((result.userProfile || {}) as RealUserProfile);
    });
  });
}

export async function mergeIntoProfile(partialProfile: Record<string, string>, sourceDocName: string): Promise<void> {
  const current = await getProfile();
  
  if (!current[sourceDocName]) {
    current[sourceDocName] = {};
  }

  for (const [key, value] of Object.entries(partialProfile)) {
    if (value && String(value).trim() !== '') {
      current[sourceDocName][key] = {
        value,
        source_document: sourceDocName,
        verified: false,
        confidence: 'low',
        last_updated: Date.now(),
      };
    }
  }

  if (typeof chrome !== 'undefined' && chrome.storage) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ userProfile: current }, () => resolve());
    });
  }
}

/**
 * Commit fields that have been reviewed and approved by the user in the
 * ExtractionReviewPanel. Each field carries its verified confidence score.
 */
export async function mergeVerifiedFields(
  fields: Array<{ key: string; normalizedValue: string; confidence: 'high' | 'medium' | 'low' }>,
  sourceDocName: string,
): Promise<void> {
  const current = await getProfile();

  current[sourceDocName] = {};

  for (const { key, normalizedValue, confidence } of fields) {
    if (normalizedValue && normalizedValue.trim() !== '') {
      current[sourceDocName][key] = {
        value: normalizedValue,
        source_document: sourceDocName,
        verified: true,
        confidence,
        last_updated: Date.now(),
      };
    }
  }

  if (typeof chrome !== 'undefined' && chrome.storage) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ userProfile: current }, () => resolve());
    });
  }
}

/**
 * Delete a document's references from the profile store.
 */
export async function deleteFromProfile(sourceDocName: string): Promise<void> {
  const current = await getProfile();
  delete current[sourceDocName];
  if (typeof chrome !== 'undefined' && chrome.storage) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ userProfile: current }, () => resolve());
    });
  }
}
