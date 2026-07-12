import Tesseract from 'tesseract.js';

export async function extractImageText(file: Blob): Promise<string> {
  const worker = await Tesseract.createWorker('eng', 1, {
    workerPath: chrome.runtime.getURL('worker.min.js'),
    corePath: chrome.runtime.getURL('tesseract-core.wasm.js'),
  });
  const result = await worker.recognize(file);
  await worker.terminate();
  return result.data.text;
}
