import type { ProfileField } from "../agents/profileStore";

function addFlag(element: HTMLElement, color: string, text: string) {
  if (element.nextElementSibling && element.nextElementSibling.classList.contains("autofill-flag")) {
    return; // Prevent duplicate flags
  }
  
  const host = document.createElement('div');
  host.className = 'autofill-flag';
  host.style.display = 'inline-block';
  host.style.marginLeft = '8px';
  host.style.verticalAlign = 'middle';
  
  const shadow = host.attachShadow({ mode: 'open' });
  const span = document.createElement('span');
  span.textContent = text;
  span.style.backgroundColor = color;
  span.style.color = 'white';
  span.style.padding = '2px 6px';
  span.style.borderRadius = '4px';
  span.style.fontSize = '12px';
  span.style.fontWeight = 'bold';
  span.style.fontFamily = 'sans-serif';
  
  shadow.appendChild(span);
  element.parentNode?.insertBefore(host, element.nextSibling);
  shadow.appendChild(span);
  element.parentNode?.insertBefore(host, element.nextSibling);
}

// Convert Base64 data URL to File object
function dataURLtoFile(dataurl: string, filename: string): File {
  const arr = dataurl.split(',');
  const mime = arr[0].match(/:(.*?);/)?.[1] || '';
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new File([u8arr], filename, { type: mime });
}

export async function fillField(fieldId: string, canonicalType: string, profile: Record<string, ProfileField>, confidence: string): Promise<void> {
  const element = document.getElementById(fieldId) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  
  if (!element) {
    console.warn(`[Resolver] Could not find element with id: ${fieldId}`);
    return;
  }

  if (confidence === "low" || canonicalType === "other") {
    addFlag(element, "#dc3545", "⚠ Needs Review");
    console.log(`[Resolver] Skipped low confidence field ${fieldId}`);
    return;
  }

  const valueToFill = profile[canonicalType]?.value;
  
  if (valueToFill === undefined || valueToFill === null) {
    console.log(`[Resolver] No profile data found for canonicalType: ${canonicalType}`);
    addFlag(element, "#6c757d", "No Data");
    return;
  }

  const sourceDoc = profile[canonicalType]?.source_document;
  if (sourceDoc) {
    element.setAttribute('data-autofilled-by', sourceDoc);
  }

  if (confidence === "medium") {
    element.style.outline = "2px dashed #fd7e14";
    element.style.backgroundColor = "#fff3cd";
  } else {
    element.style.outline = "";
    element.style.backgroundColor = "";
  }

// Helper to bypass React's controlled input tracking
function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(element, 'value')?.set;
  const prototype = Object.getPrototypeOf(element);
  const prototypeValueSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;

  if (prototypeValueSetter && valueSetter !== prototypeValueSetter) {
    prototypeValueSetter.call(element, value);
  } else if (valueSetter) {
    valueSetter.call(element, value);
  } else {
    element.value = value;
  }
}

  const tag = element.tagName.toLowerCase();
  
  if (tag === "input") {
    const inputEl = element as HTMLInputElement;
    if (inputEl.type === "radio" || inputEl.type === "checkbox") {
      // Security: Consent Rule
      if (inputEl.type === "checkbox") {
        const textCtx = (inputEl.id + " " + (inputEl.closest('label')?.textContent || '')).toLowerCase();
        if (textCtx.match(/agree|consent|declare|terms|accept/i)) {
           console.log(`[Security] Blocked auto-check of consent field ${fieldId}`);
           addFlag(element, "#dc3545", "⚠ Consent (Skipped)");
           return;
        }
      }
      if (String(inputEl.value).toLowerCase() === String(valueToFill).toLowerCase()) {
        inputEl.checked = true;
      }
    } else if (inputEl.type === "file") {
      // Attachment Agent Logic
      const sourceDoc = profile[canonicalType]?.source_document;
      if (sourceDoc && chrome.runtime) {
         try {
            console.log(`[Attachment] Requesting file ${sourceDoc} for field ${fieldId}`);
            const response = await new Promise<any>((resolve) => {
               chrome.runtime.sendMessage({ type: 'GET_FILE', name: sourceDoc }, resolve);
            });
            if (response?.status === 'success') {
               const file = dataURLtoFile(response.dataUrl, sourceDoc);
               const dataTransfer = new DataTransfer();
               dataTransfer.items.add(file);
               inputEl.files = dataTransfer.files;
               addFlag(element, "#28a745", "File Attached");
            } else {
               addFlag(element, "#dc3545", "File Not Found");
            }
         } catch(e) {
            console.error("Attachment failed", e);
         }
      }
    } else {
      setNativeValue(inputEl, String(valueToFill));
    }
  } else {
    setNativeValue(element as any, String(valueToFill));
  }

  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
  
  console.log(`[Resolver] Filled field ${fieldId} with value for ${canonicalType}`);

  // Clone Agent: Persistence check
  setTimeout(() => {
    let currentValue = element.value;
    if (tag === "input" && ((element as HTMLInputElement).type === "radio" || (element as HTMLInputElement).type === "checkbox")) {
       currentValue = (element as HTMLInputElement).checked ? element.value : "";
    }
    
    // Check if it got reset by a hostile form script
    if (String(currentValue) !== String(valueToFill)) {
      console.warn(`[CloneAgent] Field ${fieldId} value did not persist. Original: ${valueToFill}, Current: ${currentValue}`);
      
      const win = window as any;
      win.autofillFailures = win.autofillFailures || [];
      const alreadyFailed = win.autofillFailures.find((f: any) => f.field_id === fieldId);
      if (!alreadyFailed) {
         win.autofillFailures.push({
            field_id: fieldId,
            maps_to: canonicalType,
            value: String(valueToFill)
         });
      }
      
      // If 2 or more failures, trigger clone overlay
      if (win.autofillFailures.length >= 2 && !win.cloneOverlayActive) {
         win.cloneOverlayActive = true;
         import('./cloneOverlay').then(({ showCloneOverlay }) => {
            showCloneOverlay(win.autofillFailures);
         });
      }
    }
  }, 300);
}
