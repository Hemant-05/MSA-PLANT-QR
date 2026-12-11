import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import QRCode from 'qrcode';
import archiver from 'archiver';
import { parse } from 'csv-parse/sync';
import { randomBytes, createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { db } from './db.js';
import { openStorage } from './storage.js';

const app = express();
const base = new URL(process.env.BASE_URL);
const storage = openStorage();
const { publicFiles, privateFiles, staging } = storage;
console.info('[storage] Using upload directory:', storage.directory);

// The Hostinger LiteSpeed worker is reached through its web server.
// Other environments can explicitly configure the number of trusted proxy hops.
const proxySetting = process.env.TRUST_PROXY?.trim();
if (proxySetting && !/^\d+$/.test(proxySetting)) {
  throw new Error('TRUST_PROXY must be a non-negative integer (0 for direct connections).');
}
const proxyHops = proxySetting ? Number(proxySetting) : (storage.hostinger ? 1 : 0);
if (!Number.isSafeInteger(proxyHops)) throw new Error('Invalid TRUST_PROXY value.');
app.set('trust proxy', proxyHops || false);

const production = process.env.NODE_ENV === 'production';
const cookieOptions = { httpOnly: true, secure: production, sameSite: 'strict', path: '/' };
const randomToken = () => randomBytes(24).toString('hex');
const hash = value => createHash('sha256').update(value).digest('hex');
const qrUrl = token => base.origin + '/p/' + token;
const qrSvg = token => QRCode.toString(qrUrl(token), { type: 'svg', errorCorrectionLevel: 'H', margin: 4 });
const query = async (sql, values = []) => (await db.execute(sql, values))[0];
const fail = (res, message, status = 400) => res.status(status).json({ error: message });
const invalid = message => Object.assign(new Error(message), { status: 400 });
const sessionToken = req => req.headers.cookie?.split(';').map(value => value.trim())
  .find(value => value.startsWith('garden_session='))?.slice('garden_session='.length);

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'SAMEORIGIN',
  });
  const origin = req.headers.origin;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin !== base.origin &&
      (production || origin !== 'http://localhost:5173')) {
    return fail(res, 'Invalid origin', 403);
  }
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use('/media', async (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    await storage.recoverFile('public', req.path.slice(1));
  }
  next();
}, express.static(publicFiles, { index: false, dotfiles: 'deny', fallthrough: false }));

async function auth(req, res, next) {
  res.set('Cache-Control', 'no-store');
  const token = sessionToken(req);
  if (!token || !(await query('SELECT admin_id FROM sessions WHERE token_hash=? AND expires_at>NOW()', [hash(token)])).length) {
    return fail(res, 'Login required', 401);
  }
  next();
}

app.post('/api/login', rateLimit({
  windowMs: 900000, limit: 10, message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
}), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const [admin] = await query('SELECT * FROM admins WHERE username=?', [String(req.body?.username || '')]);
  if (!admin || !await bcrypt.compare(String(req.body?.password || ''), admin.password_hash)) {
    return fail(res, 'Invalid username or password', 401);
  }
  const token = randomToken();
  await query('INSERT INTO sessions VALUES(?,?,DATE_ADD(NOW(),INTERVAL 8 HOUR))', [hash(token), admin.id]);
  res.cookie('garden_session', token, { ...cookieOptions, maxAge: 28800000 }).json({ ok: true });
});

app.post('/api/logout', auth, async (req, res) => {
  await query('DELETE FROM sessions WHERE token_hash=?', [hash(sessionToken(req))]);
  res.clearCookie('garden_session', cookieOptions).json({ ok: true });
});

app.get('/api/site', async (req, res) => {
  const [settings, gallery] = await Promise.all([
    query('SELECT * FROM settings WHERE id=1'),
    query('SELECT * FROM gallery ORDER BY id DESC'),
  ]);
  res.json({ settings: settings[0], gallery });
});

