import { Router } from 'express';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { getDb, type Doc } from '../config/db.ts';
import { ENV, INTEGRATION_FLAGS } from '../config/env.ts';
import { requireUser, type AuthRequest } from '../middleware/auth.ts';
import {
  asEmail,
  asNumber,
  asPhone,
  asString,
  asStringArray,
  generateBookingCode,
  generateId,
  safeEqual,
  sanitizeUser,
} from '../utils/security.ts';
import {
  cleanupExpiredReservations,
  getActiveReservation,
  releaseReservationAtomic,
  reserveSeatsAtomic,
  syncScheduleAvailableCount,
} from '../services/reservationService.ts';
import { evaluateCoupon } from './offerRoutes.ts';
import { broadcastScheduleEvent, sendUserNotificationEvent } from '../utils/ws.ts';

const router = Router();

async function pushNotification(userId: string, type: string, title: string, message: string, meta: Doc = {}) {
  const db = getDb();
  const notif: Doc = {
    _id: generateId('ntf'),
    userId,
    type,
    title,
    message,
    meta,
    read: false,
    createdAt: new Date(),
  };
  await db.notifications.insertOne(notif);
  sendUserNotificationEvent(userId, notif);
}

// Payment mode config (public flags only, zero secrets)
router.get('/payment-config', (_req, res) => {
  res.json({
    razorpayConfigured: INTEGRATION_FLAGS.hasRazorpay,
    razorpayKeyId: INTEGRATION_FLAGS.hasRazorpay ? ENV.RAZORPAY_KEY_ID : null,
    demoPaymentEnabled: true,
  });
});

// Reserve seats atomically for 5 minutes
router.post('/reserve', requireUser, async (req: AuthRequest, res) => {
  const scheduleId = asString(req.body?.scheduleId, 80);
  const seatNumbers = asStringArray(req.body?.seatNumbers, 6, 12);

  const db = getDb();
  const user = await db.users.findOne({ _id: req.userId });

  const result = await reserveSeatsAtomic({
    scheduleId,
    seatNumbers,
    userId: req.userId!,
    userName: user?.name || 'Passenger',
  });

  if (!result.ok) {
    res.status(result.status).json(result);
    return;
  }
  res.status(201).json(result);
});

// Read active 5-minute reservation status (survives browser refresh)
router.get('/reservation/:reservationGroupId', requireUser, async (req: AuthRequest, res) => {
  const rsvId = asString(req.params.reservationGroupId, 80);
  const data = await getActiveReservation(rsvId, req.userId!);
  if (!data) {
    res.status(404).json({ error: 'Reservation expired or not found.', expired: true });
    return;
  }
  res.json(data);
});

// Release active reservation safely (leaving/cancelling checkout)
router.post('/release', requireUser, async (req: AuthRequest, res) => {
  const reservationGroupId = asString(req.body?.reservationGroupId, 80);
  const scheduleId = asString(req.body?.scheduleId, 80);
  const result = await releaseReservationAtomic({
    reservationGroupId: reservationGroupId || undefined,
    scheduleId: scheduleId || undefined,
    userId: req.userId!,
  });
  res.json(result);
});

