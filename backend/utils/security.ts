import crypto from 'crypto';

export function asString(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export function asEmail(val: unknown): string {
  const s = asString(val, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return '';
  return s;
}

export function asPhone(val: unknown): string {
  if (typeof val !== 'string') return '';
  const digits = val.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) return '';
  return digits.slice(-10);
}

export function asNumber(val: unknown, fallback = 0, min = -1e9, max = 1e9): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function asBoolean(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (val === 'true') return true;
  if (val === 'false') return false;
  return fallback;
}

export function asStringArray(val: unknown, maxItems = 30, maxLen = 120): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => asString(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function isValidImageUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const s = url.trim();
  if (!s) return '';
  if (s.startsWith('/src/assets/images/') && !s.includes('..')) return s;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 1_800_000) {
    return s;
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return s;
  } catch {
    return '';
  }
  return '';
}

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateBookingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'BG';
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function generateOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

export function hashOtp(otp: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isValidDateYmd(val: unknown): string {
  const s = asString(val, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  return s;
}

// Sliding window rate limiter
interface RateEntry {
  hits: number[];
}

const rateBuckets = new Map<string, RateEntry>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = rateBuckets.get(key) || { hits: [] };
  entry.hits = entry.hits.filter((ts) => now - ts < windowMs);
  if (entry.hits.length >= maxRequests) {
    const oldest = entry.hits[0];
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)) };
  }
  entry.hits.push(now);
  rateBuckets.set(key, entry);
  return { allowed: true, retryAfterSec: 0 };
}

export function sanitizeUser<T extends Record<string, any>>(user: T | null): Omit<T, 'passwordHash' | 'resetTokenHash' | 'resetTokenExpiresAt'> | null {
  if (!user) return null;
  const { passwordHash, resetTokenHash, resetTokenExpiresAt, ...safe } = user;
  return safe;
}
