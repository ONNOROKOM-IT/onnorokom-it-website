import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseAndValidateImageDataUrl } from './photoStorage.ts';

const storageBase = process.env.STORAGE_DIR
  ? path.resolve(process.env.STORAGE_DIR)
  : path.resolve(process.cwd(), 'storage');
export const LINK_ICONS_DIR = path.join(storageBase, 'link_icons');
export const CLASSROOM_MEDIA_DIR = path.join(storageBase, 'classroom_media');

for (const dir of [LINK_ICONS_DIR, CLASSROOM_MEDIA_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB for classroom videos

function confineDirPath(baseDir: string, filename: string): string {
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    throw new Error('Invalid media filename.');
  }
  const resolved = path.resolve(baseDir, filename);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Path traversal blocked.');
  }
  return resolved;
}

export function saveLinkIconDataUrl(dataUrl: unknown): {
  filename: string;
  mimeType: string;
  sizeBytes: number;
} {
  const parsed = parseAndValidateImageDataUrl(dataUrl);
  if (parsed.buffer.length > 2 * 1024 * 1024) {
    throw new Error('Link icon exceeds 2 MB limit.');
  }
  const filename = `link-icon-${crypto.randomUUID()}.${parsed.ext}`;
  const filePath = confineDirPath(LINK_ICONS_DIR, filename);
  fs.writeFileSync(filePath, parsed.buffer);
  return {
    filename,
    mimeType: parsed.mimeType,
    sizeBytes: parsed.buffer.length,
  };
}

export function readLinkIconFile(filename: string): { buffer: Buffer; mimeType: string } | null {
  try {
    const filePath = confineDirPath(LINK_ICONS_DIR, filename);
    if (!fs.existsSync(filePath)) return null;
    const ext = path.extname(filename).toLowerCase();
    const mimeType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { buffer: fs.readFileSync(filePath), mimeType };
  } catch {
    return null;
  }
}

export function deleteLinkIconFile(filename: string): void {
  try {
    if (!filename) return;
    const filePath = confineDirPath(LINK_ICONS_DIR, filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup failure
  }
}

function detectVideoMimeByMagicBytes(buf: Buffer): { mimeType: 'video/mp4' | 'video/webm'; ext: 'mp4' | 'webm' } | null {
  if (buf.length < 16) return null;
  // MP4 / ISO BMFF: bytes 4..8 === 'ftyp'
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { mimeType: 'video/mp4', ext: 'mp4' };
  }
  // WebM / EBML: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { mimeType: 'video/webm', ext: 'webm' };
  }
  return null;
}

export function saveClassroomMediaDataUrl(
  mediaType: 'image' | 'video',
  dataUrl: unknown,
): {
  filename: string;
  mimeType: string;
  sizeBytes: number;
} {
  if (mediaType === 'image') {
    const parsed = parseAndValidateImageDataUrl(dataUrl);
    const filename = `classroom-${crypto.randomUUID()}.${parsed.ext}`;
    const filePath = confineDirPath(CLASSROOM_MEDIA_DIR, filename);
    fs.writeFileSync(filePath, parsed.buffer);
    return {
      filename,
      mimeType: parsed.mimeType,
      sizeBytes: parsed.buffer.length,
    };
  }

  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:video/')) {
    throw new Error('Invalid video format. Upload an MP4 or WebM video.');
  }
  const match = dataUrl.match(/^data:(video\/(?:mp4|webm));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new Error('Unsupported video encoding. Only MP4 and WebM are permitted.');
  }
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (buffer.length < 256) {
    throw new Error('Uploaded video appears empty or corrupted.');
  }
  if (buffer.length > MAX_VIDEO_BYTES) {
    throw new Error('Video exceeds 25 MB maximum upload size.');
  }
  const detected = detectVideoMimeByMagicBytes(buffer);
  if (!detected) {
    throw new Error('File signature does not match a valid MP4 or WebM video.');
  }
  const filename = `classroom-vid-${crypto.randomUUID()}.${detected.ext}`;
  const filePath = confineDirPath(CLASSROOM_MEDIA_DIR, filename);
  fs.writeFileSync(filePath, buffer);
  return {
    filename,
    mimeType: detected.mimeType,
    sizeBytes: buffer.length,
  };
}

export function resolveClassroomMediaFile(filename: string): { filePath: string; mimeType: string; sizeBytes: number } | null {
  try {
    const filePath = confineDirPath(CLASSROOM_MEDIA_DIR, filename);
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    const ext = path.extname(filename).toLowerCase();
    const mimeType =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.mp4'
            ? 'video/mp4'
            : ext === '.webm'
              ? 'video/webm'
              : 'image/jpeg';
    return { filePath, mimeType, sizeBytes: stat.size };
  } catch {
    return null;
  }
}

export function deleteClassroomMediaFile(filename: string): void {
  try {
    if (!filename) return;
    const filePath = confineDirPath(CLASSROOM_MEDIA_DIR, filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup failure
  }
}
