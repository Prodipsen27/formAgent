import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';

interface FABProps {
  onTrigger: () => void;
}

function FAB({ onTrigger }: FABProps) {
  const [isEnabled, setIsEnabled] = useState(false);

  useEffect(() => {
    chrome.storage.local.get(['extensionEnabled'], (res: any) => {
      setIsEnabled(res.extensionEnabled !== false); // Default to enabled if not set
    });

    const listener = (changes: any, areaName: string) => {
      if (areaName === 'local' && changes.extensionEnabled) {
        setIsEnabled(changes.extensionEnabled.newValue !== false);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  const neoBrutalistCSS = `
    .fab-container {
      position: fixed;
      bottom: 20px;
      left: 20px;
      z-index: 2147483647;
      display: flex;
      flex-direction: column;
      gap: 10px;
      font-family: 'Inter', system-ui, sans-serif;
    }
    
    .neo-btn {
      font-weight: 800;
      text-transform: uppercase;
      background-color: #ffe500;
      border: 3px solid #000000;
      box-shadow: 4px 4px 0px #000000;
      padding: 10px 16px;
      cursor: pointer;
      color: #000000;
      font-size: 14px;
      transition: transform 0.1s, box-shadow 0.1s;
    }
    
    .neo-btn:hover {
      transform: translate(2px, 2px);
      box-shadow: 2px 2px 0px #000000;
    }
    
    .neo-btn:active {
      transform: translate(4px, 4px);
      box-shadow: 0px 0px 0px #000000;
    }
  `;

  if (!isEnabled) return null;

  return (
    <>
      <style>{neoBrutalistCSS}</style>
      <div className="fab-container">
        <button 
          className="neo-btn" 
          onClick={onTrigger}
        >
          Make AI Do It ✨
        </button>
      </div>
    </>
  );
}

export function injectFAB(onTrigger: () => void) {
  let host = document.getElementById('autofill-fab-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'autofill-fab-host';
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
  root.render(<FAB onTrigger={onTrigger} />);
}
