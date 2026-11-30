import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db, getOrCreateSessionPepper } from './db.ts';

export type UserRole = 'super_admin' | 'teacher' | 'trainee' | 'guardian' | 'staff';

export interface AuthUser {
  id: number;
  fullName: string;
  mobile: string;
  role: UserRole;
  approvalStatus: 'pending' | 'approved' | 'suspended' | 'rejected';
  profileCompleted: boolean;
  studentIdCode: string | null;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export const SESSION_COOKIE_NAME = 'oit_session';

let cachedPepper: string | null = null;
function getPepper(): string {
  if (!cachedPepper) {
    cachedPepper = getOrCreateSessionPepper();
  }
  return cachedPepper;
}

export function hashToken(token: string): string {
  return crypto
    .createHmac('sha256', getPepper())
    .update(token)
    .digest('hex');
}

export function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || xfProto.includes('https');
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const maxAgeSec = 7 * 24 * 60 * 60;
  const attrs = isHttpsRequest(req)
    ? `Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSec}`
    : `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`;
  res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; ${attrs}`);
}

export function clearSessionCookie(req: Request, res: Response): void {
  const attrs = isHttpsRequest(req)
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0'
    : 'Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=; ${attrs}`);
}

export function parseCookieToken(req: Request): string {
  const rawCookie = req.headers.cookie;
  if (!rawCookie) return '';
  for (const part of rawCookie.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return '';
}

export function extractRequestToken(req: Request): { token: string; viaCookie: boolean } {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookieToken = parseCookieToken(req);
  return { token: cookieToken, viaCookie: Boolean(cookieToken) };
}

export function createSession(userId: number): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
  ).run(tokenHash, userId, expiresAt);
  return rawToken;
}

export function getUserByToken(rawToken: string): AuthUser | null {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT u.id, u.full_name, u.mobile, u.role, u.approval_status, u.profile_completed, u.student_id_code, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .get(tokenHash) as
    | {
        id: number;
        full_name: string;
        mobile: string;
        role: UserRole;
        approval_status: AuthUser['approvalStatus'];
        profile_completed: number;
        student_id_code: string | null;
        expires_at: number;
      }
    | undefined;

  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return {
    id: row.id,
    fullName: row.full_name,
    mobile: row.mobile,
    role: row.role,
    approvalStatus: row.approval_status,
    profileCompleted: Boolean(row.profile_completed),
    studentIdCode: row.student_id_code,
  };
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const { token, viaCookie } = extractRequestToken(req);
  if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const xrw = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    let originOk = false;
    if (origin && expectedHost) {
      try {
        originOk = new URL(origin).host === expectedHost;
      } catch {
        originOk = false;
      }
    }
    if (xrw !== 'XMLHttpRequest' && !originOk) {
      res.status(403).json({
        code: 'CSRF_FAILED',
        error: 'CSRF check failed for cookie-authenticated mutation.',
      });
      return;
    }
  }

  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({
      code: 'UNAUTHORIZED',
      error: 'Authentication required. Please log in.',
    });
    return;
  }
  if (user.approvalStatus === 'suspended' || user.approvalStatus === 'rejected') {
    res.status(403).json({
      code: 'ACCOUNT_SUSPENDED',
      error: 'Your account is currently suspended or rejected by administration.',
    });
    return;
  }
  req.user = user;
  next();
}

export function requireApproved(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    res.status(401).json({ code: 'UNAUTHORIZED', error: 'Authentication required.' });
    return;
  }
  if (
    req.user.role !== 'super_admin' &&
    req.user.approvalStatus !== 'approved'
  ) {
    res.status(403).json({
      code: 'APPROVAL_PENDING',
      error:
        'Account approval pending. Super Admin (ONNOROKOM-IT) must approve your account before full portal access.',
    });
    return;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ code: 'UNAUTHORIZED', error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        code: 'FORBIDDEN',
        error: 'Access denied. You do not have permission for this action.',
      });
      return;
    }
    if (
      req.user.role !== 'super_admin' &&
      req.user.approvalStatus !== 'approved'
    ) {
      res.status(403).json({
        code: 'APPROVAL_PENDING',
        error:
          'Account approval pending. Super Admin (ONNOROKOM-IT) must approve your account before full portal access.',
      });
      return;
    }
    next();
  };
}

// Simple in-memory IP rate limiter for login / public forms
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
      return;
    }
    bucket.count += 1;
    next();
  };
}
