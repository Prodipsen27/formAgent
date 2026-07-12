import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { fillField } from './resolver';
import type { FormReadinessResult, FillPlanEntry, MissingFieldEntry } from '../agents/formReadinessChecker';

// ── Shared shadow DOM helpers ───────────────────────────────────────────────
function getOrCreateHost(id: string): { host: HTMLElement; container: HTMLElement } {
  let host = document.getElementById(id);
  if (!host) {
    host = document.createElement('div');
    host.id = id;
    document.body.appendChild(host);
  }
  const shadowRoot = host.shadowRoot || host.attachShadow({ mode: 'open' });
  let container = shadowRoot.getElementById('react-root');
  if (!container) {
    container = document.createElement('div');
    container.id = 'react-root';
    shadowRoot.appendChild(container);
  }
  return { host, container };
}

// ── Shared CSS ─────────────────────────────────────────────────────────────
const BASE_CSS = `
  * { box-sizing: border-box; }
  .panel {
    background: #fff;
    border: 3px solid #000;
    box-shadow: 6px 6px 0 #000;
    padding: 20px;
    font-family: 'Inter', system-ui, sans-serif;
    color: #000;
    position: fixed;
    bottom: 20px;
    right: 20px;
    z-index: 2147483647;
    width: 380px;
    max-height: 85vh;
    overflow-y: auto;
  }
  .panel-header {
    font-size: 14px;
    font-weight: 900;
    text-transform: uppercase;
    border-bottom: 3px solid #000;
    padding-bottom: 10px;
    margin-bottom: 14px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .close-btn {
    background: none;
    border: 2px solid #000;
    font-weight: 900;
    cursor: pointer;
    padding: 2px 8px;
    font-size: 12px;
  }
  .section-title {
    font-size: 12px;
    font-weight: 900;
    text-transform: uppercase;
    margin: 12px 0 6px;
    padding: 4px 8px;
    display: inline-block;
    border: 2px solid #000;
  }
  .field-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 5px 0;
    border-bottom: 1px solid #eee;
    font-size: 12px;
    gap: 8px;
  }
  .field-label { font-weight: 700; flex: 1; word-break: break-word; }
  .field-value { color: #555; max-width: 160px; word-break: break-word; text-align: right; }
  .field-source { font-size: 10px; color: #888; font-style: italic; }
  .missing-row {
    padding: 5px 0;
    border-bottom: 1px solid #eee;
    font-size: 12px;
  }
  .missing-label { font-weight: 700; color: #c0392b; }
  .missing-reason { color: #888; font-size: 11px; margin-top: 2px; }
  .btn-row { display: flex; gap: 10px; margin-top: 16px; }
  .btn {
    flex: 1;
    font-weight: 800;
    text-transform: uppercase;
    border: 3px solid #000;
    box-shadow: 4px 4px 0 #000;
    padding: 10px 12px;
    cursor: pointer;
    font-size: 12px;
    transition: transform 0.1s, box-shadow 0.1s;
  }
  .btn:hover { transform: translate(2px, 2px); box-shadow: 2px 2px 0 #000; }
  .btn-fill { background: #00c853; color: #000; }
  .btn-cancel { background: #e0e0e0; color: #000; }
  .badge {
    font-size: 10px;
    padding: 2px 6px;
    border: 2px solid #000;
    font-weight: 900;
    white-space: nowrap;
  }
`;

