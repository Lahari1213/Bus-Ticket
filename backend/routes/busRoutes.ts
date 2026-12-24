import { Router } from 'express';
import { getDb } from '../config/db.ts';
import { asNumber, asString, escapeRegex, isValidDateYmd } from '../utils/security.ts';
import { cleanupExpiredReservations } from '../services/reservationService.ts';
import { optionalUser, type AuthRequest } from '../middleware/auth.ts';

const router = Router();

// Distinct cities for From / To autocomplete
router.get('/cities', async (req, res) => {
  const q = asString(req.query.q, 60).toLowerCase();
  const db = getDb();
  const routes = await db.routes.find({}).toArray();
  const citySet = new Set<string>();
  for (const r of routes) {
    if (r.from) citySet.add(r.from);
    if (r.to) citySet.add(r.to);
  }
  let cities = Array.from(citySet).sort();
  if (q) {
    cities = cities.filter((c) => c.toLowerCase().includes(q));
  }
  res.json({ cities });
});

// Popular routes summary
router.get('/popular-routes', async (_req, res) => {
  const db = getDb();
  const routes = await db.routes.find({ isPopular: true }).toArray();
  const enriched = await Promise.all(
    routes.slice(0, 6).map(async (r) => {
      const sample = await db.schedules.find({ routeId: r._id, isActive: true }).sort({ basePrice: 1 }).limit(1).toArray();
      return {
        _id: r._id,
        from: r.from,
        to: r.to,
        distanceKm: r.distanceKm,
        durationMinutes: r.durationMinutes,
        startingPrice: sample[0]?.basePrice || 450,
      };
    })
  );
  res.json({ routes: enriched });
});

// Homepage Bus Picks & Recommendations
router.get('/picks', async (_req, res) => {
  const db = getDb();
  const buses = await db.buses.find({ isActive: true }).toArray();
  const today = new Date().toISOString().slice(0, 10);

  const picks = await Promise.all(
    buses.slice(0, 6).map(async (bus) => {
      const scheds = await db.schedules.find({ busId: bus._id, travelDate: { $gte: today }, isActive: true }).sort({ travelDate: 1 }).limit(1).toArray();
      const s = scheds[0];
      return {
        busId: bus._id,
        operatorName: bus.operatorName,
        busName: bus.busName,
        busType: bus.busType,
        isAC: bus.isAC,
        layoutType: bus.layoutType,
        imageUrl: bus.imageUrl,
        rating: bus.rating,
        reviewCount: bus.reviewCount,
        pickTag: bus.pickTag || 'Recommended',
        amenities: bus.amenities || [],
        registrationNumber: bus.registrationNumber,
        sampleScheduleId: s?._id || null,
        from: s?.from || null,
        to: s?.to || null,
        travelDate: s?.travelDate || today,
        departureTime: s?.departureTime || null,
        price: s?.basePrice || null,
        availableSeats: s?.availableSeats ?? bus.totalSeats,
      };
    })
  );
  res.json({ picks });
});

