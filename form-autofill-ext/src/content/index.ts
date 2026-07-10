import { scanForm } from "./parser";
import { injectFAB } from "./fab";

console.log("content script loaded");

function handleManualTrigger() {
  const fields = scanForm();
  console.log(`Manual trigger: Form fields count = ${fields.length}. Sending to background...`);
  
  if (fields.length === 0) {
    console.log("No form fields detected.");
    return;
  }
  
  chrome.runtime.sendMessage({ type: "FORM_PARSED", fields }, response => {
    console.log("Received response from background:", response);
    if (response && response.status === "success" && response.classifications) {
      import("./ui").then(({ startPacing }) => {
        chrome.storage.local.get(['userProfile'], (result) => {
          const profile = result.userProfile || {};
          startPacing(response.classifications, profile, fields);
        });
      });
    } else if (response && response.status === "error") {
      import("./ui").then(({ showErrorUI }) => {
        showErrorUI(response.message);
      });
    }
  });
}

// Check for active session before injecting FAB
chrome.storage.session.get(['pacingSession'], (result: any) => {
  if (result.pacingSession) {
    console.log("Resuming active pacing session from storage");
    import("./ui").then(({ startPacing }) => {
      startPacing(result.pacingSession.classifications, result.pacingSession.profile, result.pacingSession.formFields);
    });
  }
  
  // Inject FAB when the script loads
  injectFAB(() => {
    handleManualTrigger();
  });
});
