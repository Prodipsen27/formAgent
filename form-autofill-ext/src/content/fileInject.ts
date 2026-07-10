export function attachFile(inputElement: HTMLInputElement, blob: Blob, filename: string): void {
  try {
    const dt = new DataTransfer();
    dt.items.add(new File([blob], filename));
    inputElement.files = dt.files;
    
    // Dispatch events to trigger any framework/custom listeners
    inputElement.dispatchEvent(new Event('change', { bubbles: true }));
    inputElement.dispatchEvent(new Event('input', { bubbles: true }));
  } catch (error) {
    console.error("Failed to attach file:", error);
  }
}
