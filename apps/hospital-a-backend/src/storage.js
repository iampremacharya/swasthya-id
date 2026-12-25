import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

// Allowed file formats for MVP medical document uploads.
// Verified against extension, declared MIME type, AND actual magic bytes.
export const ALLOWED_DOC_TYPES = {
  'application/pdf': { ext: 'pdf', label: 'PDF' },
  'image/jpeg': { ext: 'jpg', label: 'JPEG' },
  'image/png': { ext: 'png', label: 'PNG' },
};

const EXT_TO_MIME = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

export function detectMimeFromMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) return null;
  // PDF: %PDF-
  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46 && buffer[4] === 0x2d) {
    return 'application/pdf';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

export function sanitizeDisplayFilename(rawName, fallbackExt = 'bin') {
  const base = path.basename(String(rawName || 'document')).replace(/[\r\n\0"<>|:*?\\/]+/g, '_').trim();
  const safe = base.slice(0, 120);
  if (!safe || safe === '.' || safe === '..') return `document.${fallbackExt}`;
  return safe;
}

export function validateUploadedFile({ buffer, originalFilename, declaredMime }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    const err = new Error('Uploaded file is empty.');
    err.code = 'EMPTY_FILE';
    err.status = 400;
    throw err;
  }
  if (buffer.length > config.storage.maxUploadBytes) {
    const err = new Error(`File exceeds maximum allowed size of ${Math.round(config.storage.maxUploadBytes / (1024 * 1024))} MB.`);
    err.code = 'FILE_TOO_LARGE';
    err.status = 413;
    throw err;
  }

  const ext = path.extname(String(originalFilename || '')).toLowerCase();
  const expectedMimeFromExt = EXT_TO_MIME[ext];
  const detectedMime = detectMimeFromMagicBytes(buffer);
  const normalizedDeclared = String(declaredMime || '').split(';')[0].trim().toLowerCase();
  const effectiveDeclared = normalizedDeclared === 'image/jpg' ? 'image/jpeg' : normalizedDeclared;

  if (!detectedMime || !ALLOWED_DOC_TYPES[detectedMime]) {
    const err = new Error('Unsupported or invalid file content. Only PDF, JPG/JPEG, and PNG files are allowed.');
    err.code = 'UNSUPPORTED_FILE_TYPE';
    err.status = 415;
    throw err;
  }

  if (expectedMimeFromExt && expectedMimeFromExt !== detectedMime) {
    const err = new Error('File extension does not match actual file content.');
    err.code = 'MIME_MISMATCH';
    err.status = 400;
    throw err;
  }

  if (effectiveDeclared && effectiveDeclared !== 'application/octet-stream' && effectiveDeclared !== detectedMime) {
    const err = new Error('Declared MIME type does not match actual file content.');
    err.code = 'MIME_MISMATCH';
    err.status = 400;
    throw err;
  }

  return {
    mimeType: detectedMime,
    ext: ALLOWED_DOC_TYPES[detectedMime].ext,
    displayFilename: sanitizeDisplayFilename(originalFilename, ALLOWED_DOC_TYPES[detectedMime].ext),
    sizeBytes: buffer.length,
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
  };
}

// Pluggable storage driver (local_fs for MVP; interface ready for S3-compatible storage later).
function resolveSafePath(storageKey) {
  if (!/^[a-f0-9-]{36}\.(pdf|jpg|png)$/i.test(String(storageKey || ''))) {
    const err = new Error('Invalid storage key format.');
    err.code = 'INVALID_STORAGE_KEY';
    err.status = 400;
    throw err;
  }
  const root = path.resolve(config.storage.dir);
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root + path.sep)) {
    const err = new Error('Storage path traversal blocked.');
    err.code = 'INVALID_STORAGE_KEY';
    err.status = 400;
    throw err;
  }
  return resolved;
}

export async function ensureStorageReady() {
  await fsp.mkdir(config.storage.dir, { recursive: true });
}

export async function saveFile(buffer, ext) {
  if (config.storage.driver !== 'local_fs') {
    throw new Error(`Storage driver '${config.storage.driver}' is not implemented in this local MVP build.`);
  }
  await ensureStorageReady();
  const storageKey = `${crypto.randomUUID()}.${ext}`;
  const targetPath = resolveSafePath(storageKey);
  const tmpPath = `${targetPath}.tmp`;
  await fsp.writeFile(tmpPath, buffer, { mode: 0o600 });
  await fsp.rename(tmpPath, targetPath);
  return {
    storageKey,
    storageBackend: 'local_fs',
  };
}

export async function fileExists(storageKey) {
  try {
    const targetPath = resolveSafePath(storageKey);
    const stat = await fsp.stat(targetPath);
    return stat.isFile();
  } catch {
    return false;
  }
}

export function openReadStream(storageKey) {
  const targetPath = resolveSafePath(storageKey);
  return fs.createReadStream(targetPath);
}

export async function deleteFile(storageKey) {
  try {
    const targetPath = resolveSafePath(storageKey);
    await fsp.unlink(targetPath);
  } catch {
    // Ignore missing file on cleanup
  }
}

export function buildContentDisposition(filename, download = false) {
  const safeAscii = sanitizeDisplayFilename(filename).replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
  const mode = download ? 'attachment' : 'inline';
  return `${mode}; filename="${safeAscii}"`;
}
