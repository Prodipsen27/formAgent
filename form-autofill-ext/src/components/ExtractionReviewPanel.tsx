import React, { useState } from 'react';
import type { VerifiedField } from '../agents/fieldVerifier';
import type { Conflict } from '../agents/conflictResolver';
import type { DocumentClassification } from '../agents/documentClassifier';

interface ExtractionReviewPanelProps {
  docName: string;
  classification: DocumentClassification;
  safeFields: VerifiedField[];
  conflicts: Conflict[];
  onCommit: (accepted: VerifiedField[], conflictWinners: Record<string, 'existing' | 'new'>) => void;
  onDiscard: () => void;
}

const STATUS_ICON: Record<string, string> = { valid: '✓', suspect: '⚠', malformed: '✗' };
const STATUS_COLOR: Record<string, string> = { valid: '#00c853', suspect: '#ffe500', malformed: '#ff3b30' };
const CONFIDENCE_BADGE: Record<string, { bg: string; label: string }> = {
  high:   { bg: '#00c853', label: 'HIGH' },
  medium: { bg: '#ffe500', label: 'MED' },
  low:    { bg: '#ff3b30', label: 'LOW' },
};
const DOC_TYPE_EMOJI: Record<string, string> = {
  Aadhaar: '🪪', PAN: '💳', Passport: '📕', Marksheet: '📋',
  Degree: '🎓', PaySlip: '💰', BankStatement: '🏦',
  DrivingLicence: '🚗', VoterID: '🗳', Unknown: '📄',
};

