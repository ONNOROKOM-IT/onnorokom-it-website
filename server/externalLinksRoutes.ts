import { Express, Request, Response } from 'express';
import { db, writeAuditLog } from './db.ts';
import {
  AuthenticatedRequest,
  requireAuth,
  requireRole,
} from './security.ts';
import {
  deleteLinkIconFile,
  readLinkIconFile,
  saveLinkIconDataUrl,
} from './mediaStorage.ts';

export const ALLOWED_LINK_LOCATIONS = [
  'homepage',
  'student_dashboard',
  'learning_resources',
  'practice_tools',
  'footer',
  'useful_links',
] as const;

export const ALLOWED_LUCIDE_ICONS = [
  'mouse_keyboard',
  'globe',
  'book',
  'video',
  'laptop',
  'link',
] as const;

export function sanitizeExternalLinkUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') {
    throw new Error('URL is required.');
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('URL cannot be empty.');
  }
  if (/[\x00-\x1f\x7f\s]/.test(trimmed)) {
    throw new Error('URL contains invalid whitespace or control characters.');
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    throw new Error('Unsafe URL protocol rejected.');
  }

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) {
      throw new Error('Protocol-relative URLs are not allowed.');
    }
    return trimmed;
  }

  if (trimmed.startsWith('#')) {
    if (!/^#[a-zA-Z0-9/_-]+$/.test(trimmed)) {
      throw new Error('Invalid anchor hash URL.');
    }
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Enter a valid https://, http://, or internal /path URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only https:// or http:// external URLs are allowed.');
  }
  if (!parsed.hostname) {
    throw new Error('URL must include a valid domain name.');
  }

  return parsed.toString();
}

function normalizeLocations(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ['homepage', 'useful_links'];
  const valid = raw
    .map((item) => String(item || '').trim())
    .filter((item): item is (typeof ALLOWED_LINK_LOCATIONS)[number] =>
      (ALLOWED_LINK_LOCATIONS as readonly string[]).includes(item),
    );
  return Array.from(new Set(valid));
}

