import React from 'react';
import { createRoot } from 'react-dom/client';
import { fillField } from './resolver';

export function startPacing(classifications: any[], profile: any, formFields: any[]) {
  // Directly fill all fields without any UI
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
      
      // Cleanup session data as we're done immediately
      chrome.storage.session.remove(['pacingSession', 'pacingCurrentIndex']);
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
