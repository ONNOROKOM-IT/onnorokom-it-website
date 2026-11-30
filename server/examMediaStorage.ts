import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const storageBase = process.env.STORAGE_DIR
  ? path.resolve(process.env.STORAGE_DIR)
  : path.resolve(process.cwd(), 'storage');
export const EXAM_MEDIA_ROOT = path.join(storageBase, 'exam_media');

if (!fs.existsSync(EXAM_MEDIA_ROOT)) {
  fs.mkdirSync(EXAM_MEDIA_ROOT, { recursive: true });
}

const MAX_EXAM_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export interface ParsedExamImage {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'jpg' | 'png' | 'webp';
}

function detectImageMime(buf: Buffer): ParsedExamImage['mimeType'] | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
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
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function parseExamImageDataUrl(dataUrl: unknown): ParsedExamImage {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw new Error('Invalid image format. Upload a PNG, JPG, JPEG, or WebP image.');
  }
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new Error('Unsupported image encoding. Only PNG, JPG, JPEG, and WebP are permitted.');
  }

  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (buffer.length < 32) {
    throw new Error('Uploaded image appears empty or corrupted.');
  }
  if (buffer.length > MAX_EXAM_IMAGE_BYTES) {
    throw new Error('Image exceeds 4 MB maximum file size.');
  }

  const detectedMime = detectImageMime(buffer);
  if (!detectedMime) {
    throw new Error('Image magic bytes do not match a valid PNG, JPG, or WebP file.');
  }

  const ext: ParsedExamImage['ext'] =
    detectedMime === 'image/png' ? 'png' : detectedMime === 'image/webp' ? 'webp' : 'jpg';

  return { buffer, mimeType: detectedMime, ext };
}

export function confineExamMediaPath(filename: string): string {
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    throw new Error('Invalid exam media filename.');
  }
  const resolved = path.resolve(EXAM_MEDIA_ROOT, filename);
  if (!resolved.startsWith(EXAM_MEDIA_ROOT + path.sep)) {
    throw new Error('Path traversal blocked.');
  }
  return resolved;
}

export function saveExamMediaImage(dataUrl: unknown): {
  mediaUuid: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
} {
  const parsed = parseExamImageDataUrl(dataUrl);
  const mediaUuid = crypto.randomUUID();
  const fileName = `${mediaUuid}.${parsed.ext}`;
  const fullPath = confineExamMediaPath(fileName);
  fs.writeFileSync(fullPath, parsed.buffer);
  return {
    mediaUuid,
    fileName,
    mimeType: parsed.mimeType,
    sizeBytes: parsed.buffer.length,
  };
}

export function readExamMediaFile(fileName: string): Buffer | null {
  try {
    const fullPath = confineExamMediaPath(fileName);
    if (!fs.existsSync(fullPath)) return null;
    return fs.readFileSync(fullPath);
  } catch {
    return null;
  }
}

export function sanitizeExamImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\/api\/exam-media\/[a-zA-Z0-9-]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    // Enforce max size even on inline data URIs
    parseExamImageDataUrl(trimmed);
    return trimmed;
  }
  throw new Error('Exam image URL must be an uploaded /api/exam-media asset or valid PNG/JPG/WebP image.');
}