export function mapExternalLinkRow(row: Record<string, unknown>) {
  let locations: string[] = [];
  try {
    const parsed = JSON.parse(String(row.locations_json || '[]'));
    locations = Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    locations = [];
  }
  const iconType = row.icon_type === 'image' ? 'image' : 'lucide';
  const iconValue = String(row.icon_value || 'globe');
  return {
    id: Number(row.id),
    title: String(row.title || ''),
    url: String(row.url || ''),
    description: String(row.description || ''),
    iconType,
    iconValue,
    iconImageUrl: iconType === 'image' && iconValue ? `/api/media/link-icons/${iconValue}` : '',
    category: String(row.category || 'Learning Resources'),
    locations,
    displayOrder: Number(row.display_order || 0),
    isEnabled: Boolean(row.is_enabled),
    isPinned: Boolean(row.is_pinned),
    openInNewTab: Boolean(row.open_in_new_tab),
    isArchived: Boolean(row.is_archived),
    archivedAt: String(row.archived_at || ''),
    createdBy: String(row.created_by || ''),
    updatedBy: String(row.updated_by || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export function getPublicExternalLinks(locationFilter?: string) {
  const rows = db
    .prepare(
      `SELECT * FROM external_links
       WHERE is_enabled = 1 AND is_archived = 0
       ORDER BY is_pinned DESC, display_order ASC, id ASC`,
    )
    .all() as Record<string, unknown>[];
  const mapped = rows.map(mapExternalLinkRow);
  if (!locationFilter) return mapped;
  return mapped.filter((item) => item.locations.includes(locationFilter));
}

export function registerExternalLinksRoutes(app: Express): void {
  // Public endpoint for external links
  app.get('/api/public/external-links', (req: Request, res: Response) => {
    const location = typeof req.query.location === 'string' ? req.query.location.trim() : '';
    res.json({ links: getPublicExternalLinks(location || undefined) });
  });

  // Public icon file streamer (path-traversal confined)
  app.get('/api/media/link-icons/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '').trim();
    const file = readLinkIconFile(filename);
    if (!file) {
      res.status(404).json({ error: 'Link icon not found.' });
      return;
    }
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  });

  // Admin: list all links (active, disabled, archived)
  app.get(
    '/api/admin/external-links',
    requireAuth,
    requireRole('super_admin'),
    (_req: AuthenticatedRequest, res: Response) => {
      const rows = db
        .prepare(
          `SELECT * FROM external_links
           ORDER BY is_archived ASC, is_pinned DESC, display_order ASC, id ASC`,
        )
        .all() as Record<string, unknown>[];
      res.json({ links: rows.map(mapExternalLinkRow) });
    },
  );

  // Admin: create link
  app.post(
    '/api/admin/external-links',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const {
        title,
        url,
        description,
        category,
        locations,
        displayOrder,
        isEnabled,
        isPinned,
        openInNewTab,
        iconType,
        iconValue,
        iconImageDataUrl,
      } = req.body || {};

      const cleanTitle = String(title || '').trim();
      if (!cleanTitle || cleanTitle.length < 2) {
        res.status(400).json({ error: 'Link title is required (min 2 characters).' });
        return;
      }

      let safeUrl = '';
      try {
        safeUrl = sanitizeExternalLinkUrl(url);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid URL.' });
        return;
      }

      let finalIconType: 'lucide' | 'image' = 'lucide';
      let finalIconValue = (ALLOWED_LUCIDE_ICONS as readonly string[]).includes(String(iconValue || ''))
        ? String(iconValue)
        : 'globe';

      if (iconType === 'image' && iconImageDataUrl) {
        try {
          const saved = saveLinkIconDataUrl(iconImageDataUrl);
          finalIconType = 'image';
          finalIconValue = saved.filename;
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid icon image.' });
          return;
        }
      }

      const cleanCategory = String(category || 'Computer Practice / Learning Tools').trim() || 'Learning Resources';
      const cleanLocations = normalizeLocations(locations);
      const orderNum = Number.isFinite(Number(displayOrder)) ? Number(displayOrder) : 10;

      const info = db
        .prepare(
          `INSERT INTO external_links (
             title, url, description, icon_type, icon_value, category, locations_json,
             display_order, is_enabled, is_pinned, open_in_new_tab, is_archived,
             created_by, updated_by, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, datetime('now'), datetime('now'))`,
        )
        .run(
          cleanTitle,
          safeUrl,
          String(description || '').trim(),
          finalIconType,
          finalIconValue,
          cleanCategory,
          JSON.stringify(cleanLocations),
          orderNum,
          isEnabled === false ? 0 : 1,
          isPinned ? 1 : 0,
          openInNewTab === false ? 0 : 1,
          req.user!.fullName,
          req.user!.fullName,
        );

      const created = db
        .prepare('SELECT * FROM external_links WHERE id = ?')
        .get(info.lastInsertRowid) as Record<string, unknown>;

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'EXTERNAL_LINK_CREATED',
        targetType: 'external_link',
        targetId: String(info.lastInsertRowid),
        details: `${cleanTitle} -> ${safeUrl}`,
      });

      res.status(201).json({ ok: true, link: mapExternalLinkRow(created) });
    },
  );

  // Admin: update link
  app.put(
    '/api/admin/external-links/:id',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db
        .prepare('SELECT * FROM external_links WHERE id = ?')
        .get(id) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'External link not found.' });
        return;
      }

      const body = req.body || {};
      const cleanTitle =
        body.title !== undefined ? String(body.title).trim() : String(existing.title);
      if (!cleanTitle || cleanTitle.length < 2) {
        res.status(400).json({ error: 'Link title is required (min 2 characters).' });
        return;
      }

      let safeUrl = String(existing.url);
      if (body.url !== undefined) {
        try {
          safeUrl = sanitizeExternalLinkUrl(body.url);
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid URL.' });
          return;
        }
      }

      let finalIconType = existing.icon_type === 'image' ? 'image' : 'lucide';
      let finalIconValue = String(existing.icon_value || 'globe');

      if (body.iconImageDataUrl) {
        try {
          const saved = saveLinkIconDataUrl(body.iconImageDataUrl);
          if (finalIconType === 'image' && finalIconValue) {
            deleteLinkIconFile(finalIconValue);
          }
          finalIconType = 'image';
          finalIconValue = saved.filename;
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid icon image.' });
          return;
        }
      } else if (body.iconType === 'lucide') {
        if (finalIconType === 'image' && finalIconValue) {
          deleteLinkIconFile(finalIconValue);
        }
        finalIconType = 'lucide';
        finalIconValue = (ALLOWED_LUCIDE_ICONS as readonly string[]).includes(String(body.iconValue || ''))
          ? String(body.iconValue)
          : 'globe';
      }

      const cleanDesc =
        body.description !== undefined ? String(body.description).trim() : String(existing.description || '');
      const cleanCat =
        body.category !== undefined
          ? String(body.category).trim() || String(existing.category)
          : String(existing.category);
      const cleanLocations =
        body.locations !== undefined
          ? normalizeLocations(body.locations)
          : (() => {
              try {
                return JSON.parse(String(existing.locations_json || '[]'));
              } catch {
                return [];
              }
            })();
      const orderNum =
        body.displayOrder !== undefined && Number.isFinite(Number(body.displayOrder))
          ? Number(body.displayOrder)
          : Number(existing.display_order || 10);
      const nextEnabled =
        body.isEnabled !== undefined ? (body.isEnabled ? 1 : 0) : Number(existing.is_enabled);
      const nextPinned =
        body.isPinned !== undefined ? (body.isPinned ? 1 : 0) : Number(existing.is_pinned);
      const nextNewTab =
        body.openInNewTab !== undefined ? (body.openInNewTab ? 1 : 0) : Number(existing.open_in_new_tab);

      db.prepare(
        `UPDATE external_links
         SET title = ?, url = ?, description = ?, icon_type = ?, icon_value = ?,
             category = ?, locations_json = ?, display_order = ?,
             is_enabled = ?, is_pinned = ?, open_in_new_tab = ?,
             updated_by = ?, updated_at = datetime('now')
         WHERE id = ?`,
      ).run(
        cleanTitle,
        safeUrl,
        cleanDesc,
        finalIconType,
        finalIconValue,
        cleanCat,
        JSON.stringify(cleanLocations),
        orderNum,
        nextEnabled,
        nextPinned,
        nextNewTab,
        req.user!.fullName,
        id,
      );

      const updated = db
        .prepare('SELECT * FROM external_links WHERE id = ?')
        .get(id) as Record<string, unknown>;

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'EXTERNAL_LINK_UPDATED',
        targetType: 'external_link',
        targetId: String(id),
        details: `${cleanTitle} (enabled=${nextEnabled}, pinned=${nextPinned}, order=${orderNum})`,
      });

      res.json({ ok: true, link: mapExternalLinkRow(updated) });
    },
  );

  // Admin: archive link (soft archive)
  app.put(
    '/api/admin/external-links/:id/archive',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db
        .prepare('SELECT id, title FROM external_links WHERE id = ?')
        .get(id) as { id: number; title: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'External link not found.' });
        return;
      }
      db.prepare(
        `UPDATE external_links
         SET is_archived = 1, archived_at = datetime('now'), updated_by = ?, updated_at = datetime('now')
         WHERE id = ?`,
      ).run(req.user!.fullName, id);

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'EXTERNAL_LINK_ARCHIVED',
        targetType: 'external_link',
        targetId: String(id),
        details: existing.title,
      });

      res.json({ ok: true });
    },
  );

  // Admin: restore archived link
  app.put(
    '/api/admin/external-links/:id/restore',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db
        .prepare('SELECT id, title FROM external_links WHERE id = ?')
        .get(id) as { id: number; title: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'External link not found.' });
        return;
      }
      db.prepare(
        `UPDATE external_links
         SET is_archived = 0, archived_at = '', updated_by = ?, updated_at = datetime('now')
         WHERE id = ?`,
      ).run(req.user!.fullName, id);

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'EXTERNAL_LINK_RESTORED',
        targetType: 'external_link',
        targetId: String(id),
        details: existing.title,
      });

      res.json({ ok: true });
    },
  );

  // Admin: permanently delete link
  app.delete(
    '/api/admin/external-links/:id',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db
        .prepare('SELECT id, title, icon_type, icon_value FROM external_links WHERE id = ?')
        .get(id) as { id: number; title: string; icon_type: string; icon_value: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'External link not found.' });
        return;
      }
      db.prepare('DELETE FROM external_links WHERE id = ?').run(id);
      if (existing.icon_type === 'image' && existing.icon_value) {
        deleteLinkIconFile(existing.icon_value);
      }

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'EXTERNAL_LINK_DELETED',
        targetType: 'external_link',
        targetId: String(id),
        details: existing.title,
      });

      res.json({ ok: true });
    },
  );
}
