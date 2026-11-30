import { Express, Request, Response } from 'express';
import { db, writeAuditLog } from './db.ts';
import {
  AuthenticatedRequest,
  requireAuth,
  requireRole,
} from './security.ts';

const RESERVED_SLUGS = new Set([
  'home',
  'courses',
  'admission',
  'batches',
  'verify',
  'about',
  'gallery',
  'career',
  'support',
  'legal',
  'social-links',
  'portal',
  'login',
  'register',
  'forgot-password',
  'admin-dashboard',
  'teacher-dashboard',
  'student-dashboard',
]);

export function sanitizePageSlug(raw: unknown): string {
  const slug = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (!slug || slug.length < 2) {
    throw new Error('Page slug must be at least 2 URL-safe characters (a-z, 0-9, hyphen).');
  }
  if (RESERVED_SLUGS.has(slug)) {
    throw new Error(`Slug "${slug}" is reserved for a core system route. Choose another slug.`);
  }
  return slug;
}

export function sanitizeOptionalPageUrl(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/[\x00-\x1f\x7f\s]/.test(s)) {
    throw new Error('CTA URL contains invalid whitespace or control characters.');
  }
  const lower = s.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    throw new Error('Unsafe CTA URL protocol rejected.');
  }
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  if (s.startsWith('#') && /^#[a-zA-Z0-9/_-]+$/.test(s)) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // fall through
  }
  throw new Error('CTA URL must start with https://, http://, /, or #.');
}

