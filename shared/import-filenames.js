const assetExtensions = {
  image: /\.(?:jpe?g|png|webp)$/i,
  pdf: /\.pdf$/i,
};

export function matchImportFilename(filenames, code, kind, preferred) {
  if (preferred && filenames.includes(preferred)) return preferred;

  const extension = assetExtensions[kind];
  const prefix = code.trim().toUpperCase();
  const matches = filenames.filter(filename => {
    if (!extension.test(filename) || !prefix) return false;
    const stem = filename.replace(extension, '').toUpperCase();
    return stem === prefix || (stem.startsWith(prefix) && /[ ._-]/.test(stem[prefix.length]));
  });
  if (matches.length > 1) {
    throw new Error('Multiple ' + kind + ' files match ' + code + '. Specify the exact filename in the CSV or select one file.');
  }
  if (!matches.length) {
    throw new Error('No ' + kind + ' file matches plant ID ' + (code || '(empty)') + '.');
  }
  return matches[0];
}

export function rowsFromPdfFilenames(filenames) {
  const rows = [];
  const skipped = [];
  const seen = new Set();
  for (const filename of filenames.filter(name => assetExtensions.pdf.test(name))) {
    const stem = filename.replace(assetExtensions.pdf, '');
    const match = /^([a-z]+\d+)[ ._-]+(.+)$/i.exec(stem);
    const name = match?.[2]
      .replace(/(?:^|[ ._-]+)poster(?:[ ._-]+\d+[ ._-]*pages?)?$/i, '')
      .replace(/[ ._-]+\d+[ ._-]*pages?$/i, '')
      .replace(/[ _-]+/g, ' ').trim();
    if (!name) {
      skipped.push({ code: match?.[1]?.toUpperCase() || '', filename, status: 'Cannot read the plant ID and name from this PDF filename. Use a CSV for this file.' });
      continue;
    }
    const code = match[1].toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);
    rows.push({ code, name, image: '', pdf: '' });
  }
  return { rows, skipped };
}
