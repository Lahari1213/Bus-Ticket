import React, { useCallback, useEffect, useState } from 'react';
import { Clock, CreditCard, Loader2, ShieldAlert, Tag, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, formatCountdown, formatCurrency } from '../services/api.ts';
import type { TicketData } from '../components/TicketModal.tsx';

interface CheckoutPageProps {
  reservationGroupId: string;
  onExpired: (scheduleId: string) => void;
  onCancel: (scheduleId: string) => void;
  onSuccess: (ticket: TicketData) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  reservationGroupId,
  onExpired,
  onCancel,
  onSuccess,
}) => {
  const { user, t, addToast, refreshNotifications } = useApp();

  const [loading, setLoading] = useState(true);
  const [reservation, setReservation] = useState<any>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [expired, setExpired] = useState(false);

  const [passengers, setPassengers] = useState<Array<{ name: string; age: string; gender: string; seatNumber: string }>>([]);
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [boardingPoint, setBoardingPoint] = useState('');
  const [droppingPoint, setDroppingPoint] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number; title: string } | null>(null);
  const [couponError, setCouponError] = useState('');

  const [paymentConfig, setPaymentConfig] = useState<{ razorpayConfigured: boolean; demoPaymentEnabled: boolean }>({
    razorpayConfigured: false,
    demoPaymentEnabled: true,
  });
  const [processing, setProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [lastOrderId, setLastOrderId] = useState<string>('');
  const [confirmedTicket, setConfirmedTicket] = useState<TicketData | null>(null);

  const fetchReservation = useCallback(async () => {
    try {
      const res = await apiRequest(`/api/bookings/reservation/${reservationGroupId}`);
      setReservation(res);
      setRemainingSeconds(res.remainingSeconds);
      setExpired(false);

      const bPts = res.schedule?.boardingPoints || [];
      const dPts = res.schedule?.droppingPoints || [];
      setBoardingPoint((prev) => prev || bPts[0] || res.schedule?.from || '');
      setDroppingPoint((prev) => prev || dPts[dPts.length - 1] || res.schedule?.to || '');

      setPassengers((prev) => {
        if (prev.length === res.seats.length) return prev;
        return res.seats.map((s: any, idx: number) => ({
          name: idx === 0 && user?.name ? user.name : '',
          age: '26',
          gender: 'male',
          seatNumber: s.seatNumber,
        }));
      });
    } catch {
      setExpired(true);
      setRemainingSeconds(0);
    } finally {
      setLoading(false);
    }
  }, [reservationGroupId, user?.name]);

  useEffect(() => {
    fetchReservation();
    apiRequest('/api/bookings/payment-config').then(setPaymentConfig).catch(() => {});
  }, [fetchReservation]);

  useEffect(() => {
    if (!reservation?.expiresAt || expired) return;
    const expiryMs = new Date(reservation.expiresAt).getTime();

    const tick = () => {
      const diff = Math.ceil((expiryMs - Date.now()) / 1000);
      if (diff <= 0) {
        setRemainingSeconds(0);
        setExpired(true);
        addToast(t('checkout.expiredBody'), 'warning');
        refreshNotifications();
      } else {
        setRemainingSeconds(diff);
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [reservation?.expiresAt, expired, addToast, t, refreshNotifications]);

  const handleApplyCoupon = async () => {
    setCouponError('');
    if (!couponInput.trim() || !reservation) return;
    try {
      const res = await apiRequest('/api/offers/validate', {
        method: 'POST',
        body: JSON.stringify({ code: couponInput.trim(), amount: reservation.totalPrice }),
      });
      setAppliedCoupon({ code: res.code, discountAmount: res.discountAmount, title: res.title });
      addToast(`Coupon ${res.code} applied (-${formatCurrency(res.discountAmount)}).`, 'success');
    } catch (err: any) {
      setAppliedCoupon(null);
      setCouponError(err.message || 'Invalid coupon.');
    }
  };

  const handleCancelAndRelease = async () => {
    try {
      await apiRequest('/api/bookings/release', {
        method: 'POST',
        body: JSON.stringify({ reservationGroupId }),
      });
      addToast('Reservation cancelled and seats released.', 'info');
    } catch {
      // ignore
    }
    onCancel(reservation?.scheduleId || '');
  };

  const validatePassengerInputs = () => {
    for (const p of passengers) {
      if (!p.name.trim()) {
        setCheckoutError(`Enter full name for Seat ${p.seatNumber}.`);
        return false;
      }
    }
    if (!contactEmail.trim()) {
      setCheckoutError('Please enter a contact email address.');
      return false;
    }
    if (contactPhone.replace(/\D/g, '').length < 10) {
      setCheckoutError('Please enter a valid 10-digit mobile number.');
      return false;
    }
    return true;
  };

  const handleDemoPayment = async (outcome: 'success' | 'pending' | 'failure') => {
    setCheckoutError('');
    if (!validatePassengerInputs()) return;
    setProcessing(true);
    try {
      let orderId = lastOrderId;
      if (!orderId) {
        const orderRes = await apiRequest('/api/bookings/payment/create-order', {
          method: 'POST',
          body: JSON.stringify({
            reservationGroupId,
            mode: 'demo',
            couponCode: appliedCoupon?.code || '',
          }),
        });
        orderId = orderRes.orderId;
        setLastOrderId(orderId);
      }

      const payRes = await apiRequest('/api/bookings/payment/demo', {
        method: 'POST',
        body: JSON.stringify({
          reservationGroupId,
          orderId,
          outcome,
          passengers: passengers.map((p) => ({
            name: p.name.trim(),
            age: Number(p.age) || 25,
            gender: p.gender,
            seatNumber: p.seatNumber,
          })),
          contactEmail,
          contactPhone,
          boardingPoint,
          droppingPoint,
          couponCode: appliedCoupon?.code || '',
        }),
      });

      refreshNotifications();
      addToast(
        outcome === 'pending'
          ? 'Booking saved with Pending demo payment status.'
          : 'Booking confirmed! Your QR ticket is ready.',
        outcome === 'pending' ? 'warning' : 'success'
      );
      if (outcome === 'success') {
        setConfirmedTicket(payRes.booking);
        setTimeout(() => {
          onSuccess(payRes.booking);
        }, 900);
      } else {
        onSuccess(payRes.booking);
      }
    } catch (err: any) {
      setCheckoutError(err.message || 'Payment failed.');
      addToast(err.message || 'Payment did not complete.', 'error');
      setLastOrderId('');
      if (err.status === 409) {
        setExpired(true);
      }
    } finally {
      setProcessing(false);
    }
  };

  const fillSavedPassenger = (idx: number, sp: { name: string; age: number; gender: string }) => {
    setPassengers((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, name: sp.name, age: String(sp.age), gender: sp.gender } : p))
    );
  };

  if (confirmedTicket) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 animate-fade-in">
        <div className="aurora-card rounded-3xl p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 border border-emerald-400/50 flex items-center justify-center shadow-[0_0_24px_-6px_rgba(16,185,129,0.55)]">
            <svg viewBox="0 0 24 24" className="w-8 h-8 text-emerald-500" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 13l4 4L19 7" className="checkmark-draw" />
            </svg>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">
            Your Seat Is Confirmed
          </h1>
          <p className="text-sm text-[#625878] dark:text-[#94A3B8]">
            Preparing your digital boarding pass <span className="font-mono font-semibold text-[#5227FF] dark:text-[#38BDF8]">{confirmedTicket.bookingCode}</span>...
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-20 rounded-2xl aurora-shimmer" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            <div className="h-28 rounded-2xl aurora-shimmer" />
            <div className="h-56 rounded-2xl aurora-shimmer" />
          </div>
          <div className="lg:col-span-4 space-y-4">
            <div className="h-32 rounded-2xl aurora-shimmer" />
            <div className="h-44 rounded-2xl aurora-shimmer" />
          </div>
        </div>
      </div>
    );
  }

  if (expired || !reservation) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center text-amber-700 dark:text-amber-400">
          <Clock className="w-6 h-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('checkout.expiredTitle')}</h1>
        <p className="text-sm text-[#625878] dark:text-[#94A3B8]">{t('checkout.expiredBody')}</p>
        <button
          type="button"
          onClick={() => onExpired(reservation?.scheduleId || '')}
          className="px-5 py-2.5 rounded-xl aurora-btn-primary text-sm font-semibold cursor-pointer"
        >
          {t('checkout.backToSeats')}
        </button>
      </div>
    );
  }

  const subtotal = Number(reservation.totalPrice || 0);
  const discount = appliedCoupon?.discountAmount || 0;
  const totalPayable = Math.max(0, subtotal - discount);
  const timerUrgent = remainingSeconds <= 60;
  const inputClass = 'w-full px-3.5 py-2.5 rounded-xl aurora-input text-sm';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-fade-in">
      {/* 5-Minute Countdown Banner */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4  ${
          timerUrgent
            ? 'border-rose-400/60 bg-rose-50 dark:bg-rose-950/35'
            : 'border-[#5227FF]/40 dark:border-[#38BDF8]/35 bg-[#F1EBFA] dark:bg-[#1E293B]/90'
        }`}
      >
        <div className="flex items-center gap-3">
          <Clock className={`w-6 h-6 shrink-0 ${timerUrgent ? 'text-rose-600 dark:text-rose-400' : 'text-[#5227FF] dark:text-[#38BDF8]'}`} />
          <div>
            <p className="text-sm font-semibold text-[#1E1730] dark:text-[#FFFFFF]">{t('checkout.timerLabel')}</p>
            <p className="text-xs text-[#625878] dark:text-[#94A3B8]">{t('checkout.timerHint')}</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span
            className={`font-mono text-3xl font-bold tracking-tight tabular-nums ${
              timerUrgent ? 'text-rose-600 dark:text-rose-400' : 'text-[#5227FF] dark:text-[#38BDF8]'
            }`}
          >
            {formatCountdown(remainingSeconds)}
          </span>
          <button
            type="button"
            onClick={handleCancelAndRelease}
            className="text-xs font-semibold text-[#1E1730] dark:text-[#E2E8F0] underline hover:text-rose-500 cursor-pointer whitespace-nowrap"
          >
            {t('checkout.releaseCancel')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-2xl aurora-card p-5">
            <h1 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('checkout.title')}</h1>
            <p className="text-sm text-[#625878] dark:text-[#94A3B8] mt-1 tabular-nums">
              <strong className="text-[#1E1730] dark:text-[#FFFFFF]">{reservation.bus?.operatorName}</strong> · {reservation.schedule?.from} → {reservation.schedule?.to} · {reservation.schedule?.travelDate} · {reservation.schedule?.departureTime}
            </p>
            <p className="text-xs text-[#5227FF] dark:text-[#38BDF8] font-mono mt-1 font-semibold">
              {t('ticket.seats')}: {reservation.seats.map((s: any) => s.seatNumber).join(', ')}
            </p>
          </div>

          {/* Passenger Forms */}
          <div className="rounded-2xl aurora-card p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('checkout.passengerDetails')}</h2>
            {passengers.map((p, idx) => (
              <div key={p.seatNumber} className="pt-4 first:pt-0 border-t first:border-t-0 border-[#E4DCF0] dark:border-white/[0.08] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#5227FF] dark:text-[#38BDF8] font-mono">
                    {t('common.seat')} {p.seatNumber}
                  </span>
                  {user?.savedPassengers && user.savedPassengers.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {user.savedPassengers.map((sp) => (
                        <button
                          key={sp._id}
                          type="button"
                          onClick={() => fillSavedPassenger(idx, sp)}
                          className="text-[11px] px-2.5 py-1 rounded-lg aurora-btn-secondary cursor-pointer"
                        >
                          Use {sp.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label className="block text-xs text-[#625878] dark:text-[#94A3B8] mb-1">{t('checkout.passengerName')}</label>
                    <input
                      type="text"
                      value={p.name}
                      onChange={(e) => setPassengers((prev) => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))}
                      placeholder="Full Name"
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-[#625878] dark:text-[#94A3B8] mb-1">{t('checkout.age')}</label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={p.age}
                      onChange={(e) => setPassengers((prev) => prev.map((it, i) => (i === idx ? { ...it, age: e.target.value } : it)))}
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-[#625878] dark:text-[#94A3B8] mb-1">{t('checkout.gender')}</label>
                    <select
                      value={p.gender}
                      onChange={(e) => setPassengers((prev) => prev.map((it, i) => (i === idx ? { ...it, gender: e.target.value } : it)))}
                      className={inputClass}
                    >
                      <option value="male">{t('checkout.male')}</option>
                      <option value="female">{t('checkout.female')}</option>
                      <option value="other">{t('checkout.other')}</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Contact & Boarding/Dropping */}
          <div className="rounded-2xl aurora-card p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#625878] dark:text-[#94A3B8] mb-1">{t('checkout.email')}</label>
              <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs text-[#625878] dark:text-[#94A3B8] mb-1">{t('checkout.phone')}</label>
              <input type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className={inputClass} placeholder="10-digit mobile number" />
            </div>
            <div>
              <label className="block text-xs text-[#625878] dark:text-[#94A3B8] mb-1">{t('checkout.boarding')}</label>
              <select value={boardingPoint} onChange={(e) => setBoardingPoint(e.target.value)} className={inputClass}>
                {(reservation.schedule?.boardingPoints || []).map((pt: string) => (
                  <option key={pt} value={pt}>{pt}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#625878] dark:text-[#94A3B8] mb-1">{t('checkout.dropping')}</label>
              <select value={droppingPoint} onChange={(e) => setDroppingPoint(e.target.value)} className={inputClass}>
                {(reservation.schedule?.droppingPoints || []).map((pt: string) => (
                  <option key={pt} value={pt}>{pt}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Payment Options */}
          <div className="rounded-2xl aurora-card p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#5227FF] dark:text-[#38BDF8]" />
              <span>{t('checkout.paymentTitle')}</span>
            </h2>

            <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{t('checkout.demoNotice')}</span>
            </div>

            {checkoutError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-medium">
                {checkoutError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                disabled={processing}
                onClick={() => handleDemoPayment('success')}
                className="py-3 px-4 rounded-xl aurora-btn-primary text-xs font-semibold cursor-pointer"
              >
                {processing ? t('checkout.processing') : t('checkout.demoSuccess')}
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => handleDemoPayment('pending')}
                className="py-3 px-4 rounded-xl border border-amber-400/70 dark:border-amber-500/45 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 text-amber-900 dark:text-amber-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {t('checkout.demoPending')}
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => handleDemoPayment('failure')}
                className="py-3 px-4 rounded-xl border border-rose-300 dark:border-rose-500/45 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-rose-800 dark:text-rose-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {t('checkout.demoFailure')}
              </button>
            </div>

            {!paymentConfig.razorpayConfigured && (
              <p className="text-[11px] text-[#625878] dark:text-[#94A3B8]">
                {t('checkout.razorpayUnavailable')}
              </p>
            )}
          </div>
        </div>

        {/* Right Summary */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="rounded-2xl aurora-card p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[#1E1730] dark:text-[#FFFFFF] flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#5227FF] dark:text-[#38BDF8]" />
              <span>{t('checkout.coupon')}</span>
            </h3>
            {appliedCoupon ? (
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-500/40 text-xs">
                <div>
                  <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300">{appliedCoupon.code}</span>
                  <span className="block text-emerald-700 dark:text-emerald-400">-{formatCurrency(appliedCoupon.discountAmount)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput('');
                  }}
                  className="text-[#625878] hover:text-rose-500 cursor-pointer"
                  aria-label={t('checkout.remove')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="FESTIVE20"
                    className={`${inputClass} font-mono`}
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="px-4 py-2 rounded-xl aurora-btn-secondary text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {t('checkout.apply')}
                  </button>
                </div>
                {couponError && <p className="text-xs text-rose-600 dark:text-rose-400">{couponError}</p>}
              </div>
            )}
          </div>

          <div className="rounded-2xl aurora-card p-5 space-y-3 text-sm">
            <h3 className="font-display text-base font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('checkout.fareSummary')}</h3>
            <div className="flex justify-between text-[#625878] dark:text-[#94A3B8]">
              <span>{t('checkout.subtotal')}</span>
              <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                <span>{t('checkout.discount')}</span>
                <span className="font-mono tabular-nums">-{formatCurrency(discount)}</span>
              </div>
            )}
            <div className="pt-3 border-t border-[#E4DCF0] dark:border-white/[0.08] flex justify-between items-baseline">
              <span className="font-semibold text-[#1E1730] dark:text-[#FFFFFF]">{t('checkout.totalPayable')}</span>
              <span className="font-mono text-2xl font-bold aurora-gradient-text tabular-nums">
                {formatCurrency(totalPayable)}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
