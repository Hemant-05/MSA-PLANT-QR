import { parse } from 'csv-parse/browser/esm/sync';
import { api } from './api.js';
import { matchImportFilename, rowsFromPdfFilenames } from '../shared/import-filenames.js';

const columns = ['code', 'name', 'image', 'pdf'];
const mib = 1024 * 1024;
const csvCell = value => '"' + value.replaceAll('"', '""') + '"';

async function uploadBatch(batch) {
  const csv = [columns.join(','), ...batch.map(({ row }) => columns.map(column => csvCell(row[column])).join(','))].join('\r\n');
  const data = new FormData();
  data.append('source', 'upload');
  data.append('csv', new Blob([csv], { type: 'text/csv' }), 'plants.csv');
  for (const file of new Set(batch.flatMap(item => item.files))) data.append('files', file);

  try {
    return await api('/admin/import', { method: 'POST', body: data });
  } catch (error) {
    if (error.status !== 413) throw error;
    if (batch.length === 1) return [{ code: batch[0].row.code, status: 'Upload exceeds the server limit. Reduce the photo or PDF size.' }];
    const middle = Math.ceil(batch.length / 2);
    const first = await uploadBatch(batch.slice(0, middle));
    return first.concat(await uploadBatch(batch.slice(middle)));
  }
}

export async function importPlants(data, onProgress) {
  const filesByName = new Map();
  for (const file of data.getAll('files')) {
    if (filesByName.has(file.name)) throw new Error('Duplicate selected filename: ' + file.name);
    filesByName.set(file.name, file);
  }
  const filenames = [...filesByName.keys()];
  const csv = data.get('csv');
  let rows;
  let skipped = [];
  if (csv?.name) {
    if (!csv.size || csv.size > 2 * mib) throw new Error('Select a CSV file of 2 MiB or less.');
    try {
      rows = parse(await csv.text(), { columns: true, bom: true, trim: true, skip_empty_lines: true });
    } catch {
      throw new Error('The CSV could not be read. Check its columns and formatting.');
    }
    if (!rows.length || !['code', 'name'].every(column => Object.hasOwn(rows[0], column))) {
      throw new Error('The CSV must contain plant rows with the headers code,name.');
    }
  } else {
    ({ rows, skipped } = rowsFromPdfFilenames(filenames));
  }
  if (rows.length + skipped.length > 2000) throw new Error('Select up to 2,000 plant rows at a time.');
  if (!rows.length && !skipped.length) throw new Error('Select plant guide PDFs or provide a CSV.');

  const report = new Array(rows.length);
  const batches = [];
  let batch = [];
  let bytes = 0;
  for (const [index, row] of rows.entries()) {
    let image;
    let pdf;
    try {
      image = matchImportFilename(filenames, row.code, 'image', row.image);
      pdf = matchImportFilename(filenames, row.code, 'pdf', row.pdf);
    } catch (error) {
      report[index] = { code: row.code, status: error.message };
      continue;
    }
    const files = [filesByName.get(image), filesByName.get(pdf)];
    if (files.some(file => file.size > 20 * mib)) {
      report[index] = { code: row.code, status: 'A selected file exceeds 20 MiB.' };
      continue;
    }
    const size = files[0].size + files[1].size;
    if (batch.length && (batch.length === 10 || bytes + size > 12 * mib)) {
      batches.push(batch);
      batch = [];
      bytes = 0;
    }
    batch.push({ index, row: { ...row, image, pdf }, files });
    bytes += size;
  }
  if (batch.length) batches.push(batch);

  let processed = report.filter(Boolean).length;
  for (const pending of batches) {
    onProgress(processed, rows.length);
    try {
      const results = await uploadBatch(pending);
      pending.forEach((item, index) => { report[item.index] = results[index]; });
      processed += pending.length;
    } catch (error) {
      if (error.status === 401) throw error;
      for (const { row, index } of pending) {
        report[index] = { code: row.code, status: 'Batch result could not be confirmed. ' + error.message };
      }
      break;
    }
  }
  return rows.map((row, index) => report[index] ?? { code: row.code, status: 'Not attempted. Retry the import.' }).concat(skipped);
}
