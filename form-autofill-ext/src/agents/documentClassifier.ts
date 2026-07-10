import { AgentRoster } from "./providers/registry";

export type DocType =
  | 'Aadhaar'
  | 'PAN'
  | 'Passport'
  | 'Marksheet'
  | 'Degree'
  | 'PaySlip'
  | 'BankStatement'
  | 'DrivingLicence'
  | 'VoterID'
  | 'Unknown';

export type Confidence = 'high' | 'medium' | 'low';

export interface DocumentClassification {
  docType: DocType;
  confidence: Confidence;
  detectedBy: 'heuristic' | 'llm';
}

// ---------------------------------------------------------------------------
// Heuristic rules — keyword + regex based, no LLM cost
// ---------------------------------------------------------------------------
const HEURISTICS: Array<{
  docType: DocType;
  confidence: Confidence;
  keywords: RegExp[];
}> = [
  {
    docType: 'Aadhaar',
    confidence: 'high',
    keywords: [/aadhaar/i, /uid\b/i, /unique identification/i, /\b\d{4}\s\d{4}\s\d{4}\b/],
  },
  {
    docType: 'PAN',
    confidence: 'high',
    keywords: [/permanent account number/i, /income tax department/i, /\b[A-Z]{5}\d{4}[A-Z]{1}\b/],
  },
  {
    docType: 'Passport',
    confidence: 'high',
    keywords: [/passport/i, /republic of india/i, /nationality.*indian/i, /place of birth/i],
  },
  {
    docType: 'DrivingLicence',
    confidence: 'high',
    keywords: [/driving licen[sc]e/i, /motor vehicles act/i, /transport department/i],
  },
  {
    docType: 'VoterID',
    confidence: 'high',
    keywords: [/election commission/i, /voter.*id/i, /electors photo/i],
  },
  {
    docType: 'Marksheet',
    confidence: 'high',
    keywords: [/marksheet/i, /mark sheet/i, /cbse/i, /icse/i, /board of examination/i, /result.*class/i],
  },
  {
    docType: 'Degree',
    confidence: 'high',
    keywords: [/degree certificate/i, /bachelor of/i, /master of/i, /university.*hereby certifies/i],
  },
  {
    docType: 'PaySlip',
    confidence: 'high',
    keywords: [/pay slip/i, /payslip/i, /gross salary/i, /net pay/i, /employee id/i, /basic pay/i],
  },
  {
    docType: 'BankStatement',
    confidence: 'high',
    keywords: [/account statement/i, /opening balance/i, /closing balance/i, /transaction date/i, /ifsc/i],
  },
];

function runHeuristics(text: string): DocumentClassification | null {
  const scores: Map<DocType, number> = new Map();

  for (const rule of HEURISTICS) {
    const matchCount = rule.keywords.filter((kw) => kw.test(text)).length;
    if (matchCount > 0) {
      const existing = scores.get(rule.docType) ?? 0;
      scores.set(rule.docType, existing + matchCount);
    }
  }

  if (scores.size === 0) return null;

  // Pick the winner (highest keyword hit count)
  const [winner, winnerScore] = [...scores.entries()].sort((a, b) => b[1] - a[1])[0];
  const totalKeywords = HEURISTICS.find((h) => h.docType === winner)!.keywords.length;
  const ratio = winnerScore / totalKeywords;

  const confidence: Confidence = ratio >= 0.75 ? 'high' : ratio >= 0.4 ? 'medium' : 'low';

  return { docType: winner, confidence, detectedBy: 'heuristic' };
}

import { z } from "zod";

const DocumentClassificationSchema = z.object({
  docType: z.enum([
    'Aadhaar', 'PAN', 'Passport', 'Marksheet', 'Degree', 'PaySlip', 'BankStatement', 'DrivingLicence', 'VoterID', 'Unknown'
  ]),
  confidence: z.enum(['high', 'medium', 'low'])
});

// ---------------------------------------------------------------------------
// LLM fallback — used when heuristic confidence is low or inconclusive
// ---------------------------------------------------------------------------
async function classifyWithLLM(text: string): Promise<DocumentClassification> {
  const provider = AgentRoster.reasoning;
  if (!provider || !provider.invokeStructured) {
    return { docType: 'Unknown', confidence: 'low', detectedBy: 'llm' };
  }

  const prompt = `You are a document type classifier. Given the following text extracted from a document, identify its type.

Choose exactly ONE of these types: Aadhaar, PAN, Passport, Marksheet, Degree, PaySlip, BankStatement, DrivingLicence, VoterID, Unknown

Document text (first 2000 chars):
${text.substring(0, 2000)}`;

  try {
    const response = await provider.invokeStructured<{docType: DocType, confidence: Confidence}>(
       prompt, 
       DocumentClassificationSchema
    );
    return {
      docType: response.docType,
      confidence: response.confidence,
      detectedBy: 'llm',
    };
  } catch (e: any) {
    if (e?.status === 429 || e?.message?.includes('rate limit') || e?.message?.includes('429')) {
       console.error("Rate limit hit during document classification:", e);
    }
    return { docType: 'Unknown', confidence: 'low', detectedBy: 'llm' };
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export async function classifyDocument(text: string): Promise<DocumentClassification> {
  const heuristicResult = runHeuristics(text);

  // Use heuristic if confident
  if (heuristicResult && (heuristicResult.confidence === 'high' || heuristicResult.confidence === 'medium')) {
    return heuristicResult;
  }

  // Otherwise fall back to LLM
  const llmResult = await classifyWithLLM(text);

  // Prefer whichever has higher confidence
  if (heuristicResult && heuristicResult.confidence === 'medium' && llmResult.confidence === 'low') {
    return heuristicResult;
  }

  return llmResult;
}
