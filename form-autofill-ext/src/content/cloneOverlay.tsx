import React from 'react';
import { createRoot } from 'react-dom/client';

interface FieldData {
  field_id: string;
  maps_to: string;
  value: string;
}

interface CloneOverlayProps {
  fields: FieldData[];
  onClose: () => void;
}

function CloneOverlay({ fields, onClose }: CloneOverlayProps) {
  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch (err) {
      console.error('Failed to copy', err);
    }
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
      font-family: var(--font-sans);
      color: var(--black);
      display: flex;
      flex-direction: column;
    }

    .neo-header {
      font-size: 16px;
      background-color: var(--danger);
      color: var(--white);
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 15px;
      border-bottom: var(--border-thick);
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
      font-size: 12px;
      text-transform: uppercase;
      color: var(--black);
      background-color: var(--white);
      border: var(--border-thick);
      box-shadow: 2px 2px 0px var(--black);
      padding: 6px 12px;
      cursor: pointer;
      transition: all 0.1s ease-in-out;
    }

    .neo-btn:hover {
      transform: translate(1px, 1px);
      box-shadow: 1px 1px 0px var(--black);
    }

    .neo-btn:active {
      transform: translate(2px, 2px);
      box-shadow: none;
    }
  `;

  return (
    <>
      <style>{neoBrutalistCSS}</style>
      <div className="neo-container" style={{
        position: 'fixed',
        top: '50px',
        right: '50px',
        width: '320px',
        maxHeight: '80vh',
        zIndex: 2147483647,
      }}>
        <div className="neo-header">
          <h3 style={{ margin: 0, fontSize: '16px' }}>⚠ Clone Agent</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', fontSize: '20px', fontWeight: 'bold' }}>&times;</button>
        </div>
        <div style={{ padding: '15px', overflowY: 'auto' }}>
          <p style={{ margin: '0 0 15px 0', fontSize: '13px', fontWeight: 'bold' }}>
            This form is actively blocking autofill. Click 'Copy' to manually paste the values.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {fields.map((f, i) => (
              <div key={i} style={{ border: 'var(--border-thick)', padding: '10px', backgroundColor: 'var(--primary)', boxShadow: '3px 3px 0px var(--black)' }}>
                <div style={{ fontSize: '12px', marginBottom: '4px', fontWeight: '900', textTransform: 'uppercase' }}>{f.maps_to}</div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input 
                    type="text" 
                    readOnly 
                    value={f.value} 
                    style={{ flex: 1, padding: '4px', border: '2px solid var(--black)', fontSize: '13px', fontFamily: 'var(--font-mono)' }}
                  />
                  <button 
                    onClick={() => copyToClipboard(f.value)}
                    className="neo-btn"
                  >
                    Copy
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

export function showCloneOverlay(fields: FieldData[]) {
  let host = document.getElementById('autofill-clone-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'autofill-clone-host';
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
  
  const handleClose = () => {
    root.unmount();
    host?.remove();
  };

  root.render(<CloneOverlay fields={fields} onClose={handleClose} />);
}