app.get('/api/plants', async (req, res) => {
  const page = Math.min(100000, Math.max(1, parseInt(req.query.page, 10) || 1));
  const search = '%' + String(req.query.q || '').slice(0, 100) + '%';
  const featured = req.query.featured === '1' ? ' AND featured=1' : '';
  const where = 'active=1 AND (name LIKE ? OR code LIKE ?)' + featured;
  const [items, totals] = await Promise.all([
    query(`SELECT code,name,image_key FROM plants WHERE ${where} ORDER BY code LIMIT 24 OFFSET ${(page - 1) * 24}`, [search, search]),
    query(`SELECT COUNT(*) total FROM plants WHERE ${where}`, [search, search]),
  ]);
  res.json({ items, total: totals[0].total });
});

app.use('/api/qr', (req, res, next) => {
  res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  next();
}, rateLimit({ windowMs: 60000, limit: 120, message: { error: 'Too many requests. Try again in a minute.' } }));

app.get('/api/qr/:token', async (req, res) => {
  if (!/^[a-f0-9]{48}$/.test(req.params.token)) return fail(res, 'Plant not available', 404);
  const [plant] = await query('SELECT code,name,image_key FROM plants WHERE token=? AND active=1', [req.params.token]);
  if (!plant) return fail(res, 'Plant not available', 404);
  res.json(plant);
});

app.get('/api/qr/:token/pdf', async (req, res, next) => {
  if (!/^[a-f0-9]{48}$/.test(req.params.token)) return fail(res, 'Plant not available', 404);
  const [plant] = await query('SELECT pdf_key FROM plants WHERE token=? AND active=1', [req.params.token]);
  if (!plant) return fail(res, 'Plant not available', 404);
  const key = path.basename(plant.pdf_key);
  await storage.recoverFile('private', key);
  res.type('pdf').sendFile(key, { root: privateFiles, cacheControl: false }, error => {
    if (!error) return;
    if (error.status === 404 && !res.headersSent) {
      res.removeHeader('Content-Type');
      return fail(res, 'Plant guide PDF not available', 404);
    }
    next(error);
  });
});

const upload = multer({ dest: staging, limits: { fileSize: 100 * 1024 * 1024, files: 2 } });
const plantUpload = upload.fields([{ name: 'image', maxCount: 1 }, { name: 'pdf', maxCount: 1 }]);
const csvUpload = multer({ dest: staging, limits: { fileSize: 2 * 1024 * 1024, files: 1 } }).single('csv');

async function removeFiles(files) {
  await Promise.all(files.map(file => fs.unlink(file).catch(error => {
    if (error.code !== 'ENOENT') console.error('Could not remove an unused upload', error.code);
  })));
}

async function withUploads(req, work) {
  const created = [];
  let writing = false;
  const keep = async (file, kind) => {
    const key = await storeFile(file, kind);
    created.push(path.join(kind === 'pdf' ? privateFiles : publicFiles, key));
    return key;
  };
  const write = (sql, values) => {
    writing = true;
    return query(sql, values);
  };

  try {
    return await work(keep, write);
  } catch (error) {
    // Retain new files if a connection failure leaves the database result uncertain.
    if (!writing || error.code === 'ER_DUP_ENTRY') await removeFiles(created);
    throw error;
  } finally {
    const uploads = req.file ? [req.file] : Object.values(req.files || {}).flat();
    await removeFiles(uploads.map(file => file.path));
  }
}

async function storeFile(file, kind) {
  if (!file) throw invalid('Upload a ' + kind + ' file.');
  const handle = await fs.open(file.path, 'r');
  const bytes = Buffer.alloc(16);
  try {
    await handle.read(bytes);
  } finally {
    await handle.close();
  }
  let ext;
  if (kind === 'pdf' && bytes.toString('ascii', 0, 5) === '%PDF-') ext = 'pdf';
  if (kind === 'image') {
    if (bytes[0] === 255 && bytes[1] === 216) ext = 'jpg';
    else if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ext = 'png';
    else if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') ext = 'webp';
  }
  if (kind === 'video' && bytes.toString('ascii', 4, 8) === 'ftyp') ext = 'mp4';
  if (!ext) throw invalid('Unsupported ' + kind + ' format.');
  const key = randomToken() + '.' + ext;
  await fs.rename(file.path, path.join(kind === 'pdf' ? privateFiles : publicFiles, key));
  return key;
}

