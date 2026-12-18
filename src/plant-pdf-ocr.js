import { createWorker, OEM, PSM } from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';

let workerPromise;
let users = 0;
let idle;

async function startWorker() {
  let fail;
  const workerError = new Promise((_, reject) => { fail = reject; });
  const worker = await Promise.race([workerError, createWorker('hin', OEM.LSTM_ONLY, {
    workerPath, corePath, langPath: location.origin + '/api/admin/ocr', errorHandler: fail,
  })]);
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
    return worker;
  } catch (error) {
    await worker.terminate();
    throw error;
  }
}

export async function readHindiRegion(page, region) {
  clearTimeout(idle);
  users++;
  const canvas = document.createElement('canvas');
  try {
    const viewport = page.getViewport({ scale: 2.5 });
    const [x1, y1] = viewport.convertToViewportPoint(region[0], region[1]);
    const [x2, y2] = viewport.convertToViewportPoint(region[2], region[3]);
    canvas.width = Math.ceil(Math.abs(x2 - x1));
    canvas.height = Math.ceil(Math.abs(y2 - y1));
    await page.render({ canvas, viewport, transform: [1, 0, 0, 1, -Math.min(x1, x2), -Math.min(y1, y2)] }).promise;
    workerPromise ??= startWorker().catch(error => { workerPromise = undefined; throw error; });
    const { data: { text, confidence } } = await (await workerPromise).recognize(canvas);
    const name = text.normalize('NFC').replace(/\s+/g, ' ').trim();
    return confidence >= 55 && /^[\p{Script=Devanagari}\p{M}\s.()'’\-–]+$/u.test(name) &&
      /\p{Script=Devanagari}/u.test(name) && name.length <= 255 ? name : '';
  } finally {
    canvas.width = canvas.height = 0;
    if (--users === 0) {
      idle = setTimeout(() => {
        const worker = workerPromise;
        workerPromise = undefined;
        worker?.then(instance => instance.terminate()).catch(() => {});
      }, 30_000);
    }
  }
}
