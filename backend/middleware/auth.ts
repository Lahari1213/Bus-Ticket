import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env.ts';
import { getDb } from '../config/db.ts';

export interface AuthRequest extends Request {
  userId?: string;
  userEmail?: string;
  userRole?: 'user';
  adminId?: string;
  adminEmail?: string;
  adminRole?: 'super_admin' | 'admin';
  isCookieAuth?: boolean;
}

export const USER_COOKIE_NAME = 'busgo_user_token';
export const ADMIN_COOKIE_NAME = 'busgo_admin_token';

function isAllowedCookieOrigin(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const host = String(req.headers.host || '').trim();
    if (originHost === host || (forwardedHost && originHost === forwardedHost)) return true;
    if (ENV.CORS_ORIGINS.some((o) => o === origin)) return true;
    if (ENV.APP_URL && new URL(ENV.APP_URL).host === originHost) return true;
  } catch {
    return false;
  }
  return false;
}

export function setAuthCookie(res: Response, name: string, token: string, maxAgeMs = 7 * 24 * 60 * 60 * 1000) {
  const isHttps = ENV.NODE_ENV === 'production' || Boolean(ENV.APP_URL.startsWith('https://'));
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearAuthCookie(res: Response, name: string) {
  const isHttps = ENV.NODE_ENV === 'production' || Boolean(ENV.APP_URL.startsWith('https://'));
  const parts = [`${name}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function extractToken(req: Request, cookieName: string): { token: string; fromCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return { token: t, fromCookie: false };
  }
  const cookieToken = req.cookies?.[cookieName];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return { token: cookieToken.trim(), fromCookie: true };
  }
  return { token: '', fromCookie: false };
}

export function signUserToken(user: Record<string, any>) {
  return jwt.sign(
    { sub: String(user._id), email: String(user.email || ''), name: String(user.name || ''), role: 'user' },
    ENV.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function signAdminToken(admin: Record<string, any>) {
  return jwt.sign(
    { sub: String(admin._id), email: String(admin.email || ''), name: String(admin.name || ''), role: String(admin.role || 'admin'), isAdmin: true },
    ENV.ADMIN_JWT_SECRET,
    { expiresIn: '12h' }
  );
}

export async function requireUser(req: AuthRequest, res: Response, next: NextFunction) {
  const { token, fromCookie } = extractToken(req, USER_COOKIE_NAME);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  if (fromCookie && !isAllowedCookieOrigin(req)) {
    res.status(403).json({ error: 'Cross-origin cookie request blocked.' });
    return;
  }
  try {
    const payload = jwt.verify(token, ENV.JWT_SECRET) as { sub: string; email: string; role?: string };
    const db = getDb();
    const user = await db.users.findOne({ _id: payload.sub });
    if (!user) {
      res.status(401).json({ error: 'User account not found. Please sign in again.' });
      return;
    }
    if (user.isBlocked) {
      res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
      return;
    }
    req.userId = user._id;
    req.userEmail = user.email;
    req.userRole = 'user';
    req.isCookieAuth = fromCookie;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

export async function optionalUser(req: AuthRequest, _res: Response, next: NextFunction) {
  const { token } = extractToken(req, USER_COOKIE_NAME);
  if (token) {
    try {
      const payload = jwt.verify(token, ENV.JWT_SECRET) as { sub: string; email: string };
      req.userId = payload.sub;
      req.userEmail = payload.email;
      req.userRole = 'user';
    } catch {
      // ignore invalid optional token
    }
  }
  next();
}

export async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const { token, fromCookie } = extractToken(req, ADMIN_COOKIE_NAME);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  if (fromCookie && !isAllowedCookieOrigin(req)) {
    res.status(403).json({ error: 'Cross-origin cookie request blocked.' });
    return;
  }
  try {
    const payload = jwt.verify(token, ENV.ADMIN_JWT_SECRET) as { sub: string; email: string; role?: string; isAdmin?: boolean };
    if (!payload.isAdmin) {
      res.status(403).json({ error: 'Admin privileges required.' });
      return;
    }
    const db = getDb();
    const admin = await db.admins.findOne({ _id: payload.sub });
    if (!admin) {
      res.status(401).json({ error: 'Admin account not found.' });
      return;
    }
    req.adminId = admin._id;
    req.adminEmail = admin.email;
    req.adminRole = admin.role || 'admin';
    next();
  } catch {
    res.status(401).json({ error: 'Admin session expired. Please sign in again.' });
  }
}
