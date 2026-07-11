import { scanForm } from "./parser";
import { injectFAB } from "./fab";

console.log("content script loaded");

function handleManualTrigger(docName?: string) {
  const fields = scanForm();
  console.log(`Manual trigger: Form fields count = ${fields.length}. Sending to background...`);
  
  if (fields.length === 0) {
    console.log("No form fields detected.");
    return;
  }
  
  chrome.storage.local.get(['userProfile'], (result) => {
    const fullProfile = result.userProfile || {};
    const profile = docName ? (fullProfile[docName] || {}) : getMergedProfile(fullProfile);
    const profileKeys = Object.keys(profile);

    chrome.runtime.sendMessage({ type: "FORM_PARSED", fields, profileKeys }, response => {
      console.log("Received response from background:", response);
      if (response && response.status === "success" && response.classifications) {
        import("./ui").then(({ startPacing }) => {
          startPacing(response.classifications, profile, fields);
        });
      } else if (response && response.status === "error") {
        import("./ui").then(({ showErrorUI }) => {
          showErrorUI(response.message);
        });
      }
    });
  });
}

function getMergedProfile(fullProfile: any) {
  const merged: any = {};
  for (const docName of Object.keys(fullProfile)) {
    // Flatten all ProfileFields values into key: value
    const docFields = fullProfile[docName] || {};
    for (const [key, fieldObj] of Object.entries(docFields)) {
      merged[key] = fieldObj;
    }
  }
  return merged;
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

// Listen for messages from the popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "TRIGGER_AUTOFILL") {
    chrome.storage.local.get(['extensionEnabled'], (res: any) => {
      if (res.extensionEnabled === false) {
        console.log("Autofill requested but extension is disabled");
        sendResponse({ status: "error", message: "Extension is disabled" });
        return;
      }
      console.log("Manual trigger initiated from extension popup for document:", message.docName);
      handleManualTrigger(message.docName);
      sendResponse({ status: "success" });
    });
    return true; // Keep message channel open for async response
  }
  
  if (message.type === "PROFILE_UPDATED") {
    console.log("Profile updated, reloading profile and refilling active form session...");
    chrome.storage.session.get(['pacingSession'], (sessionRes: any) => {
      chrome.storage.local.get(['userProfile'], (localRes: any) => {
        const fullProfile = localRes.userProfile || {};
        const profile = message.docName ? (fullProfile[message.docName] || {}) : getMergedProfile(fullProfile);
        if (sessionRes.pacingSession) {
          const updatedSession = {
            ...sessionRes.pacingSession,
            profile: profile
          };
          // Update the stored session and trigger re-fill
          chrome.storage.session.set({ pacingSession: updatedSession }, () => {
            import("./ui").then(({ startPacing }) => {
              startPacing(updatedSession.classifications, profile, updatedSession.formFields);
            });
          });
        }
      });
    });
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
      
      // Also remove visual flag if present
      if (el.nextElementSibling && el.nextElementSibling.classList.contains("autofill-flag")) {
        el.nextElementSibling.remove();
      }
      
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    sendResponse({ status: "success" });
  }
});
