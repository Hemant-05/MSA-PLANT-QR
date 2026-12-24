import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const imageKey = /^[a-f0-9]{48}\.(?:jpg|png|webp)$/;
const sizes = new Set(['320', '640', '1200', '1600']);
const immutable = { maxAge: '1y', immutable: true };

export function serveImageVariant(storage) {
  const cache = path.join(storage.directory, 'image-variants-v1');
  const pending = new Map();
  let encoder;

  async function generate(key, size, filename) {
    try {
      await fs.access(filename);
      return true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (!await storage.recoverFile('public', key)) return false;

    // Load the optional native encoder on demand so a missing binary cannot stop the site.
    encoder ||= import('sharp').then(module => module.default);
    const sharp = await encoder;
    const width = Number(size);
    await fs.mkdir(cache, { recursive: true });
    const temporary = path.join(cache, '.tmp-' + randomUUID());
    try {
      const image = await sharp(path.join(storage.publicFiles, key), { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width, height: width * 2, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 74, effort: 2 })
        .toBuffer();
      await fs.writeFile(temporary, image, { flag: 'wx' });
      await fs.rename(temporary, filename);
      return true;
    } finally {
      await fs.rm(temporary, { force: true });
    }
  }

  return async (req, res, next) => {
    const { size, key } = req.params;
    if (!sizes.has(size) || !imageKey.test(key)) return res.sendStatus(404);
    const filename = path.join(cache, size + '-' + key + '.webp');
    try {
      if (!pending.has(filename)) {
        pending.set(filename, generate(key, size, filename).finally(() => pending.delete(filename)));
      }
      if (!await pending.get(filename)) return res.sendStatus(404);
    } catch (error) {
      console.warn('[images] Could not optimize upload:', error.code || error.message);
      res.set('Cache-Control', 'no-store');
      return res.redirect('/media/' + key);
    }
    res.sendFile(filename, immutable, error => {
      if (error) next(error);
    });
  };
}
