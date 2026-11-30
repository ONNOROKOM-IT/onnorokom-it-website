import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseAndValidateImageDataUrl } from './photoStorage.ts';

const storageBase = process.env.STORAGE_DIR
  ? path.resolve(process.env.STORAGE_DIR)
  : path.resolve(process.cwd(), 'storage');
export const ROUTINE_ASSETS_ROOT = path.join(storageBase, 'routine_assets');

if (!fs.existsSync(ROUTINE_ASSETS_ROOT)) {
  fs.mkdirSync(ROUTINE_ASSETS_ROOT, { recursive: true });
}

const MAX_DOC_BYTES = 10 * 1024 * 1024; // 10 MB

export function confineRoutineAssetPath(filename: string): string {
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    throw new Error('Invalid storage filename.');
  }
  const resolved = path.resolve(ROUTINE_ASSETS_ROOT, filename);
  if (!resolved.startsWith(ROUTINE_ASSETS_ROOT + path.sep)) {
    throw new Error('Path traversal blocked.');
  }
  return resolved;
}

export function saveRoutinePhotoAsset(dataUrl: unknown): {
  storedFilename: string;
  mimeType: string;
  fileSize: number;
} {
  const parsed = parseAndValidateImageDataUrl(dataUrl);
  const storedFilename = `${crypto.randomUUID()}-class.${parsed.ext}`;
  const filePath = confineRoutineAssetPath(storedFilename);
  fs.writeFileSync(filePath, parsed.buffer);
  return {
    storedFilename,
    mimeType: parsed.mimeType,
    fileSize: parsed.buffer.length,
  };
}

const ALLOWED_DOC_MIMES: Record<
  string,
  { ext: string; canonicalMime: string; magic?: 'pdf' | 'zip' | 'text' }
> = {
  'application/pdf': { ext: 'pdf', canonicalMime: 'application/pdf', magic: 'pdf' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: 'docx',
    canonicalMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    magic: 'zip',
  },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    ext: 'xlsx',
    canonicalMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    magic: 'zip',
  },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    ext: 'pptx',
    canonicalMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    magic: 'zip',
  },
  'text/plain': { ext: 'txt', canonicalMime: 'text/plain; charset=utf-8', magic: 'text' },
  'text/csv': { ext: 'csv', canonicalMime: 'text/csv; charset=utf-8', magic: 'text' },
};

export function saveRoutineDocumentAsset(dataUrl: unknown): {
  storedFilename: string;
  mimeType: string;
  fileSize: number;
} {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw new Error('Invalid document upload payload.');
  }
  const match = dataUrl.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new Error('Unsupported document encoding. Use PDF, DOCX, XLSX, PPTX, TXT, or CSV.');
  }
  const rawMime = match[1].toLowerCase().trim();
  const spec = ALLOWED_DOC_MIMES[rawMime];
  if (!spec) {
    throw new Error('Permitted document types: PDF, DOCX, XLSX, PPTX, TXT, CSV.');
  }

  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (buffer.length < 4) {
    throw new Error('Uploaded document appears empty.');
  }
  if (buffer.length > MAX_DOC_BYTES) {
    throw new Error('Document exceeds 10 MB maximum file size.');
  }

  if (spec.magic === 'pdf') {
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new Error('File signature does not match a valid PDF document.');
    }
  } else if (spec.magic === 'zip') {
    // OOXML (.docx/.xlsx/.pptx) starts with PK\x03\x04
    if (!(buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04)) {
      throw new Error('File signature does not match a valid Office Open XML document.');
    }
  } else if (spec.magic === 'text') {
    if (buffer.includes(0)) {
      throw new Error('Invalid binary bytes in text/CSV file.');
    }
  }

  const storedFilename = `${crypto.randomUUID()}-doc.${spec.ext}`;
  const filePath = confineRoutineAssetPath(storedFilename);
  fs.writeFileSync(filePath, buffer);
  return {
    storedFilename,
    mimeType: spec.canonicalMime,
    fileSize: buffer.length,
  };
}

export function validateExternalVideoUrl(rawUrl: unknown): string {
  const clean = String(rawUrl || '').trim();
  if (!clean) {
    throw new Error('Video URL is required.');
  }
  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    throw new Error('Invalid video URL format.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// video links are allowed.');
  }
  return parsed.toString();
}

export function readRoutineAssetFile(filename: string): Buffer | null {
  try {
    const filePath = confineRoutineAssetPath(filename);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath);
  } catch {
    return null;
  }
}
