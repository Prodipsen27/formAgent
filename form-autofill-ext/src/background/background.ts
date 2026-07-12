import { createAgentGraph } from "../agents/graph";
import type { DOMFieldMeta } from "../types/field";
import type { FormReadinessResult } from "../agents/formReadinessChecker";
import { checkFormReadiness } from "../agents/formReadinessChecker";
import { getProfile } from "../agents/profileStore";

console.log("background alive");

// Allow content scripts to access chrome.storage.session
if (chrome.storage?.session?.setAccessLevel) {
  chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS' })
    .catch(err => console.error("Error setting session storage access level:", err));
}

const graph = createAgentGraph();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // ── Legacy: immediate form fill (kept for backward compat) ──────────────
  if (message.type === "FORM_PARSED") {
    console.log("Received FORM_PARSED from content script with", message.fields.length, "fields");

    const fields: DOMFieldMeta[] = message.fields;
    const initialState = {
      fields,
      classifications: [],
      missingDependencies: [],
      profileKeys: message.profileKeys || []
    };

    graph.invoke(initialState as any).then(finalState => {
      sendResponse({ status: "success", classifications: finalState.classifications });
    }).catch(error => {
      console.error("LangGraph invocation failed:", error);
      sendResponse({ status: "error", message: error.message });
    });

    return true;
  }

  // ── NEW: Analyze form — runs full graph + readiness check ───────────────
  if (message.type === "ANALYZE_FORM") {
    console.log("Received ANALYZE_FORM with", message.fields.length, "fields");

    const fields: DOMFieldMeta[] = message.fields;
    const initialState = {
      fields,
      classifications: [],
      missingDependencies: [],
      profileKeys: message.profileKeys || [],
      readinessResult: null,
    };

    graph.invoke(initialState as any).then((finalState: { classifications: any; readinessResult: FormReadinessResult | null }) => {
      console.log("ANALYZE_FORM complete. Readiness:", finalState.readinessResult?.ready);
      sendResponse({
        status: "success",
        classifications: finalState.classifications,
        readinessResult: finalState.readinessResult,
      });
    }).catch(error => {
      console.error("ANALYZE_FORM graph invocation failed:", error);
      sendResponse({ status: "error", message: error.message });
    });

    return true;
  }

  // ── Fast re-check: profile changed, skip LLM, re-run readiness only ──────
  if (message.type === "RE_CHECK_READINESS") {
    getProfile().then(profile => {
      const readinessResult = checkFormReadiness(
        message.classifications,
        message.fields,
        profile,
      );
      sendResponse({ status: "success", readinessResult });
    }).catch(err => {
      sendResponse({ status: "error", message: err.message });
    });
    return true;
  }

  if (message.type === "CORRECTIONS") {
    console.log(`[Corrections] Received confirmed values for section: ${message.section}`);
    const correctedFields = message.corrections.map((c: any) => c.field_id);
    console.log("[Corrections] Fields confirmed:", correctedFields);
  }

  if (message.type === "GET_FILE") {
    import('../db').then(({ getDocuments }) => {
      getDocuments().then(docs => {
        const doc = docs.find(d => d.name === message.name);
        if (!doc) {
          sendResponse({ status: 'error', message: 'File not found' });
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          sendResponse({ status: 'success', dataUrl: reader.result });
        };
        reader.readAsDataURL(doc.blob);
      });
    }).catch(err => {
      sendResponse({ status: 'error', message: err.message });
    });
    return true;
  }

  if (message.type === "GET_VAULT_METADATA") {
    import('../db').then(({ getDocuments }) => {
      getDocuments().then(docs => {
        const metadata = docs.map(d => ({
          name: d.name,
          document_type: d.document_type,
          timestamp: d.timestamp
        }));
        sendResponse({ status: 'success', metadata });
      });
    }).catch(err => {
      sendResponse({ status: 'error', message: err.message });
    });
    return true;
  }
});