// Bus search (strictly matches selected From, To, and Date — no hardcoded fallback destination)
router.get('/search', async (req, res) => {
  const from = asString(req.query.from, 80);
  const to = asString(req.query.to, 80);
  const date = isValidDateYmd(req.query.date);
  const passengers = asNumber(req.query.passengers, 1, 1, 6);
  const acFilter = asString(req.query.ac, 10); // 'ac' | 'nonac' | ''
  const layoutFilter = asString(req.query.layout, 20); // 'sleeper' | 'seater' | 'sleeper_seater' | ''
  const sortBy = asString(req.query.sort, 20) || 'departure';

  if (!from || !to) {
    res.status(400).json({ error: 'Please select both departure and destination cities.' });
    return;
  }
  if (!date) {
    res.status(400).json({ error: 'Please select a valid journey date.' });
    return;
  }

  await cleanupExpiredReservations();
  const db = getDb();

  const fromRe = new RegExp(`^${escapeRegex(from)}$`, 'i');
  const toRe = new RegExp(`^${escapeRegex(to)}$`, 'i');

  const schedules = await db.schedules.find({
    from: { $regex: fromRe },
    to: { $regex: toRe },
    travelDate: date,
    isActive: true,
  }).toArray();

  const buses = await db.buses.find({ isActive: true }).toArray();
  const busMap = new Map(buses.map((b) => [b._id, b]));

  let results = schedules
    .map((s) => {
      const bus = busMap.get(s.busId);
      if (!bus) return null;
      return {
        scheduleId: s._id,
        busId: bus._id,
        operatorName: bus.operatorName,
        busName: bus.busName,
        registrationNumber: bus.registrationNumber,
        busType: bus.busType,
        isAC: bus.isAC,
        layoutType: bus.layoutType,
        imageUrl: bus.imageUrl,
        amenities: bus.amenities || [],
        rating: bus.rating,
        reviewCount: bus.reviewCount,
        pickTag: bus.pickTag || '',
        from: s.from,
        to: s.to,
        travelDate: s.travelDate,
        departureTime: s.departureTime,
        arrivalTime: s.arrivalTime,
        durationMinutes: s.durationMinutes,
        boardingPoints: s.boardingPoints,
        droppingPoints: s.droppingPoints,
        basePrice: s.basePrice,
        availableSeats: s.availableSeats,
        totalSeats: s.totalSeats,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .filter((item) => item.availableSeats >= passengers);

  if (acFilter === 'ac') results = results.filter((r) => r.isAC);
  if (acFilter === 'nonac') results = results.filter((r) => !r.isAC);
  if (layoutFilter === 'sleeper') results = results.filter((r) => r.layoutType === 'sleeper' || r.layoutType === 'sleeper_seater');
  if (layoutFilter === 'seater') results = results.filter((r) => r.layoutType === 'seater' || r.layoutType === 'sleeper_seater');

  if (sortBy === 'price_asc') results.sort((a, b) => a.basePrice - b.basePrice);
  else if (sortBy === 'price_desc') results.sort((a, b) => b.basePrice - a.basePrice);
  else if (sortBy === 'rating') results.sort((a, b) => b.rating - a.rating);
  else if (sortBy === 'duration') results.sort((a, b) => a.durationMinutes - b.durationMinutes);
  else results.sort((a, b) => a.departureTime.localeCompare(b.departureTime));

  res.json({ results, query: { from, to, date, passengers } });
});

// Schedule detail + live seats + reviews (always sweeps expired locks first)
router.get('/schedules/:scheduleId', optionalUser, async (req: AuthRequest, res) => {
  const scheduleId = asString(req.params.scheduleId, 80);
  const db = getDb();
  await cleanupExpiredReservations(scheduleId);

  const schedule = await db.schedules.findOne({ _id: scheduleId, isActive: true });
  if (!schedule) {
    res.status(404).json({ error: 'Schedule not found.' });
    return;
  }

  const [bus, route, seats, reviews] = await Promise.all([
    db.buses.findOne({ _id: schedule.busId }),
    db.routes.findOne({ _id: schedule.routeId }),
    db.seats.find({ scheduleId }).sort({ deck: 1, row: 1, col: 1 }).toArray(),
    db.reviews.find({ busId: schedule.busId }).sort({ createdAt: -1 }).limit(12).toArray(),
  ]);

  const now = new Date();
  const formattedSeats = seats.map((s: Record<string, any>) => {
    let status: 'available' | 'reserved' | 'booked' = 'available';
    let isMine = false;
    let remainingSeconds = 0;

    if (s.status === 'booked') {
      status = 'booked';
    } else if (s.status === 'reserved' && s.reservedUntil && new Date(s.reservedUntil) > now) {
      status = 'reserved';
      isMine = Boolean(req.userId && s.reservedBy === req.userId);
      remainingSeconds = Math.max(0, Math.ceil((new Date(s.reservedUntil).getTime() - now.getTime()) / 1000));
    }

    return {
      seatNumber: s.seatNumber,
      deck: s.deck,
      row: s.row,
      col: s.col,
      type: s.type,
      price: s.price,
      isLadies: Boolean(s.isLadies),
      status,
      isMine,
      reservationGroupId: isMine ? s.reservationGroupId : null,
      reservedUntil: status === 'reserved' ? new Date(s.reservedUntil).toISOString() : null,
      remainingSeconds,
    };
  });

  res.json({
    schedule,
    bus,
    route,
    seats: formattedSeats,
    reviews,
    serverNow: now.toISOString(),
  });
});

// Simulated GPS tracking endpoint (clearly labeled demo data)
router.get('/tracking/:query', async (req, res) => {
  const query = asString(req.params.query, 80).toUpperCase();
  const db = getDb();

  let booking = null;
  let schedule = null;
  let route = null;
  let bus = null;

  booking = await db.bookings.findOne({ bookingCode: query });
  if (booking) {
    schedule = await db.schedules.findOne({ _id: booking.scheduleId });
  } else {
    schedule = await db.schedules.findOne({ _id: req.params.query });
  }

  if (!schedule) {
    // Allow tracking by route/bus pick for demo exploration
    const firstBus = await db.buses.find({ registrationNumber: query }).limit(1).toArray();
    if (firstBus[0]) {
      const s = await db.schedules.find({ busId: firstBus[0]._id }).limit(1).toArray();
      schedule = s[0] || null;
    }
  }

  if (!schedule) {
    res.status(404).json({ error: 'No active trip found for that booking ID or fleet number.' });
    return;
  }

  [route, bus] = await Promise.all([
    db.routes.findOne({ _id: schedule.routeId }),
    db.buses.findOne({ _id: schedule.busId }),
  ]);

  const stops = route?.stops || [];
  const totalKm = route?.distanceKm || 140;
  // Deterministic smoothly advancing progress derived from server clock (demo telemetry)
  const seedOffset = (schedule._id.split('').reduce((a: number, c: string) => a + c.charCodeAt(0), 0) % 45) + 18;
  const cycleProgress = ((Date.now() / 1000 / 2) % 35) * 0.6;
  const progressPct = Math.min(92, Math.max(12, Math.round(seedOffset + cycleProgress)));
  const distanceCoveredKm = Math.round((totalKm * progressPct) / 100);
  const distanceRemainingKm = Math.max(0, totalKm - distanceCoveredKm);
  const remainingMinutes = Math.max(8, Math.round(((schedule.durationMinutes || 180) * (100 - progressPct)) / 100));

  let currentStopIdx = 0;
  for (let i = 0; i < stops.length; i++) {
    if (stops[i].km <= distanceCoveredKm) currentStopIdx = i;
  }
  const currentStop = stops[currentStopIdx];
  const nextStop = stops[Math.min(stops.length - 1, currentStopIdx + 1)];

  // Interpolate lat/lng between current and next stop
  let lat = currentStop?.lat || 14.0;
  let lng = currentStop?.lng || 79.8;
  if (currentStop && nextStop && nextStop.km > currentStop.km) {
    const segRatio = Math.max(0, Math.min(1, (distanceCoveredKm - currentStop.km) / (nextStop.km - currentStop.km)));
    lat = Number((currentStop.lat + (nextStop.lat - currentStop.lat) * segRatio).toFixed(4));
    lng = Number((currentStop.lng + (nextStop.lng - currentStop.lng) * segRatio).toFixed(4));
  }

  res.json({
    isDemoTracking: true,
    demoLabel: 'Simulated GPS Data — Demo Mode',
    bookingCode: booking?.bookingCode || null,
    scheduleId: schedule._id,
    operatorName: bus?.operatorName || 'BusGo Express',
    busName: bus?.busName || 'Luxury Coach',
    registrationNumber: bus?.registrationNumber || 'BG-001',
    from: schedule.from,
    to: schedule.to,
    travelDate: schedule.travelDate,
    departureTime: schedule.departureTime,
    arrivalTime: schedule.arrivalTime,
    boardingPoints: schedule.boardingPoints || [],
    droppingPoints: schedule.droppingPoints || [],
    stops,
    currentLocation: { lat, lng, label: nextStop && nextStop.name !== currentStop?.name ? `Near ${currentStop?.name} → ${nextStop.name}` : currentStop?.name || schedule.from },
    progressPct,
    distanceCoveredKm,
    distanceRemainingKm,
    totalDistanceKm: totalKm,
    etaMinutes: remainingMinutes,
    speedKmh: 68,
    status: progressPct > 85 ? 'Arriving Soon' : 'On Time — En Route',
    updatedAt: new Date().toISOString(),
  });
});

// List trackable sample trips for the tracking page picker
router.get('/tracking-list', async (_req, res) => {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const scheds = await db.schedules.find({ travelDate: today, isActive: true }).limit(6).toArray();
  const buses = await db.buses.find({}).toArray();
  const busMap = new Map(buses.map((b) => [b._id, b]));
  res.json({
    trips: scheds.map((s: Record<string, any>) => ({
      scheduleId: s._id,
      operatorName: busMap.get(s.busId)?.operatorName || 'BusGo Partner',
      registrationNumber: busMap.get(s.busId)?.registrationNumber || '',
      from: s.from,
      to: s.to,
      departureTime: s.departureTime,
      arrivalTime: s.arrivalTime,
    })),
  });
});

export default router;
