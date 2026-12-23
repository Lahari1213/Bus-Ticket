import { getDb, type Doc } from '../config/db.ts';
import { ENV } from '../config/env.ts';
import { generateId } from '../utils/security.ts';
import { broadcastScheduleEvent, sendUserNotificationEvent } from '../utils/ws.ts';

async function createUserNotification(userId: string, type: string, title: string, message: string, meta: Doc = {}) {
  if (!userId || userId.startsWith('anon_')) return;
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

/**
 * Recompute and update cached availableSeats on a schedule document.
 */
export async function syncScheduleAvailableCount(scheduleId: string) {
  const db = getDb();
  const now = new Date();
  const allSeats = await db.seats.find({ scheduleId }).toArray();
  const activeCount = allSeats.filter((s) => {
    if (s.status === 'booked') return false;
    if (s.status === 'reserved' && s.reservedUntil && new Date(s.reservedUntil) > now) return false;
    return true;
  }).length;
  await db.schedules.updateOne({ _id: scheduleId }, { $set: { availableSeats: activeCount } });
  return activeCount;
}

/**
 * Sweeps expired seat reservations across MongoDB and notifies affected users.
 * Called every 5 seconds on the server and also before every read/reserve mutation.
 */
export async function cleanupExpiredReservations(scheduleIdFilter?: string) {
  const db = getDb();
  const now = new Date();
  const filter: Doc = { expiresAt: { $lte: now } };
  if (scheduleIdFilter) filter.scheduleId = scheduleIdFilter;

  const expiredDocs = await db.seatReservations.find(filter).toArray();
  if (expiredDocs.length === 0) return 0;

  const affectedSchedules = new Set<string>();
  const notifiedGroups = new Set<string>();

  for (const resv of expiredDocs) {
    // Delete only if still expired (prevents race with late payment renewal)
    const deleted = await db.seatReservations.deleteOne({ _id: resv._id, expiresAt: { $lte: now } });
    if (deleted.deletedCount === 0) continue;

    // Release seat ONLY if still reserved by this exact reservation group
    const updated = await db.seats.findOneAndUpdate(
      {
        scheduleId: resv.scheduleId,
        seatNumber: resv.seatNumber,
        status: 'reserved',
        reservationGroupId: resv.reservationGroupId,
      },
      {
        $set: {
          status: 'available',
          reservedBy: null,
          reservationGroupId: null,
          reservedUntil: null,
        },
      },
      { returnDocument: 'after' }
    );

    if (updated) {
      affectedSchedules.add(resv.scheduleId);
      broadcastScheduleEvent(resv.scheduleId, 'seat:released', {
        seatNumber: resv.seatNumber,
        reason: 'expired',
      });
      if (!notifiedGroups.has(resv.reservationGroupId)) {
        notifiedGroups.add(resv.reservationGroupId);
        await createUserNotification(
          resv.userId,
          'reservation_expired',
          'Seat reservation expired',
          `Your 5-minute hold on ${resv.scheduleId} expired and the seats have been released.`,
          { scheduleId: resv.scheduleId, seatNumber: resv.seatNumber }
        );
      }
    }
  }

  for (const sid of affectedSchedules) {
    await syncScheduleAvailableCount(sid);
  }
  return expiredDocs.length;
}

/**
 * Atomically reserves one or more seats for a user for exactly 5 minutes.
 * Uses per-schedule mutex + conditional atomic MongoDB updates + unique compound index.
 * All-or-nothing: if any requested seat is unavailable or held by another user,
 * already-acquired seats in the batch are immediately rolled back.
 */
export async function reserveSeatsAtomic(params: {
  scheduleId: string;
  seatNumbers: string[];
  userId: string;
  userName?: string;
}) {
  const db = getDb();
  const { scheduleId, userId, userName } = params;
  const uniqueSeats = [...new Set(params.seatNumbers.map((s) => s.trim().toUpperCase()).filter(Boolean))];
  if (!scheduleId || uniqueSeats.length === 0) {
    return { ok: false as const, status: 400, error: 'Schedule and at least one seat are required.' };
  }
  if (uniqueSeats.length > 6) {
    return { ok: false as const, status: 400, error: 'You can reserve at most 6 seats per booking.' };
  }

  return db.withMutex(`schedule:${scheduleId}`, async () => {
    await cleanupExpiredReservations(scheduleId);

    const schedule = await db.schedules.findOne({ _id: scheduleId, isActive: true });
    if (!schedule) {
      return { ok: false as const, status: 404, error: 'Bus schedule not found.' };
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + ENV.RESERVATION_TTL_MS);
    const reservationGroupId = generateId('rsv');
    const acquired: Doc[] = [];

    for (const seatNumber of uniqueSeats) {
      // Atomic conditional update: only succeeds if seat is available, OR expired, OR already reserved by THIS user
      const seatDoc = await db.seats.findOneAndUpdate(
        {
          scheduleId,
          seatNumber,
          $or: [
            { status: 'available' },
            { status: 'reserved', reservedBy: userId },
            { status: 'reserved', reservedUntil: { $lte: now } },
          ],
        },
        {
          $set: {
            status: 'reserved',
            reservedBy: userId,
            reservationGroupId,
            reservedUntil: expiresAt,
          },
        },
        { returnDocument: 'after' }
      );

      if (!seatDoc) {
        // Check why it failed to return an exact status message
        const current = await db.seats.findOne({ scheduleId, seatNumber });
        // Roll back any seats already grabbed in this atomic batch
        for (const prevSeat of acquired) {
          await db.seatReservations.deleteOne({ scheduleId, seatNumber: prevSeat.seatNumber, reservationGroupId });
          await db.seats.updateOne(
            { scheduleId, seatNumber: prevSeat.seatNumber, reservationGroupId },
            { $set: { status: 'available', reservedBy: null, reservationGroupId: null, reservedUntil: null } }
          );
          broadcastScheduleEvent(scheduleId, 'seat:released', { seatNumber: prevSeat.seatNumber, reason: 'rollback' });
        }

        if (!current) {
          return { ok: false as const, status: 404, error: `Seat ${seatNumber} does not exist on this bus.` };
        }
        if (current.status === 'booked') {
          return { ok: false as const, status: 409, error: `Seat ${seatNumber} is already booked.` };
        }
        return {
          ok: false as const,
          status: 409,
          error: `Seat ${seatNumber} is temporarily reserved by another passenger.`,
          conflictedSeat: seatNumber,
        };
      }

      // Enforce unique compound lock document in seatReservations collection
      try {
        await db.seatReservations.deleteOne({ scheduleId, seatNumber, $or: [{ expiresAt: { $lte: now } }, { userId }] });
        await db.seatReservations.insertOne({
          _id: generateId('slock'),
          scheduleId,
          seatNumber,
          userId,
          userName: userName || 'Passenger',
          reservationGroupId,
          price: seatDoc.price,
          reservedAt: now,
          expiresAt,
        });
      } catch (err: any) {
        // Duplicate key (E11000) fallback guard
        await db.seats.updateOne(
          { scheduleId, seatNumber, reservationGroupId },
          { $set: { status: 'available', reservedBy: null, reservationGroupId: null, reservedUntil: null } }
        );
        for (const prevSeat of acquired) {
          await db.seatReservations.deleteOne({ scheduleId, seatNumber: prevSeat.seatNumber, reservationGroupId });
          await db.seats.updateOne(
            { scheduleId, seatNumber: prevSeat.seatNumber, reservationGroupId },
            { $set: { status: 'available', reservedBy: null, reservationGroupId: null, reservedUntil: null } }
          );
        }
        return {
          ok: false as const,
          status: 409,
          error: `Seat ${seatNumber} was just reserved by another passenger.`,
          conflictedSeat: seatNumber,
        };
      }

      acquired.push(seatDoc);
    }

    // Broadcast updates to all connected clients watching this schedule
    for (const s of acquired) {
      broadcastScheduleEvent(scheduleId, 'seat:reserved', {
        seatNumber: s.seatNumber,
        reservedBy: userId,
        reservedUntil: expiresAt.toISOString(),
        reservationGroupId,
      });
    }

    await syncScheduleAvailableCount(scheduleId);

    const totalPrice = acquired.reduce((sum, s) => sum + Number(s.price || 0), 0);

    await createUserNotification(
      userId,
      'seat_reserved',
      'Seats held for 5 minutes',
      `Seats ${acquired.map((s) => s.seatNumber).join(', ')} are reserved for you. Complete payment within 5:00 to confirm.`,
      { scheduleId, reservationGroupId, expiresAt: expiresAt.toISOString() }
    );

    return {
      ok: true as const,
      reservationGroupId,
      scheduleId,
      seats: acquired.map((s) => ({ seatNumber: s.seatNumber, price: s.price, deck: s.deck, type: s.type, isLadies: s.isLadies })),
      totalPrice,
      reservedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      serverNow: now.toISOString(),
      remainingSeconds: Math.floor(ENV.RESERVATION_TTL_MS / 1000),
    };
  });
}

/**
 * Safely releases a user's active reservation (when leaving or cancelling checkout).
 */
export async function releaseReservationAtomic(params: {
  reservationGroupId?: string;
  scheduleId?: string;
  userId: string;
}) {
  const db = getDb();
  const filter: Doc = { userId: params.userId };
  if (params.reservationGroupId) filter.reservationGroupId = params.reservationGroupId;
  if (params.scheduleId) filter.scheduleId = params.scheduleId;

  const locks = await db.seatReservations.find(filter).toArray();
  if (locks.length === 0) return { releasedCount: 0, seats: [] as string[] };

  const affectedSchedules = new Set<string>();
  const releasedSeats: string[] = [];

  for (const lock of locks) {
    await db.seatReservations.deleteOne({ _id: lock._id, userId: params.userId });
    const seat = await db.seats.findOneAndUpdate(
      {
        scheduleId: lock.scheduleId,
        seatNumber: lock.seatNumber,
        status: 'reserved',
        reservedBy: params.userId,
      },
      {
        $set: {
          status: 'available',
          reservedBy: null,
          reservationGroupId: null,
          reservedUntil: null,
        },
      },
      { returnDocument: 'after' }
    );
    if (seat) {
      releasedSeats.push(lock.seatNumber);
      affectedSchedules.add(lock.scheduleId);
      broadcastScheduleEvent(lock.scheduleId, 'seat:released', {
        seatNumber: lock.seatNumber,
        reason: 'cancelled',
      });
    }
  }

  for (const sid of affectedSchedules) {
    await syncScheduleAvailableCount(sid);
  }

  if (releasedSeats.length > 0) {
    await createUserNotification(
      params.userId,
      'seat_released',
      'Seats released',
      `Seats ${releasedSeats.join(', ')} have been released back to availability.`,
      { seats: releasedSeats }
    );
  }

  return { releasedCount: releasedSeats.length, seats: releasedSeats };
}

/**
 * Returns authoritative server-side reservation status (survives page refreshes!).
 */
export async function getActiveReservation(reservationGroupId: string, userId: string) {
  const db = getDb();
  await cleanupExpiredReservations();
  const locks = await db.seatReservations.find({ reservationGroupId, userId }).toArray();
  if (locks.length === 0) return null;

  const now = Date.now();
  const expiresAtMs = Math.min(...locks.map((l) => new Date(l.expiresAt).getTime()));
  const remainingSeconds = Math.max(0, Math.ceil((expiresAtMs - now) / 1000));
  if (remainingSeconds <= 0) {
    await cleanupExpiredReservations(locks[0].scheduleId);
    return null;
  }

  const schedule = await db.schedules.findOne({ _id: locks[0].scheduleId });
  const bus = schedule ? await db.buses.findOne({ _id: schedule.busId }) : null;

  return {
    reservationGroupId,
    scheduleId: locks[0].scheduleId,
    schedule,
    bus,
    seats: locks.map((l) => ({ seatNumber: l.seatNumber, price: l.price })),
    totalPrice: locks.reduce((sum, l) => sum + Number(l.price || 0), 0),
    expiresAt: new Date(expiresAtMs).toISOString(),
    serverNow: new Date(now).toISOString(),
    remainingSeconds,
  };
}

let sweeperStarted = false;
export function startReservationSweeper() {
  if (sweeperStarted) return;
  sweeperStarted = true;
  setInterval(() => {
    cleanupExpiredReservations().catch((err) => {
      console.error('[BusGo Sweeper] Error releasing expired reservations:', err);
    });
  }, 5000);
}
