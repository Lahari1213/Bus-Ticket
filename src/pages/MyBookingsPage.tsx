import React, { useCallback, useEffect, useState } from 'react';
import { Download, Navigation, Ticket, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, formatCurrency, todayYmd } from '../services/api.ts';
import { BusImage } from '../components/BusImage.tsx';
import { downloadTicketPdf, type TicketData } from '../components/TicketModal.tsx';

interface MyBookingsPageProps {
  onViewTicket: (ticket: TicketData) => void;
  onTrack: (bookingCode: string) => void;
}

export const MyBookingsPage: React.FC<MyBookingsPageProps> = ({ onViewTicket, onTrack }) => {
  const { t, addToast } = useApp();
  const [bookings, setBookings] = useState<TicketData[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'upcoming' | 'completed' | 'cancelled'>('upcoming');
  const [busyId, setBusyId] = useState('');

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ bookings: TicketData[] }>('/api/bookings/my');
      setBookings(res.bookings || []);
    } catch (err: any) {
      addToast(err.message || 'Could not load bookings.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const today = todayYmd(0);
  const filtered = bookings.filter((b) => {
    if (tab === 'cancelled') return b.status === 'cancelled';
    if (tab === 'completed') return b.status !== 'cancelled' && b.travelDate < today;
    return b.status !== 'cancelled' && b.travelDate >= today;
  });

  const handleOpenTicket = async (id: string) => {
    setBusyId(id);
    try {
      const res = await apiRequest<{ booking: TicketData }>(`/api/bookings/${id}/ticket`);
      onViewTicket(res.booking);
    } catch (err: any) {
      addToast(err.message || 'Could not load ticket.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleDownload = async (id: string) => {
    setBusyId(id);
    try {
      const res = await apiRequest<{ booking: TicketData }>(`/api/bookings/${id}/ticket`);
      downloadTicketPdf(res.booking);
    } catch (err: any) {
      addToast(err.message || 'Could not generate PDF.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleCancel = async (id: string) => {
    setBusyId(id);
    try {
      await apiRequest(`/api/bookings/${id}/cancel`, { method: 'POST' });
      addToast('Booking cancelled and seats released.', 'info');
      await loadBookings();
    } catch (err: any) {
      addToast(err.message || 'Could not cancel booking.', 'error');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#1E1730] dark:text-[#FFFFFF] tracking-tight">{t('bookings.title')}</h1>
          <p className="text-sm text-[#625878] dark:text-[#94A3B8] mt-1">
            View QR tickets, download PDFs, track trips, or manage cancellations.
          </p>
        </div>

        <div className="aurora-elevated flex items-center gap-1 p-1 rounded-xl">
          {(['upcoming', 'completed', 'cancelled'] as const).map((key) => (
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
              {t(`bookings.${key}`)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((k) => (
            <div key={k} className="aurora-card rounded-2xl p-5 flex flex-col md:flex-row gap-5">
              <div className="md:w-48 h-32 rounded-xl aurora-shimmer shrink-0" />
              <div className="flex-1 space-y-3">
                <div className="flex justify-between">
                  <div className="h-3.5 w-32 rounded-full aurora-shimmer" />
                  <div className="h-3.5 w-24 rounded-full aurora-shimmer" />
                </div>
                <div className="h-6 w-60 rounded-lg aurora-shimmer" />
                <div className="h-3.5 w-80 max-w-full rounded-full aurora-shimmer" />
                <div className="pt-3 flex justify-between items-center">
                  <div className="h-6 w-20 rounded-lg aurora-shimmer" />
                  <div className="h-8 w-44 rounded-lg aurora-shimmer" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="aurora-card py-16 px-6 text-center rounded-2xl space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#5227FF]/15 via-[#7A56FF]/15 to-[#5227FF]/20 border border-[#E4DCF0] dark:border-[#38BDF8]/25 flex items-center justify-center float-soft">
            <Ticket className="w-7 h-7 text-[#5227FF] dark:text-[#38BDF8]" />
          </div>
          <p className="font-display text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('bookings.empty')}</p>
          <p className="text-xs text-[#625878] dark:text-[#94A3B8] max-w-sm mx-auto">
            Confirmed tickets and digital QR boarding passes for this tab will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => (
            <article
              key={b._id}
              className="aurora-card aurora-card-hover  rounded-2xl p-5 flex flex-col md:flex-row gap-5"
            >
              <div className="md:w-48 h-32 rounded-xl overflow-hidden shrink-0 border border-[#E4DCF0] dark:border-white/[0.08]">
                <BusImage src={b.busImageUrl} alt={b.operatorName} fallbackLabel={b.operatorName} />
              </div>

              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#5227FF] dark:text-[#38BDF8]">
                    {b.bookingCode}
                    {b.isDemoBooking && <span className="ml-2 text-amber-600 dark:text-amber-400">· Demo Ticket</span>}
                  </span>
                  <span className={`text-xs font-semibold capitalize ${
                    b.status === 'cancelled'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}>
                    {b.status.replace('_', ' ')} · {b.paymentStatus.replace('_', ' ')}
                  </span>
                </div>
                <h2 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF] tracking-tight">
                  {b.from} <span className="text-[#7A56FF] dark:text-[#38BDF8] font-normal">→</span> {b.to}
                </h2>
                <p className="text-xs text-[#625878] dark:text-[#94A3B8] tabular-nums">
                  {b.operatorName} · {b.travelDate} · {b.departureTime} – {b.arrivalTime} · Seats: <strong className="font-mono text-[#1E1730] dark:text-[#FFFFFF]">{b.seatNumbers.join(', ')}</strong>
                </p>
                <div className="pt-3 flex flex-wrap items-center justify-between gap-3 ticket-perforation">
                  <span className="font-mono text-lg font-bold aurora-gradient-text tabular-nums">
                    {formatCurrency(b.totalAmount)}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === b._id}
                      onClick={() => handleOpenTicket(b._id)}
                      className="aurora-btn-primary px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      <span>{t('bookings.viewTicket')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === b._id}
                      onClick={() => handleDownload(b._id)}
                      className="aurora-btn-secondary px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t('bookings.downloadPdf')}</span>
                    </button>
                    {b.status !== 'cancelled' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onTrack(b.bookingCode)}
                          className="aurora-btn-secondary px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>{t('bookings.track')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === b._id}
                          onClick={() => handleCancel(b._id)}
                          className="px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{t('bookings.cancel')}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
