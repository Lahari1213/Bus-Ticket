import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

// Random in-memory fallback when JWT_SECRET is not provided in environment
const runtimeJwtSecret = process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
  ? process.env.JWT_SECRET.trim()
  : crypto.randomBytes(32).toString('hex');

const runtimeAdminJwtSecret = process.env.ADMIN_JWT_SECRET && process.env.ADMIN_JWT_SECRET.trim().length >= 16
  ? process.env.ADMIN_JWT_SECRET.trim()
  : crypto.createHash('sha256').update(runtimeJwtSecret + ':admin').digest('hex');

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 3000),
  MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
  MONGODB_DB_NAME: (process.env.MONGODB_DB_NAME || 'busgo').trim(),
  APP_URL: (process.env.APP_URL || '').trim(),
  CORS_ORIGINS: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  JWT_SECRET: runtimeJwtSecret,
  ADMIN_JWT_SECRET: runtimeAdminJwtSecret,
  ADMIN_BOOTSTRAP_PASSCODE: (process.env.ADMIN_BOOTSTRAP_PASSCODE || '').trim(),
  GOOGLE_CLIENT_ID: (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim(),
  RAZORPAY_KEY_ID: (process.env.RAZORPAY_KEY_ID || '').trim(),
  RAZORPAY_KEY_SECRET: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
  SMS_PROVIDER_API_KEY: (process.env.SMS_PROVIDER_API_KEY || '').trim(),
  SMS_SENDER_ID: (process.env.SMS_SENDER_ID || 'BUSGO').trim(),
  RESERVATION_TTL_MS: 5 * 60 * 1000, // 5 minutes exact
  PAYMENT_GRACE_MS: 12 * 1000, // 12 seconds grace for in-flight verified payment callbacks
  OTP_TTL_MS: 5 * 60 * 1000, // 5 minutes OTP expiry
};

export const INTEGRATION_FLAGS = {
  hasMongoUri: Boolean(ENV.MONGODB_URI),
  hasGoogleOAuth: Boolean(ENV.GOOGLE_CLIENT_ID),
  hasRazorpay: Boolean(ENV.RAZORPAY_KEY_ID && ENV.RAZORPAY_KEY_SECRET),
  hasSmsProvider: Boolean(ENV.SMS_PROVIDER_API_KEY),
  hasAdminEnvPasscode: Boolean(ENV.ADMIN_BOOTSTRAP_PASSCODE),
};
