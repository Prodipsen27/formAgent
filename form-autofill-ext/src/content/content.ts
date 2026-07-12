import { scanForm } from "./parser";
import { injectFAB, setFABState } from "./fab";
import type { FormReadinessResult } from "../agents/formReadinessChecker";
import type { ClassificationResult } from "../types/field";

console.log("content script loaded");

// ── Shared state for current analysis ─────────────────────────────────────
let currentClassifications: ClassificationResult[] = [];
let currentFields: any[] = []; // cached DOM fields from last scan

// ── Helper: merge all docs in fullProfile into a flat key→value map ────────
function getMergedProfile(fullProfile: any) {
  const merged: any = {};
  for (const docName of Object.keys(fullProfile)) {
    const docFields = fullProfile[docName] || {};
    for (const [key, fieldObj] of Object.entries(docFields)) {
      merged[key] = fieldObj;
    }
  }
  return merged;
}

// ── Phase 2a: Analyze Form ─────────────────────────────────────────────────
function analyzeForm() {
  setFABState('analyzing');

  const fields = scanForm();
  currentFields = fields;
  console.log(`Analyze: Found ${fields.length} form fields`);

  if (fields.length === 0) {
    setFABState('idle');
    return;
  }

  chrome.storage.local.get(['userProfile'], (result) => {
    const fullProfile = result.userProfile || {};
    const profileKeys = Object.keys(getMergedProfile(fullProfile));

    chrome.runtime.sendMessage({ type: "ANALYZE_FORM", fields, profileKeys }, (response) => {
      if (chrome.runtime.lastError) {
        console.error("ANALYZE_FORM error:", chrome.runtime.lastError.message);
        setFABState('idle');
        return;
      }

      if (response?.status === "success") {
        const readiness: FormReadinessResult = response.readinessResult;
        currentClassifications = response.classifications;

        // Cache the session so it survives navigations
        if (chrome.storage?.session) {
          chrome.storage.session.set({
            pacingSession: {
              classifications: response.classifications,
              profile: getMergedProfile(fullProfile),
              formFields: fields,
            }
          }).catch(err => console.warn("Failed to set session storage:", err));
        }

        // Show the in-page readiness panel
        import("./ui").then(({ showReadinessPanel }) => {
          showReadinessPanel(readiness, () => {
            // User confirmed → execute fill
            executeFill(response.classifications, getMergedProfile(fullProfile), fields);
          });
        });

        // If there are missing fields, also broadcast to the popup
        if (readiness.missingFields && readiness.missingFields.length > 0) {
          chrome.runtime.sendMessage({
            type: 'MISSING_FIELDS_REPORT',
            missingFields: readiness.missingFields,
          }).catch(() => { /* popup may not be open */ });
        }

        setFABState(readiness.ready ? 'ready' : 'gap_found');
      } else {
        console.error("ANALYZE_FORM failed:", response?.message);
        setFABState('idle');
        import("./ui").then(({ showErrorUI }) => {
          showErrorUI(response?.message || "Analysis failed");
        });
      }
    });
  });
}

// ── Phase 2b: Execute Fill (called after user confirms) ────────────────────
function executeFill(classifications: ClassificationResult[], profile: any, formFields: any[]) {
  setFABState('filling');

  chrome.runtime.sendMessage({ type: "GET_VAULT_METADATA" }, (vaultResp) => {
    const vault = vaultResp?.metadata || [];

    import('../agents/attachmentAgent').then(({ matchUploadFieldToDocument }) => {
      import('./resolver').then(({ fillField }) => {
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

        setFABState('done');
        // Cleanup session
        if (chrome.storage?.session) {
          chrome.storage.session.remove(['pacingSession', 'pacingCurrentIndex']).catch(() => {});
        }
      });
    });
  });
}

// ── Init: Resume session if page reloaded mid-session ─────────────────────
if (chrome.storage?.session) {
  chrome.storage.session.get(['pacingSession'], (result: any) => {
    if (chrome.runtime.lastError) {
      console.warn("Could not read session storage:", chrome.runtime.lastError.message);
      // Still inject FAB even if session storage fails
      injectFAB(() => { analyzeForm(); });
      return;
    }

    if (result && result.pacingSession) {
      console.log("Resuming active pacing session from storage");
      chrome.storage.local.get(['userProfile'], (localRes: any) => {
        const profile = getMergedProfile(localRes.userProfile || {});
        // Re-show readiness panel with cached session
        import("./ui").then(({ showSessionRestoredUI }) => {
          showSessionRestoredUI(() => {
            executeFill(
              result.pacingSession.classifications,
              profile,
              result.pacingSession.formFields,
            );
          });
        });
      });
    }

    // Inject the FAB — clicking it triggers analysis
    injectFAB(() => {
      analyzeForm();
    });
  });
} else {
  // If chrome.storage.session is completely unavailable, just inject FAB directly
  injectFAB(() => {
    analyzeForm();
  });
}

// ── Message listeners from popup ───────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

  // Popup "Fill Form" button (per-document) — same as before for backward compat
  if (message.type === "TRIGGER_AUTOFILL") {
    chrome.storage.local.get(['extensionEnabled'], (res: any) => {
      if (res.extensionEnabled === false) {
        sendResponse({ status: "error", message: "Extension is disabled" });
        return;
      }
      analyzeForm();
      sendResponse({ status: "success" });
    });
    return true;
  }

  if (message.type === "PROFILE_UPDATED") {
    // Fast path: profile changed → re-check readiness without LLM re-classify
    if (currentClassifications.length > 0 && currentFields.length > 0) {
      console.log("Profile updated — fast re-checking readiness...");
      chrome.runtime.sendMessage(
        { type: "RE_CHECK_READINESS", classifications: currentClassifications, fields: currentFields },
        (response) => {
          if (response?.status === "success") {
            const readiness = response.readinessResult;
            chrome.storage.local.get(['userProfile'], (res: any) => {
              const profile = getMergedProfile(res.userProfile || {});
              import("./ui").then(({ showReadinessPanel }) => {
                showReadinessPanel(readiness, () => {
                  executeFill(currentClassifications, profile, currentFields);
                });
              });
              setFABState(readiness.ready ? 'ready' : 'gap_found');
            });
          }
        }
      );
    } else {
      // No cached analysis yet — run full analyze
      console.log("Profile updated — no cache, running full analysis...");
      analyzeForm();
    }
    sendResponse({ status: "success" });
  }

  if (message.type === "CLEAR_FIELDS_FOR_DOC") {
    console.log("Clearing fields filled by document:", message.docName);
    const elements = document.querySelectorAll(`[data-autofilled-by="${message.docName}"]`);
    elements.forEach((el: any) => {
      if (el.type === 'checkbox' || el.type === 'radio') {
        el.checked = false;
      } else {
        el.value = '';
      }
      el.removeAttribute('data-autofilled-by');
      el.style.outline = "";
      el.style.backgroundColor = "";
      if (el.nextElementSibling && el.nextElementSibling.classList.contains("autofill-flag")) {
        el.nextElementSibling.remove();
      }
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    sendResponse({ status: "success" });
  }
});
