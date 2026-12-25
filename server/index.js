import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { createGardenVlogFeed } from './garden-vlogs.js';
import archiver from 'archiver';
import { parse } from 'csv-parse/sync';
import { randomBytes, createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import { db } from './db.js';
import { openStorage } from './storage.js';
import { serveImageVariant } from './image-variants.js';
import { galleryVideo } from './gallery-video.js';
import { qrLabelPdf, qrLabelSvg } from './qr-label.js';
import { createPlantSchemaCheck } from './plant-schema.js';
import { matchImportFilename, rowsFromPdfFilenames } from '../shared/import-filenames.js';
import { carouselLabels } from '../shared/carousels.js';
import { defaultAnnouncement, announcementLines, announcementMaxLength, heroImageSlots, heroImageMaxBytes } from '../shared/site-settings.js';

const app = express();
const base = new URL(process.env.BASE_URL);
const storage = openStorage();
const galleryAssets = galleryVideo(storage);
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
const query = async (sql, values = []) => (await db.execute(sql, values))[0];
const ensurePlantSchema = createPlantSchemaCheck(query);
const ensurePlantFamily = createPlantSchemaCheck(query, ['family'], '005-plant-family.sql');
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
app.get('/media/thumb/v1/:size/:key', serveImageVariant(storage));
app.get('/media/gallery/v1/video/:key', galleryAssets.serveVideo);
app.get('/media/gallery/v1/poster/:key', galleryAssets.servePoster);
app.use('/media', async (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') { 
    await storage.recoverFile('public', req.path.slice(1));
  }
  next();
}, express.static(publicFiles, {
  index: false, dotfiles: 'deny', fallthrough: false,
  setHeaders(res, filename) {
    if (/^[a-f0-9]{48}\.(?:jpg|png|webp|gif|mp4)$/.test(path.basename(filename))) {
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
    }
  },
}));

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

const getGardenVlogs = createGardenVlogFeed();
app.get('/api/garden-vlogs', async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=60').json(await getGardenVlogs());
});

app.get('/api/site', async (req, res) => {
  const [settings, gallery] = await Promise.all([
    query('SELECT * FROM settings WHERE id=1'),
    query('SELECT * FROM gallery ORDER BY id DESC'),
  ]);
  const shared = item => !item.placement || item.placement === 'shared';
  const carousels = {
    home: gallery.filter(item => shared(item) || item.placement === 'home'),
    garden: gallery.filter(item => shared(item) || item.placement === 'garden'),
    blog: gallery.filter(item => item.placement === 'blog' && item.kind === 'image'),
  };
  res.json({ settings: settings[0], gallery: carousels.garden, carousels });
});

