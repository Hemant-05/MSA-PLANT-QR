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

test('print plate is one exact 8 x 4 inch PDF and matching vector SVG', async () => {
  const pdf = await PDFDocument.load(await qrLabelPdf(url, plant));
  assert.equal(pdf.getPageCount(), 1);
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 576, height: 288 });
  assert.equal(pdf.getTitle(), 'Plant QR plate MB001');
  const svg = await qrLabelSvg(url, plant);
  assert.match(svg, /width="8in" height="4in" viewBox="0 0 576 288"/);
  for (const value of ['Botanical Name :', 'Common Name :', 'Family :', ...Object.values(plant).slice(1)]) assert.ok(svg.includes(value));
  assert.equal((svg.match(/<circle /g) || []).length, 4);
});

test('plate QR matrix encodes the existing URL with four-module quiet zone', async () => {
  const svg = await qrLabelSvg(url, plant);
  const path = svg.match(/<path d="([^"]+)"/)[1];
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'H' });
  const scale = 204 / (modules.size + 8);
  const cells = Array.from({ length: modules.size }, () => Array(modules.size).fill(false));
  for (const match of path.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)v([\d.]+)H[\d.]+z/g)) {
    const [, x, y, width, height] = match.map(Number);
    assert.ok(Math.abs(height - scale) < 0.00002);
    const row = Math.round((y - 42) / scale) - 4;
    const col = Math.round((x - 350) / scale) - 4;
    const run = Math.round(width / scale);
    assert.ok(row >= 0 && row < modules.size && col >= 0 && col + run <= modules.size);
    for (let i = col; i < col + run; i++) cells[row][i] = true;
  }
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) assert.equal(cells[y][x], Boolean(modules.get(y, x)));
  }
});

test('missing fields and very long plant details remain exportable', async () => {
  const missing = { ...plant, botanical_name: '', family: null };
  const svg = await qrLabelSvg(url, missing);
  assert.equal((svg.match(/Not specified/g) || []).length, 2);
  const long = { ...plant, name: 'W'.repeat(255), botanical_name: 'A very long botanical name '.repeat(9), family: 'W'.repeat(255) };
  const pdf = await PDFDocument.load(await qrLabelPdf(url, long));
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 576, height: 288 });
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
