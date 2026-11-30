import fs from 'node:fs';
import { Express, Request, Response } from 'express';
import { db, writeAuditLog } from './db.ts';
import {
  deleteClassroomMediaFile,
  resolveClassroomMediaFile,
  saveClassroomMediaDataUrl,
} from './mediaStorage.ts';
import {
  AuthenticatedRequest,
  requireAuth,
  requireRole,
} from './security.ts';

export const ALLOWED_MEDIA_CATEGORIES = [
  'Classroom Practice',
  'Computer Lab',
  'Student Activities',
  'Exams & Practical Tests',
  'Institution Exterior & Signboard',
  'Awards & Certificates',
  'Events & Seminars',
  'Success Stories',
  'Training Videos',
  'Student Projects',
  'Promotional',
] as const;

export const ALLOWED_MEDIA_SECTIONS = [
  'homepage',
  'gallery',
  'about',
  'facilities',
  'events',
] as const;

const DEFAULT_LAYOUT_CONFIG = {
  layout: 'grid' as 'grid' | 'bento' | 'showcase',
  showDates: true,
  showCaptions: true,
};

function getCustomCategories(): string[] {
  const row = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'gallery_custom_categories'")
    .get() as { value_json: string } | undefined;
  if (!row) return [];
  try {
    const parsed = JSON.parse(row.value_json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((c) => String(c || '').trim())
      .filter((c) => c.length >= 2 && c.length <= 60);
  } catch {
    return [];
  }
}

export function getAllGalleryCategories(): string[] {
  const custom = getCustomCategories();
  const dbCatsRows = db
    .prepare('SELECT DISTINCT category FROM classroom_media WHERE is_archived = 0')
    .all() as { category: string }[];
  const merged = new Set<string>([...ALLOWED_MEDIA_CATEGORIES, ...custom]);
  for (const r of dbCatsRows) {
    const c = String(r.category || '').trim();
    if (c) merged.add(c);
  }
  return Array.from(merged);
}

export function getGalleryLayoutConfig() {
  const row = db
    .prepare("SELECT value_json FROM cms_settings WHERE key = 'gallery_layout_config'")
    .get() as { value_json: string } | undefined;
  if (!row) return { ...DEFAULT_LAYOUT_CONFIG };
  try {
    const parsed = JSON.parse(row.value_json) as Record<string, unknown>;
    const layout =
      parsed.layout === 'bento' || parsed.layout === 'showcase' ? parsed.layout : 'grid';
    return {
      layout,
      showDates: parsed.showDates !== false,
      showCaptions: parsed.showCaptions !== false,
    };
  } catch {
    return { ...DEFAULT_LAYOUT_CONFIG };
  }
}

function normalizeMediaCategory(raw: unknown): string {
  const s = String(raw || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 60);
  if (s.length >= 2) return s;
  return 'Classroom Practice';
}

function normalizeTargetSections(raw: unknown, isFeaturedHome = true): string[] {
  let list: string[] = [];
  if (Array.isArray(raw)) {
    list = raw.map((x) => String(x).trim().toLowerCase());
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed.map((x) => String(x).trim().toLowerCase());
      }
    } catch {
      list = raw.split(',').map((x) => x.trim().toLowerCase());
    }
  }
  const clean = Array.from(
    new Set(
      list.filter((sec) => (ALLOWED_MEDIA_SECTIONS as readonly string[]).includes(sec)),
    ),
  );
  if (clean.length > 0) return clean;
  return isFeaturedHome ? ['homepage', 'gallery'] : ['gallery'];
}

function normalizeMediaDate(raw: unknown): string {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return new Date().toISOString().slice(0, 10);
}

