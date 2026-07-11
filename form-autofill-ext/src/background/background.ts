import { createAgentGraph } from "../agents/graph";
import type { DOMFieldMeta } from "../types/field";

console.log("background alive");

const graph = createAgentGraph();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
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
      console.log("Final LangGraph State from Content Script:", finalState);
      sendResponse({ status: "success", classifications: finalState.classifications });
    }).catch(error => {
      console.error("LangGraph invocation failed:", error);
      sendResponse({ status: "error", message: error.message });
    });

    return true; // Keep message channel open for async response
  }
  
  if (message.type === "CORRECTIONS") {
    console.log(`[Corrections] Received confirmed values for section: ${message.section}`);
    const correctedFields = message.corrections.map((c: any) => c.field_id);
    console.log("[Corrections] Fields confirmed:", correctedFields);
    // Here you would typically save these corrections to profileStore
    // or feed them back into the LLM as user-confirmed overrides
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
        // Return without blobs to save memory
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