export function mapCustomPageRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    slug: String(row.slug || ''),
    titleBn: String(row.title_bn || ''),
    titleEn: String(row.title_en || ''),
    summaryBn: String(row.summary_bn || ''),
    summaryEn: String(row.summary_en || ''),
    contentBn: String(row.content_bn || ''),
    contentEn: String(row.content_en || ''),
    ctaLabel: String(row.cta_label || ''),
    ctaUrl: String(row.cta_url || ''),
    showInNav: Boolean(row.show_in_nav),
    showInFooter: Boolean(row.show_in_footer),
    displayOrder: Number(row.display_order || 10),
    isPublished: Boolean(row.is_published),
    isArchived: Boolean(row.is_archived),
    archivedAt: String(row.archived_at || ''),
    createdBy: String(row.created_by || ''),
    updatedBy: String(row.updated_by || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export function getPublicCustomPages() {
  const rows = db
    .prepare(
      `SELECT * FROM custom_pages
       WHERE is_published = 1 AND is_archived = 0
       ORDER BY display_order ASC, id ASC`,
    )
    .all() as Record<string, unknown>[];
  return rows.map(mapCustomPageRow);
}

export function registerCustomPagesRoutes(app: Express): void {
  // Public list & slug lookup
  app.get('/api/public/pages', (_req: Request, res: Response) => {
    res.json({ pages: getPublicCustomPages() });
  });

  app.get('/api/public/pages/:slug', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const row = db
      .prepare(
        `SELECT * FROM custom_pages
         WHERE slug = ? AND is_published = 1 AND is_archived = 0`,
      )
      .get(slug) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Custom page not found or not published.' });
      return;
    }
    res.json({ page: mapCustomPageRow(row) });
  });

  // Super Admin: list all custom pages (published, draft, archived)
  app.get(
    '/api/admin/pages',
    requireAuth,
    requireRole('super_admin'),
    (_req: AuthenticatedRequest, res: Response) => {
      const rows = db
        .prepare(
          `SELECT * FROM custom_pages
           ORDER BY is_archived ASC, display_order ASC, id DESC`,
        )
        .all() as Record<string, unknown>[];
      res.json({ pages: rows.map(mapCustomPageRow) });
    },
  );

  // Super Admin: create custom page
  app.post(
    '/api/admin/pages',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const body = req.body || {};
      const titleBn = String(body.titleBn || body.titleEn || '').trim();
      const titleEn = String(body.titleEn || body.titleBn || '').trim();
      const contentBn = String(body.contentBn || body.contentEn || '').trim();
      const contentEn = String(body.contentEn || body.contentBn || '').trim();

      if (titleBn.length < 2 || contentBn.length < 5) {
        res.status(400).json({ error: 'Page title and body content are required.' });
        return;
      }

      let slug = '';
      let ctaUrl = '';
      try {
        slug = sanitizePageSlug(body.slug || titleEn || titleBn);
        ctaUrl = sanitizeOptionalPageUrl(body.ctaUrl);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid page slug or CTA URL.' });
        return;
      }

      const dup = db.prepare('SELECT id FROM custom_pages WHERE slug = ?').get(slug);
      if (dup) {
        res.status(409).json({ error: `A page with slug "${slug}" already exists.` });
        return;
      }

      const info = db
        .prepare(
          `INSERT INTO custom_pages (
            slug, title_bn, title_en, summary_bn, summary_en,
            content_bn, content_en, cta_label, cta_url,
            show_in_nav, show_in_footer, display_order,
            is_published, is_archived, created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, datetime('now'), datetime('now'))`,
        )
        .run(
          slug,
          titleBn,
          titleEn,
          String(body.summaryBn || '').trim(),
          String(body.summaryEn || body.summaryBn || '').trim(),
          contentBn,
          contentEn,
          String(body.ctaLabel || '').trim(),
          ctaUrl,
          body.showInNav ? 1 : 0,
          body.showInFooter !== false ? 1 : 0,
          Number.isFinite(Number(body.displayOrder)) ? Number(body.displayOrder) : 10,
          body.isPublished !== false ? 1 : 0,
          req.user!.fullName,
          req.user!.fullName,
        );

      const created = db
        .prepare('SELECT * FROM custom_pages WHERE id = ?')
        .get(Number(info.lastInsertRowid)) as Record<string, unknown>;

      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'CUSTOM_PAGE_CREATED',
        targetType: 'custom_page',
        targetId: String(info.lastInsertRowid),
        details: `Created page #page/${slug}`,
      });

      res.status(201).json({ ok: true, page: mapCustomPageRow(created) });
    },
  );

  // Super Admin: update custom page
  app.put(
    '/api/admin/pages/:id',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT * FROM custom_pages WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Custom page not found.' });
        return;
      }

      const body = req.body || {};
      let nextSlug = String(existing.slug);
      let nextCtaUrl = String(existing.cta_url || '');
      try {
        if (body.slug !== undefined) {
          nextSlug = sanitizePageSlug(body.slug);
        }
        if (body.ctaUrl !== undefined) {
          nextCtaUrl = sanitizeOptionalPageUrl(body.ctaUrl);
        }
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid page slug or CTA URL.' });
        return;
      }

      const dup = db
        .prepare('SELECT id FROM custom_pages WHERE slug = ? AND id != ?')
        .get(nextSlug, id);
      if (dup) {
        res.status(409).json({ error: `Another page already uses slug "${nextSlug}".` });
        return;
      }

      const nextTitleBn =
        body.titleBn !== undefined ? String(body.titleBn).trim() : String(existing.title_bn);
      const nextTitleEn =
        body.titleEn !== undefined ? String(body.titleEn).trim() : String(existing.title_en);
      const nextContentBn =
        body.contentBn !== undefined ? String(body.contentBn).trim() : String(existing.content_bn);
      const nextContentEn =
        body.contentEn !== undefined ? String(body.contentEn).trim() : String(existing.content_en);

      if (!nextTitleBn || !nextContentBn) {
        res.status(400).json({ error: 'Page title and body content cannot be empty.' });
        return;
      }

      db.prepare(
        `UPDATE custom_pages SET
           slug = ?,
           title_bn = ?,
           title_en = ?,
           summary_bn = ?,
           summary_en = ?,
           content_bn = ?,
           content_en = ?,
           cta_label = ?,
           cta_url = ?,
           show_in_nav = ?,
           show_in_footer = ?,
           display_order = ?,
           is_published = ?,
           updated_by = ?,
           updated_at = datetime('now')
         WHERE id = ?`,
      ).run(
        nextSlug,
        nextTitleBn,
        nextTitleEn || nextTitleBn,
        body.summaryBn !== undefined ? String(body.summaryBn).trim() : String(existing.summary_bn || ''),
        body.summaryEn !== undefined ? String(body.summaryEn).trim() : String(existing.summary_en || ''),
        nextContentBn,
        nextContentEn || nextContentBn,
        body.ctaLabel !== undefined ? String(body.ctaLabel).trim() : String(existing.cta_label || ''),
        nextCtaUrl,
        body.showInNav !== undefined ? (body.showInNav ? 1 : 0) : Number(existing.show_in_nav || 0),
        body.showInFooter !== undefined ? (body.showInFooter ? 1 : 0) : Number(existing.show_in_footer || 0),
        body.displayOrder !== undefined && Number.isFinite(Number(body.displayOrder))
          ? Number(body.displayOrder)
          : Number(existing.display_order || 10),
        body.isPublished !== undefined ? (body.isPublished ? 1 : 0) : Number(existing.is_published || 1),
        req.user!.fullName,
        id,
      );

      const updated = db.prepare('SELECT * FROM custom_pages WHERE id = ?').get(id) as Record<string, unknown>;
      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'CUSTOM_PAGE_UPDATED',
        targetType: 'custom_page',
        targetId: String(id),
        details: `Updated page #page/${nextSlug}`,
      });

      res.json({ ok: true, page: mapCustomPageRow(updated) });
    },
  );

  // Super Admin: archive / restore custom page
  app.put(
    '/api/admin/pages/:id/archive',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT * FROM custom_pages WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Custom page not found.' });
        return;
      }
      const archived = Boolean(req.body?.archived);
      db.prepare(
        `UPDATE custom_pages SET
           is_archived = ?,
           archived_at = CASE WHEN ? = 1 THEN datetime('now') ELSE '' END,
           updated_by = ?,
           updated_at = datetime('now')
         WHERE id = ?`,
      ).run(archived ? 1 : 0, archived ? 1 : 0, req.user!.fullName, id);

      const updated = db.prepare('SELECT * FROM custom_pages WHERE id = ?').get(id) as Record<string, unknown>;
      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: archived ? 'CUSTOM_PAGE_ARCHIVED' : 'CUSTOM_PAGE_RESTORED',
        targetType: 'custom_page',
        targetId: String(id),
        details: `#page/${String(existing.slug)}`,
      });
      res.json({ ok: true, page: mapCustomPageRow(updated) });
    },
  );

  // Super Admin: permanently delete custom page
  app.delete(
    '/api/admin/pages/:id',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT id, slug FROM custom_pages WHERE id = ?').get(id) as
        | { id: number; slug: string }
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Custom page not found.' });
        return;
      }
      db.prepare('DELETE FROM custom_pages WHERE id = ?').run(id);
      writeAuditLog({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        action: 'CUSTOM_PAGE_DELETED',
        targetType: 'custom_page',
        targetId: String(id),
        details: `Deleted #page/${existing.slug}`,
      });
      res.json({ ok: true });
    },
  );
}
