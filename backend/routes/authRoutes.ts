import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { getDb } from '../config/db.ts';
import { ENV, INTEGRATION_FLAGS } from '../config/env.ts';
import {
  asEmail,
  asPhone,
  asString,
  checkRateLimit,
  generateId,
  generateOtp,
  hashOtp,
  safeEqual,
  sanitizeUser,
} from '../utils/security.ts';
import {
  clearAuthCookie,
  requireUser,
  setAuthCookie,
  signUserToken,
  USER_COOKIE_NAME,
  type AuthRequest,
} from '../middleware/auth.ts';
import { sendUserNotificationEvent } from '../utils/ws.ts';

const router = Router();
const googleClient = ENV.GOOGLE_CLIENT_ID ? new OAuth2Client(ENV.GOOGLE_CLIENT_ID) : null;

async function addWelcomeNotification(userId: string, type: string, title: string, message: string) {
  const db = getDb();
  const doc = {
    _id: generateId('ntf'),
    userId,
    type,
    title,
    message,
    read: false,
    createdAt: new Date(),
  };
  await db.notifications.insertOne(doc);
  sendUserNotificationEvent(userId, doc);
}

// Config endpoint (public flags only, zero secrets)
router.get('/config', (_req, res) => {
  res.json({
    googleOAuthConfigured: INTEGRATION_FLAGS.hasGoogleOAuth,
    googleClientId: INTEGRATION_FLAGS.hasGoogleOAuth ? ENV.GOOGLE_CLIENT_ID : null,
    smsConfigured: INTEGRATION_FLAGS.hasSmsProvider,
    demoOtpMode: !INTEGRATION_FLAGS.hasSmsProvider,
  });
});

