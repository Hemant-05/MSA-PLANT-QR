import { constants, mkdirSync, readdirSync, realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const assetKeys = {
  public: /^[a-f0-9]{48}\.(?:jpg|png|webp|gif|mp4)$/,
  private: /^[a-f0-9]{48}\.pdf$/,
};

function hostingerVersions(appRoot) {
  const release = path.dirname(appRoot);
  const versions = path.dirname(release);
  if (path.basename(appRoot) === 'nodejs' &&
      path.basename(versions) === 'versions' &&
      path.basename(path.dirname(versions)) === 'hbuilds') {
    return versions;
  }
  return null;
}

function inside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative !== '' && relative !== '..' &&
    !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function releaseStorageSuffix(versions, directory) {
  if (!inside(versions, directory)) return null;
  const [, ...parts] = path.relative(versions, directory).split(path.sep);
  // A release's application directory is not itself an upload directory.
  if (parts[0] !== 'nodejs' || parts.length < 2) return null;
  return path.join(...parts);
}

export function resolveStorage({
  appRoot = realpathSync(fileURLToPath(new URL('../', import.meta.url))),
  cwd = process.cwd(),
  configured = process.env.STORAGE_DIR || 'storage',
} = {}) {
  const versions = hostingerVersions(appRoot);
  const original = path.resolve(cwd, configured);
  if (!versions) return { directory: original, previous: [], hostinger: false };

  const domain = path.dirname(path.dirname(versions));
  const legacySuffix = releaseStorageSuffix(versions, original);
  const directory = !path.isAbsolute(configured) || inside(versions, original)
    ? path.join(domain, 'herbal-garden-storage')
    : original;

  const suffixes = new Set([path.join('nodejs', 'storage')]);
  if (legacySuffix) suffixes.add(legacySuffix);
  if (!path.isAbsolute(configured)) {
    const appRelative = releaseStorageSuffix(versions, path.resolve(appRoot, configured));
    if (appRelative) suffixes.add(appRelative);
  }

  const previous = new Set();
  try {
    for (const release of readdirSync(versions, { withFileTypes: true })) {
      if (!release.isDirectory()) continue;
      for (const suffix of suffixes) {
        const candidate = path.join(versions, release.name, suffix);
        if (candidate !== directory) previous.add(candidate);
      }
    }
  } catch (error) {
    console.warn('[storage] Could not list previous Hostinger releases:', error.code);
  }
  return { directory, previous: [...previous], hostinger: true };
}

async function regularFile(file) {
  try {
    return (await fs.lstat(file)).isFile();
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}

async function sourceDirectory(directory) {
  try {
    // Never follow links from an old release into other directories.
    return (await fs.lstat(directory)).isDirectory() &&
      await fs.realpath(directory) === path.resolve(directory);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}

async function copyLegacyFile(source, destination) {
  try {
    // Uploaded files have immutable random names. A hard link survives removal of the old release.
    await fs.link(source, destination);
    return true;
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    if (error.code === 'ENOENT') return false;
    if (!['EXDEV', 'EPERM', 'EACCES', 'ENOTSUP', 'EOPNOTSUPP', 'EMLINK', 'ENOSYS'].includes(error.code)) throw error;
  }

  const temporary = path.join(path.dirname(destination), '.recover-' + randomUUID());
  try {
    await fs.copyFile(source, temporary, constants.COPYFILE_EXCL);
    if (await regularFile(destination)) return false;
    // Rename within the destination filesystem so readers never see a partially copied PDF.
    await fs.rename(temporary, destination);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EEXIST') return false;
    throw error;
  } finally {
    await fs.unlink(temporary).catch(error => {
      if (error.code !== 'ENOENT') console.warn('[storage] Could not remove recovery temporary file:', error.code);
    });
  }
}

export function openStorage(options) {
  const settings = resolveStorage(options);
  const publicFiles = path.join(settings.directory, 'public');
  const privateFiles = path.join(settings.directory, 'private');
  const staging = path.join(settings.directory, 'staging');
  for (const directory of [publicFiles, privateFiles, staging]) {
    mkdirSync(directory, { recursive: true });
  }

  async function recoverFile(bucket, key) {
    if (!assetKeys[bucket]?.test(key)) return false;
    const destination = path.join(settings.directory, bucket, key);
    if (await regularFile(destination)) return true;
    for (const previous of settings.previous) {
      const directory = path.join(previous, bucket);
      if (!await sourceDirectory(directory)) continue;
      const source = path.join(directory, key);
      if (await regularFile(source)) {
        await copyLegacyFile(source, destination);
        if (await regularFile(destination)) return true;
      }
    }
    return false;
  }

  async function recoverUploads() {
    let copied = 0;
    let failed = 0;
    for (const previous of settings.previous) {
      for (const [bucket, pattern] of Object.entries(assetKeys)) {
        const directory = path.join(previous, bucket);
        try {
          if (!await sourceDirectory(directory)) continue;
          for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
            if (!entry.isFile() || !pattern.test(entry.name)) continue;
            try {
              const destination = path.join(settings.directory, bucket, entry.name);
              if (!await regularFile(destination) && await copyLegacyFile(path.join(directory, entry.name), destination)) copied++;
            } catch (error) {
              failed++;
              console.warn('[storage] Could not recover an upload:', error.code);
            }
          }
        } catch (error) {
          failed++;
          console.warn('[storage] Could not read an old upload directory:', error.code);
        }
      }
    }
    return { copied, failed };
  }

  return { ...settings, publicFiles, privateFiles, staging, recoverFile, recoverUploads };
}