app.get('/api/plants', async (req, res) => {
  const page = Math.min(100000, Math.max(1, parseInt(req.query.page, 10) || 1));
  const search = '%' + String(req.query.q || '').slice(0, 100) + '%';
  const featured = req.query.featured === '1' ? ' AND featured=1' : '';
  const hasNames = await ensurePlantSchema();
  const nameColumns = hasNames ? 'hindi_name,botanical_name' : 'NULL AS hindi_name,NULL AS botanical_name';
  const where = 'active=1 AND (name LIKE ? OR code LIKE ?' +
    (hasNames ? ' OR hindi_name LIKE ? OR botanical_name LIKE ?' : '') + ')' + featured;
  const terms = Array(hasNames ? 4 : 2).fill(search);
  const [items, totals] = await Promise.all([
    query(`SELECT code,name,${nameColumns},image_key FROM plants WHERE ${where} ORDER BY code LIMIT 24 OFFSET ${(page - 1) * 24}`, terms),
    query(`SELECT COUNT(*) total FROM plants WHERE ${where}`, terms),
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
  await sendPlantPdf(plant.pdf_key, res, next);
});

async function sendPlantPdf(pdfKey, res, next) {
  const key = path.basename(pdfKey);
  await storage.recoverFile('private', key);
  res.set('Content-Disposition', 'inline').type('pdf').sendFile(key, { root: privateFiles, cacheControl: false }, error => {
    if (!error) return;
    if (error.status === 404 && !res.headersSent) {
      res.removeHeader('Content-Type');
      return fail(res, 'Plant guide PDF not available', 404);
    }
    next(error);
  });
}

const upload = multer({ dest: staging, limits: { fileSize: 100 * 1024 * 1024, files: 2 } });
const heroUpload = multer({ dest: staging, limits: { fileSize: heroImageMaxBytes, files: 1, fields: 0 } }).single('file');
const plantUpload = upload.fields([{ name: 'image', maxCount: 1 }, { name: 'pdf', maxCount: 1 }]);
const maxCsvSize = 2 * 1024 * 1024;
const maxImportSize = 44 * 1024 * 1024;
const importUpload = multer({
  dest: staging,
  defParamCharset: 'utf8',
  limits: { fileSize: 20 * 1024 * 1024, files: 21, fields: 1, fieldSize: 32, parts: 22 },
}).fields([{ name: 'csv', maxCount: 1 }, { name: 'files', maxCount: 20 }]);

async function removeFiles(files) {
  await Promise.all(files.map(file => fs.unlink(file).catch(error => {
    if (error.code !== 'ENOENT') console.error('Could not remove an unused upload', error.code);
  })));
}

async function withUploads(req, work) {
  const created = [];
  let writing = false;
  const keep = async (file, kind, options) => {
    const key = await storeFile(file, kind, options);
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

async function storeFile(file, kind, { allowGif = false } = {}) {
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
    else if (allowGif && ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) ext = 'gif';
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
  return [code, name, ...plantNames(body)];
}

function plantNames(body) {
  const hindi = String(body?.hindi_name ?? '').trim();
  const botanical = String(body?.botanical_name ?? '').trim();
  if (hindi.length > 255 || botanical.length > 255) throw invalid('Hindi and botanical names must be 255 characters or fewer.');
  const family = String(body?.family ?? '').trim();
  if (family.length > 255) throw invalid('Family must be 255 characters or fewer.');
  return [hindi || null, botanical || null, family || null];
}

app.use('/api/admin', auth);

async function requirePlantSchema(req, res, next) {
  if (!await ensurePlantSchema()) return fail(res, 'The plant database needs an update. Run migrations/001-plant-names.sql in Hostinger phpMyAdmin, then retry.', 503);
  if (!await ensurePlantFamily()) return fail(res, 'Run migrations/005-plant-family.sql in Hostinger phpMyAdmin to enable plant family details, then retry.', 503);
  return next();
}

app.get('/api/admin/ocr/hin.traineddata.gz', (req, res) => {
  const model = createRequire(import.meta.url).resolve('@tesseract.js-data/hin/4.0.0_best_int/hin.traineddata.gz');
  res.type('application/gzip').sendFile(model);
});

app.get('/api/admin/plants', async (req, res) => {
  await ensurePlantSchema();
  await ensurePlantFamily();
  res.json(await query('SELECT * FROM plants ORDER BY code'));
});

app.post('/api/admin/plants/delete', async (req, res) => {
  const { scope, ids, throughId, confirmation } = req.body ?? {};
  const validId = id => typeof id === 'string' && /^[1-9]\d{0,19}$/.test(id) && BigInt(id) <= 18446744073709551615n;
  if (scope === 'all') {
    if (confirmation !== 'DELETE ALL' || !validId(throughId)) return fail(res, 'Confirm deletion of all plants.');
    // Keep plants added after the administrator loaded the list.
    const result = await query('DELETE FROM plants WHERE id <= CAST(? AS UNSIGNED)', [throughId]);
    return res.json({ deleted: result.affectedRows });
  }
  if (scope !== 'selected' || !Array.isArray(ids) || !ids.length || ids.length > 60_000 || !ids.every(validId)) {
    return fail(res, 'Select valid plants to delete.');
  }
  const targets = [...new Set(ids)];
  const result = await query(`DELETE FROM plants WHERE id IN (${targets.map(() => 'CAST(? AS UNSIGNED)').join(',')})`, targets);
  res.json({ deleted: result.affectedRows });
});

app.get('/api/admin/plants/:id/pdf', async (req, res, next) => {
  const [plant] = await query('SELECT pdf_key FROM plants WHERE id=?', [req.params.id]);
  if (!plant) return fail(res, 'Plant not found', 404);
  await sendPlantPdf(plant.pdf_key, res, next);
});

app.post('/api/admin/plant-names', requirePlantSchema, async (req, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows) || !rows.length || rows.length > 25) return fail(res, 'Send between 1 and 25 plant rows.');
  const records = rows.map(row => {
    if (!/^\d+$/.test(String(row?.id)) || !/^[a-f0-9]{48}\.pdf$/.test(row?.pdf_key)) throw invalid('A plant or source PDF reference is invalid.');
    return { id: row.id, pdfKey: row.pdf_key, names: plantNames(row) };
  });
  const results = [];
  for (const { id, pdfKey, names: [hindi, botanical, family] } of records) {
    const result = await query(`UPDATE plants
      SET hindi_name=COALESCE(NULLIF(hindi_name,''),?), botanical_name=COALESCE(NULLIF(botanical_name,''),?),
        family=COALESCE(NULLIF(family,''),?)
      WHERE id=? AND pdf_key=? AND ((COALESCE(hindi_name,'')='' AND ? IS NOT NULL)
        OR (COALESCE(botanical_name,'')='' AND ? IS NOT NULL) OR (COALESCE(family,'')='' AND ? IS NOT NULL))`,
    [hindi, botanical, family, id, pdfKey, hindi, botanical, family]);
    results.push({ id, status: result.affectedRows ? 'updated' : 'skipped' });
  }
  res.json(results);
});

app.post('/api/admin/plants', requirePlantSchema, plantUpload, async (req, res) => {
  await withUploads(req, async (keep, write) => {
    const [code, name, hindi, botanical, family] = plantFields(req.body);
    const image = await keep(req.files?.image?.[0], 'image');
    const pdf = await keep(req.files?.pdf?.[0], 'pdf');
    await write('INSERT INTO plants(code,name,hindi_name,botanical_name,family,token,image_key,pdf_key,featured) VALUES(?,?,?,?,?,?,?,?,?)',
      [code, name, hindi, botanical, family, randomToken(), image, pdf, req.body.featured === 'true']);
  });
  res.json({ ok: true });
});

app.put('/api/admin/plants/:id', requirePlantSchema, plantUpload, async (req, res) => {
  const found = await withUploads(req, async (keep, write) => {
    const [plant] = await query('SELECT id,code,hindi_name,botanical_name,family FROM plants WHERE id=?', [req.params.id]);
    if (!plant) return false;
    const [code, name, hindi, botanical, family] = plantFields({ ...plant, ...req.body });
    const image = req.files?.image ? await keep(req.files.image[0], 'image') : null;
    const pdf = req.files?.pdf ? await keep(req.files.pdf[0], 'pdf') : null;
    await write(`UPDATE plants SET code=COALESCE(?,code),name=?,hindi_name=IF(?,?,hindi_name),
      botanical_name=IF(?,?,botanical_name),family=IF(?,?,family),image_key=COALESCE(?,image_key),pdf_key=COALESCE(?,pdf_key),
      featured=?,active=? WHERE id=?`,
    [Object.hasOwn(req.body, 'code') ? code : null, name, Object.hasOwn(req.body, 'hindi_name'), hindi,
      Object.hasOwn(req.body, 'botanical_name'), botanical, Object.hasOwn(req.body, 'family'), family, image, pdf, req.body.featured === 'true', req.body.active === 'true', plant.id]);
    return true;
  });
  if (!found) return fail(res, 'Plant not found', 404);
  res.json({ ok: true });
});

app.get(['/api/admin/qr/:id', '/api/admin/qr/:id/:format'], requirePlantSchema, async (req, res) => {
  const format = req.params.format ?? 'svg';
  if (format !== 'svg' && format !== 'pdf') return fail(res, 'Label format not found', 404);
  const [plant] = await query('SELECT code,name,botanical_name,family,token FROM plants WHERE id=?', [req.params.id]);
  if (!plant) return fail(res, 'Plant not found', 404);
  const url = qrUrl(plant.token);
  const label = format === 'pdf' ? await qrLabelPdf(url, plant) : await qrLabelSvg(url, plant);
  res.set('Cache-Control', 'private, no-store');
  res.attachment(plant.code + '.' + format).type(format).send(label);
});

app.get('/api/admin/export', requirePlantSchema, async (req, res, next) => {
  const format = req.query.format ?? 'svg';
  if (format !== 'svg' && format !== 'pdf') return fail(res, 'Label format not found', 404);
  const rows = await query('SELECT code,name,botanical_name,family,token FROM plants ORDER BY code');
  const zip = archiver('zip');
  zip.once('error', next);
  res.once('close', () => {
    if (!res.writableFinished) zip.abort();
  });
  res.set('Cache-Control', 'private, no-store');
  res.attachment('qr-plates-8x4-' + format + '.zip');
  zip.pipe(res);
  try {
    for (const plant of rows) {
      if (res.destroyed) return;
      const url = qrUrl(plant.token);
      const label = format === 'pdf' ? await qrLabelPdf(url, plant) : await qrLabelSvg(url, plant);
      if (res.destroyed) return;
      zip.append(label, { name: plant.code + '.' + format });
    }
    if (res.destroyed) return;
    // The PDF export is ready to send to a printer; keep the legacy private
    // mapping only in the editable SVG archive.
    if (format === 'svg') zip.append(JSON.stringify(rows.map(plant => ({ ...plant, url: qrUrl(plant.token) })), null, 2), { name: 'private-mapping.json' });
    await zip.finalize();
  } catch (error) {
    zip.abort();
    if (!res.destroyed) throw error;
  }
});

async function stagedFile(filename) {
  if (!filename || path.win32.basename(filename) !== filename || filename === '.' || filename === '..' || filename.includes(':')) {
    throw invalid('Invalid staging filename.');
  }
  const source = path.join(staging, filename);
  const entry = await fs.lstat(source).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!entry?.isFile()) throw invalid('Missing staging file: ' + filename);
  return copyImportFile(source);
}

async function copyImportFile(source) {
  const temp = path.join(staging, randomToken());
  try {
    await fs.copyFile(source, temp);
  } catch (error) {
    await removeFiles([temp]);
    throw error;
  }
  return { path: temp };
}

app.post('/api/admin/import', requirePlantSchema, (req, res, next) => {
  if (Number(req.headers['content-length']) > maxImportSize) return fail(res, 'Import request exceeds 44 MiB. Send fewer files in each batch.', 413);
  next();
}, importUpload, async (req, res) => {
  const report = await withUploads(req, async () => {
    const csv = req.files?.csv?.[0];
    const uploads = req.files?.files || [];
    if (csv && csv.size > maxCsvSize) throw invalid('The CSV must be 2 MiB or smaller.');
    if (uploads.reduce((total, file) => total + file.size, csv?.size ?? 0) > maxImportSize) {
      throw Object.assign(new Error('Import request exceeds 44 MiB. Send fewer files in each batch.'), { status: 413 });
    }
    // CSV-only requests retain the original staged-file workflow.
    const direct = req.body?.source === 'upload' || uploads.length > 0;
    const uploaded = new Map();
    for (const file of uploads) {
      if (uploaded.has(file.originalname)) throw invalid('Duplicate upload filename: ' + file.originalname);
      uploaded.set(file.originalname, file.path);
    }
    const filenames = [...uploaded.keys()];
    const fetchAsset = async (filename, code, kind) => {
      if (!direct) return stagedFile(filename);
      let matched;
      try {
        matched = matchImportFilename(filenames, code, kind, filename);
      } catch (error) {
        throw invalid(error.message);
      }
      return copyImportFile(uploaded.get(matched));
    };
    let rows;
    let skipped = [];
    if (csv) {
      const requiredColumns = direct ? ['code', 'name'] : ['code', 'name', 'image', 'pdf'];
      try {
        rows = parse(await fs.readFile(csv.path), {
          columns: headers => {
            if (!requiredColumns.every(column => headers.includes(column))) {
              throw invalid('Required CSV columns: ' + requiredColumns.join(', ') + '.');
            }
            return headers;
          },
          skip_empty_lines: true, bom: true, trim: true,
        });
      } catch (error) {
        if (error.code?.startsWith('CSV_')) throw invalid('The CSV could not be read. Check its columns and formatting.');
        throw error;
      }
    } else {
      if (!direct) throw invalid('Upload a CSV file or select plant photos and PDFs.');
      ({ rows, skipped } = rowsFromPdfFilenames(filenames));
    }
    const rowLimit = direct ? 10 : 2000;
    const total = rows.length + skipped.length;
    if (!total || total > rowLimit) throw invalid('Include 1-' + rowLimit + ' plants per import request.');

    const results = [];
    for (const row of rows) {
      const files = {};
      try {
        const [code, name, hindi, botanical, family] = plantFields(row);
        if ((await query('SELECT id FROM plants WHERE code=?', [code])).length) throw invalid('Duplicate code');
        await withUploads({ files }, async (keep, write) => {
          files.image = await fetchAsset(row.image, code, 'image');
          const image = await keep(files.image, 'image');
          files.pdf = await fetchAsset(row.pdf, code, 'pdf');
          const pdf = await keep(files.pdf, 'pdf');
          await write('INSERT INTO plants(code,name,hindi_name,botanical_name,family,token,image_key,pdf_key) VALUES(?,?,?,?,?,?,?,?)',
            [code, name, hindi, botanical, family, randomToken(), image, pdf]);
        });
        results.push({ code, status: 'imported' });
      } catch (error) {
        if (!error.status && error.code !== 'ER_DUP_ENTRY') console.error('Plant import row failed', error.code);
        results.push({ code: row.code, status: error.code === 'ER_DUP_ENTRY' ? 'Duplicate code' : error.status === 400 ? error.message : 'Could not import row' });
      }
    }
    return results.concat(skipped);
  });
  res.json(report);
});

app.put('/api/admin/site', async (req, res) => {
  const { title, about, intro, banner_text: bannerText } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 255 ||
      typeof about !== 'string' || typeof intro !== 'string' ||
      Buffer.byteLength(about) > 65535 || Buffer.byteLength(intro) > 65535) {
    return fail(res, 'Enter a site title and valid content.');
  }
  const values = [title.trim(), about, intro];
  const saveOriginal = () => query('UPDATE settings SET title=?,about=?,intro=? WHERE id=1', values);
  if (bannerText === undefined) {
    await saveOriginal();
    return res.json({ ok: true });
  }
  if (typeof bannerText !== 'string') {
    return fail(res, `The announcement banner must be ${announcementMaxLength} characters or fewer.`);
  }
  const banner = announcementLines(bannerText).join('\n');
  if (banner.length > announcementMaxLength) {
    return fail(res, `The announcement banner must be ${announcementMaxLength} characters or fewer.`);
  }
  const save = () => query('UPDATE settings SET title=?,about=?,intro=?,banner_text=? WHERE id=1', [...values, banner]);
  try {
    await save();
  } catch (error) {
    if (error.code !== 'ER_BAD_FIELD_ERROR') throw error;
    try {
      await query("ALTER TABLE settings ADD COLUMN banner_text VARCHAR(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Welcome to Mahashakti Botanical Garden'");
    } catch (migrationError) {
      if (['ER_TABLEACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_SPECIFIC_ACCESS_DENIED_ERROR', 'ER_COLUMNACCESS_DENIED_ERROR'].includes(migrationError.code)) {
        // Keep the existing content editor usable if the default announcement was not changed.
        if (banner === defaultAnnouncement) {
          await saveOriginal();
          return res.json({ ok: true });
        }
        return fail(res, 'To change the announcement banner, run migrations/003-site-announcement.sql in Hostinger phpMyAdmin, then retry.', 503);
      }
      if (migrationError.code !== 'ER_DUP_FIELDNAME') throw migrationError;
    }
    await save();
  }
  res.json({ ok: true });
});

