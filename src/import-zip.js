const maxAssetSize = 20 * 1024 * 1024;
const extensions = { image: /\.(?:jpe?g|png|webp)$/i, pdf: /\.pdf$/i };

async function readEntry(entry, name) {
  const chunks = [];
  let bytes = 0;
  const output = new WritableStream({
    write(chunk) {
      bytes += chunk.byteLength;
      if (bytes > maxAssetSize || bytes > entry.uncompressedSize) throw new Error('Invalid ZIP entry size.');
      chunks.push(chunk);
    },
  });
  try {
    await entry.getData(output, { checkSignature: true, useWebWorkers: false });
    if (bytes !== entry.uncompressedSize) throw new Error('Invalid ZIP entry size.');
    return new Blob(chunks);
  } catch {
    throw new Error('Could not extract ' + name + '. Check or recreate the ZIP.');
  }
}

export async function indexImportZip(file, kind) {
  if (!file?.name) return [];
  const { BlobReader, ZipReader } = await import('@zip.js/zip.js');
  const reader = new ZipReader(new BlobReader(file));
  const assets = [];
  let entries = 0;
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      if (++entries > 5000) throw new Error('Each ZIP can contain up to 5,000 entries.');
      const parts = entry.filename.split(/[/\\]/);
      const name = parts.at(-1);
      if (entry.directory || parts.includes('__MACOSX') || name.startsWith('.') || !extensions[kind].test(name)) continue;
      if (entry.encrypted) throw new Error('Use an unencrypted ZIP: ' + file.name);
      // Keep the original basename and extract data only when its batch is sent.
      assets.push({ name, size: entry.uncompressedSize, read: () => readEntry(entry, name) });
    }
  } catch (error) {
    throw new Error('Could not read ' + file.name + '. ' + error.message);
  } finally {
    await reader.close();
  }
  if (!assets.length) throw new Error('No supported ' + (kind === 'image' ? 'photos' : 'PDFs') + ' in ' + file.name + '.');
  return assets;
}