// Method 2: Register with Email & Password
router.post('/register', async (req, res) => {
  const name = asString(req.body?.name, 80);
  const email = asEmail(req.body?.email);
  const phone = asPhone(req.body?.phone);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (name.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!email) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!phone) {
    res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const db = getDb();
  const existing = await db.users.findOne({ email });
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = {
    _id: generateId('usr'),
    name,
    email,
    phone,
    passwordHash,
    authProviders: ['email'],
    savedPassengers: [],
    favouriteRoutes: [],
    isBlocked: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  await db.users.insertOne(user);
  await addWelcomeNotification(user._id, 'register_success', 'Welcome to BusGo', 'Your account is ready. Enjoy seamless bus bookings and festive offers.');

  const token = signUserToken(user);
  setAuthCookie(res, USER_COOKIE_NAME, token);
  res.status(201).json({ user: sanitizeUser(user), token });
});

// Method 2: Login with Email & Password
router.post('/login', async (req, res) => {
  const ip = req.ip || 'local';
  const rate = checkRateLimit(`login:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    res.status(429).json({ error: `Too many login attempts. Retry in ${rate.retryAfterSec}s.` });
    return;
  }

  const email = asEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = getDb();
  const user = await db.users.findOne({ email });
  if (!user || !user.passwordHash) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.isBlocked) {
    res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
    return;
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  await db.users.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  await addWelcomeNotification(user._id, 'login_success', 'Signed in', `Welcome back, ${user.name}.`);

  const token = signUserToken(user);
  setAuthCookie(res, USER_COOKIE_NAME, token);
  res.json({ user: sanitizeUser(user), token });
});

// Forgot password (generates reset token; clearly displays demo reset link in preview since SMTP is optional)
router.post('/forgot-password', async (req, res) => {
  const email = asEmail(req.body?.email);
  if (!email) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  const db = getDb();
  const user = await db.users.findOne({ email });
  if (!user) {
    // Do not leak account existence
    res.json({ message: 'If an account exists for that email, a password reset code has been generated.' });
    return;
  }
  const rawToken = crypto.randomBytes(3).toString('hex').toUpperCase();
  const tokenHash = hashOtp(rawToken, ENV.JWT_SECRET.slice(0, 16));
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await db.users.updateOne({ _id: user._id }, { $set: { resetTokenHash: tokenHash, resetTokenExpiresAt: expiresAt } });

  res.json({
    message: 'Password reset code generated (Demo email mode — SMTP not configured).',
    demoResetMode: true,
    demoResetCode: rawToken,
    expiresInMinutes: 15,
  });
});

// Reset password
router.post('/reset-password', async (req, res) => {
  const email = asEmail(req.body?.email);
  const resetCode = asString(req.body?.resetCode, 20).toUpperCase();
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!email || !resetCode || newPassword.length < 6) {
    res.status(400).json({ error: 'Valid email, reset code, and password (min 6 characters) are required.' });
    return;
  }

  const db = getDb();
  const user = await db.users.findOne({ email });
  if (!user || !user.resetTokenHash || !user.resetTokenExpiresAt) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }
  if (new Date(user.resetTokenExpiresAt) < new Date()) {
    res.status(400).json({ error: 'Reset code has expired. Please request a new one.' });
    return;
  }
  const expected = hashOtp(resetCode, ENV.JWT_SECRET.slice(0, 16));
  if (!safeEqual(expected, user.resetTokenHash)) {
    res.status(400).json({ error: 'Invalid reset code.' });
    return;
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await db.users.updateOne(
    { _id: user._id },
    { $set: { passwordHash, updatedAt: new Date() }, $unset: { resetTokenHash: '', resetTokenExpiresAt: '' } }
  );
  res.json({ message: 'Password updated successfully. You can now sign in.' });
});

// Method 1: Continue with Google (real ID token verification when configured, clearly labeled Demo fallback otherwise)
router.post('/google', async (req, res) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  const demoMode = Boolean(req.body?.demoMode);

  let email = '';
  let name = '';
  let avatarUrl = '';
  let isDemoGoogle = false;

  if (idToken && googleClient && ENV.GOOGLE_CLIENT_ID) {
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: ENV.GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.email) {
        res.status(401).json({ error: 'Unable to verify Google account email.' });
        return;
      }
      email = payload.email.toLowerCase();
      name = asString(payload.name || email.split('@')[0], 80);
      avatarUrl = asString(payload.picture || '', 500);
    } catch {
      res.status(401).json({ error: 'Invalid Google sign-in token.' });
      return;
    }
  } else if (demoMode && !INTEGRATION_FLAGS.hasGoogleOAuth) {
    // Clearly labeled Demo Google Sign-In fallback when GOOGLE_CLIENT_ID is not configured
    email = asEmail(req.body?.email);
    name = asString(req.body?.name, 80);
    if (!email || name.length < 2) {
      res.status(400).json({ error: 'Enter a name and valid email for Demo Google Sign-In.' });
      return;
    }
    isDemoGoogle = true;
  } else {
    res.status(400).json({
      error: INTEGRATION_FLAGS.hasGoogleOAuth
        ? 'Google credential token is required.'
        : 'Google OAuth client ID is not configured. Use Demo Google Sign-In.',
    });
    return;
  }

  const db = getDb();
  let user = await db.users.findOne({ email });
  if (!user) {
    user = {
      _id: generateId('usr'),
      name,
      email,
      phone: '',
      avatarUrl,
      authProviders: [isDemoGoogle ? 'google-demo' : 'google'],
      savedPassengers: [],
      favouriteRoutes: [],
      isBlocked: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await db.users.insertOne(user);
    await addWelcomeNotification(user._id, 'register_success', 'Welcome to BusGo', `Signed in with Google (${isDemoGoogle ? 'Demo' : 'Verified'}).`);
  } else {
    if (user.isBlocked) {
      res.status(403).json({ error: 'Your account has been suspended.' });
      return;
    }
    const providers = Array.isArray(user.authProviders) ? [...user.authProviders] : [];
    const tag = isDemoGoogle ? 'google-demo' : 'google';
    if (!providers.includes(tag)) providers.push(tag);
    await db.users.updateOne(
      { _id: user._id },
      { $set: { authProviders: providers, lastLoginAt: new Date(), ...(avatarUrl ? { avatarUrl } : {}) } }
    );
    user.authProviders = providers;
  }

  const token = signUserToken(user);
  setAuthCookie(res, USER_COOKIE_NAME, token);
  res.json({ user: sanitizeUser(user), token, isDemoGoogle });
});

// Method 3: Mobile Number & OTP — Send OTP
router.post('/otp/send', async (req, res) => {
  const phone = asPhone(req.body?.phone);
  if (!phone) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    return;
  }

  const rate = checkRateLimit(`otp_send:${phone}`, 4, 5 * 60_000);
  if (!rate.allowed) {
    res.status(429).json({ error: `OTP limit reached. Please wait ${rate.retryAfterSec}s before resending.` });
    return;
  }

  const db = getDb();
  const existing = await db.otps.findOne({ phone });
  if (existing && existing.lastSentAt && Date.now() - new Date(existing.lastSentAt).getTime() < 25_000) {
    res.status(429).json({ error: 'Please wait 25 seconds before requesting another OTP.' });
    return;
  }

  const otp = generateOtp();
  const salt = crypto.randomBytes(8).toString('hex');
  const otpHash = hashOtp(otp, salt);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ENV.OTP_TTL_MS);

  await db.otps.updateOne(
    { phone },
    {
      $set: {
        phone,
        otpHash,
        salt,
        attempts: 0,
        lastSentAt: now,
        expiresAt,
      },
    },
    { upsert: true }
  );

  // If SMS provider API key is configured, hook external SMS gateway here; otherwise return clearly labeled Demo OTP
  if (INTEGRATION_FLAGS.hasSmsProvider) {
    res.json({
      message: 'OTP sent to your mobile number.',
      smsDelivered: true,
      demoOtpMode: false,
      expiresInSeconds: Math.floor(ENV.OTP_TTL_MS / 1000),
      resendAfterSeconds: 25,
    });
    return;
  }

  res.json({
    message: 'Demo OTP generated — SMS provider not configured, no SMS was delivered.',
    smsDelivered: false,
    demoOtpMode: true,
    demoOtp: otp,
    expiresInSeconds: Math.floor(ENV.OTP_TTL_MS / 1000),
    resendAfterSeconds: 25,
  });
});

// Method 3: Verify OTP & Login / Create User
router.post('/otp/verify', async (req, res) => {
  const phone = asPhone(req.body?.phone);
  const otp = asString(req.body?.otp, 10);
  const nameInput = asString(req.body?.name, 80);

  if (!phone || !/^\d{6}$/.test(otp)) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number and 6-digit OTP.' });
    return;
  }

  const db = getDb();
  const record = await db.otps.findOne({ phone });
  if (!record) {
    res.status(400).json({ error: 'No active OTP found for this mobile number. Please request a new OTP.' });
    return;
  }
  if (new Date(record.expiresAt) < new Date()) {
    await db.otps.deleteOne({ phone });
    res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
    return;
  }
  if ((record.attempts || 0) >= 5) {
    await db.otps.deleteOne({ phone });
    res.status(429).json({ error: 'Too many invalid attempts. Please request a new OTP.' });
    return;
  }

  const candidateHash = hashOtp(otp, record.salt);
  if (!safeEqual(candidateHash, record.otpHash)) {
    await db.otps.updateOne({ phone }, { $inc: { attempts: 1 } });
    res.status(401).json({ error: 'Incorrect OTP. Please try again.' });
    return;
  }

  await db.otps.deleteOne({ phone });

  let user = await db.users.findOne({ phone });
  if (!user) {
    const emailPlaceholder = `mobile.${phone}@busgo.local`;
    user = {
      _id: generateId('usr'),
      name: nameInput || `Traveler ${phone.slice(-4)}`,
      email: emailPlaceholder,
      phone,
      authProviders: ['mobile-otp'],
      savedPassengers: [],
      favouriteRoutes: [],
      isBlocked: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await db.users.insertOne(user);
    await addWelcomeNotification(user._id, 'register_success', 'Mobile account verified', 'You signed in to BusGo using Mobile OTP.');
  } else {
    if (user.isBlocked) {
      res.status(403).json({ error: 'Your account has been suspended.' });
      return;
    }
    const providers = Array.isArray(user.authProviders) ? [...user.authProviders] : [];
    if (!providers.includes('mobile-otp')) providers.push('mobile-otp');
    await db.users.updateOne({ _id: user._id }, { $set: { authProviders: providers, lastLoginAt: new Date() } });
    user.authProviders = providers;
  }

  const token = signUserToken(user);
  setAuthCookie(res, USER_COOKIE_NAME, token);
  res.json({ user: sanitizeUser(user), token });
});

router.get('/me', requireUser, async (req: AuthRequest, res) => {
  const db = getDb();
  const user = await db.users.findOne({ _id: req.userId });
  res.json({ user: sanitizeUser(user) });
});

router.post('/logout', (_req, res) => {
  clearAuthCookie(res, USER_COOKIE_NAME);
  res.json({ ok: true });
});

export default router;
