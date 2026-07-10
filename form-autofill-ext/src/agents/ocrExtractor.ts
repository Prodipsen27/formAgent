import Tesseract from 'tesseract.js';
import workerUrl from 'tesseract.js/dist/worker.min.js?url';
import coreUrl from 'tesseract.js-core/tesseract-core.wasm.js?url';

export async function extractImageText(file: Blob): Promise<string> {
  const worker = await Tesseract.createWorker('eng', 1, {
    workerPath: workerUrl,
    corePath: coreUrl,
  });
  const result = await worker.recognize(file);
  await worker.terminate();
  return result.data.text;
}
