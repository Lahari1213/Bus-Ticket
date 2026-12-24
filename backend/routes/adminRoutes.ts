import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../config/db.ts';
import { ENV, INTEGRATION_FLAGS } from '../config/env.ts';
import { buildSeatTemplate, BUS_IMAGES } from '../config/seed.ts';
import {
  ADMIN_COOKIE_NAME,
  clearAuthCookie,
  requireAdmin,
  setAuthCookie,
  signAdminToken,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  asBoolean,
  asEmail,
  asNumber,
  asString,
  asStringArray,
  generateId,
  isValidDateYmd,
  isValidImageUrl,
  safeEqual,
  sanitizeUser,
} from '../utils/security.ts';

const router = Router();

// Check whether first-run admin setup is required (never leaks secrets)
router.get('/auth/status', async (_req, res) => {
  const db = getDb();
  const adminCount = await db.admins.countDocuments();
  res.json({
    setupRequired: adminCount === 0 && !INTEGRATION_FLAGS.hasAdminEnvPasscode,
    envPasscodeConfigured: INTEGRATION_FLAGS.hasAdminEnvPasscode,
    adminCount,
  });
});

// One-time secure first-run admin setup (locks automatically once claimed or when ADMIN_BOOTSTRAP_PASSCODE is set)
router.post('/auth/setup', async (req, res) => {
  const db = getDb();
  if (INTEGRATION_FLAGS.hasAdminEnvPasscode) {
    res.status(403).json({ error: 'Admin passcode is managed via server environment. Please sign in.' });
    return;
  }
  const existingCount = await db.admins.countDocuments();
  if (existingCount > 0) {
    res.status(403).json({ error: 'Admin account has already been claimed. Please sign in.' });
    return;
  }

  const name = asString(req.body?.name, 80) || 'BusGo Admin';
  const email = asEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || password.length < 8) {
    res.status(400).json({ error: 'Provide a valid email and password of at least 8 characters.' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const admin = {
    _id: generateId('adm'),
    name,
    email,
    passwordHash,
    role: 'super_admin',
    createdAt: new Date(),
  };

  await db.withMutex('admin:setup', async () => {
    const doubleCheck = await db.admins.countDocuments();
    if (doubleCheck > 0) {
      throw new Error('ALREADY_CLAIMED');
    }
    await db.admins.insertOne(admin);
  }).catch(() => {
    res.status(403).json({ error: 'Admin account already exists.' });
  });

  if (res.headersSent) return;
  const token = signAdminToken(admin);
  setAuthCookie(res, ADMIN_COOKIE_NAME, token, 12 * 60 * 60 * 1000);
  res.status(201).json({ admin: sanitizeUser(admin), token });
});

// Separate Admin Login
router.post('/auth/login', async (req, res) => {
  const email = asEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    res.status(400).json({ error: 'Password or admin passcode is required.' });
    return;
  }

  const db = getDb();

  // Env passcode always takes priority if configured
  if (INTEGRATION_FLAGS.hasAdminEnvPasscode && safeEqual(password, ENV.ADMIN_BOOTSTRAP_PASSCODE)) {
    const adminEmail = email || 'admin@busgo.local';
    let admin = await db.admins.findOne({ email: adminEmail });
    if (!admin) {
      admin = {
        _id: generateId('adm'),
        name: 'BusGo Administrator',
        email: adminEmail,
        role: 'super_admin',
        createdAt: new Date(),
      };
      await db.admins.insertOne(admin);
    }
    const token = signAdminToken(admin);
    setAuthCookie(res, ADMIN_COOKIE_NAME, token, 12 * 60 * 60 * 1000);
    res.json({ admin: sanitizeUser(admin), token });
    return;
  }

  if (!email) {
    res.status(400).json({ error: 'Admin email and password are required.' });
    return;
  }

  const admin = await db.admins.findOne({ email });
  if (!admin || !admin.passwordHash) {
    res.status(401).json({ error: 'Invalid admin credentials.' });
    return;
  }
  const ok = await bcrypt.compare(password, admin.passwordHash);
  if (!ok) {
    res.status(401).json({ error: 'Invalid admin credentials.' });
    return;
  }

  const token = signAdminToken(admin);
  setAuthCookie(res, ADMIN_COOKIE_NAME, token, 12 * 60 * 60 * 1000);
  res.json({ admin: sanitizeUser(admin), token });
});

router.get('/auth/me', requireAdmin, async (req: AuthRequest, res) => {
  const db = getDb();
  const admin = await db.admins.findOne({ _id: req.adminId });
  res.json({ admin: sanitizeUser(admin) });
});

router.post('/auth/logout', (_req, res) => {
  clearAuthCookie(res, ADMIN_COOKIE_NAME);
  res.json({ ok: true });
});

// Protect all management routes below
router.use(requireAdmin);

// Dashboard Statistics (strictly separates verified real payment revenue from demo bookings)
router.get('/stats', async (_req, res) => {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const [users, buses, routes, bookings, payments, activeReservations, offers] = await Promise.all([
    db.users.countDocuments(),
    db.buses.countDocuments(),
    db.routes.countDocuments(),
    db.bookings.find({}).toArray(),
    db.payments.find({}).toArray(),
    db.seatReservations.find({ expiresAt: { $gt: new Date() } }).toArray(),
    db.offers.countDocuments(),
  ]);

  const upcomingJourneys = bookings.filter((b) => b.status === 'confirmed' && b.travelDate >= today).length;
  const completedJourneys = bookings.filter((b) => b.status === 'confirmed' && b.travelDate < today).length;
  const cancelledBookings = bookings.filter((b) => b.status === 'cancelled').length;
  const verifiedRealRevenue = payments
    .filter((p) => p.isRealVerified === true && p.status === 'paid')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const demoVolume = payments
    .filter((p) => p.paymentMode === 'demo' && p.status === 'paid')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  res.json({
    totalUsers: users,
    totalBuses: buses,
    totalRoutes: routes,
    totalBookings: bookings.length,
    upcomingJourneys,
    completedJourneys,
    cancelledBookings,
    totalPaymentRecords: payments.length,
    verifiedRealRevenue,
    demoVolume,
    activeReservations: activeReservations.length,
    totalOffers: offers,
    databaseMode: db.mode,
  });
});

// BUSES CRUD
router.get('/buses', async (_req, res) => {
  const db = getDb();
  const buses = await db.buses.find({}).sort({ createdAt: -1 }).toArray();
  res.json({ buses });
});

router.post('/buses', async (req, res) => {
  const operatorName = asString(req.body?.operatorName, 100);
  const busName = asString(req.body?.busName, 100);
  const registrationNumber = asString(req.body?.registrationNumber, 30).toUpperCase();
  const layoutType = ['sleeper', 'seater', 'sleeper_seater'].includes(req.body?.layoutType)
    ? req.body.layoutType
    : 'sleeper';
  const isAC = asBoolean(req.body?.isAC, true);
  const busType = asString(req.body?.busType, 60) || `${isAC ? 'AC' : 'Non-AC'} ${layoutType === 'sleeper' ? 'Sleeper' : 'Seater'}`;
  const imageUrl = isValidImageUrl(req.body?.imageUrl) || BUS_IMAGES.orange;
  const amenities = asStringArray(req.body?.amenities, 15, 40);
  const pickTag = asString(req.body?.pickTag, 40) || 'Recommended';

  if (!operatorName || !registrationNumber) {
    res.status(400).json({ error: 'Operator name and registration number are required.' });
    return;
  }

  const db = getDb();
  const totalSeats = layoutType === 'sleeper_seater' ? 32 : 36;
  const bus = {
    _id: generateId('bus'),
    operatorName,
    busName: busName || busType,
    registrationNumber,
    busType,
    isAC,
    layoutType,
    totalSeats,
    imageUrl,
    amenities: amenities.length ? amenities : ['Charging Point', 'Live Tracking'],
    rating: asNumber(req.body?.rating, 4.5, 1, 5),
    reviewCount: 0,
    pickTag,
    isActive: true,
    createdAt: new Date(),
  };

  try {
    await db.buses.insertOne(bus);
    res.status(201).json({ bus });
  } catch {
    res.status(409).json({ error: 'A bus with this registration number already exists.' });
  }
});

router.put('/buses/:id', async (req, res) => {
  const id = asString(req.params.id, 80);
  const db = getDb();
  const updates: Record<string, any> = { updatedAt: new Date() };
  if (req.body?.operatorName) updates.operatorName = asString(req.body.operatorName, 100);
  if (req.body?.busName) updates.busName = asString(req.body.busName, 100);
  if (req.body?.busType) updates.busType = asString(req.body.busType, 60);
  if (req.body?.pickTag !== undefined) updates.pickTag = asString(req.body.pickTag, 40);
  if (req.body?.isAC !== undefined) updates.isAC = asBoolean(req.body.isAC, true);
  if (req.body?.isActive !== undefined) updates.isActive = asBoolean(req.body.isActive, true);
  if (req.body?.amenities) updates.amenities = asStringArray(req.body.amenities, 15, 40);
  if (req.body?.imageUrl) {
    const valid = isValidImageUrl(req.body.imageUrl);
    if (valid) updates.imageUrl = valid;
  }

  await db.buses.updateOne({ _id: id }, { $set: updates });
  const bus = await db.buses.findOne({ _id: id });
  res.json({ bus });
});

router.delete('/buses/:id', async (req, res) => {
  const id = asString(req.params.id, 80);
  const db = getDb();
  await db.buses.deleteOne({ _id: id });
  res.json({ ok: true });
});

// ROUTES CRUD
router.get('/routes', async (_req, res) => {
  const db = getDb();
  const routes = await db.routes.find({}).toArray();
  res.json({ routes });
});

router.post('/routes', async (req, res) => {
  const from = asString(req.body?.from, 60);
  const to = asString(req.body?.to, 60);
  const distanceKm = asNumber(req.body?.distanceKm, 150, 10, 4000);
  const durationMinutes = asNumber(req.body?.durationMinutes, 200, 15, 3000);
  const boardingPoints = asStringArray(req.body?.boardingPoints, 15, 100);
  const droppingPoints = asStringArray(req.body?.droppingPoints, 15, 100);
  if (!from || !to) {
    res.status(400).json({ error: 'Departure and destination cities are required.' });
    return;
  }
  const db = getDb();
  const route = {
    _id: generateId('route'),
    from,
    to,
    distanceKm,
    durationMinutes,
    boardingPoints: boardingPoints.length ? boardingPoints : [`${from} Central Bus Stand`],
    droppingPoints: droppingPoints.length ? droppingPoints : [`${to} Central Bus Stand`],
    stops: [
      { name: from, lat: 14.0, lng: 79.0, km: 0, etaOffsetMin: 0 },
      { name: to, lat: 13.5, lng: 79.5, km: distanceKm, etaOffsetMin: durationMinutes },
    ],
    isPopular: asBoolean(req.body?.isPopular, false),
  };
  await db.routes.insertOne(route);
  res.status(201).json({ route });
});

router.put('/routes/:id', async (req, res) => {
  const id = asString(req.params.id, 80);
  const db = getDb();
  const updates: Record<string, any> = {};
  if (req.body?.from) updates.from = asString(req.body.from, 60);
  if (req.body?.to) updates.to = asString(req.body.to, 60);
  if (req.body?.distanceKm !== undefined) updates.distanceKm = asNumber(req.body.distanceKm, 150, 10, 4000);
  if (req.body?.durationMinutes !== undefined) updates.durationMinutes = asNumber(req.body.durationMinutes, 200, 15, 3000);
  if (req.body?.boardingPoints) updates.boardingPoints = asStringArray(req.body.boardingPoints, 15, 100);
  if (req.body?.droppingPoints) updates.droppingPoints = asStringArray(req.body.droppingPoints, 15, 100);
  await db.routes.updateOne({ _id: id }, { $set: updates });
  const route = await db.routes.findOne({ _id: id });
  res.json({ route });
});

router.delete('/routes/:id', async (req, res) => {
  const id = asString(req.params.id, 80);
  const db = getDb();
  await db.routes.deleteOne({ _id: id });
  res.json({ ok: true });
});

// SCHEDULES CRUD
router.get('/schedules', async (_req, res) => {
  const db = getDb();
  const [schedules, buses] = await Promise.all([
    db.schedules.find({}).sort({ travelDate: 1, departureTime: 1 }).limit(100).toArray(),
    db.buses.find({}).toArray(),
  ]);
  const busMap = new Map(buses.map((b) => [b._id, b]));
  res.json({
    schedules: schedules.map((s: Record<string, any>) => ({
      ...s,
      operatorName: busMap.get(s.busId)?.operatorName || 'Unknown',
      registrationNumber: busMap.get(s.busId)?.registrationNumber || '',
    })),
  });
});

router.post('/schedules', async (req, res) => {
  const busId = asString(req.body?.busId, 80);
  const routeId = asString(req.body?.routeId, 80);
  const travelDate = isValidDateYmd(req.body?.travelDate);
  const departureTime = asString(req.body?.departureTime, 10);
  const arrivalTime = asString(req.body?.arrivalTime, 10);
  const basePrice = asNumber(req.body?.basePrice, 500, 50, 20000);

  if (!busId || !routeId || !travelDate || !departureTime || !arrivalTime) {
    res.status(400).json({ error: 'Bus, route, date, departure and arrival times are required.' });
    return;
  }

  const db = getDb();
  const [bus, route] = await Promise.all([
    db.buses.findOne({ _id: busId }),
    db.routes.findOne({ _id: routeId }),
  ]);
  if (!bus || !route) {
    res.status(404).json({ error: 'Bus or route not found.' });
    return;
  }

  const scheduleId = generateId('sch');
  const template = buildSeatTemplate(bus.layoutType || 'sleeper', basePrice);
  const schedule = {
    _id: scheduleId,
    busId,
    routeId,
    from: route.from,
    to: route.to,
    travelDate,
    departureTime,
    arrivalTime,
    durationMinutes: route.durationMinutes,
    basePrice,
    boardingPoints: route.boardingPoints,
    droppingPoints: route.droppingPoints,
    totalSeats: template.length,
    availableSeats: template.length,
    isActive: true,
    createdAt: new Date(),
  };

  await db.schedules.insertOne(schedule);
  await db.seats.insertMany(
    template.map((t) => ({
      _id: generateId('seat'),
      scheduleId,
      ...t,
      status: 'available',
      reservedBy: null,
      reservationGroupId: null,
      reservedUntil: null,
      bookingId: null,
    }))
  );
  res.status(201).json({ schedule });
});

router.put('/schedules/:id', async (req, res) => {
  const id = asString(req.params.id, 80);
  const db = getDb();
  const updates: Record<string, any> = {};
  if (req.body?.basePrice !== undefined) updates.basePrice = asNumber(req.body.basePrice, 500, 50, 20000);
  if (req.body?.departureTime) updates.departureTime = asString(req.body.departureTime, 10);
  if (req.body?.arrivalTime) updates.arrivalTime = asString(req.body.arrivalTime, 10);
  if (req.body?.isActive !== undefined) updates.isActive = asBoolean(req.body.isActive, true);
  await db.schedules.updateOne({ _id: id }, { $set: updates });
  const schedule = await db.schedules.findOne({ _id: id });
  res.json({ schedule });
});

// BOOKINGS & RESERVATIONS MANAGEMENT
router.get('/bookings', async (_req, res) => {
  const db = getDb();
  const [bookings, reservations] = await Promise.all([
    db.bookings.find({}).sort({ createdAt: -1 }).limit(200).toArray(),
    db.seatReservations.find({ expiresAt: { $gt: new Date() } }).toArray(),
  ]);
  res.json({ bookings, activeReservations: reservations });
});

router.post('/bookings/:id/cancel', async (req, res) => {
  const id = asString(req.params.id, 80);
  const db = getDb();
  const booking = await db.bookings.findOne({ _id: id });
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  await db.bookings.updateOne({ _id: id }, { $set: { status: 'cancelled', cancelledAt: new Date(), updatedAt: new Date() } });
  for (const sn of booking.seatNumbers || []) {
    await db.seats.updateOne(
      { scheduleId: booking.scheduleId, seatNumber: sn, bookingId: booking._id },
      { $set: { status: 'available', bookingId: null } }
    );
  }
  const updated = await db.bookings.findOne({ _id: id });
  res.json({ booking: updated });
});

// OFFERS & COUPONS CRUD
router.get('/offers', async (_req, res) => {
  const db = getDb();
  const [offers, coupons] = await Promise.all([
    db.offers.find({}).toArray(),
    db.coupons.find({}).toArray(),
  ]);
  res.json({ offers, coupons });
});

router.post('/offers', async (req, res) => {
  const name = asString(req.body?.name, 100);
  const category = asString(req.body?.category, 40) || 'Festival';
  const couponCode = asString(req.body?.couponCode, 24).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const discountType = req.body?.discountType === 'fixed' ? 'fixed' : 'percent';
  const discountValue = asNumber(req.body?.discountValue, 15, 1, discountType === 'percent' ? 90 : 5000);
  const minAmount = asNumber(req.body?.minAmount, 400, 0, 50000);
  const maxDiscount = asNumber(req.body?.maxDiscount, discountValue, 1, 10000);
  const validUntilRaw = isValidDateYmd(req.body?.validUntil);
  const validUntil = validUntilRaw ? new Date(`${validUntilRaw}T23:59:59Z`) : new Date(Date.now() + 90 * 86400000);
  const description = asString(req.body?.description, 240) || `Save with code ${couponCode}.`;
  const terms = asString(req.body?.terms, 200) || `Minimum booking ₹${minAmount}.`;

  if (!name || !couponCode) {
    res.status(400).json({ error: 'Offer name and coupon code are required.' });
    return;
  }

  const db = getDb();
  const offer = {
    _id: generateId('off'),
    name,
    category,
    description,
    couponCode,
    discountLabel: discountType === 'percent' ? `${discountValue}% OFF` : `₹${discountValue} OFF`,
    minAmount,
    maxDiscount,
    validUntil,
    accent: '#0F766E',
    imageUrl: BUS_IMAGES.vrl,
    terms,
    isActive: true,
  };

  await db.offers.insertOne(offer);
  await db.coupons.updateOne(
    { code: couponCode },
    {
      $set: {
        code: couponCode,
        title: name,
        discountType,
        discountValue,
        minAmount,
        maxDiscount,
        validFrom: new Date('2025-01-01'),
        validUntil,
        maxUsesPerUser: 2,
        isActive: true,
      },
      $setOnInsert: { _id: generateId('cpn'), usedBy: {} },
    },
    { upsert: true }
  );

  res.status(201).json({ offer });
});

router.put('/offers/:id/toggle', async (req, res) => {
  const id = asString(req.params.id, 80);
  const db = getDb();
  const offer = await db.offers.findOne({ _id: id });
  if (!offer) {
    res.status(404).json({ error: 'Offer not found.' });
    return;
  }
  const nextActive = !offer.isActive;
  await db.offers.updateOne({ _id: id }, { $set: { isActive: nextActive } });
  await db.coupons.updateOne({ code: offer.couponCode }, { $set: { isActive: nextActive } });
  res.json({ isActive: nextActive });
});

// USERS MANAGEMENT
router.get('/users', async (_req, res) => {
  const db = getDb();
  const users = await db.users.find({}).sort({ createdAt: -1 }).toArray();
  res.json({ users: users.map((u: Record<string, any>) => sanitizeUser(u)) });
});

router.put('/users/:id/toggle-block', async (req, res) => {
  const id = asString(req.params.id, 80);
  const db = getDb();
  const user = await db.users.findOne({ _id: id });
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const isBlocked = !user.isBlocked;
  await db.users.updateOne({ _id: id }, { $set: { isBlocked } });
  res.json({ user: sanitizeUser({ ...user, isBlocked }) });
});

export default router;
