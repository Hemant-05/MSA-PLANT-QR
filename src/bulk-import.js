import { parse } from 'csv-parse/browser/esm/sync';
import { api, json } from './api.js';
import { matchImportFilename, rowsFromPdfFilenames } from '../shared/import-filenames.js';
import { indexImportZip } from './import-zip.js';

const columns = ['code', 'name', 'hindi_name', 'botanical_name', 'family', 'image', 'pdf'];
const mib = 1024 * 1024;
const csvCell = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';

async function uploadBatch(batch, extracted) {
  const csv = [columns.join(','), ...batch.map(({ row }) => columns.map(column => csvCell(row[column])).join(','))].join('\r\n');
  const data = new FormData();
  data.append('source', 'upload');
  data.append('csv', new Blob([csv], { type: 'text/csv' }), 'plants.csv');
  for (const file of new Set(batch.flatMap(item => item.files))) data.append('files', extracted.get(file), file.name);

  try {
    return await api('/admin/import', { method: 'POST', body: data });
  } catch (error) {
    if (error.status !== 413) throw error;
    if (batch.length === 1) return [{ code: batch[0].row.code, status: 'Upload exceeds the server limit. Reduce the photo or PDF size.' }];
    const middle = Math.ceil(batch.length / 2);
    const first = await uploadBatch(batch.slice(0, middle), extracted);
    return first.concat(await uploadBatch(batch.slice(middle), extracted));
  }
}

async function preparePdfOnly(files, onProgress) {
  const pdfs = files.filter(file => /\.pdf$/i.test(file.name));
  if (!pdfs.length || pdfs.length > 2000) throw new Error('Select 1–2,000 plant PDFs.');
  const { extractPlantPdf } = await import('./plant-pdf.js');
  const entries = [];
  const ids = new Map();
  for (const [index, file] of pdfs.entries()) {
    onProgress(index + 1, pdfs.length);
    try {
      if (file.size > 20 * mib) throw new Error('The PDF exceeds 20 MiB.');
      const { photo, ...details } = await extractPlantPdf(await file.read());
      const { code } = details;
      const image = { name: 'pdf-photo-' + code + '.jpg', size: photo.size, read: () => photo };
      const entry = { row: { ...details, image: image.name, pdf: file.name }, files: [image, file], preview: photo };
      const earlier = ids.get(code);
      if (earlier) {
        entry.status = earlier.status = 'More than one selected PDF contains plant ID ' + code + '. Select one PDF for this ID.';
        delete earlier.preview;
        delete entry.preview;
        delete earlier.files;
        delete entry.files;
      } else {
        ids.set(code, entry);
      }
      entries.push(entry);
    } catch (error) {
      entries.push({ row: { code: '', name: '', pdf: file.name }, status: error.message });
    }
  }
  return { entries, skipped: [] };
}

export async function readStoredPlantNames(plants, onProgress) {
  const { extractPlantPdf } = await import('./plant-pdf.js');
  const entries = [];
  for (const [index, plant] of plants.entries()) {
    onProgress(index + 1, plants.length);
    const row = { id: plant.id, pdf_key: plant.pdf_key, code: plant.code, name: plant.name, hindi_name: '', botanical_name: '', family: '' };
    let warning;
    try {
      const response = await fetch('/api/admin/plants/' + plant.id + '/pdf');
      if (!response.ok) throw Object.assign(new Error('Stored PDF could not be opened.'), { status: response.status });
      const names = await extractPlantPdf(await response.blob(), { includePhoto: false });
      if (names.code !== plant.code.toUpperCase()) warning = 'PDF lists ' + names.code + '. Check this source before editing.';
      else {
        if (!plant.hindi_name) row.hindi_name = names.hindi_name;
        if (!plant.botanical_name) row.botanical_name = names.botanical_name;
        if (!plant.family) row.family = names.family;
        if (!(plant.hindi_name || row.hindi_name) || !(plant.botanical_name || row.botanical_name) || !(plant.family || row.family)) warning = 'Some details could not be read. Verify them in the PDF.';
      }
    } catch (error) {
      if (error.status === 401) throw error;
      warning = error.message;
    }
    entries.push({ row, warning, existingHindi: plant.hindi_name, existingBotanical: plant.botanical_name, existingFamily: plant.family });
  }
  return entries;
}

