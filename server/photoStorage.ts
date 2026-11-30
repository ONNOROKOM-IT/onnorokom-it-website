import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const storageBase = process.env.STORAGE_DIR
  ? path.resolve(process.env.STORAGE_DIR)
  : path.resolve(process.cwd(), 'storage');
export const PHOTO_STORAGE_ROOT = path.join(storageBase, 'student_photos');

if (!fs.existsSync(PHOTO_STORAGE_ROOT)) {
  fs.mkdirSync(PHOTO_STORAGE_ROOT, { recursive: true });
}

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ParsedImagePayload {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'jpg' | 'png' | 'webp';
}

function detectMimeByMagicBytes(buf: Buffer): ParsedImagePayload['mimeType'] | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function parseAndValidateImageDataUrl(dataUrl: unknown): ParsedImagePayload {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw new Error('Invalid photograph format. Upload a JPG, JPEG, PNG, or WebP image.');
  }
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new Error('Unsupported photograph encoding. Only JPG, JPEG, PNG, and WebP are permitted.');
  }

  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');

  if (buffer.length < 128) {
    throw new Error('Uploaded photograph appears empty or corrupted.');
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    throw new Error('Photograph exceeds 5 MB maximum allowed file size.');
  }

  const detectedMime = detectMimeByMagicBytes(buffer);
  if (!detectedMime) {
    throw new Error('File signature does not match a valid JPG, PNG, or WebP image.');
  }

  const ext: ParsedImagePayload['ext'] =
    detectedMime === 'image/png' ? 'png' : detectedMime === 'image/webp' ? 'webp' : 'jpg';

  return {
    buffer,
    mimeType: detectedMime,
    ext,
  };
}

export function confineStoragePath(filename: string): string {
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    throw new Error('Invalid storage filename.');
  }
  const resolved = path.resolve(PHOTO_STORAGE_ROOT, filename);
  if (!resolved.startsWith(PHOTO_STORAGE_ROOT + path.sep)) {
    throw new Error('Path traversal blocked.');
  }
  return resolved;
}

export function saveStudentPhotoPair(params: {
  croppedDataUrl: unknown;
  originalDataUrl?: unknown;
}): {
  photoUuid: string;
  originalFilename: string;
  croppedFilename: string;
  mimeType: string;
  fileSize: number;
} {
  const cropped = parseAndValidateImageDataUrl(params.croppedDataUrl);
  const original = params.originalDataUrl
    ? parseAndValidateImageDataUrl(params.originalDataUrl)
    : cropped;

  const photoUuid = crypto.randomUUID();
  const originalFilename = `${photoUuid}-original.${original.ext}`;
  const croppedFilename = `${photoUuid}-portrait.${cropped.ext}`;

  const origPath = confineStoragePath(originalFilename);
  const cropPath = confineStoragePath(croppedFilename);

  fs.writeFileSync(origPath, original.buffer);
  fs.writeFileSync(cropPath, cropped.buffer);

  return {
    photoUuid,
    originalFilename,
    croppedFilename,
    mimeType: cropped.mimeType,
    fileSize: cropped.buffer.length,
  };
}

export function readStoredPhotoFile(filename: string): Buffer | null {
  try {
    const filePath = confineStoragePath(filename);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath);
  } catch {
    return null;
  }
}
