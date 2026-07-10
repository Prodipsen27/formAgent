import type { DOMFieldMeta } from "../types/field";

function getLabelText(element: HTMLElement): string {
  // 1. Check for associated <label for="id">
  if (element.id) {
    const label = document.querySelector(`label[for="${element.id}"]`);
    if (label && label.textContent) {
      return label.textContent.trim();
    }
  }

  // 2. Check if the element is wrapped inside a <label>
  const parentLabel = element.closest("label");
  if (parentLabel && parentLabel.textContent) {
    // Use textContent and replace extra whitespaces
    return parentLabel.textContent.replace(/\s+/g, ' ').trim();
  }

  // 3. Fallback to aria-label
  const ariaLabel = element.getAttribute("aria-label");
  if (ariaLabel) return ariaLabel.trim();

  // 4. Fallback to placeholder
  const placeholder = element.getAttribute("placeholder");
  if (placeholder) return placeholder.trim();

  // 5. Fallback to name attribute
  const nameAttr = element.getAttribute("name");
  if (nameAttr) return nameAttr.trim();

  return "Unknown Field";
}

function getSectionName(element: HTMLElement): string {
  const sectionEl = element.closest('.section');
  if (sectionEl) {
    const titleEl = sectionEl.querySelector('.section-title');
    if (titleEl && titleEl.textContent) return titleEl.textContent.trim();
  }
  
  const fieldset = element.closest('fieldset');
  if (fieldset) {
    const legend = fieldset.querySelector('legend');
    if (legend && legend.textContent) return legend.textContent.trim();
  }
  
  return "General";
}

export function scanForm(): DOMFieldMeta[] {
  const fields: DOMFieldMeta[] = [];
  const elements = document.querySelectorAll("input:not([type='hidden']):not([type='submit']):not([type='button']), select, textarea");
  
  elements.forEach((el, index) => {
    const element = el as HTMLElement;
    const tag = element.tagName.toLowerCase();
    const type = element.getAttribute("type") || tag;
    
    let field_id = element.id;
    if (!field_id) {
      field_id = `ff_${tag}_${index}`;
      element.id = field_id;
    }
    const label_text = getLabelText(element);
    const section = getSectionName(element);
    
    const field_kind = type === 'file' ? 'file_upload' : 'text';

    fields.push({
      field_id,
      label_text,
      input_type: type,
      field_kind,
      section
    });
  });

  return fields;
}