async function requireHeroImageSlot(req, res, next) {
  if (!Object.hasOwn(heroImageSlots, req.params.slot)) return fail(res, 'Image slot not found.', 404);
  const { field } = heroImageSlots[req.params.slot];
  req.heroImageField = field;
  try {
    await query(`SELECT ${field} FROM settings LIMIT 0`);
  } catch (error) {
    if (error.code !== 'ER_BAD_FIELD_ERROR') throw error;
    try {
      await query(`ALTER TABLE settings ADD COLUMN ${field} VARCHAR(100) NULL DEFAULT NULL`);
    } catch (migrationError) {
      if (['ER_TABLEACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_SPECIFIC_ACCESS_DENIED_ERROR', 'ER_COLUMNACCESS_DENIED_ERROR'].includes(migrationError.code)) {
        return fail(res, 'To manage hero images, run migrations/004-site-hero-images.sql in Hostinger phpMyAdmin (only missing columns), then retry.', 503);
      }
      if (migrationError.code !== 'ER_DUP_FIELDNAME') throw migrationError;
    }
  }
  next();
}

app.put('/api/admin/site/images/:slot', requireHeroImageSlot, heroUpload, async (req, res) => {
  await withUploads(req, async (keep, write) => {
    const key = await keep(req.file, 'image');
    await write(`UPDATE settings SET ${req.heroImageField}=? WHERE id=1`, [key]);
  });
  res.json({ ok: true });
});