function plantFields(body) {
  const code = String(body?.code || '').trim();
  const name = String(body?.name || '').trim();
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(code)) throw invalid('Enter a plant ID of 1–40 letters, numbers, hyphens or underscores.');
  if (!name || name.length > 255) throw invalid('Enter a plant name of 1–255 characters.');
  return [code, name];
}

app.use('/api/admin', auth);

app.get('/api/admin/plants', async (req, res) => res.json(await query('SELECT * FROM plants ORDER BY code')));

app.post('/api/admin/plants', plantUpload, async (req, res) => {
  await withUploads(req, async (keep, write) => {
    const [code, name] = plantFields(req.body);
    const image = await keep(req.files?.image?.[0], 'image');
    const pdf = await keep(req.files?.pdf?.[0], 'pdf');
    await write('INSERT INTO plants(code,name,token,image_key,pdf_key,featured) VALUES(?,?,?,?,?,?)',
      [code, name, randomToken(), image, pdf, req.body.featured === 'true']);
  });
  res.json({ ok: true });
});

app.put('/api/admin/plants/:id', plantUpload, async (req, res) => {
  const found = await withUploads(req, async (keep, write) => {
    const [plant] = await query('SELECT id FROM plants WHERE id=?', [req.params.id]);
    if (!plant) return false;
    const name = String(req.body?.name || '').trim();
    if (!name || name.length > 255) throw invalid('Enter a plant name of 1–255 characters.');
    const image = req.files?.image ? await keep(req.files.image[0], 'image') : null;
    const pdf = req.files?.pdf ? await keep(req.files.pdf[0], 'pdf') : null;
    await write('UPDATE plants SET name=?,image_key=COALESCE(?,image_key),pdf_key=COALESCE(?,pdf_key),featured=?,active=? WHERE id=?',
      [name, image, pdf, req.body.featured === 'true', req.body.active === 'true', plant.id]);
    return true;
  });
  if (!found) return fail(res, 'Plant not found', 404);
  res.json({ ok: true });
});

app.get('/api/admin/qr/:id', async (req, res) => {
  const [plant] = await query('SELECT code,token FROM plants WHERE id=?', [req.params.id]);
  if (!plant) return fail(res, 'Plant not found', 404);
  const svg = await qrSvg(plant.token);
  res.attachment(plant.code + '.svg').type('svg').send(svg);
});

app.get('/api/admin/export', async (req, res, next) => {
  const rows = await query('SELECT code,name,token FROM plants ORDER BY code');
  const zip = archiver('zip');
  zip.once('error', next);
  res.once('close', () => {
    if (!res.writableFinished) zip.abort();
  });
  res.attachment('qr-labels.zip');
  zip.pipe(res);
  try {
    for (const plant of rows) {
      if (res.destroyed) return;
      zip.append(await qrSvg(plant.token), { name: plant.code + '.svg' });
    }
    if (res.destroyed) return;
    zip.append(JSON.stringify(rows.map(plant => ({ ...plant, url: qrUrl(plant.token) })), null, 2), { name: 'private-mapping.json' });
    await zip.finalize();
  } catch (error) {
    zip.abort();
    if (!res.destroyed) throw error;
  }
});

async function stagedFile(filename) {
  if (!filename || path.basename(filename) !== filename) throw invalid('Invalid staging filename.');
  const source = path.join(staging, filename);
  const entry = await fs.lstat(source).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!entry?.isFile()) throw invalid('Missing staging file: ' + filename);
  const temp = path.join(staging, randomToken());
  try {
    await fs.copyFile(source, temp);
  } catch (error) {
    await removeFiles([temp]);
    throw error;
  }
  return { path: temp };
}

