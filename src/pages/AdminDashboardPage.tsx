import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, LogOut, Plus, Shield, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, formatCurrency, todayYmd } from '../services/api.ts';

export const AdminDashboardPage: React.FC = () => {
  const { admin, setAdminSession, logoutAdmin, t, addToast } = useApp();

  const [setupStatus, setSetupStatus] = useState<{ setupRequired: boolean; envPasscodeConfigured: boolean } | null>(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authName, setAuthName] = useState('BusGo Admin');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<'stats' | 'buses' | 'routes' | 'schedules' | 'bookings' | 'offers' | 'users'>('stats');
  const [stats, setStats] = useState<any>(null);
  const [buses, setBuses] = useState<any[]>([]);
  const [routes, setRoutes] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);

  // New Bus form
  const [newBus, setNewBus] = useState({
    operatorName: '',
    busName: '',
    registrationNumber: '',
    layoutType: 'sleeper',
    isAC: true,
    imageUrl: '',
    amenities: 'Wi-Fi, Charging Point, Live Tracking',
    pickTag: 'Recommended',
  });

  // New Route form
  const [newRoute, setNewRoute] = useState({ from: '', to: '', distanceKm: '200', durationMinutes: '240' });

  // New Schedule form
  const [newSched, setNewSched] = useState({
    busId: '',
    routeId: '',
    travelDate: todayYmd(1),
    departureTime: '21:00',
    arrivalTime: '05:30',
    basePrice: '850',
  });

  // New Offer form
  const [newOffer, setNewOffer] = useState({
    name: '',
    category: 'Festival',
    couponCode: '',
    discountType: 'percent',
    discountValue: '15',
    minAmount: '500',
    maxDiscount: '250',
    validUntil: todayYmd(60),
  });

  useEffect(() => {
    apiRequest('/api/admin/auth/status').then(setSetupStatus).catch(() => {});
  }, [admin]);

  const loadAll = useCallback(async () => {
    if (!admin) return;
    try {
      const [st, bs, rt, sc, bk, of, us] = await Promise.all([
        apiRequest('/api/admin/stats', { isAdmin: true }),
        apiRequest('/api/admin/buses', { isAdmin: true }),
        apiRequest('/api/admin/routes', { isAdmin: true }),
        apiRequest('/api/admin/schedules', { isAdmin: true }),
        apiRequest('/api/admin/bookings', { isAdmin: true }),
        apiRequest('/api/admin/offers', { isAdmin: true }),
        apiRequest('/api/admin/users', { isAdmin: true }),
      ]);
      setStats(st);
      setBuses(bs.buses || []);
      setRoutes(rt.routes || []);
      setSchedules(sc.schedules || []);
      setBookings(bk.bookings || []);
      setReservations(bk.activeReservations || []);
      setOffers(of.offers || []);
      setUsers(us.users || []);
    } catch (err: any) {
      addToast(err.message || 'Admin data refresh failed.', 'error');
    }
  }, [admin, addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const endpoint = setupStatus?.setupRequired ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const body = setupStatus?.setupRequired
        ? { name: authName, email: authEmail, password: authPassword }
        : { email: authEmail, password: authPassword };
      const res = await apiRequest(endpoint, { method: 'POST', body: JSON.stringify(body), isAdmin: true });
      setAdminSession(res.admin, res.token);
      addToast(setupStatus?.setupRequired ? 'Admin account claimed.' : 'Signed in to Admin Console.', 'success');
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      addToast('Image file must be smaller than 1.2 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewBus((prev) => ({ ...prev, imageUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const inputClass = 'aurora-input px-3 py-2 rounded-xl text-xs';

  if (!admin) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 animate-fade-in">
        <div className="aurora-card rounded-2xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-[#5227FF] via-[#7A56FF] to-[#5227FF]" />
          <div className="p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#1E1730] dark:text-[#FFFFFF]">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#5227FF]/15 via-[#7A56FF]/15 to-[#5227FF]/20 border border-[#E4DCF0] dark:border-[#38BDF8]/25 flex items-center justify-center">
                <Shield className="w-4.5 h-4.5 text-[#5227FF] dark:text-[#38BDF8]" />
              </div>
              <h1 className="font-display text-xl font-bold tracking-tight">
                {setupStatus?.setupRequired ? t('admin.setupTitle') : t('admin.title')}
              </h1>
            </div>

            <p className="text-xs text-[#625878] dark:text-[#94A3B8] leading-relaxed">
              {setupStatus?.setupRequired ? t('admin.setupHint') : 'Separate administrator credentials are required to access fleet and booking management.'}
            </p>

            {authError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
                {authError}
              </div>
            )}

            <form onSubmit={handleAdminAuth} className="space-y-3.5">
              {setupStatus?.setupRequired && (
                <div>
                  <label className="block text-xs font-medium text-[#625878] dark:text-[#94A3B8] mb-1">Admin Name</label>
                  <input required value={authName} onChange={(e) => setAuthName(e.target.value)} className={`${inputClass} w-full`} />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#625878] dark:text-[#94A3B8] mb-1">Admin Email</label>
                <input type="email" required={!setupStatus?.envPasscodeConfigured} value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} className={`${inputClass} w-full`} placeholder="admin@busgo.com" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#625878] dark:text-[#94A3B8] mb-1">
                  {setupStatus?.envPasscodeConfigured ? 'Admin Passcode / Password' : 'Password (min 8 chars)'}
                </label>
                <input type="password" required minLength={setupStatus?.setupRequired ? 8 : 4} value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} className={`${inputClass} w-full`} />
              </div>
              <button type="submit" disabled={authBusy} className="aurora-btn-primary w-full py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer">
                {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{setupStatus?.setupRequired ? 'Claim Admin Access' : 'Sign In to Admin'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E4DCF0] dark:border-white/[0.08]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1730] dark:text-[#FFFFFF] tracking-tight">{t('admin.title')}</h1>
          <p className="text-xs text-[#625878] dark:text-[#94A3B8] mt-0.5">
            {admin.email} · {stats?.databaseMode === 'mongodb-atlas' ? 'MongoDB Atlas connected' : 'Local atomic Mongo-compatible store'}
          </p>
        </div>
        <button
          type="button"
          onClick={logoutAdmin}
          className="aurora-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{t('nav.signout')}</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="aurora-elevated flex flex-wrap gap-1 p-1 rounded-xl w-fit">
        {(['stats', 'buses', 'routes', 'schedules', 'bookings', 'offers', 'users'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              tab === key
                ? 'bg-[#FFFFFF] dark:bg-[#1E293B] text-[#5227FF] dark:text-[#38BDF8] shadow-xs dark:border dark:border-[#38BDF8]/25'
                : 'text-[#625878] dark:text-[#94A3B8] hover:text-[#1E1730] dark:hover:text-[#FFFFFF]'
            }`}
          >
            {t(`admin.${key}`)}
          </button>
        ))}
      </div>

      {/* STATS */}
      {tab === 'stats' && stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: t('admin.totalUsers'), value: stats.totalUsers, accent: false },
            { label: t('admin.totalBuses'), value: stats.totalBuses, accent: false },
            { label: t('admin.totalBookings'), value: stats.totalBookings, accent: false },
            { label: t('admin.upcomingJourneys'), value: stats.upcomingJourneys, accent: false },
            { label: t('admin.completedJourneys'), value: stats.completedJourneys, accent: false },
            { label: t('admin.cancelledBookings'), value: stats.cancelledBookings, accent: false },
            { label: t('admin.activeLocks'), value: stats.activeReservations, accent: false },
            { label: t('admin.paymentRecords'), value: stats.totalPaymentRecords, accent: false },
            { label: t('admin.verifiedRevenue'), value: formatCurrency(stats.verifiedRealRevenue), accent: true },
            { label: t('admin.demoVolume'), value: formatCurrency(stats.demoVolume), accent: true },
          ].map((k) => (
            <div key={k.label} className="aurora-card aurora-card-hover p-5 rounded-2xl">
              <span className="text-xs font-medium text-[#625878] dark:text-[#94A3B8]">{k.label}</span>
              <p className={`font-mono text-2xl font-bold tabular-nums mt-1.5 ${k.accent ? 'aurora-gradient-text' : 'text-[#1E1730] dark:text-[#FFFFFF]'}`}>{k.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* BUSES */}
      {tab === 'buses' && (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiRequest('/api/admin/buses', {
                  method: 'POST',
                  isAdmin: true,
                  body: JSON.stringify({
                    ...newBus,
                    amenities: newBus.amenities.split(',').map((s) => s.trim()).filter(Boolean),
                  }),
                });
                setNewBus({ operatorName: '', busName: '', registrationNumber: '', layoutType: 'sleeper', isAC: true, imageUrl: '', amenities: 'Wi-Fi, Charging Point, Live Tracking', pickTag: 'Recommended' });
                addToast('Bus added to fleet.', 'success');
                loadAll();
              } catch (err: any) {
                addToast(err.message, 'error');
              }
            }}
            className="aurora-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3"
          >
            <input required placeholder="Operator Name" value={newBus.operatorName} onChange={(e) => setNewBus({ ...newBus, operatorName: e.target.value })} className={inputClass} />
            <input required placeholder="Bus Model Name" value={newBus.busName} onChange={(e) => setNewBus({ ...newBus, busName: e.target.value })} className={inputClass} />
            <input required placeholder="Registration No." value={newBus.registrationNumber} onChange={(e) => setNewBus({ ...newBus, registrationNumber: e.target.value })} className={inputClass} />
            <select value={newBus.layoutType} onChange={(e) => setNewBus({ ...newBus, layoutType: e.target.value })} className={inputClass}>
              <option value="sleeper">Sleeper (2+1)</option>
              <option value="seater">Seater (2+2)</option>
              <option value="sleeper_seater">Sleeper / Seater</option>
            </select>
            <input placeholder="Amenities (comma-separated)" value={newBus.amenities} onChange={(e) => setNewBus({ ...newBus, amenities: e.target.value })} className={inputClass} />
            <input placeholder="Image URL (optional)" value={newBus.imageUrl} onChange={(e) => setNewBus({ ...newBus, imageUrl: e.target.value })} className={inputClass} />
            <label className="px-3 py-2 rounded-xl border border-dashed border-[#E4DCF0] dark:border-[#2C4678] hover:border-[#B497CF] dark:hover:border-[#C49A45] text-xs text-[#625878] dark:text-[#94A3B8] cursor-pointer flex items-center justify-center transition-colors">
              <span>Upload Bus Image</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageFile} className="sr-only" />
            </label>
            <button type="submit" className="aurora-btn-primary px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> {t('admin.addBus')}
            </button>
          </form>

          <div className="aurora-card rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F8F5FC]/90 dark:bg-[#1E293B] text-[#625878] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Operator</th>
                  <th className="px-4 py-3 text-left font-semibold">Registration</th>
                  <th className="px-4 py-3 text-left font-semibold">Type</th>
                  <th className="px-4 py-3 text-right font-semibold">Seats</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DCF0] dark:divide-white/[0.07]">
                {buses.map((b) => (
                  <tr key={b._id} className="hover:bg-[#F8F5FC]/70 dark:hover:bg-[#FFFEFA]/[0.03] transition-colors">
                    <td className="px-4 py-3 font-semibold text-[#1E1730] dark:text-[#FFFFFF]">{b.operatorName} <span className="font-normal text-[#625878] dark:text-[#94A3B8]">· {b.busName}</span></td>
                    <td className="px-4 py-3 font-mono text-[#5227FF] dark:text-[#38BDF8]">{b.registrationNumber}</td>
                    <td className="px-4 py-3 text-[#1E1730] dark:text-[#94A3B8]">{b.busType}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#1E1730] dark:text-[#FFFFFF]">{b.totalSeats}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/buses/${b._id}`, { method: 'DELETE', isAdmin: true });
                          loadAll();
                        }}
                        className="text-rose-500 hover:text-rose-400 transition-colors cursor-pointer"
                        aria-label={t('admin.delete')}
                      >
                        <Trash2 className="w-4 h-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ROUTES */}
      {tab === 'routes' && (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/api/admin/routes', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({
                  from: newRoute.from,
                  to: newRoute.to,
                  distanceKm: Number(newRoute.distanceKm),
                  durationMinutes: Number(newRoute.durationMinutes),
                }),
              });
              setNewRoute({ from: '', to: '', distanceKm: '200', durationMinutes: '240' });
              addToast('Route added.', 'success');
              loadAll();
            }}
            className="aurora-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3"
          >
            <input required placeholder="From City" value={newRoute.from} onChange={(e) => setNewRoute({ ...newRoute, from: e.target.value })} className={inputClass} />
            <input required placeholder="To City" value={newRoute.to} onChange={(e) => setNewRoute({ ...newRoute, to: e.target.value })} className={inputClass} />
            <input type="number" placeholder="Distance (km)" value={newRoute.distanceKm} onChange={(e) => setNewRoute({ ...newRoute, distanceKm: e.target.value })} className={inputClass} />
            <input type="number" placeholder="Duration (min)" value={newRoute.durationMinutes} onChange={(e) => setNewRoute({ ...newRoute, durationMinutes: e.target.value })} className={inputClass} />
            <button type="submit" className="aurora-btn-primary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">{t('admin.addRoute')}</button>
          </form>

          <div className="aurora-card rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F8F5FC]/90 dark:bg-[#1E293B] text-[#625878] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Corridor</th>
                  <th className="px-4 py-3 text-right font-semibold">Distance</th>
                  <th className="px-4 py-3 text-right font-semibold">Duration</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DCF0] dark:divide-white/[0.07]">
                {routes.map((r) => (
                  <tr key={r._id} className="hover:bg-[#F8F5FC]/70 dark:hover:bg-[#FFFEFA]/[0.03] transition-colors">
                    <td className="px-4 py-3 font-semibold text-[#1E1730] dark:text-[#FFFFFF]">{r.from} <span className="text-[#7A56FF] dark:text-[#38BDF8]">→</span> {r.to}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#1E1730] dark:text-[#94A3B8]">{r.distanceKm} km</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#1E1730] dark:text-[#94A3B8]">{r.durationMinutes} min</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/routes/${r._id}`, { method: 'DELETE', isAdmin: true });
                          loadAll();
                        }}
                        className="text-rose-500 hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SCHEDULES */}
      {tab === 'schedules' && (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/api/admin/schedules', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({ ...newSched, basePrice: Number(newSched.basePrice) }),
              });
              addToast('Schedule created with live seat map.', 'success');
              loadAll();
            }}
            className="aurora-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-3"
          >
            <select required value={newSched.busId} onChange={(e) => setNewSched({ ...newSched, busId: e.target.value })} className={inputClass}>
              <option value="">Select Bus</option>
              {buses.map((b) => <option key={b._id} value={b._id}>{b.operatorName} ({b.registrationNumber})</option>)}
            </select>
            <select required value={newSched.routeId} onChange={(e) => setNewSched({ ...newSched, routeId: e.target.value })} className={inputClass}>
              <option value="">Select Route</option>
              {routes.map((r) => <option key={r._id} value={r._id}>{r.from} → {r.to}</option>)}
            </select>
            <input type="date" required value={newSched.travelDate} onChange={(e) => setNewSched({ ...newSched, travelDate: e.target.value })} className={inputClass} />
            <input type="time" required value={newSched.departureTime} onChange={(e) => setNewSched({ ...newSched, departureTime: e.target.value })} className={inputClass} />
            <input type="time" required value={newSched.arrivalTime} onChange={(e) => setNewSched({ ...newSched, arrivalTime: e.target.value })} className={inputClass} />
            <input type="number" required placeholder="Fare ₹" value={newSched.basePrice} onChange={(e) => setNewSched({ ...newSched, basePrice: e.target.value })} className={inputClass} />
            <button type="submit" className="aurora-btn-primary px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer">{t('admin.addSchedule')}</button>
          </form>

          <div className="aurora-card rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F8F5FC]/90 dark:bg-[#1E293B] text-[#625878] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Route</th>
                  <th className="px-4 py-3 text-left font-semibold">Operator</th>
                  <th className="px-4 py-3 text-left font-semibold">Date</th>
                  <th className="px-4 py-3 text-left font-semibold">Time</th>
                  <th className="px-4 py-3 text-right font-semibold">Available</th>
                  <th className="px-4 py-3 text-right font-semibold">Fare</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DCF0] dark:divide-white/[0.07]">
                {schedules.slice(0, 30).map((s) => (
                  <tr key={s._id} className="hover:bg-[#F8F5FC]/70 dark:hover:bg-[#FFFEFA]/[0.03] transition-colors">
                    <td className="px-4 py-3 font-semibold text-[#1E1730] dark:text-[#FFFFFF]">{s.from} <span className="text-[#7A56FF] dark:text-[#38BDF8]">→</span> {s.to}</td>
                    <td className="px-4 py-3 text-[#1E1730] dark:text-[#94A3B8]">{s.operatorName}</td>
                    <td className="px-4 py-3 font-mono text-[#1E1730] dark:text-[#94A3B8]">{s.travelDate}</td>
                    <td className="px-4 py-3 font-mono text-[#1E1730] dark:text-[#94A3B8]">{s.departureTime} – {s.arrivalTime}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#1E1730] dark:text-[#FFFFFF]">{s.availableSeats}/{s.totalSeats}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#5227FF] dark:text-[#38BDF8]">{formatCurrency(s.basePrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BOOKINGS & ACTIVE RESERVATIONS */}
      {tab === 'bookings' && (
        <div className="space-y-6">
          <div className="aurora-card rounded-2xl p-5">
            <h2 className="font-display text-base font-bold text-[#1E1730] dark:text-[#FFFFFF] mb-2">
              Active 5-Minute Seat Locks ({reservations.length})
            </h2>
            {reservations.length === 0 ? (
              <p className="text-xs text-[#625878] dark:text-[#94A3B8]">No active temporary seat holds right now.</p>
            ) : (
              <div className="space-y-1.5 text-xs">
                {reservations.map((r) => (
                  <div key={r._id} className="flex justify-between font-mono py-1.5 border-b last:border-b-0 border-[#E4DCF0] dark:border-white/[0.07]">
                    <span className="text-[#1E1730] dark:text-[#FFFFFF]">{r.scheduleId} · Seat {r.seatNumber} ({r.userName})</span>
                    <span className="text-amber-600 dark:text-amber-400">Expires {new Date(r.expiresAt).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="aurora-card rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F8F5FC]/90 dark:bg-[#1E293B] text-[#625878] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Booking ID</th>
                  <th className="px-4 py-3 text-left font-semibold">Route</th>
                  <th className="px-4 py-3 text-left font-semibold">Seats</th>
                  <th className="px-4 py-3 text-left font-semibold">Mode / Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DCF0] dark:divide-white/[0.07]">
                {bookings.map((b) => (
                  <tr key={b._id} className="hover:bg-[#F8F5FC]/70 dark:hover:bg-[#FFFEFA]/[0.03] transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-[#5227FF] dark:text-[#38BDF8]">{b.bookingCode}</td>
                    <td className="px-4 py-3 text-[#1E1730] dark:text-[#FFFFFF]">{b.from} → {b.to} ({b.travelDate})</td>
                    <td className="px-4 py-3 font-mono text-[#1E1730] dark:text-[#94A3B8]">{(b.seatNumbers || []).join(', ')}</td>
                    <td className="px-4 py-3 capitalize text-[#1E1730] dark:text-[#94A3B8]">{b.paymentMode} · {b.status}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#1E1730] dark:text-[#FFFFFF]">{formatCurrency(b.totalAmount)}</td>
                    <td className="px-4 py-3 text-right">
                      {b.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/bookings/${b._id}/cancel`, { method: 'POST', isAdmin: true });
                            addToast('Booking cancelled.', 'info');
                            loadAll();
                          }}
                          className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* OFFERS */}
      {tab === 'offers' && (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest('/api/admin/offers', {
                method: 'POST',
                isAdmin: true,
                body: JSON.stringify({
                  ...newOffer,
                  discountValue: Number(newOffer.discountValue),
                  minAmount: Number(newOffer.minAmount),
                  maxDiscount: Number(newOffer.maxDiscount),
                }),
              });
              setNewOffer({ name: '', category: 'Festival', couponCode: '', discountType: 'percent', discountValue: '15', minAmount: '500', maxDiscount: '250', validUntil: todayYmd(60) });
              addToast('Offer and coupon created.', 'success');
              loadAll();
            }}
            className="aurora-card rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3"
          >
            <input required placeholder="Offer Name" value={newOffer.name} onChange={(e) => setNewOffer({ ...newOffer, name: e.target.value })} className={inputClass} />
            <input required placeholder="Coupon Code" value={newOffer.couponCode} onChange={(e) => setNewOffer({ ...newOffer, couponCode: e.target.value.toUpperCase() })} className={`${inputClass} font-mono`} />
            <select value={newOffer.discountType} onChange={(e) => setNewOffer({ ...newOffer, discountType: e.target.value })} className={inputClass}>
              <option value="percent">Percent (%)</option>
              <option value="fixed">Fixed (₹)</option>
            </select>
            <input type="number" placeholder="Discount Value" value={newOffer.discountValue} onChange={(e) => setNewOffer({ ...newOffer, discountValue: e.target.value })} className={inputClass} />
            <input type="number" placeholder="Min Booking ₹" value={newOffer.minAmount} onChange={(e) => setNewOffer({ ...newOffer, minAmount: e.target.value })} className={inputClass} />
            <input type="number" placeholder="Max Discount ₹" value={newOffer.maxDiscount} onChange={(e) => setNewOffer({ ...newOffer, maxDiscount: e.target.value })} className={inputClass} />
            <input type="date" value={newOffer.validUntil} onChange={(e) => setNewOffer({ ...newOffer, validUntil: e.target.value })} className={inputClass} />
            <button type="submit" className="aurora-btn-primary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">{t('admin.addOffer')}</button>
          </form>

          <div className="aurora-card rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F8F5FC]/90 dark:bg-[#1E293B] text-[#625878] dark:text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Offer</th>
                  <th className="px-4 py-3 text-left font-semibold">Coupon</th>
                  <th className="px-4 py-3 text-left font-semibold">Discount</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4DCF0] dark:divide-white/[0.07]">
                {offers.map((o) => (
                  <tr key={o._id} className="hover:bg-[#F8F5FC]/70 dark:hover:bg-[#FFFEFA]/[0.03] transition-colors">
                    <td className="px-4 py-3 font-semibold text-[#1E1730] dark:text-[#FFFFFF]">{o.name}</td>
                    <td className="px-4 py-3 font-mono text-[#5227FF] dark:text-[#38BDF8]">{o.couponCode}</td>
                    <td className="px-4 py-3 text-[#1E1730] dark:text-[#94A3B8]">{o.discountLabel}</td>
                    <td className="px-4 py-3 text-[#1E1730] dark:text-[#FFFFFF]">{o.isActive ? 'Active' : 'Paused'}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/offers/${o._id}/toggle`, { method: 'PUT', isAdmin: true });
                          loadAll();
                        }}
                        className="text-[#5227FF] dark:text-[#38BDF8] font-semibold hover:underline cursor-pointer"
                      >
                        {o.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* USERS */}
      {tab === 'users' && (
        <div className="aurora-card rounded-2xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8F5FC]/90 dark:bg-[#1E293B] text-[#625878] dark:text-[#94A3B8]">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Name</th>
                <th className="px-4 py-3 text-left font-semibold">Email</th>
                <th className="px-4 py-3 text-left font-semibold">Phone</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4DCF0] dark:divide-white/[0.07]">
              {users.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-[#625878] dark:text-[#94A3B8]">No registered users yet.</td></tr>
              ) : (
                users.map((u) => (
                  <tr key={u._id} className="hover:bg-[#F8F5FC]/70 dark:hover:bg-[#FFFEFA]/[0.03] transition-colors">
                    <td className="px-4 py-3 font-semibold text-[#1E1730] dark:text-[#FFFFFF]">{u.name}</td>
                    <td className="px-4 py-3 text-[#1E1730] dark:text-[#94A3B8]">{u.email}</td>
                    <td className="px-4 py-3 font-mono text-[#1E1730] dark:text-[#94A3B8]">{u.phone || '—'}</td>
                    <td className="px-4 py-3 text-[#1E1730] dark:text-[#FFFFFF]">{u.isBlocked ? 'Suspended' : 'Active'}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/users/${u._id}/toggle-block`, { method: 'PUT', isAdmin: true });
                          loadAll();
                        }}
                        className="text-xs font-semibold text-[#5227FF] dark:text-[#38BDF8] hover:underline cursor-pointer"
                      >
                        {u.isBlocked ? t('admin.unblock') : t('admin.block')}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