app.delete('/api/admin/site/images/:slot', requireHeroImageSlot, async (req, res) => {
  // Clear only the setting. The original uploads are retained in persistent storage.
  await query(`UPDATE settings SET ${req.heroImageField}=NULL WHERE id=1`);
  res.json({ ok: true });
});

let gallerySchemaReady;
async function requireCarousel(req, res, next) {
  if (!Object.hasOwn(carouselLabels, req.params.placement)) return fail(res, 'Carousel not found.', 404);
  gallerySchemaReady ??= (async () => {
    try {
      await query('SELECT placement FROM gallery LIMIT 0');
      return true;
    } catch (error) {
      if (error.code !== 'ER_BAD_FIELD_ERROR') throw error;
      try {
        await query("ALTER TABLE gallery ADD COLUMN placement ENUM('home','garden','blog','shared') NOT NULL DEFAULT 'shared'");
      } catch (migrationError) {
        if (migrationError.code === 'ER_DUP_FIELDNAME') return true;
        if (['ER_TABLEACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_SPECIFIC_ACCESS_DENIED_ERROR', 'ER_COLUMNACCESS_DENIED_ERROR'].includes(migrationError.code)) return false;
        throw migrationError;
      }
      return true;
    }
  })();
  const pending = gallerySchemaReady;
  let ready;
  try {
    ready = await pending;
  } finally {
    if (!ready && gallerySchemaReady === pending) gallerySchemaReady = undefined;
  }
  if (ready) return next();
  return fail(res, 'Carousel management needs a database update. Run migrations/002-gallery-placement.sql in Hostinger phpMyAdmin, then retry.', 503);
}