app.post('/api/admin/import', csvUpload, async (req, res) => {
  if (!req.file) return fail(res, 'Upload a CSV file.');
  const report = await withUploads(req, async () => {
    let rows;
    try {
      rows = parse(await fs.readFile(req.file.path), {
        columns: headers => {
          if (!['code', 'name', 'image', 'pdf'].every(column => headers.includes(column))) throw invalid('CSV columns must include code, name, image and pdf.');
          return headers;
        },
        skip_empty_lines: true, bom: true, trim: true,
      });
    } catch (error) {
      if (error.code?.startsWith('CSV_')) throw invalid('The CSV could not be read. Check its columns and formatting.');
      throw error;
    }
    if (!rows.length || rows.length > 2000) throw invalid('Include 1–2000 plant rows per CSV.');

    const results = [];
    for (const row of rows) {
      const files = {};
      try {
        const [code, name] = plantFields(row);
        if ((await query('SELECT id FROM plants WHERE code=?', [code])).length) throw invalid('Duplicate code');
        await withUploads({ files }, async (keep, write) => {
          files.image = await stagedFile(row.image);
          const image = await keep(files.image, 'image');
          files.pdf = await stagedFile(row.pdf);
          const pdf = await keep(files.pdf, 'pdf');
          await write('INSERT INTO plants(code,name,token,image_key,pdf_key) VALUES(?,?,?,?,?)', [code, name, randomToken(), image, pdf]);
        });
        results.push({ code, status: 'imported' });
      } catch (error) {
        if (!error.status && error.code !== 'ER_DUP_ENTRY') console.error('Plant import row failed', error.code);
        results.push({ code: row.code, status: error.code === 'ER_DUP_ENTRY' ? 'Duplicate code' : error.status === 400 ? error.message : 'Could not import row' });
      }
    }
    return results;
  });
  res.json(report);
});

app.put('/api/admin/site', async (req, res) => {
  const { title, about, intro } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 255 ||
      typeof about !== 'string' || typeof intro !== 'string' ||
      Buffer.byteLength(about) > 65535 || Buffer.byteLength(intro) > 65535) {
    return fail(res, 'Enter a site title and valid content.');
  }
  await query('UPDATE settings SET title=?,about=?,intro=? WHERE id=1', [title.trim(), about, intro]);
  res.json({ ok: true });
});

app.post('/api/admin/gallery', upload.single('file'), async (req, res) => {
  await withUploads(req, async (keep, write) => {
    const kind = req.body?.kind === 'video' ? 'video' : 'image';
    const key = await keep(req.file, kind);
    await write('INSERT INTO gallery(file_key,kind,caption) VALUES(?,?,?)', [key, kind, String(req.body?.caption || '').slice(0, 255)]);
  });
  res.json({ ok: true });
});

app.delete('/api/admin/gallery/:id', async (req, res) => {
  await query('DELETE FROM gallery WHERE id=?', [req.params.id]);
  res.json({ ok: true });
});

app.use('/p', (req, res, next) => {
  res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
  next();
});
app.use('/api', (req, res) => fail(res, 'Not found', 404));
app.use(express.static(path.resolve('dist')));
app.get(/.*/, (req, res) => res.sendFile(path.resolve('dist/index.html')));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === 'ER_DUP_ENTRY') return fail(res, 'A plant with this ID already exists.', 409);
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') return fail(res, 'The file exceeds the upload size limit.', 413);
    return fail(res, 'Unexpected upload fields. Check the selected files.');
  }
  if (error.status === 400) return fail(res, error.type === 'entity.parse.failed' ? 'Invalid request body.' : error.message);
  if (error.status === 404) return fail(res, 'File not found', 404);
  if (error.status === 413) return fail(res, 'Request is too large.', 413);
  console.error(error);
  return fail(res, 'The server could not complete the request. Try again.', 500);
});

app.listen(process.env.PORT || 3000);
// Recovery runs after startup without top-level await, preserving require() compatibility.
storage.recoverUploads().then(({ copied, failed }) => {
  if (copied || failed) console.info(`[storage] Recovery complete: ${copied} uploads recovered, ${failed} failed.`);
}).catch(error => console.error('[storage] Recovery failed:', error.code || error.message));