export async function saveStoredPlantNames(entries) {
  const rows = entries.map(entry => entry.row).filter(row => row.hindi_name.trim() || row.botanical_name.trim() || row.family.trim());
  const results = [];
  for (let index = 0; index < rows.length; index += 25) {
    results.push(...await api('/admin/plant-names', json('POST', { rows: rows.slice(index, index + 25) })));
  }
  return results;
}

export async function prepareImport(data, onProgress = () => {}) {
  const archives = await Promise.all([
    indexImportZip(data.get('imageZip'), 'image'),
    indexImportZip(data.get('pdfZip'), 'pdf'),
  ]);
  const filesByName = new Map();
  for (const file of data.getAll('files')) {
    if (!file.name) continue;
    if (filesByName.has(file.name)) throw new Error('Duplicate selected filename: ' + file.name);
    filesByName.set(file.name, { name: file.name, size: file.size, read: () => file });
  }
  for (const asset of archives.flat()) {
    if (filesByName.has(asset.name)) throw new Error('Duplicate selected filename: ' + asset.name);
    filesByName.set(asset.name, asset);
  }
  const filenames = [...filesByName.keys()];
  const csv = data.get('csv');
  if (!csv?.name && !filenames.some(name => /\.(?:jpe?g|png|webp)$/i.test(name))) {
    return preparePdfOnly([...filesByName.values()], onProgress);
  }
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

  const entries = rows.map(row => {
    let image;
    let pdf;
    try {
      image = matchImportFilename(filenames, row.code, 'image', row.image);
      pdf = matchImportFilename(filenames, row.code, 'pdf', row.pdf);
    } catch (error) {
      return { row, status: error.message };
    }
    const files = [filesByName.get(image), filesByName.get(pdf)];
    if (files.some(file => file.size > 20 * mib)) {
      return { row, status: 'A selected file exceeds 20 MiB.' };
    }
    return { row: { ...row, image, pdf }, files };
  });
  return { entries, skipped };
}

export async function importPlants({ entries, skipped }, onProgress) {
  const report = new Array(entries.length);
  const batches = [];
  let batch = [];
  let bytes = 0;
  for (const [index, { row, files, status }] of entries.entries()) {
    if (status) {
        report[index] = { code: row.code, ...(row.pdf && { filename: row.pdf }), status };
      continue;
    }
    const size = files[0].size + files[1].size;
    if (batch.length && (batch.length === 10 || bytes + size > 12 * mib)) {
      batches.push(batch);
      batch = [];
      bytes = 0;
    }
    batch.push({ index, row, files });
    bytes += size;
  }
  if (batch.length) batches.push(batch);

  let processed = report.filter(Boolean).length;
  for (const pending of batches) {
    onProgress(processed, entries.length);
    try {
      const extracted = new Map();
      const failures = new Map();
      for (const file of new Set(pending.flatMap(item => item.files))) {
        try {
          extracted.set(file, await file.read());
        } catch (error) {
          failures.set(file, error.message);
        }
      }
      const ready = pending.filter(({ index, row, files }) => {
        const failed = files.find(file => failures.has(file));
        if (!failed) return true;
        report[index] = { code: row.code, status: failures.get(failed) };
        return false;
      });
      if (ready.length) {
        const results = await uploadBatch(ready, extracted);
        ready.forEach((item, index) => { report[item.index] = results[index]; });
      }
      processed += pending.length;
    } catch (error) {
      if (error.status === 401) throw error;
      for (const { row, index } of pending) {
        report[index] ??= { code: row.code, status: 'Batch result could not be confirmed. ' + error.message };
      }
      break;
    }
  }
  return entries.map(({ row }, index) => report[index] ?? { code: row.code, status: 'Not attempted. Retry the import.' }).concat(skipped);
}