// ── Readiness Panel Component ───────────────────────────────────────────────
function ReadinessPanelComponent({
  readiness: initialReadiness,
  onFill,
  onClose,
}: {
  readiness: FormReadinessResult;
  onFill: () => void;
  onClose: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [readiness, setReadiness] = useState(initialReadiness);
  const [inputValues, setInputValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<Set<string>>(new Set());

  const { fillPlan, missingFields, ready } = readiness;

  // Save a single missing value then trigger a fast re-check
  const handleSave = async (mapsTo: string, label: string) => {
    const value = (inputValues[mapsTo] || '').trim();
    if (!value) return;

    setSaving(s => ({ ...s, [mapsTo]: true }));
    try {
      const { mergeVerifiedFields } = await import('../agents/profileStore');
      await mergeVerifiedFields(
        [{ key: mapsTo, normalizedValue: value, confidence: 'medium' }],
        '_manual_entry'
      );
      setSaved(s => new Set(s).add(mapsTo));
      // Notify content script → triggers RE_CHECK_READINESS fast path
      chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED' });
    } finally {
      setSaving(s => ({ ...s, [mapsTo]: false }));
    }
  };

  const handleFileChange = async (mapsTo: string, label: string, file: File) => {
    // For file fields, just store the filename as a placeholder value
    // (actual file upload handling is done by attachmentAgent when filling)
    setSaving(s => ({ ...s, [mapsTo]: true }));
    try {
      const { mergeVerifiedFields } = await import('../agents/profileStore');
      await mergeVerifiedFields(
        [{ key: mapsTo, normalizedValue: file.name, confidence: 'medium' }],
        '_manual_entry'
      );
      setSaved(s => new Set(s).add(mapsTo));
      chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED' });
    } finally {
      setSaving(s => ({ ...s, [mapsTo]: false }));
    }
  };

  return (
    <>
      <style>{BASE_CSS + `
        .missing-input {
          width: 100%;
          border: 2px solid #000;
          padding: 5px 8px;
          font-size: 12px;
          font-family: inherit;
          font-weight: 600;
          margin-top: 5px;
          box-sizing: border-box;
        }
        .save-row { display: flex; gap: 6px; margin-top: 5px; }
        .save-btn {
          font-weight: 800;
          font-size: 11px;
          text-transform: uppercase;
          border: 2px solid #000;
          box-shadow: 2px 2px 0 #000;
          padding: 4px 10px;
          cursor: pointer;
          background: #ffe500;
          transition: transform 0.1s;
          white-space: nowrap;
        }
        .save-btn:hover { transform: translate(1px,1px); box-shadow: 1px 1px 0 #000; }
        .save-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .saved-badge {
          font-size: 11px;
          font-weight: 700;
          color: #00c853;
          align-self: center;
        }
      `}</style>
      <div className="panel">
        <div className="panel-header">
          <span>{ready ? '✅ Form Ready' : missingFields.length > 0 ? '⚠️ Missing Info' : '✅ Analysis Done'}</span>
          <button className="close-btn" onClick={onClose}>✕</button>
        </div>

        {/* ── CAN FILL section ── */}
        {fillPlan.length > 0 && (
          <>
            <div style={{ marginBottom: 4 }}>
              <span className="section-title" style={{ background: '#ffe500' }}>
                ✅ Will Fill ({fillPlan.length} fields)
              </span>
            </div>
            {(expanded ? fillPlan : fillPlan.slice(0, 3)).map((f: FillPlanEntry) => (
              <div className="field-row" key={f.field_id}>
                <span className="field-label">{f.label}</span>
                <div style={{ textAlign: 'right' }}>
                  <div className="field-value">{String(f.value).slice(0, 28)}{String(f.value).length > 28 ? '…' : ''}</div>
                  <div className="field-source">{f.source_doc}</div>
                </div>
              </div>
            ))}
            {fillPlan.length > 3 && (
              <button
                onClick={() => setExpanded(e => !e)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 700, padding: '4px 0', textDecoration: 'underline' }}
              >
                {expanded ? 'Show less' : `+ ${fillPlan.length - 3} more`}
              </button>
            )}
          </>
        )}

        {/* ── MISSING section with inline inputs ── */}
        {missingFields.length > 0 && (
          <>
            <div style={{ marginTop: 10, marginBottom: 4 }}>
              <span className="section-title" style={{ background: '#ff6b00' }}>
                ⚠️ Need From You ({missingFields.length})
              </span>
            </div>
            {missingFields.map((f: MissingFieldEntry) => {
              const isSaved = saved.has(f.maps_to);
              const isSaving = saving[f.maps_to];
              return (
                <div className="missing-row" key={f.maps_to} style={{ opacity: isSaved ? 0.5 : 1 }}>
                  <div className="missing-label">{f.label}</div>
                  {isSaved ? (
                    <div className="saved-badge">✓ Saved</div>
                  ) : f.field_type === 'file' ? (
                    <div className="save-row">
                      <input
                        type="file"
                        className="missing-input"
                        style={{ padding: '3px' }}
                        disabled={isSaving}
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (file) handleFileChange(f.maps_to, f.label, file);
                        }}
                      />
                    </div>
                  ) : (
                    <div className="save-row">
                      <input
                        type={f.field_type}
                        className="missing-input"
                        placeholder={`Enter ${f.label}`}
                        value={inputValues[f.maps_to] || ''}
                        disabled={isSaving}
                        onChange={e => setInputValues(v => ({ ...v, [f.maps_to]: e.target.value }))}
                        onKeyDown={e => { if (e.key === 'Enter') handleSave(f.maps_to, f.label); }}
                        style={{ flex: 1 }}
                      />
                      <button
                        className="save-btn"
                        disabled={isSaving || !inputValues[f.maps_to]?.trim()}
                        onClick={() => handleSave(f.maps_to, f.label)}
                      >
                        {isSaving ? '…' : 'Save'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        {/* ── Action buttons ── */}
        <div className="btn-row" style={{ marginTop: 14 }}>
          {fillPlan.length > 0 && (
            <button
              className="btn btn-fill"
              onClick={() => { onFill(); onClose(); }}
            >
              {ready ? '✅ Fill Form' : `Fill ${fillPlan.length} Available`}
            </button>
          )}
          <button className="btn btn-cancel" onClick={onClose}>
            {fillPlan.length === 0 ? 'Dismiss' : 'Cancel'}
          </button>
        </div>
      </div>
    </>
  );
}

// ── Session Restored Component ─────────────────────────────────────────────
function SessionRestoredComponent({ onFill, onClose }: { onFill: () => void; onClose: () => void }) {
  return (
    <>
      <style>{BASE_CSS}</style>
      <div className="panel">
        <div className="panel-header">
          <span>↩️ Session Restored</span>
          <button className="close-btn" onClick={onClose}>✕</button>
        </div>
        <p style={{ fontSize: 13, margin: '0 0 16px' }}>
          A previous autofill session was found for this form. Would you like to re-fill?
        </p>
        <div className="btn-row">
          <button className="btn btn-fill" onClick={() => { onFill(); onClose(); }}>Re-fill Form</button>
          <button className="btn btn-cancel" onClick={onClose}>Dismiss</button>
        </div>
      </div>
    </>
  );
}

// ── Public API ─────────────────────────────────────────────────────────────

/** Show the in-page readiness panel; calls onFill() when user confirms. */
export function showReadinessPanel(readiness: FormReadinessResult, onFill: () => void) {
  const { host, container } = getOrCreateHost('autofill-readiness-host');
  const root = createRoot(container);
  const close = () => { root.unmount(); host.remove(); };

  root.render(
    <ReadinessPanelComponent
      readiness={readiness}
      onFill={onFill}
      onClose={close}
    />
  );
}

/** Show a small banner offering to re-fill from a cached session. */
export function showSessionRestoredUI(onFill: () => void) {
  const { host, container } = getOrCreateHost('autofill-session-restore-host');
  const root = createRoot(container);
  const close = () => { root.unmount(); host.remove(); };

  root.render(<SessionRestoredComponent onFill={onFill} onClose={close} />);
}

/** Legacy — kept for backward compatibility */
export function startPacing(classifications: any[], profile: any, formFields: any[]) {
  chrome.runtime.sendMessage({ type: "GET_VAULT_METADATA" }, (vaultResp) => {
    const vault = vaultResp?.metadata || [];
    import('../agents/attachmentAgent').then(({ matchUploadFieldToDocument }) => {
      classifications.forEach(c => {
        const element = document.getElementById(c.field_id) as HTMLInputElement;
        if (element && element.type === 'file') {
          const match = matchUploadFieldToDocument(c.maps_to, vault);
          if (match && !('candidates' in match)) {
            const pseudoProfile = { [c.maps_to]: { value: 'file', source_document: match.name } };
            fillField(c.field_id, c.maps_to, pseudoProfile as any, c.confidence || "high");
            return;
          }
        }
        fillField(c.field_id, c.maps_to, profile, c.confidence || "high");
      });
      chrome.storage.session.remove(['pacingSession', 'pacingCurrentIndex']);
    });
  });
}

export function showErrorUI(message: string) {
  const { host, container } = getOrCreateHost('autofill-error-host');
  const root = createRoot(container);

  const neoBrutalistCSS = `
    .neo-container {
      background-color: #ffffff;
      border: 3px solid #000000;
      box-shadow: 5px 5px 0px #000000;
      padding: 20px;
      font-family: 'Inter', system-ui, sans-serif;
      color: #000000;
      position: fixed;
      bottom: 20px;
      right: 20px;
      zIndex: 2147483647;
      width: 350px;
    }
    .neo-header {
      font-size: 16px;
      margin-bottom: 20px;
      background-color: #ff3b30;
      display: inline-block;
      padding: 5px 10px;
      border: 3px solid #000000;
      font-weight: 900;
      text-transform: uppercase;
      margin: 0;
    }
    .neo-btn {
      font-weight: 800;
      text-transform: uppercase;
      background-color: #ffffff;
      border: 3px solid #000000;
      box-shadow: 5px 5px 0px #000000;
      padding: 10px 16px;
      cursor: pointer;
      margin-top: 15px;
    }
    .neo-btn:hover {
      transform: translate(3px, 3px);
      box-shadow: 2px 2px 0px #000000;
    }
  `;

  root.render(
    <>
      <style>{neoBrutalistCSS}</style>
      <div className="neo-container">
        <h3 className="neo-header">Error</h3>
        <p style={{ margin: '15px 0 0 0', fontSize: '14px', fontWeight: 'bold' }}>
          {message === 'RATE_LIMITED'
            ? "We've hit a rate limit with the AI provider. Please wait a moment and try again."
            : message === 'ALL_PROVIDERS_EXHAUSTED'
            ? "All AI providers are temporarily unavailable. Please try again in a few minutes."
            : `An error occurred: ${message}`}
        </p>
        <button
          className="neo-btn"
          onClick={() => { root.unmount(); host.remove(); }}
        >
          {message === 'ALL_PROVIDERS_EXHAUSTED' || message === 'RATE_LIMITED' ? "Retry Now" : "Dismiss"}
        </button>
      </div>
    </>
  );
}