export function mapClassroomMediaRow(row: Record<string, unknown>) {
  let targetSections: string[] = ['homepage', 'gallery'];
  try {
    const parsed = JSON.parse(String(row.target_sections_json || '[]'));
    if (Array.isArray(parsed) && parsed.length > 0) {
      targetSections = parsed.filter((s) =>
        (ALLOWED_MEDIA_SECTIONS as readonly string[]).includes(String(s)),
      );
    }
  } catch {
    targetSections = Boolean(row.is_featured_home) ? ['homepage', 'gallery'] : ['gallery'];
  }
  if (targetSections.length === 0) {
    targetSections = ['gallery'];
  }

  return {
    id: Number(row.id),
    mediaType: row.media_type === 'video' ? 'video' : 'image',
    titleBn: String(row.title_bn || ''),
    titleEn: String(row.title_en || ''),
    captionBn: String(row.caption_bn || ''),
    captionEn: String(row.caption_en || ''),
    description: String(row.description || ''),
    category: String(row.category || 'Classroom Practice'),
    mediaDate: String(row.media_date || String(row.created_at || '').slice(0, 10) || ''),
    targetSections,
    sourceKind: row.source_kind === 'asset' ? 'asset' : 'upload',
    storedFilename: String(row.stored_filename || ''),
    fileUrl: String(row.file_url || ''),
    thumbnailUrl: String(row.thumbnail_url || ''),
    mimeType: String(row.mime_type || ''),
    displayOrder: Number(row.display_order || 10),
    isFeaturedHome: Boolean(row.is_featured_home),
    isPublished: Boolean(row.is_published),
    isEnabled: row.is_enabled === undefined ? true : Boolean(row.is_enabled),
    isArchived: Boolean(row.is_archived),
    uploadedBy: String(row.uploaded_by || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export function getPublicClassroomMedia(opts?: {
  section?: string;
  category?: string;
  featuredOnly?: boolean;
}) {
  const rows = db
    .prepare(
      `SELECT * FROM classroom_media
       WHERE is_published = 1 AND is_enabled = 1 AND is_archived = 0
       ORDER BY is_featured_home DESC, display_order ASC, media_date DESC, id DESC`,
    )
    .all() as Record<string, unknown>[];
  let mapped = rows.map(mapClassroomMediaRow);
  if (opts?.section && opts.section !== 'ALL') {
    const sec = opts.section.toLowerCase();
    mapped = mapped.filter((m) => m.targetSections.includes(sec));
  }
  if (opts?.category && opts.category !== 'ALL') {
    mapped = mapped.filter((m) => m.category === opts.category);
  }
  if (opts?.featuredOnly) {
    mapped = mapped.filter((m) => m.isFeaturedHome);
  }
  return mapped;
}

export function registerClassroomMediaRoutes(app: Express): void {
  // Public classroom media listing
  app.get('/api/public/classroom-media', (req: Request, res: Response) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const section = typeof req.query.section === 'string' ? req.query.section.trim() : '';
    const featuredOnly = req.query.featured === '1' || req.query.featured === 'true';
    res.json({
      media: getPublicClassroomMedia({
        section: section || undefined,
        category: category || undefined,
        featuredOnly,
      }),
      categories: getAllGalleryCategories(),
      layoutConfig: getGalleryLayoutConfig(),
    });
  });

  // Public file streamer with HTTP Range support for videos (path-traversal confined)
  app.get('/api/media/classroom/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '').trim();
    const resolved = resolveClassroomMediaFile(filename);
    if (!resolved) {
      res.status(404).json({ error: 'Classroom media file not found.' });
      return;
    }

    const { filePath, mimeType, sizeBytes } = resolved;
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const range = req.headers.range;
    if (range && mimeType.startsWith('video/')) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = Math.max(0, parseInt(parts[0], 10) || 0);
      const end = parts[1] ? Math.min(sizeBytes - 1, parseInt(parts[1], 10)) : sizeBytes - 1;
      if (start >= sizeBytes || end < start) {
        res.status(416).setHeader('Content-Range', `bytes */${sizeBytes}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${sizeBytes}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(sizeBytes));
    fs.createReadStream(filePath).pipe(res);
  });

  // Admin: list all media (published, unpublished, disabled, archived) + categories + layout config
  app.get(
    '/api/admin/classroom-media',
    requireAuth,
    requireRole('super_admin'),
    (_req: AuthenticatedRequest, res: Response) => {
      const rows = db
        .prepare(
          `SELECT * FROM classroom_media
           ORDER BY is_archived ASC, is_featured_home DESC, display_order ASC, id DESC`,
        )
        .all() as Record<string, unknown>[];
      res.json({
        media: rows.map(mapClassroomMediaRow),
        categories: getAllGalleryCategories(),
        customCategories: getCustomCategories(),
        layoutConfig: getGalleryLayoutConfig(),
      });
    },
  );

  // Admin: create/delete custom gallery categories
  app.post(
    '/api/admin/classroom-media/categories',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const name = String(req.body?.name || '')
        .replace(/[<>]/g, '')
        .trim()
        .slice(0, 60);
      if (name.length < 2) {
        res.status(400).json({ error: 'Category name must be at least 2 characters.' });
        return;
      }
      const existing = getCustomCategories();
      if (
        !existing.some((c) => c.toLowerCase() === name.toLowerCase()) &&
        !(ALLOWED_MEDIA_CATEGORIES as readonly string[]).some(
          (c) => c.toLowerCase() === name.toLowerCase(),
        )
      ) {
        const next = [...existing, name];
        db.prepare(
          `INSERT INTO cms_settings (key, value_json, updated_at)
           VALUES ('gallery_custom_categories', ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
        ).run(JSON.stringify(next));
        writeAuditLog({
          actorId: req.user!.id,
          actorName: req.user!.fullName,
          actorRole: req.user!.role,
          action: 'GALLERY_CATEGORY_CREATED',
          targetType: 'classroom_media_category',
          targetId: name,
        });
      }
      res.status(201).json({
        ok: true,
        categories: getAllGalleryCategories(),
        customCategories: getCustomCategories(),
      });
    },
  );

  app.delete(
    '/api/admin/classroom-media/categories/:name',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const target = decodeURIComponent(String(req.params.name || '')).trim();
      const existing = getCustomCategories();
      const next = existing.filter((c) => c.toLowerCase() !== target.toLowerCase());
      db.prepare(
        `INSERT INTO cms_settings (key, value_json, updated_at)
         VALUES ('gallery_custom_categories', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
      ).run(JSON.stringify(next));
      res.json({
        ok: true,
        categories: getAllGalleryCategories(),
        customCategories: next,
      });
    },
  );

  // Admin: update homepage/gallery display layout
  app.put(
    '/api/admin/classroom-media/layout',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const body = req.body || {};
      const nextConfig = {
        layout:
          body.layout === 'bento' || body.layout === 'showcase' ? body.layout : 'grid',
        showDates: body.showDates !== false,
        showCaptions: body.showCaptions !== false,
      };
      db.prepare(
        `INSERT INTO cms_settings (key, value_json, updated_at)
         VALUES ('gallery_layout_config', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`,
      ).run(JSON.stringify(nextConfig));
      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'GALLERY_LAYOUT_UPDATED',
        targetType: 'cms_settings',
        targetId: 'gallery_layout_config',
        details: JSON.stringify(nextConfig),
      });
      res.json({ ok: true, layoutConfig: nextConfig });
    },
  );

  // Admin: batch multi-photo upload
  app.post(
    '/api/admin/classroom-media/batch',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const { items } = req.body || {};
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Provide at least 1 photo in batch upload.' });
        return;
      }
      if (items.length > 15) {
        res.status(400).json({ error: 'Maximum 15 photos allowed per batch upload.' });
        return;
      }

      const storedFiles: string[] = [];
      const createdIds: number[] = [];

      try {
        db.exec('BEGIN');
        const insertStmt = db.prepare(
          `INSERT INTO classroom_media (
             media_type, title_bn, title_en, caption_bn, caption_en, description,
             category, media_date, target_sections_json, source_kind, stored_filename, stored_thumb_filename,
             file_url, thumbnail_url, mime_type, display_order,
             is_featured_home, is_published, is_enabled, is_archived, uploaded_by,
             created_at, updated_at
           ) VALUES ('image', ?, ?, ?, ?, ?, ?, ?, ?, 'upload', ?, '', ?, '', ?, ?, ?, ?, ?, 0, ?, datetime('now'), datetime('now'))`,
        );

        items.forEach((rawItem: Record<string, unknown>, idx: number) => {
          const stored = saveClassroomMediaDataUrl('image', rawItem?.dataUrl);
          storedFiles.push(stored.filename);
          const titleEn =
            String(rawItem?.titleEn || rawItem?.titleBn || `ONNOROKOM IT Photo #${idx + 1}`).trim();
          const titleBn = String(rawItem?.titleBn || titleEn).trim();
          const featured = Boolean(rawItem?.isFeaturedHome ?? true);
          const targetSections = normalizeTargetSections(rawItem?.targetSections, featured);
          const cleanCat = normalizeMediaCategory(rawItem?.category);
          const mediaDate = normalizeMediaDate(rawItem?.mediaDate);
          const orderNum = Number.isFinite(Number(rawItem?.displayOrder))
            ? Number(rawItem?.displayOrder)
            : 10 + idx;

          const info = insertStmt.run(
            titleBn,
            titleEn,
            String(rawItem?.captionBn || '').trim(),
            String(rawItem?.captionEn || '').trim(),
            String(rawItem?.description || '').trim(),
            cleanCat,
            mediaDate,
            JSON.stringify(targetSections),
            stored.filename,
            `/api/media/classroom/${stored.filename}`,
            stored.mimeType,
            orderNum,
            featured ? 1 : 0,
            rawItem?.isPublished === false ? 0 : 1,
            rawItem?.isEnabled === false ? 0 : 1,
            req.user!.fullName,
          );
          createdIds.push(Number(info.lastInsertRowid));
        });
        db.exec('COMMIT');
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore
        }
        storedFiles.forEach((f) => deleteClassroomMediaFile(f));
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Batch photo upload failed.',
        });
        return;
      }

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'CLASSROOM_MEDIA_BATCH_UPLOADED',
        targetType: 'classroom_media',
        targetId: createdIds.join(','),
        details: `Uploaded ${createdIds.length} photos`,
      });

      const placeholders = createdIds.map(() => '?').join(',');
      const createdRows = db
        .prepare(`SELECT * FROM classroom_media WHERE id IN (${placeholders}) ORDER BY id ASC`)
        .all(...createdIds) as Record<string, unknown>[];

      res.status(201).json({
        ok: true,
        count: createdRows.length,
        items: createdRows.map(mapClassroomMediaRow),
      });
    },
  );

  // Admin: upload new classroom photo or video
  app.post(
    '/api/admin/classroom-media',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const {
        mediaType,
        dataUrl,
        thumbnailDataUrl,
        titleBn,
        titleEn,
        captionBn,
        captionEn,
        description,
        category,
        mediaDate,
        targetSections,
        displayOrder,
        isFeaturedHome,
        isPublished,
        isEnabled,
      } = req.body || {};

      const cleanType: 'image' | 'video' = mediaType === 'video' ? 'video' : 'image';
      const cleanTitleEn = String(titleEn || titleBn || '').trim();
      const cleanTitleBn = String(titleBn || titleEn || '').trim();
      if (!cleanTitleEn) {
        res.status(400).json({ error: 'Media title is required.' });
        return;
      }

      let stored: { filename: string; mimeType: string; sizeBytes: number };
      try {
        stored = saveClassroomMediaDataUrl(cleanType, dataUrl);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid media upload.' });
        return;
      }

      let thumbnailUrl = '';
      let storedThumbFilename = '';
      if (cleanType === 'video' && thumbnailDataUrl) {
        try {
          const thumb = saveClassroomMediaDataUrl('image', thumbnailDataUrl);
          storedThumbFilename = thumb.filename;
          thumbnailUrl = `/api/media/classroom/${thumb.filename}`;
        } catch (err) {
          deleteClassroomMediaFile(stored.filename);
          res.status(400).json({
            error: err instanceof Error ? `Thumbnail invalid: ${err.message}` : 'Invalid video thumbnail.',
          });
          return;
        }
      }

      const fileUrl = `/api/media/classroom/${stored.filename}`;
      const cleanCat = normalizeMediaCategory(category);
      const cleanDate = normalizeMediaDate(mediaDate);
      const featuredFlag = Boolean(isFeaturedHome);
      const cleanSections = normalizeTargetSections(targetSections, featuredFlag);
      const orderNum = Number.isFinite(Number(displayOrder)) ? Number(displayOrder) : 10;

      const info = db
        .prepare(
          `INSERT INTO classroom_media (
             media_type, title_bn, title_en, caption_bn, caption_en, description,
             category, media_date, target_sections_json, source_kind, stored_filename, stored_thumb_filename,
             file_url, thumbnail_url, mime_type, display_order,
             is_featured_home, is_published, is_enabled, is_archived, uploaded_by,
             created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'upload', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, datetime('now'), datetime('now'))`,
        )
        .run(
          cleanType,
          cleanTitleBn,
          cleanTitleEn,
          String(captionBn || '').trim(),
          String(captionEn || '').trim(),
          String(description || '').trim(),
          cleanCat,
          cleanDate,
          JSON.stringify(cleanSections),
          stored.filename,
          storedThumbFilename,
          fileUrl,
          thumbnailUrl,
          stored.mimeType,
          orderNum,
          featuredFlag ? 1 : 0,
          isPublished === false ? 0 : 1,
          isEnabled === false ? 0 : 1,
          req.user!.fullName,
        );

      const created = db
        .prepare('SELECT * FROM classroom_media WHERE id = ?')
        .get(info.lastInsertRowid) as Record<string, unknown>;

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'CLASSROOM_MEDIA_UPLOADED',
        targetType: 'classroom_media',
        targetId: String(info.lastInsertRowid),
        details: `${cleanType}: ${cleanTitleEn} (${cleanCat}) [${cleanSections.join(',')}]`,
      });

      res.status(201).json({ ok: true, item: mapClassroomMediaRow(created) });
    },
  );

  // Admin: update metadata, sections, enable/publish, or replace existing photo/video file
  app.put(
    '/api/admin/classroom-media/:id',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db
        .prepare('SELECT * FROM classroom_media WHERE id = ?')
        .get(id) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Classroom media item not found.' });
        return;
      }

      const body = req.body || {};
      const nextType: 'image' | 'video' =
        body.mediaType === 'video'
          ? 'video'
          : body.mediaType === 'image'
            ? 'image'
            : existing.media_type === 'video'
              ? 'video'
              : 'image';

      let nextSourceKind = String(existing.source_kind || 'upload');
      let nextStoredFilename = String(existing.stored_filename || '');
      let nextFileUrl = String(existing.file_url || '');
      let nextMimeType = String(existing.mime_type || '');
      let nextThumbUrl = String(existing.thumbnail_url || '');
      let nextStoredThumb = String(existing.stored_thumb_filename || '');

      if (body.replaceDataUrl) {
        try {
          const replaced = saveClassroomMediaDataUrl(nextType, body.replaceDataUrl);
          if (nextSourceKind === 'upload' && nextStoredFilename) {
            deleteClassroomMediaFile(nextStoredFilename);
          }
          nextSourceKind = 'upload';
          nextStoredFilename = replaced.filename;
          nextFileUrl = `/api/media/classroom/${replaced.filename}`;
          nextMimeType = replaced.mimeType;
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid replacement file.' });
          return;
        }
      }

      if (body.thumbnailDataUrl) {
        try {
          const thumb = saveClassroomMediaDataUrl('image', body.thumbnailDataUrl);
          if (nextStoredThumb) {
            deleteClassroomMediaFile(nextStoredThumb);
          }
          nextStoredThumb = thumb.filename;
          nextThumbUrl = `/api/media/classroom/${thumb.filename}`;
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid thumbnail image.' });
          return;
        }
      }

      const cleanTitleEn =
        body.titleEn !== undefined ? String(body.titleEn).trim() : String(existing.title_en || '');
      const cleanTitleBn =
        body.titleBn !== undefined ? String(body.titleBn).trim() : String(existing.title_bn || '');
      if (!cleanTitleEn && !cleanTitleBn) {
        res.status(400).json({ error: 'Title cannot be empty.' });
        return;
      }

      const cleanCapBn =
        body.captionBn !== undefined ? String(body.captionBn).trim() : String(existing.caption_bn || '');
      const cleanCapEn =
        body.captionEn !== undefined ? String(body.captionEn).trim() : String(existing.caption_en || '');
      const cleanDesc =
        body.description !== undefined ? String(body.description).trim() : String(existing.description || '');
      const cleanCat =
        body.category !== undefined ? normalizeMediaCategory(body.category) : String(existing.category);
      const cleanDate =
        body.mediaDate !== undefined
          ? normalizeMediaDate(body.mediaDate)
          : String(existing.media_date || String(existing.created_at || '').slice(0, 10));
      const orderNum =
        body.displayOrder !== undefined && Number.isFinite(Number(body.displayOrder))
          ? Number(body.displayOrder)
          : Number(existing.display_order || 10);
      const nextFeatured =
        body.isFeaturedHome !== undefined
          ? body.isFeaturedHome
            ? 1
            : 0
          : Number(existing.is_featured_home);
      const nextPublished =
        body.isPublished !== undefined
          ? body.isPublished
            ? 1
            : 0
          : Number(existing.is_published);
      const nextEnabled =
        body.isEnabled !== undefined
          ? body.isEnabled
            ? 1
            : 0
          : existing.is_enabled === undefined
            ? 1
            : Number(existing.is_enabled);
      const cleanSections =
        body.targetSections !== undefined
          ? normalizeTargetSections(body.targetSections, Boolean(nextFeatured))
          : normalizeTargetSections(existing.target_sections_json, Boolean(nextFeatured));

      db.prepare(
        `UPDATE classroom_media
         SET media_type = ?, title_bn = ?, title_en = ?, caption_bn = ?, caption_en = ?,
             description = ?, category = ?, media_date = ?, target_sections_json = ?,
             source_kind = ?, stored_filename = ?,
             stored_thumb_filename = ?, file_url = ?, thumbnail_url = ?, mime_type = ?,
             display_order = ?, is_featured_home = ?, is_published = ?, is_enabled = ?,
             updated_at = datetime('now')
         WHERE id = ?`,
      ).run(
        nextType,
        cleanTitleBn || cleanTitleEn,
        cleanTitleEn || cleanTitleBn,
        cleanCapBn,
        cleanCapEn,
        cleanDesc,
        cleanCat,
        cleanDate,
        JSON.stringify(cleanSections),
        nextSourceKind,
        nextStoredFilename,
        nextStoredThumb,
        nextFileUrl,
        nextThumbUrl,
        nextMimeType,
        orderNum,
        nextFeatured,
        nextPublished,
        nextEnabled,
        id,
      );

      const updated = db
        .prepare('SELECT * FROM classroom_media WHERE id = ?')
        .get(id) as Record<string, unknown>;

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: body.replaceDataUrl ? 'CLASSROOM_MEDIA_REPLACED' : 'CLASSROOM_MEDIA_UPDATED',
        targetType: 'classroom_media',
        targetId: String(id),
        details: `${cleanTitleEn} (published=${nextPublished}, enabled=${nextEnabled}, featured=${nextFeatured}, order=${orderNum}, sections=${cleanSections.join(',')})`,
      });

      res.json({ ok: true, item: mapClassroomMediaRow(updated) });
    },
  );

  // Admin: archive / restore
  app.put(
    '/api/admin/classroom-media/:id/archive',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db
        .prepare('SELECT id, title_en FROM classroom_media WHERE id = ?')
        .get(id) as { id: number; title_en: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Classroom media item not found.' });
        return;
      }
      db.prepare("UPDATE classroom_media SET is_archived = 1, updated_at = datetime('now') WHERE id = ?").run(id);
      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'CLASSROOM_MEDIA_ARCHIVED',
        targetType: 'classroom_media',
        targetId: String(id),
        details: existing.title_en,
      });
      res.json({ ok: true });
    },
  );

  app.put(
    '/api/admin/classroom-media/:id/restore',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db
        .prepare('SELECT id, title_en FROM classroom_media WHERE id = ?')
        .get(id) as { id: number; title_en: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Classroom media item not found.' });
        return;
      }
      db.prepare("UPDATE classroom_media SET is_archived = 0, updated_at = datetime('now') WHERE id = ?").run(id);
      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'CLASSROOM_MEDIA_RESTORED',
        targetType: 'classroom_media',
        targetId: String(id),
        details: existing.title_en,
      });
      res.json({ ok: true });
    },
  );

  // Admin: permanently delete media item
  app.delete(
    '/api/admin/classroom-media/:id',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db
        .prepare('SELECT id, title_en, source_kind, stored_filename, stored_thumb_filename FROM classroom_media WHERE id = ?')
        .get(id) as
        | {
            id: number;
            title_en: string;
            source_kind: string;
            stored_filename: string;
            stored_thumb_filename: string;
          }
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Classroom media item not found.' });
        return;
      }
      db.prepare('DELETE FROM classroom_media WHERE id = ?').run(id);
      if (existing.source_kind === 'upload' && existing.stored_filename) {
        deleteClassroomMediaFile(existing.stored_filename);
      }
      if (existing.stored_thumb_filename) {
        deleteClassroomMediaFile(existing.stored_thumb_filename);
      }

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'CLASSROOM_MEDIA_DELETED',
        targetType: 'classroom_media',
        targetId: String(id),
        details: existing.title_en,
      });

      res.json({ ok: true });
    },
  );
}