app.post('/api/admin/gallery/:placement', requireCarousel, upload.single('file'), async (req, res) => {
  const { placement } = req.params;
  await withUploads(req, async (keep, write) => {
    const kind = req.body?.kind === 'video' ? 'video' : 'image';
    if (placement === 'blog' && kind !== 'image') throw invalid('The Blog carousel accepts images only.');
    const key = await keep(req.file, kind, { allowGif: true });
    await write('INSERT INTO gallery(file_key,kind,caption,placement) VALUES(?,?,?,?)', [key, kind, String(req.body?.caption || '').slice(0, 255), placement]);
    if (kind === 'video') galleryAssets.enqueue(key);
  });
  res.json({ ok: true });
});

app.delete('/api/admin/gallery/:placement/:id', requireCarousel, async (req, res) => {
  const { id, placement } = req.params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return fail(res, 'Invalid media ID.');
  // Legacy uploads appear in both carousels. Removing one keeps the other placement.
  if (placement !== 'blog') {
    await query("UPDATE gallery SET placement=? WHERE id=? AND placement='shared'", [placement === 'home' ? 'garden' : 'home', id]);
  }
  await query('DELETE FROM gallery WHERE id=? AND placement=?', [id, placement]);
  res.json({ ok: true });
});

app.use('/p', (req, res, next) => {
  res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
  next();
});
app.get('/p/:token', (req, res) => {
  if (!/^[a-f0-9]{48}$/.test(req.params.token)) return fail(res, 'Plant not available', 404);
  res.redirect('/api/qr/' + req.params.token + '/pdf');
});
app.use('/api', (req, res) => fail(res, 'Not found', 404));
app.use('/assets', express.static(path.resolve('dist/assets'), { maxAge: '1y', immutable: true, fallthrough: false }));
app.use(express.static(path.resolve('dist'), { maxAge: '1d', index: false }));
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
  if (error.status === 413) return fail(res, error.type === 'entity.too.large' ? 'Request is too large.' : error.message, 413);
  console.error(error);
  return fail(res, 'The server could not complete the request. Try again.', 500);
});

app.listen(process.env.PORT || 3000);
// Recovery runs after startup without top-level await, preserving require() compatibility.
storage.recoverUploads().then(({ copied, failed }) => {
  if (copied || failed) console.info(`[storage] Recovery complete: ${copied} uploads recovered, ${failed} failed.`);
}).catch(error => console.error('[storage] Recovery failed:', error.code || error.message));
