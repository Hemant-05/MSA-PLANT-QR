import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const videoKey = /^[a-f0-9]{48}\.mp4$/;
const immutable = { maxAge: '1y', immutable: true };
const posterFallback = '/brand/garden-preview.webp';

async function fileSize(filename) {
  try {
    return (await fs.stat(filename)).size;
  } catch (error) {
    if (error.code === 'ENOENT') return 0;
    throw error;
  }
}

export function galleryVideo(storage) {
  const cache = path.join(storage.directory, 'gallery-video-v1');
  const jobs = new Set();
  const retryAfter = new Map();
  let workerRunning = false;
  let encoder;
  let encoderRetryAfter = 0;

  const encode = async (source, target, options, maxSize = Infinity) => {
    if (!encoder) {
      const bundled = (await import('ffmpeg-static').catch(() => null))?.default;
      encoder = process.env.FFMPEG_PATH || (bundled && await fileSize(bundled) ? bundled : 'ffmpeg');
    }
    const temporary = path.join(cache, '.tmp-' + randomUUID() + path.extname(target));
    try {
      await exec(encoder, [
        '-nostdin', '-loglevel', 'error', '-protocol_whitelist', 'file', '-f', 'mov',
        '-threads', '2', '-i', source, '-filter_threads', '1', ...options, temporary,
      ], { timeout: 180_000, windowsHide: true });
      if (await fileSize(temporary) > maxSize) return false;
      await fs.rename(temporary, target);
      return true;
    } finally {
      await fs.rm(temporary, { force: true });
    }
  };

  async function prepare(key) {
    if (!await storage.recoverFile('public', key)) return;
    const source = path.join(storage.publicFiles, key);
    const video = path.join(cache, key);
    const poster = video + '.webp';
    const skip = video + '.original';
    await fs.mkdir(cache, { recursive: true });
    if (!await fileSize(poster)) {
      await encode(source, poster, [
        '-map', '0:v:0', '-frames:v', '1', '-vf', "scale='min(640,iw)':-2",
        '-an', '-c:v', 'libwebp', '-quality', '72',
      ]);
    }
    if (await fileSize(video) || await fileSize(skip)) return;
    const smaller = await encode(source, video, [
      '-map', '0:v:0', '-vf', 'scale=w=trunc(min(iw\\,min(1280\\,720*iw/ih))/2)*2:h=-2,fps=30',
      '-an', '-sn', '-dn', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25',
      '-maxrate', '1800k', '-bufsize', '3600k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-threads', '2',
    ], await fileSize(source));
    if (!smaller) await fs.writeFile(skip, '1');
  }

  async function runJobs() {
    workerRunning = true;
    for (const key of jobs) {
      try {
        await prepare(key);
        retryAfter.delete(key);
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'EACCES') {
          encoderRetryAfter = Date.now() + 10 * 60_000;
          jobs.clear();
        } else {
          if (retryAfter.size >= 64) retryAfter.delete(retryAfter.keys().next().value);
          retryAfter.set(key, Date.now() + 10 * 60_000);
        }
        console.warn('[gallery] Could not prepare video:', error.code || error.message);
      } finally {
        jobs.delete(key);
      }
    }
    workerRunning = false;
  }

  function enqueue(key) {
    if (!videoKey.test(key) || jobs.size >= 12 ||
        Math.max(encoderRetryAfter, retryAfter.get(key) || 0) > Date.now()) return;
    jobs.add(key);
    if (!workerRunning) void runJobs();
  }

  const serve = poster => async (req, res, next) => {
    const { key } = req.params;
    if (!videoKey.test(key)) return res.sendStatus(404);
    const filename = path.join(cache, key + (poster ? '.webp' : ''));
    if (await fileSize(filename)) {
      return res.sendFile(filename, immutable, error => {
        if (error) next(error);
      });
    }
    enqueue(key);
    // Recheck this URL on the next visit so clients pick up the finished copy.
    res.set('Cache-Control', 'no-store');
    return res.redirect(poster ? posterFallback : '/media/' + key);
  };

  return { enqueue, serveVideo: serve(false), servePoster: serve(true) };
}