// Internal helper: atomically confirm booking & lock seats permanently (with idempotency and grace window)
async function confirmBookingFromReservation(params: {
  userId: string;
  reservationGroupId: string;
  orderId: string;
  paymentId: string;
  paymentMode: 'demo' | 'razorpay';
  paymentStatus: 'paid' | 'pending';
  passengers: Array<{ name: string; age: number; gender: string; seatNumber: string }>;
  contactEmail: string;
  contactPhone: string;
  boardingPoint: string;
  droppingPoint: string;
  couponCode?: string;
}) {
  const db = getDb();

  // Idempotency check: prevent duplicate booking confirmation for the same order or reservation group
  const existingBooking = await db.bookings.findOne({
    $or: [{ orderId: params.orderId }, { reservationGroupId: params.reservationGroupId }],
  });
  if (existingBooking) {
    return { ok: true as const, booking: existingBooking, duplicate: true };
  }

  const locks = await db.seatReservations.find({
    reservationGroupId: params.reservationGroupId,
    userId: params.userId,
  }).toArray();

  if (locks.length === 0) {
    return { ok: false as const, status: 409, error: 'Your 5-minute reservation expired. Please re-select your seats.' };
  }

  const scheduleId = locks[0].scheduleId;
  return db.withMutex(`schedule:${scheduleId}`, async () => {
    const nowMs = Date.now();
    const earliestExpiry = Math.min(...locks.map((l) => new Date(l.expiresAt).getTime()));
    // Allow 12-second grace buffer ONLY for verified payment callbacks arriving near expiry
    if (nowMs > earliestExpiry + ENV.PAYMENT_GRACE_MS) {
      await cleanupExpiredReservations(scheduleId);
      return { ok: false as const, status: 409, error: 'Reservation expired before payment completed. Please choose seats again.' };
    }

    const schedule = await db.schedules.findOne({ _id: scheduleId });
    const bus = schedule ? await db.buses.findOne({ _id: schedule.busId }) : null;
    if (!schedule || !bus) {
      return { ok: false as const, status: 404, error: 'Bus schedule no longer available.' };
    }

    const seatNumbers = locks.map((l) => l.seatNumber);
    const subtotal = locks.reduce((sum, l) => sum + Number(l.price || 0), 0);

    // Re-validate coupon server-side
    let discountAmount = 0;
    let appliedCoupon = '';
    if (params.couponCode) {
      const cpn = await evaluateCoupon(params.couponCode, subtotal, params.userId);
      if (cpn.valid) {
        discountAmount = cpn.discountAmount;
        appliedCoupon = cpn.code;
        if (params.paymentStatus === 'paid') {
          await db.coupons.updateOne(
            { code: cpn.code },
            { $inc: { [`usedBy.${params.userId}`]: 1 } }
          );
        }
      }
    }

    const totalAmount = Math.max(0, subtotal - discountAmount);
    const bookingId = generateId('bkg');
    const bookingCode = generateBookingCode();
    const isConfirmed = params.paymentStatus === 'paid';

    // Atomically flip seats to booked (verify still held by this reservationGroupId)
    for (const lock of locks) {
      const updated = await db.seats.findOneAndUpdate(
        {
          scheduleId,
          seatNumber: lock.seatNumber,
          reservationGroupId: params.reservationGroupId,
          reservedBy: params.userId,
        },
        {
          $set: {
            status: 'booked',
            bookingId,
            reservedUntil: null,
          },
        },
        { returnDocument: 'after' }
      );
      if (!updated) {
        return { ok: false as const, status: 409, error: `Seat ${lock.seatNumber} could not be confirmed.` };
      }
    }

    // Remove temporary reservation locks now that seats are permanently booked
    await db.seatReservations.deleteMany({ reservationGroupId: params.reservationGroupId });

    // Generate QR code payload & Data URL
    const qrPayload = JSON.stringify({
      bookingCode,
      route: `${schedule.from} -> ${schedule.to}`,
      date: schedule.travelDate,
      seats: seatNumbers,
      mode: params.paymentMode === 'demo' ? 'DEMO' : 'VERIFIED',
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 220, margin: 1 });

    const bookingDoc: Doc = {
      _id: bookingId,
      bookingCode,
      userId: params.userId,
      scheduleId,
      busId: bus._id,
      operatorName: bus.operatorName,
      busName: bus.busName,
      busType: bus.busType,
      registrationNumber: bus.registrationNumber,
      busImageUrl: bus.imageUrl,
      from: schedule.from,
      to: schedule.to,
      travelDate: schedule.travelDate,
      departureTime: schedule.departureTime,
      arrivalTime: schedule.arrivalTime,
      durationMinutes: schedule.durationMinutes,
      boardingPoint: params.boardingPoint || schedule.boardingPoints?.[0] || schedule.from,
      droppingPoint: params.droppingPoint || schedule.droppingPoints?.[schedule.droppingPoints.length - 1] || schedule.to,
      seatNumbers,
      passengers: params.passengers,
      contactEmail: params.contactEmail,
      contactPhone: params.contactPhone,
      subtotal,
      couponCode: appliedCoupon || null,
      discountAmount,
      totalAmount,
      orderId: params.orderId,
      paymentId: params.paymentId,
      reservationGroupId: params.reservationGroupId,
      paymentMode: params.paymentMode,
      isDemoBooking: params.paymentMode === 'demo',
      paymentStatus: params.paymentStatus,
      status: isConfirmed ? 'confirmed' : 'pending_payment',
      qrDataUrl,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await db.bookings.insertOne(bookingDoc);

    // Save passenger records collection
    for (const p of params.passengers) {
      await db.passengers.insertOne({
        _id: generateId('pax'),
        bookingId,
        userId: params.userId,
        name: p.name,
        age: p.age,
        gender: p.gender,
        seatNumber: p.seatNumber,
        createdAt: new Date(),
      });
    }

    // Save payment record
    await db.payments.updateOne(
      { orderId: params.orderId },
      {
        $set: {
          bookingId,
          bookingCode,
          userId: params.userId,
          amount: totalAmount,
          currency: 'INR',
          paymentMode: params.paymentMode,
          isRealVerified: params.paymentMode === 'razorpay' && params.paymentStatus === 'paid',
          status: params.paymentStatus,
          paymentId: params.paymentId,
          updatedAt: new Date(),
        },
        $setOnInsert: {
          _id: generateId('pay'),
          orderId: params.orderId,
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );

    // Broadcast seat:booked events in real time
    for (const sn of seatNumbers) {
      broadcastScheduleEvent(scheduleId, 'seat:booked', { seatNumber: sn, bookingCode });
    }
    await syncScheduleAvailableCount(scheduleId);

    await pushNotification(
      params.userId,
      isConfirmed ? 'booking_confirmed' : 'payment_pending',
      isConfirmed ? 'Booking confirmed' : 'Payment pending',
      isConfirmed
        ? `Ticket ${bookingCode} confirmed for ${schedule.from} → ${schedule.to} (Seats ${seatNumbers.join(', ')}).`
        : `Payment for ${bookingCode} is pending verification.`,
      { bookingId, bookingCode }
    );

    return { ok: true as const, booking: bookingDoc, duplicate: false };
  });
}

function sanitizePassengers(raw: unknown, seats: string[]) {
  const arr = Array.isArray(raw) ? raw : [];
  return seats.map((seatNumber, idx) => {
    const p = arr[idx] || {};
    return {
      name: asString(p.name, 80) || `Passenger ${idx + 1}`,
      age: asNumber(p.age, 25, 1, 120),
      gender: ['male', 'female', 'other'].includes(String(p.gender).toLowerCase())
        ? String(p.gender).toLowerCase()
        : 'other',
      seatNumber,
    };
  });
}

// Create payment order (Demo or Razorpay)
router.post('/payment/create-order', requireUser, async (req: AuthRequest, res) => {
  const reservationGroupId = asString(req.body?.reservationGroupId, 80);
  const couponCode = asString(req.body?.couponCode, 32);
  const mode = req.body?.mode === 'razorpay' ? 'razorpay' : 'demo';

  const rsv = await getActiveReservation(reservationGroupId, req.userId!);
  if (!rsv) {
    res.status(409).json({ error: 'Reservation expired or not found. Please select seats again.' });
    return;
  }

  let discountAmount = 0;
  let appliedCoupon = '';
  if (couponCode) {
    const cpn = await evaluateCoupon(couponCode, rsv.totalPrice, req.userId);
    if (!cpn.valid) {
      res.status(400).json({ error: cpn.error });
      return;
    }
    discountAmount = cpn.discountAmount;
    appliedCoupon = cpn.code;
  }
  const finalAmount = Math.max(0, rsv.totalPrice - discountAmount);

  if (mode === 'razorpay') {
    if (!INTEGRATION_FLAGS.hasRazorpay) {
      res.status(400).json({ error: 'Razorpay credentials are not configured on the server. Use Demo Payment mode.' });
      return;
    }
    try {
      const auth = Buffer.from(`${ENV.RAZORPAY_KEY_ID}:${ENV.RAZORPAY_KEY_SECRET}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(finalAmount * 100),
          currency: 'INR',
          receipt: reservationGroupId,
        }),
      });
      const orderData: any = await rzpRes.json();
      if (!rzpRes.ok || !orderData?.id) {
        res.status(502).json({ error: 'Unable to create Razorpay order.' });
        return;
      }
      const db = getDb();
      await db.payments.insertOne({
        _id: generateId('pay'),
        orderId: orderData.id,
        reservationGroupId,
        userId: req.userId,
        amount: finalAmount,
        discountAmount,
        couponCode: appliedCoupon || null,
        currency: 'INR',
        paymentMode: 'razorpay',
        isRealVerified: false,
        status: 'created',
        createdAt: new Date(),
      });
      res.json({
        mode: 'razorpay',
        orderId: orderData.id,
        keyId: ENV.RAZORPAY_KEY_ID,
        amount: finalAmount,
        amountPaise: Math.round(finalAmount * 100),
        discountAmount,
        couponCode: appliedCoupon || null,
      });
      return;
    } catch {
      res.status(502).json({ error: 'Failed to connect to Razorpay gateway.' });
      return;
    }
  }

  const orderId = `demo_ord_${crypto.randomBytes(6).toString('hex')}`;
  const db = getDb();
  await db.payments.insertOne({
    _id: generateId('pay'),
    orderId,
    reservationGroupId,
    userId: req.userId,
    amount: finalAmount,
    discountAmount,
    couponCode: appliedCoupon || null,
    currency: 'INR',
    paymentMode: 'demo',
    isRealVerified: false,
    status: 'created',
    createdAt: new Date(),
  });

  res.json({
    mode: 'demo',
    orderId,
    amount: finalAmount,
    subtotal: rsv.totalPrice,
    discountAmount,
    couponCode: appliedCoupon || null,
    notice: 'Demo Payment – No Real Money Deducted.',
  });
});

// Process Demo Payment (success | pending | failure)
router.post('/payment/demo', requireUser, async (req: AuthRequest, res) => {
  const reservationGroupId = asString(req.body?.reservationGroupId, 80);
  const orderId = asString(req.body?.orderId, 80);
  const outcome = asString(req.body?.outcome, 16); // 'success' | 'pending' | 'failure'
  const boardingPoint = asString(req.body?.boardingPoint, 120);
  const droppingPoint = asString(req.body?.droppingPoint, 120);
  const contactEmail = asEmail(req.body?.contactEmail) || req.userEmail || '';
  const contactPhone = asPhone(req.body?.contactPhone);
  const couponCode = asString(req.body?.couponCode, 32);

  if (!reservationGroupId || !orderId) {
    res.status(400).json({ error: 'Missing reservation or payment order reference.' });
    return;
  }

  const db = getDb();
  const locks = await db.seatReservations.find({ reservationGroupId, userId: req.userId }).toArray();

  if (outcome === 'failure') {
    await db.payments.updateOne(
      { orderId, userId: req.userId },
      { $set: { status: 'failed', updatedAt: new Date() } }
    );
    await pushNotification(
      req.userId!,
      'payment_failed',
      'Demo payment failed',
      'Your test payment failed. Your seats remain held until the 5-minute countdown ends so you can retry.',
      { reservationGroupId, orderId }
    );
    res.status(402).json({
      status: 'failed',
      error: 'Demo payment failed. Your seats are still held briefly so you can retry or cancel.',
    });
    return;
  }

  if (locks.length === 0) {
    res.status(409).json({ error: 'Your 5-minute reservation expired. Please choose your seats again.' });
    return;
  }

  const seatNumbers = locks.map((l) => l.seatNumber);
  const passengers = sanitizePassengers(req.body?.passengers, seatNumbers);
  const paymentId = `demo_pay_${crypto.randomBytes(6).toString('hex')}`;

  const confirmed = await confirmBookingFromReservation({
    userId: req.userId!,
    reservationGroupId,
    orderId,
    paymentId,
    paymentMode: 'demo',
    paymentStatus: outcome === 'pending' ? 'pending' : 'paid',
    passengers,
    contactEmail,
    contactPhone,
    boardingPoint,
    droppingPoint,
    couponCode,
  });

  if (!confirmed.ok) {
    res.status(confirmed.status).json({ error: confirmed.error });
    return;
  }

  res.status(201).json({
    status: outcome === 'pending' ? 'pending' : 'success',
    booking: confirmed.booking,
    notice: 'Demo Payment – No Real Money Deducted.',
  });
});

// Verify real Razorpay payment signature (HMAC-SHA256)
router.post('/payment/razorpay-verify', requireUser, async (req: AuthRequest, res) => {
  if (!INTEGRATION_FLAGS.hasRazorpay) {
    res.status(400).json({ error: 'Razorpay is not configured on this server.' });
    return;
  }
  const orderId = asString(req.body?.razorpay_order_id, 100);
  const paymentId = asString(req.body?.razorpay_payment_id, 100);
  const signature = asString(req.body?.razorpay_signature, 200);
  const reservationGroupId = asString(req.body?.reservationGroupId, 80);

  if (!orderId || !paymentId || !signature || !reservationGroupId) {
    res.status(400).json({ error: 'Incomplete payment verification data.' });
    return;
  }

  const expectedSignature = crypto
    .createHmac('sha256', ENV.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  if (!safeEqual(expectedSignature, signature)) {
    const db = getDb();
    await db.payments.updateOne({ orderId }, { $set: { status: 'failed', failureReason: 'signature_mismatch', updatedAt: new Date() } });
    res.status(400).json({ error: 'Payment signature verification failed. Booking was not confirmed.' });
    return;
  }

  const db = getDb();
  const locks = await db.seatReservations.find({ reservationGroupId, userId: req.userId }).toArray();
  const seatNumbers = locks.map((l) => l.seatNumber);
  const passengers = sanitizePassengers(req.body?.passengers, seatNumbers);

  const confirmed = await confirmBookingFromReservation({
    userId: req.userId!,
    reservationGroupId,
    orderId,
    paymentId,
    paymentMode: 'razorpay',
    paymentStatus: 'paid',
    passengers,
    contactEmail: asEmail(req.body?.contactEmail) || req.userEmail || '',
    contactPhone: asPhone(req.body?.contactPhone),
    boardingPoint: asString(req.body?.boardingPoint, 120),
    droppingPoint: asString(req.body?.droppingPoint, 120),
    couponCode: asString(req.body?.couponCode, 32),
  });

  if (!confirmed.ok) {
    res.status(confirmed.status).json({ error: confirmed.error });
    return;
  }

  res.status(201).json({ status: 'success', booking: confirmed.booking });
});

// My Bookings
router.get('/my', requireUser, async (req: AuthRequest, res) => {
  const db = getDb();
  const bookings = await db.bookings.find({ userId: req.userId }).sort({ createdAt: -1 }).toArray();
  res.json({ bookings });
});

// Ticket detail with QR code
router.get('/:bookingId/ticket', requireUser, async (req: AuthRequest, res) => {
  const id = asString(req.params.bookingId, 80);
  const db = getDb();
  const booking = await db.bookings.findOne({ $or: [{ _id: id }, { bookingCode: id.toUpperCase() }], userId: req.userId });
  if (!booking) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  if (!booking.qrDataUrl) {
    const qrPayload = JSON.stringify({
      bookingCode: booking.bookingCode,
      route: `${booking.from} -> ${booking.to}`,
      date: booking.travelDate,
      seats: booking.seatNumbers,
    });
    booking.qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 220, margin: 1 });
  }
  res.json({ booking });
});

// Cancel booking & release seats
router.post('/:bookingId/cancel', requireUser, async (req: AuthRequest, res) => {
  const id = asString(req.params.bookingId, 80);
  const db = getDb();
  const booking = await db.bookings.findOne({ _id: id, userId: req.userId });
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.status === 'cancelled') {
    res.status(400).json({ error: 'Booking is already cancelled.' });
    return;
  }

  await db.bookings.updateOne(
    { _id: booking._id },
    { $set: { status: 'cancelled', paymentStatus: booking.paymentStatus === 'paid' ? 'refund_initiated' : 'cancelled', cancelledAt: new Date(), updatedAt: new Date() } }
  );

  // Release seats back to available
  for (const sn of booking.seatNumbers || []) {
    await db.seats.updateOne(
      { scheduleId: booking.scheduleId, seatNumber: sn, bookingId: booking._id },
      { $set: { status: 'available', bookingId: null, reservedBy: null, reservationGroupId: null, reservedUntil: null } }
    );
    broadcastScheduleEvent(booking.scheduleId, 'seat:released', { seatNumber: sn, reason: 'booking_cancelled' });
  }
  await syncScheduleAvailableCount(booking.scheduleId);

  await db.payments.updateOne(
    { bookingId: booking._id },
    { $set: { status: booking.paymentStatus === 'paid' ? 'refund_initiated' : 'cancelled', updatedAt: new Date() } }
  );

  await pushNotification(
    req.userId!,
    'booking_cancelled',
    'Booking cancelled',
    `Ticket ${booking.bookingCode} (${booking.from} → ${booking.to}) has been cancelled. ${booking.isDemoBooking ? 'No real money was charged.' : 'Refund initiated.'}`,
    { bookingId: booking._id, bookingCode: booking.bookingCode }
  );

  const updated = await db.bookings.findOne({ _id: booking._id });
  res.json({ booking: updated });
});

// User Dashboard Profile & Settings
router.put('/user/profile', requireUser, async (req: AuthRequest, res) => {
  const name = asString(req.body?.name, 80);
  const phone = asPhone(req.body?.phone);
  if (name.length < 2) {
    res.status(400).json({ error: 'Please enter a valid name.' });
    return;
  }
  const db = getDb();
  await db.users.updateOne(
    { _id: req.userId },
    { $set: { name, ...(phone ? { phone } : {}), updatedAt: new Date() } }
  );
  const user = await db.users.findOne({ _id: req.userId });
  res.json({ user: sanitizeUser(user) });
});

router.post('/user/passengers', requireUser, async (req: AuthRequest, res) => {
  const name = asString(req.body?.name, 80);
  const age = asNumber(req.body?.age, 25, 1, 120);
  const gender = ['male', 'female', 'other'].includes(String(req.body?.gender).toLowerCase())
    ? String(req.body.gender).toLowerCase()
    : 'other';
  if (name.length < 2) {
    res.status(400).json({ error: 'Passenger name is required.' });
    return;
  }
  const db = getDb();
  const entry = { _id: generateId('spax'), name, age, gender };
  await db.users.updateOne({ _id: req.userId }, { $push: { savedPassengers: entry } });
  const user = await db.users.findOne({ _id: req.userId });
  res.status(201).json({ savedPassengers: user?.savedPassengers || [] });
});

router.delete('/user/passengers/:id', requireUser, async (req: AuthRequest, res) => {
  const id = asString(req.params.id, 60);
  const db = getDb();
  await db.users.updateOne({ _id: req.userId }, { $pull: { savedPassengers: { _id: id } } });
  const user = await db.users.findOne({ _id: req.userId });
  res.json({ savedPassengers: user?.savedPassengers || [] });
});

router.post('/user/favourites', requireUser, async (req: AuthRequest, res) => {
  const from = asString(req.body?.from, 60);
  const to = asString(req.body?.to, 60);
  if (!from || !to) {
    res.status(400).json({ error: 'Both cities are required.' });
    return;
  }
  const db = getDb();
  const entry = { _id: generateId('fav'), from, to };
  await db.users.updateOne({ _id: req.userId }, { $push: { favouriteRoutes: entry } });
  const user = await db.users.findOne({ _id: req.userId });
  res.status(201).json({ favouriteRoutes: user?.favouriteRoutes || [] });
});

router.delete('/user/favourites/:id', requireUser, async (req: AuthRequest, res) => {
  const id = asString(req.params.id, 60);
  const db = getDb();
  await db.users.updateOne({ _id: req.userId }, { $pull: { favouriteRoutes: { _id: id } } });
  const user = await db.users.findOne({ _id: req.userId });
  res.json({ favouriteRoutes: user?.favouriteRoutes || [] });
});

router.get('/user/payments', requireUser, async (req: AuthRequest, res) => {
  const db = getDb();
  const payments = await db.payments.find({ userId: req.userId }).sort({ createdAt: -1 }).toArray();
  res.json({ payments });
});

router.get('/user/notifications', requireUser, async (req: AuthRequest, res) => {
  const db = getDb();
  const notifications = await db.notifications.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(30).toArray();
  res.json({ notifications });
});

router.post('/user/notifications/read-all', requireUser, async (req: AuthRequest, res) => {
  const db = getDb();
  await db.notifications.updateMany({ userId: req.userId, read: false }, { $set: { read: true } });
  res.json({ ok: true });
});

router.post('/reviews', requireUser, async (req: AuthRequest, res) => {
  const busId = asString(req.body?.busId, 80);
  const rating = asNumber(req.body?.rating, 5, 1, 5);
  const comment = asString(req.body?.comment, 400);
  const route = asString(req.body?.route, 100);
  if (!busId || comment.length < 4) {
    res.status(400).json({ error: 'Please write a short review.' });
    return;
  }
  const db = getDb();
  const user = await db.users.findOne({ _id: req.userId });
  const review = {
    _id: generateId('rev'),
    busId,
    userId: req.userId,
    userName: user?.name || 'Traveler',
    rating,
    comment,
    route: route || 'Intercity Journey',
    createdAt: new Date(),
  };
  await db.reviews.insertOne(review);
  res.status(201).json({ review });
});

export default router;
