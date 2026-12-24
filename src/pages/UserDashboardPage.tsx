import React, { useEffect, useState } from 'react';
import { Bell, CreditCard, Heart, Plus, Trash2, User, Users } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, formatCurrency, todayYmd } from '../services/api.ts';

interface UserDashboardPageProps {
  onNavigateBookings: () => void;
  onNavigateOffers: () => void;
}

export const UserDashboardPage: React.FC<UserDashboardPageProps> = ({ onNavigateBookings, onNavigateOffers }) => {
  const { user, refreshUser, notifications, markAllNotificationsRead, addToast, t } = useApp();
  const [section, setSection] = useState<'overview' | 'profile' | 'passengers' | 'favourites' | 'payments' | 'notifications'>('overview');

  const [bookings, setBookings] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);

  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');

  const [paxName, setPaxName] = useState('');
  const [paxAge, setPaxAge] = useState('25');
  const [paxGender, setPaxGender] = useState('male');

  const [favFrom, setFavFrom] = useState('');
  const [favTo, setFavTo] = useState('');

  useEffect(() => {
    setProfileName(user?.name || '');
    setProfilePhone(user?.phone || '');
  }, [user?.name, user?.phone]);

  useEffect(() => {
    apiRequest<{ bookings: any[] }>('/api/bookings/my').then((r) => setBookings(r.bookings || [])).catch(() => {});
    apiRequest<{ payments: any[] }>('/api/bookings/user/payments').then((r) => setPayments(r.payments || [])).catch(() => {});
  }, []);

  const today = todayYmd(0);
  const upcomingCount = bookings.filter((b) => b.status !== 'cancelled' && b.travelDate >= today).length;
  const completedCount = bookings.filter((b) => b.status !== 'cancelled' && b.travelDate < today).length;

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/bookings/user/profile', {
        method: 'PUT',
        body: JSON.stringify({ name: profileName, phone: profilePhone }),
      });
      await refreshUser();
      addToast('Profile updated.', 'success');
    } catch (err: any) {
      addToast(err.message || 'Update failed.', 'error');
    }
  };

  const addPassenger = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/bookings/user/passengers', {
        method: 'POST',
        body: JSON.stringify({ name: paxName, age: Number(paxAge), gender: paxGender }),
      });
      setPaxName('');
      await refreshUser();
      addToast('Saved passenger added.', 'success');
    } catch (err: any) {
      addToast(err.message || 'Could not add passenger.', 'error');
    }
  };

  const removePassenger = async (id: string) => {
    await apiRequest(`/api/bookings/user/passengers/${id}`, { method: 'DELETE' });
    await refreshUser();
  };

  const addFavourite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/bookings/user/favourites', {
        method: 'POST',
        body: JSON.stringify({ from: favFrom, to: favTo }),
      });
      setFavFrom('');
      setFavTo('');
      await refreshUser();
      addToast('Favourite route saved.', 'success');
    } catch (err: any) {
      addToast(err.message || 'Could not add route.', 'error');
    }
  };

  const removeFavourite = async (id: string) => {
    await apiRequest(`/api/bookings/user/favourites/${id}`, { method: 'DELETE' });
    await refreshUser();
  };

  const inputClass =
    'aurora-input px-3.5 py-2.5 rounded-xl text-sm';

  const navItems: Array<{ id: typeof section; label: string; icon: any }> = [
    { id: 'overview', label: t('dash.overview'), icon: User },
    { id: 'profile', label: t('dash.profile'), icon: User },
    { id: 'passengers', label: t('dash.passengers'), icon: Users },
    { id: 'favourites', label: t('dash.favourites'), icon: Heart },
    { id: 'payments', label: t('dash.payments'), icon: CreditCard },
    { id: 'notifications', label: t('dash.notifications'), icon: Bell },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
      {/* Sidebar */}
      <aside className="lg:col-span-3">
        <div className="aurora-card rounded-2xl p-4 space-y-1">
          <div className="px-2 pb-4 mb-2 border-b border-[#E4DCF0] dark:border-white/[0.08]">
            <p className="text-xs text-[#625878] dark:text-[#94A3B8]">{t('dash.welcome')}</p>
            <h1 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF] truncate mt-0.5">{user?.name}</h1>
            <p className="text-xs text-[#625878] dark:text-[#94A3B8] truncate">{user?.email}</p>
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2.5 transition-all cursor-pointer ${
                  section === item.id
                    ? 'bg-[#F1EBFA] dark:bg-[#334155] text-[#5227FF] dark:text-[#38BDF8] font-semibold border border-[#E4DCF0] dark:border-[#38BDF8]/25'
                    : 'text-[#625878] dark:text-[#94A3B8] hover:bg-[#F1EBFA]/80 dark:hover:bg-[#FFFEFA]/[0.05] hover:text-[#1E1730] dark:hover:text-[#FFFFFF] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Content */}
      <main className="lg:col-span-9 space-y-6">
        {section === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="aurora-card aurora-card-hover p-5 rounded-2xl">
                <span className="text-xs font-medium text-[#625878] dark:text-[#94A3B8]">{t('bookings.upcoming')}</span>
                <p className="font-mono text-3xl font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums mt-1.5">{upcomingCount}</p>
              </div>
              <div className="aurora-card aurora-card-hover p-5 rounded-2xl">
                <span className="text-xs font-medium text-[#625878] dark:text-[#94A3B8]">{t('bookings.completed')}</span>
                <p className="font-mono text-3xl font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums mt-1.5">{completedCount}</p>
              </div>
              <div className="aurora-card aurora-card-hover p-5 rounded-2xl">
                <span className="text-xs font-medium text-[#625878] dark:text-[#94A3B8]">{t('dash.payments')}</span>
                <p className="font-mono text-3xl font-bold aurora-gradient-text tabular-nums mt-1.5">{payments.length}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onNavigateBookings}
                className="aurora-btn-primary px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {t('nav.bookings')}
              </button>
              <button
                type="button"
                onClick={onNavigateOffers}
                className="aurora-btn-secondary px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {t('nav.offers')}
              </button>
            </div>
          </div>
        )}

        {section === 'profile' && (
          <form onSubmit={saveProfile} className="aurora-card rounded-2xl p-6 space-y-4 max-w-lg">
            <h2 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('dash.profile')}</h2>
            <div>
              <label className="block text-xs font-medium text-[#625878] dark:text-[#94A3B8] mb-1.5">{t('auth.fullName')}</label>
              <input value={profileName} onChange={(e) => setProfileName(e.target.value)} className={`${inputClass} w-full`} />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#625878] dark:text-[#94A3B8] mb-1.5">{t('checkout.phone')}</label>
              <input value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} className={`${inputClass} w-full`} />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#625878] dark:text-[#94A3B8] mb-1.5">{t('checkout.email')}</label>
              <input disabled value={user?.email || ''} className={`${inputClass} w-full opacity-60 cursor-not-allowed`} />
            </div>
            <button type="submit" className="aurora-btn-primary px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer">
              {t('dash.saveProfile')}
            </button>
          </form>
        )}

        {section === 'passengers' && (
          <div className="aurora-card rounded-2xl p-6 space-y-5">
            <h2 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('dash.passengers')}</h2>
            <form onSubmit={addPassenger} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input required value={paxName} onChange={(e) => setPaxName(e.target.value)} placeholder="Passenger name" className={inputClass} />
              <input type="number" min={1} max={120} value={paxAge} onChange={(e) => setPaxAge(e.target.value)} placeholder="Age" className={inputClass} />
              <select value={paxGender} onChange={(e) => setPaxGender(e.target.value)} className={inputClass}>
                <option value="male">{t('checkout.male')}</option>
                <option value="female">{t('checkout.female')}</option>
                <option value="other">{t('checkout.other')}</option>
              </select>
              <button type="submit" className="aurora-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>
            <div className="divide-y divide-[#E4DCF0] dark:divide-white/[0.08]">
              {(user?.savedPassengers || []).length === 0 ? (
                <p className="text-xs text-[#625878] dark:text-[#94A3B8] py-4">No saved passengers yet.</p>
              ) : (
                user?.savedPassengers?.map((p) => (
                  <div key={p._id} className="py-3.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-[#1E1730] dark:text-[#FFFFFF]">{p.name} <span className="text-xs text-[#625878] dark:text-[#94A3B8] capitalize">({p.age} yrs · {p.gender})</span></span>
                    <button type="button" onClick={() => removePassenger(p._id)} className="text-rose-500 hover:text-rose-400 transition-colors cursor-pointer" aria-label="Remove">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {section === 'favourites' && (
          <div className="aurora-card rounded-2xl p-6 space-y-5">
            <h2 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('dash.favourites')}</h2>
            <form onSubmit={addFavourite} className="flex flex-wrap gap-3">
              <input required value={favFrom} onChange={(e) => setFavFrom(e.target.value)} placeholder="From city" className={`${inputClass} flex-1 min-w-[160px]`} />
              <input required value={favTo} onChange={(e) => setFavTo(e.target.value)} placeholder="To city" className={`${inputClass} flex-1 min-w-[160px]`} />
              <button type="submit" className="aurora-btn-primary px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer">
                Save Route
              </button>
            </form>
            <div className="divide-y divide-[#E4DCF0] dark:divide-white/[0.08]">
              {(user?.favouriteRoutes || []).length === 0 ? (
                <p className="text-xs text-[#625878] dark:text-[#94A3B8] py-4">No favourite routes saved.</p>
              ) : (
                user?.favouriteRoutes?.map((f) => (
                  <div key={f._id} className="py-3.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-[#1E1730] dark:text-[#FFFFFF]">{f.from} <span className="text-[#7A56FF] dark:text-[#38BDF8]">→</span> {f.to}</span>
                    <button type="button" onClick={() => removeFavourite(f._id)} className="text-rose-500 hover:text-rose-400 transition-colors cursor-pointer" aria-label="Remove">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {section === 'payments' && (
          <div className="aurora-card rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4DCF0] dark:border-white/[0.08]">
              <h2 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('dash.payments')}</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8F5FC]/90 dark:bg-[#1E293B] text-xs text-[#625878] dark:text-[#94A3B8]">
                  <tr>
                    <th className="px-5 py-3 text-left font-semibold">Order ID</th>
                    <th className="px-5 py-3 text-left font-semibold">Mode</th>
                    <th className="px-5 py-3 text-left font-semibold">{t('common.status')}</th>
                    <th className="px-5 py-3 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4DCF0] dark:divide-white/[0.07]">
                  {payments.length === 0 ? (
                    <tr><td colSpan={4} className="px-5 py-8 text-center text-xs text-[#625878] dark:text-[#94A3B8]">No payments yet.</td></tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p._id} className="hover:bg-[#F8F5FC]/80 dark:hover:bg-[#FFFEFA]/[0.03] transition-colors">
                        <td className="px-5 py-3.5 font-mono text-xs text-[#5227FF] dark:text-[#38BDF8]">{p.orderId}</td>
                        <td className="px-5 py-3.5 text-xs capitalize text-[#1E1730] dark:text-[#94A3B8]">{p.paymentMode}{p.paymentMode === 'demo' ? ' (No Real Money)' : ''}</td>
                        <td className="px-5 py-3.5 text-xs capitalize text-[#1E1730] dark:text-[#FFFFFF]">{p.status.replace('_', ' ')}</td>
                        <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums text-[#1E1730] dark:text-[#FFFFFF]">{formatCurrency(p.amount)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'notifications' && (
          <div className="aurora-card rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4DCF0] dark:border-white/[0.08] flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('dash.notifications')}</h2>
              <button type="button" onClick={markAllNotificationsRead} className="text-xs font-semibold text-[#5227FF] dark:text-[#38BDF8] hover:underline cursor-pointer">
                {t('dash.markAllRead')}
              </button>
            </div>
            <div className="divide-y divide-[#E4DCF0] dark:divide-white/[0.08]">
              {notifications.length === 0 ? (
                <p className="p-6 text-xs text-[#625878] dark:text-[#94A3B8] text-center">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div key={n._id} className="px-6 py-4 hover:bg-[#F8F5FC]/70 dark:hover:bg-[#FFFEFA]/[0.03] transition-colors">
                    <p className="text-sm font-semibold text-[#1E1730] dark:text-[#FFFFFF]">{n.title}</p>
                    <p className="text-xs text-[#625878] dark:text-[#94A3B8] mt-0.5">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
