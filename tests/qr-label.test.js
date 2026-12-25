import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import QRCode from 'qrcode';
import { qrLabelPdf, qrLabelSvg } from '../server/qr-label.js';
import { readPlantFamily } from '../shared/plant-pdf-heading.js';
import { createPlantSchemaCheck } from '../server/plant-schema.js';

const url = 'https://garden.example.test/p/' + 'abcd'.repeat(12);
const plant = { code: 'MB001', name: 'Gambhari', botanical_name: 'Gmelina arborea Roxb. ex Sm.', family: 'Verbenaceae' };
const item = (str, x = 10, y = 100) => ({ str, transform: [1, 0, 0, 1, x, y], width: str.length * 5, height: 10 });

test('original QR-only PDF and SVG layout displays just the plant ID', async () => {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'H' });
  const size = modules.size + 8;
  const pdf = await PDFDocument.load(await qrLabelPdf(url, plant.code));
  assert.equal(pdf.getPageCount(), 1);
  const dimensions = pdf.getPage(0).getSize();
  assert.equal(dimensions.width, 360);
  assert.ok(Math.abs(dimensions.height - (size + 11) * 360 / size) < 1e-8);
  assert.equal(pdf.getTitle(), 'Plant QR label MB001');
  const svg = qrLabelSvg(url, plant.code);
  assert.ok(svg.includes(`viewBox="0 0 ${size} ${size + 11}"`));
  const labels = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(match => match[1]);
  assert.deepEqual(labels, [plant.code]);
  for (const value of ['Botanical Name', 'Common Name', 'Family', plant.name, plant.botanical_name, plant.family]) assert.ok(!svg.includes(value));
  assert.ok(!svg.includes('<circle'));
});

test('QR matrix encodes the existing URL with four-module quiet zone', () => {
  const svg = qrLabelSvg(url, plant.code);
  const path = svg.match(/<path d="([^"]+)"/)[1];
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'H' });
  const cells = Array.from({ length: modules.size }, () => Array(modules.size).fill(false));
  for (const match of path.matchAll(/M(\d+) (\d+)h(\d+)v1H(\d+)z/g)) {
    const [, x, y, run, end] = match.map(Number);
    const row = y - 4;
    const col = x - 4;
    assert.equal(x, end);
    assert.ok(row >= 0 && row < modules.size && col >= 0 && col + run <= modules.size);
    for (let i = col; i < col + run; i++) cells[row][i] = true;
  }
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) assert.equal(cells[y][x], Boolean(modules.get(y, x)));
  }
});

test('maximum-length plant IDs remain exportable', async () => {
  const code = 'W'.repeat(40);
  assert.ok(qrLabelSvg(url, code).includes(code));
  const pdf = await PDFDocument.load(await qrLabelPdf(url, code));
  assert.equal(pdf.getTitle(), 'Plant QR label ' + code);
});

test('family extraction reads explicit field, including line breaks and same-line fields', () => {
  assert.equal(readPlantFamily([item('Family : Verbenaceae')]), 'Verbenaceae');
  assert.equal(readPlantFamily([item('Family :', 10, 120), item('Fabaceae', 10, 100)]), 'Fabaceae');
  assert.equal(readPlantFamily([item('Common Name: Gambhari   Family: Verbenaceae')]), 'Verbenaceae');
  assert.equal(readPlantFamily([item('Family Leguminosae')]), 'Leguminosae');
  assert.equal(readPlantFamily([item('A member of the plant family Fabaceae.')]), '');
  assert.equal(readPlantFamily([item('Family: Fabaceae', 10, 120), item('Family: Verbenaceae', 10, 100)]), '');
});

test('family schema check adds only the family column and caches readiness', async () => {
  const calls = [];
  const ensure = createPlantSchemaCheck(async (sql, args) => {
    calls.push({ sql, args });
    return [];
  }, ['family'], '005-plant-family.sql');
  assert.equal(await ensure(), true);
  assert.deepEqual(calls[0].args, ['family']);
  assert.match(calls[1].sql, /ADD COLUMN family VARCHAR\(255\)/);
  assert.equal(await ensure(), true);
  assert.equal(calls.length, 2);
});