export function ExtractionReviewPanel({
  docName, classification, safeFields, conflicts, onCommit, onDiscard
}: ExtractionReviewPanelProps) {
  // Track which safe fields the user has accepted (all on by default)
  const [accepted, setAccepted] = useState<Record<string, boolean>>(
    () => Object.fromEntries(
      safeFields
        .filter(f => f.status !== 'malformed') // malformed fields are rejected by default
        .map(f => [f.key, true])
    )
  );

  // Track user decisions for genuine conflicts
  const genuineConflicts = conflicts.filter(c => !c.autoResolved);
  const [conflictWinners, setConflictWinners] = useState<Record<string, 'existing' | 'new'>>(
    () => Object.fromEntries(genuineConflicts.map(c => [c.key, 'existing']))
  );

  const autoResolved = conflicts.filter(c => c.autoResolved);

  const handleToggle = (key: string) => {
    setAccepted(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCommit = () => {
    const acceptedFields = safeFields.filter(f => accepted[f.key]);
    onCommit(acceptedFields, conflictWinners);
  };

  const acceptedCount = Object.values(accepted).filter(Boolean).length;

  return (
    <div style={{ fontFamily: "'Inter', system-ui, sans-serif", color: '#000' }}>
      {/* ── Document classification badge ── */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '10px',
        background: '#f4f4f0', border: '3px solid #000',
        padding: '12px 16px', marginBottom: '20px',
        boxShadow: '4px 4px 0 #000',
      }}>
        <span style={{ fontSize: '28px' }}>{DOC_TYPE_EMOJI[classification.docType] ?? '📄'}</span>
        <div>
          <div style={{ fontWeight: 900, fontSize: '16px', textTransform: 'uppercase' }}>
            {classification.docType}
          </div>
          <div style={{ fontSize: '11px', fontWeight: 'bold', display: 'flex', gap: '8px', marginTop: '4px' }}>
            <span style={{
              background: CONFIDENCE_BADGE[classification.confidence].bg,
              border: '2px solid #000', padding: '1px 6px', fontSize: '10px', fontWeight: 900,
            }}>
              {CONFIDENCE_BADGE[classification.confidence].label} CONFIDENCE
            </span>
            <span style={{ color: '#555' }}>Detected by {classification.detectedBy.toUpperCase()}</span>
          </div>
        </div>
      </div>

      {/* ── Extracted fields table ── */}
      <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 900, textTransform: 'uppercase', borderBottom: '3px solid #000', paddingBottom: '6px' }}>
        Extracted Fields ({safeFields.length}) — {acceptedCount} accepted
      </h3>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
        {safeFields.map(field => (
          <div key={field.key} style={{
            display: 'grid', gridTemplateColumns: '24px 1fr auto',
            alignItems: 'start', gap: '10px',
            border: '2px solid #000', padding: '10px',
            background: accepted[field.key] ? '#fff' : '#eee',
            boxShadow: accepted[field.key] ? '3px 3px 0 #000' : 'none',
            opacity: accepted[field.key] ? 1 : 0.5,
            transition: 'all 0.1s',
          }}>
            {/* Status icon */}
            <div style={{
              width: '22px', height: '22px', borderRadius: '50%',
              background: STATUS_COLOR[field.status],
              border: '2px solid #000',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '12px', fontWeight: 900, flexShrink: 0,
            }}>
              {STATUS_ICON[field.status]}
            </div>

            {/* Field info */}
            <div>
              <div style={{ fontWeight: 900, fontSize: '12px', textTransform: 'uppercase', marginBottom: '2px' }}>
                {field.key}
              </div>
              <div style={{ fontFamily: 'Courier New, monospace', fontSize: '13px', wordBreak: 'break-all' }}>
                {field.normalizedValue}
              </div>
              {field.normalizedValue !== field.rawValue && (
                <div style={{ fontSize: '10px', color: '#888', marginTop: '2px' }}>
                  Raw: {field.rawValue}
                </div>
              )}
              {field.issue && (
                <div style={{ fontSize: '11px', color: '#856404', background: '#ffe500', border: '1px solid #000', padding: '2px 6px', marginTop: '4px', fontWeight: 'bold' }}>
                  ⚠ {field.issue}
                </div>
              )}
            </div>

            {/* Toggle */}
            <button
              onClick={() => handleToggle(field.key)}
              style={{
                border: '2px solid #000', padding: '4px 10px', cursor: 'pointer',
                background: accepted[field.key] ? '#00c853' : '#ff3b30',
                color: '#000', fontWeight: 900, fontSize: '11px',
                boxShadow: '2px 2px 0 #000', textTransform: 'uppercase',
              }}
            >
              {accepted[field.key] ? 'Accept' : 'Reject'}
            </button>
          </div>
        ))}

        {safeFields.length === 0 && (
          <p style={{ fontWeight: 'bold', color: '#888' }}>No extractable fields detected.</p>
        )}
      </div>

      {/* ── Genuine Conflicts ── */}
      {genuineConflicts.length > 0 && (
        <>
          <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 900, textTransform: 'uppercase', borderBottom: '3px solid #ff3b30', paddingBottom: '6px', color: '#ff3b30' }}>
            ⚡ Conflicts ({genuineConflicts.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
            {genuineConflicts.map(conflict => (
              <div key={conflict.key} style={{ border: '3px solid #ff3b30', padding: '12px', boxShadow: '4px 4px 0 #ff3b30' }}>
                <div style={{ fontWeight: 900, textTransform: 'uppercase', marginBottom: '10px', fontSize: '13px' }}>
                  {conflict.key}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  {/* Existing */}
                  <button
                    onClick={() => setConflictWinners(p => ({ ...p, [conflict.key]: 'existing' }))}
                    style={{
                      border: '2px solid #000', padding: '10px', cursor: 'pointer', textAlign: 'left',
                      background: conflictWinners[conflict.key] === 'existing' ? '#ffe500' : '#fff',
                      boxShadow: conflictWinners[conflict.key] === 'existing' ? '3px 3px 0 #000' : 'none',
                      transition: 'all 0.1s',
                    }}
                  >
                    <div style={{ fontSize: '10px', fontWeight: 900, textTransform: 'uppercase', marginBottom: '4px' }}>Keep Existing</div>
                    <div style={{ fontFamily: 'Courier New, monospace', fontSize: '13px', wordBreak: 'break-all' }}>{conflict.existingValue}</div>
                    <div style={{ fontSize: '10px', color: '#888', marginTop: '4px' }}>from {conflict.existingSource}</div>
                  </button>
                  {/* New */}
                  <button
                    onClick={() => setConflictWinners(p => ({ ...p, [conflict.key]: 'new' }))}
                    style={{
                      border: '2px solid #000', padding: '10px', cursor: 'pointer', textAlign: 'left',
                      background: conflictWinners[conflict.key] === 'new' ? '#00c853' : '#fff',
                      boxShadow: conflictWinners[conflict.key] === 'new' ? '3px 3px 0 #000' : 'none',
                      transition: 'all 0.1s',
                    }}
                  >
                    <div style={{ fontSize: '10px', fontWeight: 900, textTransform: 'uppercase', marginBottom: '4px' }}>Use New</div>
                    <div style={{ fontFamily: 'Courier New, monospace', fontSize: '13px', wordBreak: 'break-all' }}>{conflict.newValue}</div>
                    <div style={{ fontSize: '10px', color: '#888', marginTop: '4px' }}>from {conflict.newSource}</div>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ── Auto-resolved (informational) ── */}
      {autoResolved.length > 0 && (
        <details style={{ marginBottom: '20px' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 900, fontSize: '12px', textTransform: 'uppercase' }}>
            {autoResolved.length} conflict(s) auto-resolved ▾
          </summary>
          <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {autoResolved.map(c => (
              <div key={c.key} style={{ border: '2px solid #ccc', padding: '8px', fontSize: '12px' }}>
                <strong style={{ textTransform: 'uppercase' }}>{c.key}</strong>: kept{' '}
                <span style={{ fontFamily: 'Courier New, monospace' }}>
                  {c.winner === 'new' ? c.newValue : c.existingValue}
                </span>{' '}
                <span style={{ color: '#888' }}>({c.winner === 'new' ? 'normalized' : 'existing was better'})</span>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* ── Commit / Discard buttons ── */}
      <div style={{ display: 'flex', gap: '12px', borderTop: '3px solid #000', paddingTop: '16px' }}>
        <button
          onClick={handleCommit}
          disabled={acceptedCount === 0 && genuineConflicts.length === 0}
          style={{
            flex: 1, padding: '12px', fontWeight: 900, fontSize: '14px', textTransform: 'uppercase',
            background: '#ffe500', border: '3px solid #000', cursor: 'pointer',
            boxShadow: '4px 4px 0 #000', transition: 'all 0.1s',
          }}
          onMouseOver={e => { (e.target as HTMLElement).style.transform = 'translate(2px,2px)'; (e.target as HTMLElement).style.boxShadow = '2px 2px 0 #000'; }}
          onMouseOut={e => { (e.target as HTMLElement).style.transform = ''; (e.target as HTMLElement).style.boxShadow = '4px 4px 0 #000'; }}
        >
          Commit to Profile ({acceptedCount} fields)
        </button>
        <button
          onClick={onDiscard}
          style={{
            padding: '12px 20px', fontWeight: 900, fontSize: '14px', textTransform: 'uppercase',
            background: '#fff', border: '3px solid #000', cursor: 'pointer',
            boxShadow: '4px 4px 0 #000',
          }}
        >
          Discard
        </button>
      </div>
    </div>
  );
}
