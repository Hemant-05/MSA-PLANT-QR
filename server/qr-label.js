import QRCode from 'qrcode';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const quietZone = 4;
const labelHeight = 11;

function labelLayout(url, code) {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'H' });
  const size = modules.size + quietZone * 2;
  const runs = [];
  for (let row = 0; row < modules.size; row++) {
    let col = 0;
    while (col < modules.size) {
      if (!modules.get(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < modules.size && modules.get(row, col)) col++;
      runs.push({ x: start + quietZone, y: row + quietZone, width: col - start });
    }
  }
  return {
    size, height: size + labelHeight, baseline: size + 6.5, runs,
    fontSize: Math.min(5.5, (size - quietZone * 2) / code.length),
  };
}

export function qrLabelSvg(url, code) {
  const { size, height, baseline, runs, fontSize } = labelLayout(url, code);
  const text = code.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const path = runs.map(({ x, y, width }) => `M${x} ${y}h${width}v1H${x}z`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${height}">
  <rect width="${size}" height="${height}" fill="#fff"/>
  <path d="${path}" fill="#000" shape-rendering="crispEdges"/>
  <text x="${size / 2}" y="${baseline}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${fontSize}" font-weight="bold" fill="#000">${text}</text>
</svg>`;
}

export async function qrLabelPdf(url, code) {
  const { size, height, baseline, runs, fontSize } = labelLayout(url, code);
  const scale = 360 / size;
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([360, height * scale]);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle('Plant QR label ' + code);
  for (const { x, y, width } of runs) {
    page.drawRectangle({ x: x * scale, y: (height - y - 1) * scale, width: width * scale, height: scale });
  }
  const textSize = fontSize * scale;
  page.drawText(code, {
    x: (360 - font.widthOfTextAtSize(code, textSize)) / 2,
    y: (height - baseline) * scale,
    font, size: textSize,
  });
  return Buffer.from(await pdf.save());
}
