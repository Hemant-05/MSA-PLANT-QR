import { getDocument, GlobalWorkerOptions, ImageKind, OPS, Util } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

function readHeading(items, [left, bottom, right, top]) {
  const width = right - left;
  const header = items.filter(item => item.str && item.transform[5] > bottom + (top - bottom) * .79);
  const ids = new Set(header.flatMap(item => item.str.match(/\bMB\s*\d{2,}\b/gi) || [])
    .map(id => id.replace(/\s/g, '').toUpperCase()));
  if (ids.size !== 1) throw new Error('Could not identify one plant ID in the page-two heading.');

  const title = header.filter(item => item.transform[4] < left + width * .32 && item.height >= width * .022 && /\p{L}/u.test(item.str))
    .sort((a, b) => b.height - a.height)[0];
  if (!title) throw new Error('Could not read the plant name on page two.');
  const name = header.filter(item => Math.abs(item.transform[5] - title.transform[5]) < 2)
    .sort((a, b) => a.transform[4] - b.transform[4])
    .map(item => item.str)
    .join(' ').split('|')[0].replace(/[\u0000-\u001F]/g, '').replace(/\s+/g, ' ').trim();
  if (!name || name.length > 255) throw new Error('Could not read the plant name on page two.');
  return { code: [...ids][0], name };
}

function firstGalleryPhoto(operatorList, [left, bottom, right, top]) {
  const transforms = [];
  const groups = [];
  let matrix = [1, 0, 0, 1, 0, 0];
  const width = right - left;
  const height = top - bottom;
  for (const [index, op] of operatorList.fnArray.entries()) {
    const args = operatorList.argsArray[index];
    if (op === OPS.save || op === OPS.paintFormXObjectBegin) {
      transforms.push(matrix);
      if (op === OPS.paintFormXObjectBegin && args[0]) matrix = Util.transform(matrix, args[0]);
    } else if (op === OPS.restore || op === OPS.paintFormXObjectEnd) {
      matrix = transforms.pop() || matrix;
    } else if (op === OPS.transform) {
      matrix = Util.transform(matrix, args);
    } else if (op === OPS.beginGroup) {
      groups.push(Boolean(args[0].smask));
    } else if (op === OPS.endGroup) {
      groups.pop();
    } else if (op === OPS.paintImageXObject && !groups.includes(true)) {
      const [id, pixelsWide, pixelsHigh] = args;
      const [a, b, c, d, x, y] = matrix;
      const displayedWidth = Math.abs(a) + Math.abs(c);
      const displayedHeight = Math.abs(b) + Math.abs(d);
      // Ignore logos, caption strips and decorative shadows in the poster template.
      if (pixelsWide >= 250 && pixelsHigh >= 250 &&
          displayedWidth >= width * .17 && displayedHeight >= height * .13 &&
          x < left + width * .95 && y < top - height * .1 &&
          x + displayedWidth > left && y + displayedHeight > bottom + height * .07) return id;
    }
  }
  throw new Error('Could not extract an embedded gallery photo from page two.');
}

async function imageBlob(page, id) {
  const objects = id.startsWith('g_') ? page.commonObjs : page.objs;
  const image = await new Promise(resolve => objects.get(id, resolve));
  if (!image?.data && !image?.bitmap) throw new Error('The page-two photo could not be decoded.');
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { alpha: false });
  if (image.bitmap) {
    context.drawImage(image.bitmap, 0, 0);
  } else {
    const pixels = context.createImageData(image.width, image.height);
    if (image.kind === ImageKind.RGBA_32BPP) {
      pixels.data.set(image.data);
    } else if (image.kind === ImageKind.RGB_24BPP) {
      for (let source = 0, target = 0; source < image.data.length; source += 3, target += 4) {
        pixels.data[target] = image.data[source];
        pixels.data[target + 1] = image.data[source + 1];
        pixels.data[target + 2] = image.data[source + 2];
        pixels.data[target + 3] = 255;
      }
    } else {
      throw new Error('The page-two photo uses an unsupported pixel format.');
    }
    context.putImageData(pixels, 0, 0);
  }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .88));
  if (!blob) throw new Error('Could not create a display photo from the PDF.');
  return blob;
}

export async function extractPlantPdf(blob) {
  const task = getDocument({
    data: new Uint8Array(await blob.arrayBuffer()),
    isEvalSupported: false,
    maxImageSize: 16_000_000,
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages < 2) throw new Error('The PDF needs a second page with the plant photo gallery.');
    const page = await pdf.getPage(2);
    const { items } = await page.getTextContent();
    const plant = readHeading(items, page.view);
    const id = firstGalleryPhoto(await page.getOperatorList(), page.view);
    return { ...plant, photo: await imageBlob(page, id) };
  } finally {
    await task.destroy();
  }
}
