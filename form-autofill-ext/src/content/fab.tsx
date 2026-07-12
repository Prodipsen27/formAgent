import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

export type FABState = 'idle' | 'analyzing' | 'ready' | 'gap_found' | 'filling' | 'done';

interface FABProps {
  onTrigger: () => void;
}

// Shared root ref so setFABState can re-render from outside React
let _root: Root | null = null;
let _onTrigger: (() => void) | null = null;
let _currentState: FABState = 'idle';

const FAB_CONFIG: Record<FABState, { label: string; bg: string; disabled: boolean }> = {
  idle:      { label: '🔍 Analyze Form',  bg: '#ffe500', disabled: false },
  analyzing: { label: '⏳ Analyzing…',   bg: '#ffe500', disabled: true  },
  ready:     { label: '✅ Fill Form',     bg: '#00c853', disabled: false },
  gap_found: { label: '⚠️ Data Missing', bg: '#ff6b00', disabled: false },
  filling:   { label: '⏳ Filling…',     bg: '#ffe500', disabled: true  },
  done:      { label: '✓ Filled',        bg: '#e0e0e0', disabled: true  },
};

function FABComponent({ initialState, onTrigger }: { initialState: FABState; onTrigger: () => void }) {
  const [state, setState] = useState<FABState>(initialState);
  const [isEnabled, setIsEnabled] = useState(false);

  // Expose setter so imperative code can update
  (FABComponent as any)._setState = setState;

  useEffect(() => {
    chrome.storage.local.get(['extensionEnabled'], (res: any) => {
      setIsEnabled(res.extensionEnabled !== false);
    });
    const listener = (changes: any, areaName: string) => {
      if (areaName === 'local' && changes.extensionEnabled) {
        setIsEnabled(changes.extensionEnabled.newValue !== false);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  if (!isEnabled) return null;

  const config = FAB_CONFIG[state];

  const css = `
    .fab-container {
      position: fixed;
      bottom: 20px;
      left: 20px;
      z-index: 2147483647;
      font-family: 'Inter', system-ui, sans-serif;
    }
    .fab-btn {
      font-weight: 800;
      text-transform: uppercase;
      border: 3px solid #000;
      box-shadow: 4px 4px 0 #000;
      padding: 10px 18px;
      cursor: pointer;
      color: #000;
      font-size: 13px;
      transition: transform 0.1s, box-shadow 0.1s, background 0.2s;
      white-space: nowrap;
    }
    .fab-btn:not(:disabled):hover {
      transform: translate(2px, 2px);
      box-shadow: 2px 2px 0 #000;
    }
    .fab-btn:not(:disabled):active {
      transform: translate(4px, 4px);
      box-shadow: 0 0 0 #000;
    }
    .fab-btn:disabled {
      cursor: not-allowed;
      opacity: 0.7;
    }
  `;

  return (
    <>
      <style>{css}</style>
      <div className="fab-container">
        <button
          className="fab-btn"
          style={{ background: config.bg }}
          disabled={config.disabled}
          onClick={onTrigger}
        >
          {config.label}
        </button>
      </div>
    </>
  );
}

/** Call from content.ts to update the FAB appearance */
export function setFABState(state: FABState) {
  _currentState = state;
  if ((FABComponent as any)._setState) {
    (FABComponent as any)._setState(state);
  }
}

export function injectFAB(onTrigger: () => void) {
  _onTrigger = onTrigger;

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

  _root = createRoot(container);
  _root.render(<FABComponent initialState={_currentState} onTrigger={onTrigger} />);
}
