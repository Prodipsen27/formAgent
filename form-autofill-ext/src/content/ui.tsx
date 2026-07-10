import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { fillField } from './resolver';

interface PacingUIProps {
  sections: string[];
  classificationsBySection: Record<string, any[]>;
  profile: any;
  vault?: any[];
  onComplete: () => void;
}

function PacingUI({ sections, classificationsBySection, profile, vault = [], onComplete }: PacingUIProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [warnings, setWarnings] = useState<any[]>([]);
  const [attachments, setAttachments] = useState<Record<string, any>>({});

  useEffect(() => {
    // Try to restore index from session on mount
    chrome.storage.session.get(['pacingCurrentIndex'], (result: any) => {
      if (result.pacingCurrentIndex !== undefined && (result.pacingCurrentIndex as number) < sections.length) {
        setCurrentIndex(result.pacingCurrentIndex);
      }
    });
  }, [sections.length]);

  useEffect(() => {
    import('../agents/validationAgent').then(({ validateProfile }) => {
      setWarnings(validateProfile(profile));
    });
  }, [profile]);

  useEffect(() => {
    // When the component mounts or index changes, fill the current section
    const currentSection = sections[currentIndex];
    if (currentSection) {
      const fields = classificationsBySection[currentSection] || [];
      
      // Import attachment agent to process file fields
      import('../agents/attachmentAgent').then(({ matchUploadFieldToDocument }) => {
        fields.forEach(c => {
          // If it's a file field (or we can just guess by checking if it matches the vault)
          const element = document.getElementById(c.field_id) as HTMLInputElement;
          if (element && element.type === 'file') {
            const match = matchUploadFieldToDocument(c.maps_to, vault);
            if (match && !('candidates' in match)) {
               // We have a single clear match
               // Tell resolver to use this file
               const pseudoProfile = { [c.maps_to]: { value: 'file', source_document: match.name } };
               fillField(c.field_id, c.maps_to, pseudoProfile as any, c.confidence || "high");
               return;
            } else if (match && 'candidates' in match) {
               console.warn(`Ambiguous match for ${c.maps_to}`, match.candidates);
            }
          }
          
          fillField(c.field_id, c.maps_to, profile, c.confidence || "high");
        });
      });
    }
  }, [currentIndex, sections, classificationsBySection, profile, vault]);

  if (currentIndex > sections.length) {
    return null;
  }

  const isFinalReview = currentIndex === sections.length;
  const currentSection = sections[currentIndex];

  const handleNext = () => {
    if (isFinalReview) {
       onComplete();
       return;
    }

    // Read the current DOM values for the fields we just filled to see if the user corrected anything
    const fields = classificationsBySection[currentSection] || [];
    const corrections: any[] = [];
    
    fields.forEach(c => {
      const element = document.getElementById(c.field_id) as HTMLInputElement;
      if (element) {
        let value: any = element.value;
        if (element.type === 'checkbox' || element.type === 'radio') {
          value = element.checked;
        }
        corrections.push({
          field_id: c.field_id,
          maps_to: c.maps_to,
          user_value: value
        });
      }
    });

    // Send corrections to background
    chrome.runtime.sendMessage({ type: "CORRECTIONS", section: currentSection, corrections });

    const newIndex = currentIndex + 1;
    setCurrentIndex(newIndex);
    chrome.storage.session.set({ pacingCurrentIndex: newIndex });
  };

  const neoBrutalistCSS = `
    :host {
      --bg-color: #f4f4f0;
      --black: #000000;
      --white: #ffffff;
      --primary: #ffe500;
      --secondary: #ff6b00;
      --tertiary: #00c853;
      --danger: #ff3b30;
      
      --border-thick: 3px solid var(--black);
      --border-radius: 0px;
      --shadow-hard: 5px 5px 0px var(--black);
      --shadow-hard-hover: 2px 2px 0px var(--black);
      
      --font-mono: 'Courier New', Courier, monospace;
      --font-sans: 'Inter', system-ui, -apple-system, sans-serif;
    }
    
    .neo-container {
      background-color: var(--white);
      border: var(--border-thick);
      box-shadow: var(--shadow-hard);
      padding: 20px;
      font-family: var(--font-sans);
      color: var(--black);
    }

    .neo-header {
      font-size: 16px;
      margin-bottom: 20px;
      background-color: var(--primary);
      display: inline-block;
      padding: 5px 10px;
      border: var(--border-thick);
      font-weight: 900;
      text-transform: uppercase;
      margin: 0;
    }

    .neo-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: var(--font-sans);
      font-weight: 800;
      font-size: 14px;
      text-transform: uppercase;
      color: var(--black);
      background-color: var(--white);
      border: var(--border-thick);
      box-shadow: var(--shadow-hard);
      padding: 10px 16px;
      cursor: pointer;
      transition: all 0.1s ease-in-out;
    }

    .neo-btn:hover {
      transform: translate(3px, 3px);
      box-shadow: var(--shadow-hard-hover);
    }

    .neo-btn:active {
      transform: translate(5px, 5px);
      box-shadow: none;
    }

    .neo-btn-primary { background-color: var(--primary); }
    .neo-btn-secondary { background-color: var(--secondary); }
    .neo-btn-tertiary { background-color: var(--tertiary); }
  `;

  return (
    <>
      <style>{neoBrutalistCSS}</style>
      <div className="neo-container" style={{
        position: 'fixed',
        bottom: '20px',
        right: '20px',
        zIndex: 2147483647,
        width: '350px',
        maxHeight: '80vh',
        overflowY: 'auto'
      }}>
        {!isFinalReview ? (
          <>
            <h3 className="neo-header" style={{ marginBottom: '15px' }}>
            Autofilling Section: {currentSection}
          </h3>
          <p style={{ margin: '0 0 15px 0', fontSize: '14px', fontWeight: 'bold' }}>
            Please review the fields that have been filled. Make any necessary corrections before continuing.
          </p>
          {warnings.length > 0 && (
             <div style={{ background: 'var(--primary)', border: 'var(--border-thick)', padding: '10px', marginBottom: '15px', fontSize: '12px', fontWeight: 'bold' }}>
                <strong style={{ display: 'block', marginBottom: '5px', textTransform: 'uppercase' }}>⚠ Warnings</strong>
                <ul style={{ margin: 0, paddingLeft: '20px' }}>
                  {warnings.map((w, i) => <li key={i}>{w.message}</li>)}
                </ul>
             </div>
          )}
        </>
      ) : (
        <>
          <h3 className="neo-header" style={{ backgroundColor: 'var(--tertiary)' }}>
            Final Review
          </h3>
          <div style={{ background: 'var(--primary)', border: 'var(--border-thick)', padding: '10px', marginBottom: '15px', fontSize: '12px', fontWeight: 'bold' }}>
            ⚠ AI-assisted fill — please verify all fields before submitting. We never auto-submit.
          </div>
          <div style={{ border: 'var(--border-thick)', padding: '10px', marginBottom: '15px', fontSize: '12px', maxHeight: '200px', overflowY: 'auto' }}>
            <strong>CURRENT FORM VALUES:</strong>
            <ul style={{ margin: '5px 0 0 0', paddingLeft: '20px' }}>
              {sections.flatMap(s => classificationsBySection[s]).map((c, i) => {
                const element = document.getElementById(c.field_id) as HTMLInputElement;
                let actualValue = element ? element.value : '';
                if (element && (element.type === 'checkbox' || element.type === 'radio')) {
                  actualValue = element.checked ? element.value : '';
                }
                const displayValue = actualValue ? actualValue : '(Empty or Erased)';
                
                return (
                  <li key={i} style={{ marginBottom: '5px' }}>
                    <span style={{ fontWeight: 'bold' }}>{c.maps_to}</span>: {displayValue}
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
      
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
        <button 
          onClick={handleNext}
          className={`neo-btn ${isFinalReview ? 'neo-btn-tertiary' : 'neo-btn-primary'}`}
        >
          {isFinalReview ? "Finish & Close" : "Confirm & Next"}
        </button>
      </div>
    </div>
    </>
  );
}

function ConsentUI({ onConsent }: { onConsent: () => void }) {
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

  return (
    <>
      <style>{neoBrutalistCSS}</style>
      <div className="neo-container">
        <h3 className="neo-header">Legal Disclaimer</h3>
        <p style={{ margin: '15px 0 0 0', fontSize: '12px', fontWeight: 'bold' }}>
          This extension uses AI to help fill out forms automatically. By continuing, you agree that:
        </p>
        <ul style={{ fontSize: '12px', paddingLeft: '20px' }}>
          <li>You are solely responsible for the accuracy of submitted data.</li>
          <li>You must manually review all fields before clicking submit.</li>
          <li>We are not liable for any misrepresentations or incorrect filings.</li>
        </ul>
        <button className="neo-btn" style={{ backgroundColor: '#00c853' }} onClick={onConsent}>
          I Understand & Agree
        </button>
      </div>
    </>
  );
}

export function startPacing(classifications: any[], profile: any, formFields: any[]) {
  // Group classifications by section
  const classificationsBySection: Record<string, any[]> = {};
  
  // Create a map of field_id to section from the parsed DOM fields
  const fieldToSection: Record<string, string> = {};
  formFields.forEach(f => {
    fieldToSection[f.field_id] = f.section || "General";
  });

  classifications.forEach(c => {
    const section = fieldToSection[c.field_id] || "General";
    if (!classificationsBySection[section]) {
      classificationsBySection[section] = [];
    }
    classificationsBySection[section].push(c);
  });

  const sections = Object.keys(classificationsBySection);
  
  if (sections.length === 0) return; // Nothing to fill

  let host = document.getElementById('autofill-pacing-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'autofill-pacing-host';
    document.body.appendChild(host);
  }
  
  const shadowRoot = host.shadowRoot || host.attachShadow({ mode: 'open' });
  let container = shadowRoot.getElementById('react-root');
  if (!container) {
    container = document.createElement('div');
    container.id = 'react-root';
    shadowRoot.appendChild(container);
  }
  
  const root = createRoot(container);
  
  const handleComplete = () => {
    chrome.storage.session.remove(['pacingSession', 'pacingCurrentIndex']);
    root.unmount();
    host?.remove();
  };

  chrome.storage.local.get(['hasConsented'], (res) => {
    chrome.runtime.sendMessage({ type: "GET_VAULT_METADATA" }, (vaultResp) => {
      const vault = vaultResp?.metadata || [];
      
      const renderUI = () => {
        chrome.storage.session.set({ 
          pacingSession: { classifications, profile, formFields }
        }, () => {
          root.render(
            <PacingUI 
              sections={sections} 
              classificationsBySection={classificationsBySection} 
              profile={profile} 
              onComplete={handleComplete}
              vault={vault}
            />
          );
        });
      };

      if (res.hasConsented) {
        renderUI();
      } else {
        root.render(
          <ConsentUI 
            onConsent={() => {
              chrome.storage.local.set({ hasConsented: true }, () => {
                renderUI();
              });
            }}
          />
        );
      }
    });
  });
}

export function showErrorUI(message: string) {
  let host = document.getElementById('autofill-error-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'autofill-error-host';
    document.body.appendChild(host);
  }
  
  const shadowRoot = host.shadowRoot || host.attachShadow({ mode: 'open' });
  let container = shadowRoot.getElementById('react-root');
  if (!container) {
    container = document.createElement('div');
    container.id = 'react-root';
    shadowRoot.appendChild(container);
  }
  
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
          onClick={() => {
            root.unmount();
            host?.remove();
          }}
        >
          {message === 'ALL_PROVIDERS_EXHAUSTED' || message === 'RATE_LIMITED' ? "Retry Now" : "Dismiss"}
        </button>
      </div>
    </>
  );
}
