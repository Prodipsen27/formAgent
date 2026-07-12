import { useState, useEffect, useRef } from 'react';
import { saveDocument, getDocuments, deleteDocument } from './db';
import { ExtractionReviewPanel } from './components/ExtractionReviewPanel';
import type { VerifiedField } from './agents/fieldVerifier';
import type { Conflict } from './agents/conflictResolver';
import type { DocumentClassification } from './agents/documentClassifier';
import type { MissingFieldEntry } from './agents/formReadinessChecker';

type DocProcessingState = 'idle' | 'processing' | 'pending_review' | 'done' | 'error';

interface PendingReview {
  docName: string;
  classification: DocumentClassification;
  safeFields: VerifiedField[];
  conflicts: Conflict[];
}

function App() {
  const [docs, setDocs] = useState<any[]>([]);
  const [processingState, setProcessingState] = useState<Record<string, DocProcessingState>>({});
  const [processingStatus, setProcessingStatus] = useState<Record<string, string>>({});
  const [pendingReview, setPendingReview] = useState<PendingReview | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [extensionEnabled, setExtensionEnabled] = useState(true);
  // Missing fields reported by the in-page readiness check
  const [missingFields, setMissingFields] = useState<MissingFieldEntry[]>([]);
  const [missingValues, setMissingValues] = useState<Record<string, string>>({});

  useEffect(() => {
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.local.get(['extensionEnabled'], (res) => {
        setExtensionEnabled(res.extensionEnabled !== false);
      });
    }

    // Listen for missing field reports from the content script
    const msgListener = (message: any) => {
      if (message.type === 'MISSING_FIELDS_REPORT') {
        setMissingFields(message.missingFields || []);
        setMissingValues({});
      }
    };
    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener(msgListener);
    }
    return () => {
      if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
        chrome.runtime.onMessage.removeListener(msgListener);
      }
    };
  }, []);

  const handleToggleExtension = () => {
    const nextVal = !extensionEnabled;
    setExtensionEnabled(nextVal);
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.local.set({ extensionEnabled: nextVal });
    }
  };

  const loadDocs = async () => {
    const documents = await getDocuments();
    setDocs(documents);
    
    // Set status to 'done' for documents that have already been processed/classified
    const initialStates: Record<string, DocProcessingState> = {};
    documents.forEach(doc => {
      if (doc.document_type) {
        initialStates[doc.name] = 'done';
      }
    });
    setProcessingState(prev => ({ ...initialStates, ...prev }));
  };

  useEffect(() => { loadDocs(); }, []);

  const setDocState = (name: string, state: DocProcessingState, status = '') => {
    setProcessingState(p => ({ ...p, [name]: state }));
    setProcessingStatus(p => ({ ...p, [name]: status }));
  };

  // ── Upload ──
  const handleUploadClick = () => fileInputRef.current?.click();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    let docType = undefined;
    if (file.type.startsWith('image/')) {
      const choice = prompt("Is this image a 'Photo' or a 'Signature'? (Type 'Photo', 'Signature', or leave blank)");
      if (choice) {
        docType = choice.trim().toLowerCase();
      }
    }

    await saveDocument(file.name, file, docType);
    await loadDocs();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // ── Google Drive import ──
  const handleImportDrive = async () => {
    try {
      const { listDriveFiles, fetchDriveFile } = await import('./agents/driveService');
      const files = await listDriveFiles();
      if (files.length === 0) { alert('No supported files found in Google Drive.'); return; }
      const fileNames = files.map((f: any, i: number) => `${i + 1}. ${f.name}`).join('\n');
      const choice = prompt(`Found files:\n${fileNames}\n\nEnter the number of the file to import:`);
      if (!choice) return;
      const index = parseInt(choice, 10) - 1;
      if (index >= 0 && index < files.length) {
        const file = files[index];
        const blob = await fetchDriveFile(file.id);
        await saveDocument(`Drive: ${file.name}`, blob as File);
        await loadDocs();
      }
    } catch (err) { alert('Drive Error: ' + err); }
  };

  // ── DigiLocker import ──
  const handleImportDigiLocker = async () => {
    try {
      const { authenticateDigiLocker, listDigiLockerDocs, fetchDigiLockerDoc } = await import('./agents/digilockerService');
      await authenticateDigiLocker();
      const mockDocs = await listDigiLockerDocs();
      const docNames = mockDocs.map((d, i) => `${i + 1}. ${d.name} (${d.type})`).join('\n');
      const choice = prompt(`Select DigiLocker Document:\n${docNames}\n\nEnter the number to import:`);
      if (!choice) return;
      const index = parseInt(choice, 10) - 1;
      if (index >= 0 && index < mockDocs.length) {
        const doc = mockDocs[index];
        const blob = await fetchDigiLockerDoc(doc.id);
        await saveDocument(`DigiLocker: ${doc.name}`, blob as File);
        await loadDocs();
      }
    } catch (err) { alert('DigiLocker Error: ' + err); }
  };

  // ── Delete ──
  const handleDelete = async (name: string) => {
    await deleteDocument(name);
    const { deleteFromProfile } = await import('./agents/profileStore');
    await deleteFromProfile(name);
    
    // Notify the active tab to clear fields filled by this specific document
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
        const activeTab = tabs[0];
        if (activeTab && activeTab.id) {
          chrome.tabs.sendMessage(activeTab.id, { type: "CLEAR_FIELDS_FOR_DOC", docName: name }).catch(() => {});
        }
      });
    }
    
    setDocState(name, 'idle');
    await loadDocs();
  };

  // ── Main processing pipeline ──
  const processDocument = async (file: File | Blob, name: string) => {
    setDocState(name, 'processing', 'Extracting text…');
    try {
      // Step 1: Extract raw text
      let text = '';
      const fileType = file.type ?? '';
      if (fileType.startsWith('image/')) {
        const { extractImageText } = await import('./agents/ocrExtractor');
        setDocState(name, 'processing', 'Running OCR…');
        text = await extractImageText(file as File);
      } else if (fileType === 'text/plain' || fileType === '') {
        text = await file.text();
      } else {
        const { extractPdfText } = await import('./agents/pdfExtractor');
        setDocState(name, 'processing', 'Parsing PDF…');
        text = await extractPdfText(file as File);
      }

      // Step 2: Classify document type
      setDocState(name, 'processing', 'Classifying document…');
      const { classifyDocument } = await import('./agents/documentClassifier');
      const classification = await classifyDocument(text);
      
      const { updateDocumentType } = await import('./db');
      await updateDocumentType(name, classification.docType);

      // Step 3: LLM extraction
      setDocState(name, 'processing', 'Extracting fields via AI…');
      const { buildProfileFromDocument } = await import('./agents/extractionAgent');
      const rawFields = await buildProfileFromDocument(text, classification.docType);

      // Step 4: Field verification
      setDocState(name, 'processing', 'Verifying fields…');
      const { verifyFields } = await import('./agents/fieldVerifier');
      const verifiedFields = verifyFields(rawFields, classification.docType);

      // Step 5: Conflict resolution against existing profile
      setDocState(name, 'processing', 'Checking for conflicts…');
      const { getProfile } = await import('./agents/profileStore');
      const { resolveConflicts } = await import('./agents/conflictResolver');
      const existingProfile = await getProfile();
      // Build a flat profile containing fields from all other documents
      const flatProfile: Record<string, any> = {};
      for (const docName of Object.keys(existingProfile)) {
        if (docName === name) continue;
        Object.assign(flatProfile, existingProfile[docName]);
      }
      const { safe, conflicts } = resolveConflicts(verifiedFields, flatProfile, name);

      // Step 6: Surface to user for review
      setPendingReview({ docName: name, classification, safeFields: safe, conflicts });
      setDocState(name, 'pending_review', 'Awaiting your review…');

    } catch (err) {
      console.error('[Pipeline] Error:', err);
      setDocState(name, 'error', 'Error: ' + String(err));
    }
  };

  // ── Commit approved fields to profile ──
  const handleCommit = async (
    accepted: VerifiedField[],
    conflictWinners: Record<string, 'existing' | 'new'>
  ) => {
    if (!pendingReview) return;

    const { mergeVerifiedFields } = await import('./agents/profileStore');

    // Collect accepted safe fields
    const toCommit: Array<{ key: string; normalizedValue: string; confidence: 'high' | 'medium' | 'low' }> = 
      accepted.map(f => ({ key: f.key, normalizedValue: f.normalizedValue, confidence: f.confidence }));

    // Add winning sides of genuine conflicts
    for (const conflict of pendingReview.conflicts.filter(c => !c.autoResolved)) {
      const winner = conflictWinners[conflict.key] ?? 'existing';
      if (winner === 'new') {
        // Find the verified field to get its confidence
        const vf = pendingReview.safeFields.find(f => f.key === conflict.key);
        toCommit.push({
          key: conflict.key,
          normalizedValue: conflict.newValue,
          confidence: vf?.confidence ?? 'medium',
        });
      }
      // 'existing' winner → don't overwrite, skip
    }

    await mergeVerifiedFields(toCommit, pendingReview.docName);

    // Notify the active tab that the profile has been updated
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
        tabs.forEach((tab) => {
          if (tab.id) {
            chrome.tabs.sendMessage(tab.id, { type: "PROFILE_UPDATED", docName: pendingReview.docName }).catch(() => {
              // Ignore tabs where the content script isn't loaded
            });
          }
        });
      });
    }

    setDocState(pendingReview.docName, 'done', `${toCommit.length} fields committed ✓`);
    setPendingReview(null);
  };

  const handleDiscard = () => {
    if (pendingReview) {
      setDocState(pendingReview.docName, 'idle');
      setPendingReview(null);
    }
  };

  // ── Save a single missing value to the profile ──
  const handleSaveMissingValue = async (mapsTo: string, label: string) => {
    const value = (missingValues[mapsTo] || '').trim();
    if (!value) return;

    const { mergeVerifiedFields } = await import('./agents/profileStore');
    await mergeVerifiedFields(
      [{ key: mapsTo, normalizedValue: value, confidence: 'medium' }],
      '_manual_entry'
    );

    // Notify content script that the profile changed → triggers re-analysis
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
        tabs.forEach((tab) => {
          if (tab.id) {
            chrome.tabs.sendMessage(tab.id, { type: 'PROFILE_UPDATED' }).catch(() => {});
          }
        });
      });
    }

    // Remove from missing list
    setMissingFields(prev => prev.filter(f => f.maps_to !== mapsTo));
    setMissingValues(prev => { const n = { ...prev }; delete n[mapsTo]; return n; });
  };

  const STATE_BADGE: Record<DocProcessingState, { bg: string; label: string }> = {
    idle:           { bg: '#e0e0e0', label: '' },
    processing:     { bg: '#ffe500', label: '⏳ Processing' },
    pending_review: { bg: '#ff6b00', label: '👁 Review Required' },
    done:           { bg: '#00c853', label: '✓ Done' },
    error:          { bg: '#ff3b30', label: '✗ Error' },
  };

  return (
    <div className="neo-container">
      <h1 className="neo-header" style={{ display: 'block', textAlign: 'center', color: '#000' }}>Document Wallet</h1>

      {/* ── Current Form Status (missing fields) ── */}
      {missingFields.length > 0 && (
        <div style={{
          border: '3px solid #ff6b00',
          padding: '14px',
          marginBottom: '20px',
          boxShadow: '4px 4px 0 #000',
          background: '#fff9f0',
        }}>
          <div style={{ fontWeight: 900, fontSize: '12px', textTransform: 'uppercase', marginBottom: '10px', borderBottom: '2px solid #000', paddingBottom: '6px' }}>
            ⚠️ Form Needs ({missingFields.length} missing fields)
          </div>
          {missingFields.map(f => (
            <div key={f.maps_to} style={{ marginBottom: '10px' }}>
              <div style={{ fontWeight: 700, fontSize: '12px', marginBottom: '4px' }}>{f.label}</div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  placeholder={`Enter ${f.label}`}
                  value={missingValues[f.maps_to] || ''}
                  onChange={e => setMissingValues(prev => ({ ...prev, [f.maps_to]: e.target.value }))}
                  onKeyDown={e => { if (e.key === 'Enter') handleSaveMissingValue(f.maps_to, f.label); }}
                  style={{
                    flex: 1, border: '2px solid #000', padding: '5px 8px',
                    fontFamily: 'inherit', fontSize: '12px', fontWeight: 600
                  }}
                />
                <button
                  onClick={() => handleSaveMissingValue(f.maps_to, f.label)}
                  className="neo-btn"
                  style={{ padding: '5px 10px', fontSize: '11px', margin: 0, background: '#ffe500', boxShadow: '2px 2px 0 #000', border: '2px solid #000' }}
                >
                  Save
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Extension Enable/Disable Toggle ── */}
      <div 
        onClick={handleToggleExtension}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          border: '3px solid #000',
          padding: '10px 14px',
          marginBottom: '20px',
          boxShadow: '4px 4px 0 #000',
          background: extensionEnabled ? '#ffe500' : '#e0e0e0',
          cursor: 'pointer',
          transition: 'all 0.1s'
        }}
      >
        <span style={{ fontWeight: 900, textTransform: 'uppercase', fontSize: '12px', color: '#000' }}>
          Autofill on Pages: {extensionEnabled ? 'Enabled' : 'Disabled'}
        </span>
        <button 
          className="neo-btn" 
          style={{
            padding: '4px 8px',
            fontSize: '10px',
            margin: 0,
            background: extensionEnabled ? '#00c853' : '#ff3b30',
            color: '#fff',
            boxShadow: '2px 2px 0 #000',
            border: '2px solid #000'
          }}
        >
          {extensionEnabled ? 'ACTIVE' : 'INACTIVE'}
        </button>
      </div>

      {/* ── Import buttons ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginBottom: '30px' }}>
        <button onClick={handleUploadClick} className="neo-btn neo-btn-primary">Upload Local Document</button>
        <button onClick={handleImportDrive} className="neo-btn neo-btn-tertiary">Import from Google Drive</button>
        <button onClick={handleImportDigiLocker} className="neo-btn neo-btn-secondary">Import from DigiLocker</button>
        <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept="application/pdf,image/*,text/plain" onChange={handleFileChange} />
      </div>

      {/* ── Inline Extraction Review Panel ── */}
      {pendingReview && (
        <div style={{ border: '3px solid #000', padding: '20px', marginBottom: '24px', boxShadow: '6px 6px 0 #000', background: '#fff' }}>
          <h2 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: 900, textTransform: 'uppercase', borderBottom: '3px solid #000', paddingBottom: '8px' }}>
            Review Extracted Data — {pendingReview.docName}
          </h2>
          <ExtractionReviewPanel
            docName={pendingReview.docName}
            classification={pendingReview.classification}
            safeFields={pendingReview.safeFields}
            conflicts={pendingReview.conflicts}
            onCommit={handleCommit}
            onDiscard={handleDiscard}
          />
        </div>
      )}

      {/* ── Document list ── */}
      <div>
        <h2 style={{ fontSize: '18px', borderBottom: '3px solid #000', paddingBottom: '10px', marginBottom: '15px' }}>
          Saved Documents
        </h2>
        {docs.length === 0 ? (
          <p style={{ fontWeight: 'bold' }}>No documents in wallet.</p>
        ) : (
          <ul className="neo-list">
            {docs.map(doc => {
              const state = processingState[doc.name] ?? 'idle';
              const status = processingStatus[doc.name] ?? '';
              const badge = STATE_BADGE[state];
              return (
                <li key={doc.name} className="neo-list-item">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '15px', fontWeight: 'bold', wordBreak: 'break-all', flex: 1 }}>
                        {doc.name}
                      </span>
                      {state !== 'idle' && (
                        <span style={{
                          background: badge.bg, border: '2px solid #000',
                          padding: '2px 8px', fontSize: '11px', fontWeight: 900,
                          whiteSpace: 'nowrap',
                        }}>
                          {badge.label}
                        </span>
                      )}
                    </div>

                    {status && (
                      <div style={{ fontSize: '12px', color: '#555', fontWeight: 'bold' }}>{status}</div>
                    )}

                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        onClick={() => processDocument(doc.blob, doc.name)}
                        disabled={state === 'processing' || state === 'pending_review'}
                        className="neo-btn neo-btn-primary"
                        style={{ padding: '8px 12px', fontSize: '12px', opacity: (state === 'processing' || state === 'pending_review') ? 0.5 : 1 }}
                      >
                        {state === 'done' ? 'Re-process' : 'Process'}
                      </button>
                      {state === 'done' && (
                        <button
                          onClick={() => {
                            console.log("Fill Form button clicked. extensionEnabled state:", extensionEnabled);
                            if (typeof chrome !== 'undefined' && chrome.tabs) {
                              chrome.tabs.query({ active: true, lastFocusedWindow: true }, (tabs) => {
                                console.log("Query active tabs result:", tabs);
                                const activeTab = tabs[0];
                                if (activeTab && activeTab.id) {
                                  console.log("Sending TRIGGER_AUTOFILL with docName:", doc.name, "to tab ID:", activeTab.id);
                                   chrome.tabs.sendMessage(activeTab.id, { type: "TRIGGER_AUTOFILL", docName: doc.name })
                                     .then((response) => {
                                       console.log("Received response from tab:", response);
                                     })
                                     .catch((err) => {
                                       console.error("Autofill failed: Content script is not active. Please refresh the page.", err);
                                     });
                                } else {
                                  console.error("No active tab with valid ID found.");
                                }
                              });
                            } else {
                              console.error("chrome.tabs API is not available.");
                            }
                          }}
                          disabled={!extensionEnabled}
                          className="neo-btn neo-btn-secondary"
                          style={{ 
                            padding: '8px 12px', 
                            fontSize: '12px', 
                            opacity: extensionEnabled ? 1 : 0.5,
                            cursor: extensionEnabled ? 'pointer' : 'not-allowed'
                          }}
                        >
                          Fill Form
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(doc.name)}
                        className="neo-btn neo-btn-danger"
                        style={{ padding: '8px 12px', fontSize: '12px' }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export default App;

