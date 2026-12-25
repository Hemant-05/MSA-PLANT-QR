import QRCode from 'qrcode';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

// All geometry is in PDF points (72 points = 1 inch). The artwork is the plate,
// not a preview on a larger sheet. SVG uses the very same geometry.
export const plateWidth = 576;
export const plateHeight = 288;
const qrSize = 204;
const qrX = 350;
const qrY = (plateHeight - qrSize) / 2;
const quietZone = 4;
const textX = 37;
const textWidth = 299;
const holes = [[18, 18], [558, 18], [18, 270], [558, 270]];
const black = rgb(0, 0, 0);
const white = rgb(1, 1, 1);

function qrRuns(url) {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'H' });
  const scale = qrSize / (modules.size + quietZone * 2);
  const runs = [];
  for (let row = 0; row < modules.size; row++) {
    let col = 0;
    while (col < modules.size) {
      if (!modules.get(row, col)) { col++; continue; }
      const start = col;
      while (col < modules.size && modules.get(row, col)) col++;
      runs.push({ x: qrX + (start + quietZone) * scale, y: qrY + (row + quietZone) * scale, width: (col - start) * scale, height: scale });
    }
  }
  return runs;
}

// Core Helvetica is portable and embedded by reference. Normalize typographic
// spaces and uncommon Latin accents that its WinAnsi character set cannot encode.
function printable(value, font) {
  const charset = new Set(font.getCharacterSet());
  return Array.from(String(value ?? '').normalize('NFC').replace(/\s+/gu, ' ').trim(), char => {
    if (charset.has(char.codePointAt(0))) return char;
    const latin = char.normalize('NFKD').replace(/\p{M}/gu, '');
    return latin && [...latin].every(c => charset.has(c.codePointAt(0))) ? latin : '?';
  }).join('') || 'Not specified';
}

function wrap(text, font, size) {
  const lines = [];
  let current = '';
  const fits = value => font.widthOfTextAtSize(value, size) <= textWidth;
  for (const word of text.split(' ')) {
    if (current && fits(current + ' ' + word)) { current += ' ' + word; continue; }
    if (current) { lines.push(current); current = ''; }
    // A single unusually long word must also stay inside the text column.
    for (const char of word) {
      if (current && !fits(current + char)) { lines.push(current); current = ''; }
      current += char;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fieldLayout(label, rawValue, y, font, italic = false) {
  const value = printable(rawValue, font);
  let size = 20;
  let lines = wrap(value, font, size);
  while (lines.length * size * 1.13 > 42 && size > 5) {
    size -= .5;
    lines = wrap(value, font, size);
  }
  // Values are limited to 255 characters by the plant editor. These bounds
  // guard against clipping even if a legacy database has unusual long data.
  while (lines.length * size * 1.13 > 42) {
    size *= .9;
    lines = wrap(value, font, size);
  }
  return [{ text: label, x: textX, y, size: 20, italic: false }, ...lines.map((text, index) => ({
    text, x: textX, y: y + 25 + index * size * 1.13, size, italic,
  }))];
}

async function createArtwork(url, plant) {
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaBoldOblique);
  const text = [
    ...fieldLayout('Botanical Name :', plant.botanical_name, 51, italic, Boolean(plant.botanical_name?.trim())),
    ...fieldLayout('Common Name :', plant.name, 126, bold),
    ...fieldLayout('Family :', plant.family, 201, bold),
  ];
  return { pdf, bold, italic, runs: qrRuns(url), text };
}

const xml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const n = value => Number(value.toFixed(5));

export async function qrLabelSvg(url, plant) {
  const { runs, text } = await createArtwork(url, plant);
  const path = runs.map(({ x, y, width, height }) => `M${n(x)} ${n(y)}h${n(width)}v${n(height)}H${n(x)}z`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="8in" height="4in" viewBox="0 0 ${plateWidth} ${plateHeight}">
  <title>${xml(plant.code)} - plant QR plate</title>
  <rect width="${plateWidth}" height="${plateHeight}" fill="#fff"/>
  <rect x=".5" y=".5" width="575" height="287" fill="none" stroke="#000" stroke-width="1"/>
  ${holes.map(([x,y]) => `<circle cx="${x}" cy="${y}" r="7" fill="none" stroke="#666" stroke-width=".6"/>`).join('\n  ')}
  <path d="${path}" fill="#000" shape-rendering="crispEdges"/>
  ${text.map(t => `<text x="${t.x}" y="${n(t.y)}" font-family="Arial, Helvetica, sans-serif" font-size="${n(t.size)}" font-weight="bold"${t.italic ? ' font-style="italic"' : ''} fill="#000">${xml(t.text)}</text>`).join('\n  ')}
</svg>`;
}

export async function qrLabelPdf(url, plant) {
  const { pdf, bold, italic, runs, text } = await createArtwork(url, plant);
  const page = pdf.addPage([plateWidth, plateHeight]);
  pdf.setTitle('Plant QR plate ' + plant.code);
  page.drawRectangle({ x: .5, y: .5, width: 575, height: 287, color: white, borderColor: black, borderWidth: 1 });
  for (const [x, y] of holes) page.drawCircle({ x, y: plateHeight - y, size: 7, borderColor: rgb(.4, .4, .4), borderWidth: .6 });
  for (const { x, y, width, height } of runs) {
    page.drawRectangle({ x, y: plateHeight - y - height, width, height, color: black });
  }
  for (const line of text) {
    page.drawText(line.text, { x: line.x, y: plateHeight - line.y, font: line.italic ? italic : bold, size: line.size, color: black });
  }
  return Buffer.from(await pdf.save());
}
