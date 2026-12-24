import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2, Lock, Star } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, formatCurrency, formatDuration } from '../services/api.ts';
import { BusImage } from '../components/BusImage.tsx';

export interface SeatItem {
  seatNumber: string;
  deck: 'lower' | 'upper';
  row: number;
  col: number;
  type: 'sleeper' | 'seater';
  price: number;
  isLadies: boolean;
  status: 'available' | 'reserved' | 'booked';
  isMine: boolean;
  reservationGroupId: string | null;
  reservedUntil: string | null;
  remainingSeconds: number;
}

interface SeatSelectionPageProps {
  scheduleId: string;
  onBack: () => void;
  onReserved: (reservationGroupId: string, scheduleId: string) => void;
}

export const SeatSelectionPage: React.FC<SeatSelectionPageProps> = ({ scheduleId, onBack, onReserved }) => {
  const { t, user, openAuthModal, addToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [schedule, setSchedule] = useState<any>(null);
  const [bus, setBus] = useState<any>(null);
  const [seats, setSeats] = useState<SeatItem[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [locking, setLocking] = useState(false);
  const [error, setError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const loadSchedule = useCallback(async () => {
    try {
      const res = await apiRequest(`/api/buses/schedules/${scheduleId}`);
      setSchedule(res.schedule);
      setBus(res.bus);
      setSeats(res.seats || []);
      setReviews(res.reviews || []);
      setSelectedSeats((prev) =>
        prev.filter((sn) => {
          const found = (res.seats || []).find((s: SeatItem) => s.seatNumber === sn);
          return found && (found.status === 'available' || found.isMine);
        })
      );
    } catch (err: any) {
      setError(err.message || 'Could not load bus seats.');
    } finally {
      setLoading(false);
    }
  }, [scheduleId]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  // Real-time WebSocket subscription for simultaneous seat updates
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      ws.send(JSON.stringify({ type: 'subscribe:schedule', scheduleId }));
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.scheduleId !== scheduleId) return;

        if (msg.event === 'seat:reserved') {
          setSeats((prev) =>
            prev.map((s) =>
              s.seatNumber === msg.seatNumber
                ? {
                    ...s,
                    status: 'reserved',
                    isMine: Boolean(user && msg.reservedBy === user._id),
                    reservedUntil: msg.reservedUntil,
                  }
                : s
            )
          );
          if (!user || msg.reservedBy !== user._id) {
            setSelectedSeats((prev) => {
              if (prev.includes(msg.seatNumber)) {
                addToast(`Seat ${msg.seatNumber} was just reserved by another passenger.`, 'warning');
                return prev.filter((sn) => sn !== msg.seatNumber);
              }
              return prev;
            });
          }
        } else if (msg.event === 'seat:released') {
          setSeats((prev) =>
            prev.map((s) =>
              s.seatNumber === msg.seatNumber
                ? { ...s, status: 'available', isMine: false, reservedUntil: null }
                : s
            )
          );
        } else if (msg.event === 'seat:booked') {
          setSeats((prev) =>
            prev.map((s) =>
              s.seatNumber === msg.seatNumber
                ? { ...s, status: 'booked', isMine: false, reservedUntil: null }
                : s
            )
          );
          setSelectedSeats((prev) => prev.filter((sn) => sn !== msg.seatNumber));
        }
      } catch {
        // ignore malformed message
      }
    };

    ws.onclose = () => setWsConnected(false);
    ws.onerror = () => setWsConnected(false);

    const pollId = setInterval(() => {
      loadSchedule();
    }, 12000);

    return () => {
      clearInterval(pollId);
      try {
        ws.close();
      } catch {
        // ignore
      }
    };
  }, [scheduleId, user, addToast, loadSchedule]);

  const toggleSeat = (seat: SeatItem) => {
    setError('');
    if (seat.status === 'booked') return;
    if (seat.status === 'reserved' && !seat.isMine) {
      addToast(`Seat ${seat.seatNumber} is temporarily held by another passenger.`, 'warning');
      return;
    }
    setSelectedSeats((prev) => {
      if (prev.includes(seat.seatNumber)) return prev.filter((s) => s !== seat.seatNumber);
      if (prev.length >= 6) {
        addToast('You can select up to 6 seats per booking.', 'info');
        return prev;
      }
      return [...prev, seat.seatNumber];
    });
  };

  const handleLockAndContinue = async () => {
    if (selectedSeats.length === 0) {
      setError(t('seat.noneSelected'));
      return;
    }
    if (!user) {
      openAuthModal(() => {
        addToast('Signed in! Click "Hold Seats" to lock your selection for 5 minutes.', 'info');
      });
      return;
    }

    setLocking(true);
    setError('');
    try {
      const res = await apiRequest('/api/bookings/reserve', {
        method: 'POST',
        body: JSON.stringify({ scheduleId, seatNumbers: selectedSeats }),
      });
      addToast(`Seats ${selectedSeats.join(', ')} held for 5:00 minutes.`, 'success');
      onReserved(res.reservationGroupId, scheduleId);
    } catch (err: any) {
      setError(err.message || 'Could not reserve selected seats.');
      addToast(err.message || t('seat.conflictNotice'), 'error');
      await loadSchedule();
    } finally {
      setLocking(false);
    }
  };

  const lowerSeats = seats.filter((s) => s.deck === 'lower');
  const upperSeats = seats.filter((s) => s.deck === 'upper');
  const selectedObjects = seats.filter((s) => selectedSeats.includes(s.seatNumber));
  const totalFare = selectedObjects.reduce((sum, s) => sum + s.price, 0);

  const renderSeatButton = (seat: SeatItem) => {
    const isSelected = selectedSeats.includes(seat.seatNumber);
    const isOtherReserved = seat.status === 'reserved' && !seat.isMine;
    const isBooked = seat.status === 'booked';

    let styleClass =
      'bg-[#FFFFFF] dark:bg-[#1E293B] border-[#E4DCF0] dark:border-[#38BDF8]/55 text-[#1E1730] dark:text-[#FFFFFF] hover:bg-[#F1EBFA] dark:hover:bg-[#0F4C38] hover:border-[#B497CF] dark:hover:border-[#C49A45]';
    if (seat.isLadies && seat.status === 'available' && !isSelected) {
      styleClass =
        'bg-pink-50 dark:bg-[#3B1D38] border-pink-400 dark:border-[#EC4899]/60 text-pink-900 dark:text-pink-200 hover:bg-pink-100 dark:hover:bg-[#4C2147]';
    }
    if (isBooked) {
      styleClass = 'bg-slate-200/80 dark:bg-[#152036] border-[#E4DCF0] dark:border-white/[0.08] text-slate-400 dark:text-[#5B6B8C] cursor-not-allowed';
    } else if (isOtherReserved) {
      styleClass = 'bg-amber-100 dark:bg-amber-950/45 border-amber-500/80 dark:border-amber-400/70 text-amber-900 dark:text-amber-300 cursor-not-allowed';
    } else if (seat.isMine && !isSelected) {
      styleClass = 'bg-[#F1EBFA] dark:bg-[#0284C7]/15 border-[#5227FF] dark:border-[#38BDF8]/70 text-[#5227FF] dark:text-[#38BDF8]';
    }

    const isSleeper = seat.type === 'sleeper';

    return (
      <button
        key={seat.seatNumber}
        type="button"
        onClick={() => toggleSeat(seat)}
        disabled={isBooked || isOtherReserved}
        style={
          isSelected
            ? {
                background: 'linear-gradient(135deg, #5227FF 0%, #7A56FF 65%, #B497CF 100%)',
                boxShadow: '0 4px 10px -2px rgba(82, 39, 255, 0.28)',
              }
            : undefined
        }
        title={`${seat.seatNumber} · ${formatCurrency(seat.price)}${seat.isLadies ? ' · Ladies' : ''}${isOtherReserved ? ' · Held by another passenger' : isBooked ? ' · Booked' : ''}`}
        className={`relative seat-interactive rounded-xl border flex flex-col items-center justify-center cursor-pointer overflow-hidden ${
          isSleeper ? 'h-17 w-full pt-1.5 rounded-t-2xl' : 'h-12 w-full rounded-t-2xl'
        } ${isSelected ? 'border-white/60 text-white font-bold scale-[1.03] seat-pop' : styleClass}`}
      >
        {/* Ergonomic seat armrests / berth side rails */}
        <span
          aria-hidden="true"
          className={`absolute left-0 bottom-1.5 w-[3px] rounded-r-full ${
            isSleeper ? 'top-2.5' : 'top-3'
          } ${
            isSelected
              ? 'bg-[#FFFFFF]/45'
              : isBooked
              ? 'bg-slate-300 dark:bg-white/10'
              : 'bg-[#B497CF]/55 dark:bg-sky-400/40'
          }`}
        />
        <span
          aria-hidden="true"
          className={`absolute right-0 bottom-1.5 w-[3px] rounded-l-full ${
            isSleeper ? 'top-2.5' : 'top-3'
          } ${
            isSelected
              ? 'bg-[#FFFFFF]/45'
              : isBooked
              ? 'bg-slate-300 dark:bg-white/10'
              : 'bg-[#B497CF]/55 dark:bg-sky-400/40'
          }`}
        />
        {/* Subtle pillow / headrest visual detail */}
        <span
          aria-hidden="true"
          className={`rounded-full transition-colors ${
            isSleeper ? 'w-7 h-1.5 mb-1.5' : 'w-6 h-1 mb-1'
          } ${
            isSelected
              ? 'bg-[#FFFFFF]/65'
              : isBooked
              ? 'bg-slate-300 dark:bg-white/10'
              : isOtherReserved
              ? 'bg-amber-400/70'
              : seat.isLadies && seat.status === 'available'
              ? 'bg-pink-400/70 dark:bg-[#EC4899]/60'
              : 'bg-[#5227FF]/45 dark:bg-sky-400/60'
          }`}
        />
        <span className="font-mono text-[11px] leading-none">{seat.seatNumber}</span>
        <span className="text-[10px] opacity-85 mt-1 tabular-nums leading-none">₹{seat.price}</span>
      </button>
    );
  };

  const renderDeck = (title: string, deckSeats: SeatItem[]) => {
    const maxRow = Math.max(...deckSeats.map((s) => s.row), 1);
    const maxCol = Math.max(...deckSeats.map((s) => s.col), 3);
    const gridCols = maxCol === 4 ? 5 : 4;
    const isLower = title === t('seat.lowerDeck');

    return (
      <div className="rounded-2xl aurora-card overflow-hidden relative">
        <div className="h-[2px] bg-gradient-to-r from-[#5227FF]/60 via-[#7A56FF]/60 to-[#5227FF]/60" />
        <div className="p-4 sm:p-5">
          {/* Coach Cabin Front Header */}
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-dashed border-[#E4DCF0] dark:border-white/[0.12]">
            <div className="flex items-center gap-2">
              {isLower && (
                <span
                  aria-hidden="true"
                  title="Driver side"
                  className="w-7 h-7 rounded-full border-2 border-slate-400/80 dark:border-[#38BDF8]/55 flex items-center justify-center text-[#625878] dark:text-[#38BDF8]"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="9" />
                    <circle cx="12" cy="12" r="2" />
                    <path d="M12 14v7M5 9l5.5 2M19 9l-5.5 2" />
                  </svg>
                </span>
              )}
              <div>
                <h3 className="font-display text-sm font-bold text-[#1E1730] dark:text-[#FFFFFF] leading-tight">{title}</h3>
                <span className="text-[10px] text-[#625878] dark:text-[#94A3B8] uppercase tracking-wider">
                  {isLower ? 'Front · Driver Cabin' : 'Upper Cabin'}
                </span>
              </div>
            </div>
            <span className="text-[11px] font-mono text-[#625878] dark:text-[#94A3B8]">{t('seat.front')} →</span>
          </div>

          <div className="space-y-2.5">
            {Array.from({ length: maxRow }).map((_, rIdx) => {
              const rowNum = rIdx + 1;
              return (
                <div
                  key={rowNum}
                  className="grid gap-2 items-center"
                  style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: gridCols }).map((__, colIdx) => {
                    const seat = deckSeats.find((s) => s.row === rowNum && s.col === colIdx);
                    if (!seat) {
                      const isAisleRow = rIdx === Math.floor(maxRow / 2) && colIdx > 0 && colIdx < gridCols - 1;
                      return (
                        <div key={colIdx} className="h-6 flex items-center justify-center" aria-hidden="true">
                          {isAisleRow && (
                            <span className="text-[8px] font-mono uppercase tracking-[0.2em] text-slate-400/75 dark:text-[#6B7B9E]/75">
                              Aisle
                            </span>
                          )}
                        </div>
                      );
                    }
                    return renderSeatButton(seat);
                  })}
                </div>
              );
            })}
          </div>
          <div className="mt-4 pt-2 border-t border-[#E4DCF0] dark:border-white/[0.06] flex justify-between text-[10px] uppercase tracking-wider text-slate-400 dark:text-[#6B7B9E]">
            <span>Rear</span>
            <span>{deckSeats.filter((s) => s.status === 'available').length} open</span>
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-5 w-24 rounded-full aurora-shimmer" />
        <div className="rounded-2xl aurora-card p-5 flex flex-col md:flex-row gap-5">
          <div className="md:w-48 h-28 rounded-xl aurora-shimmer shrink-0" />
          <div className="flex-1 space-y-3">
            <div className="h-3 w-40 rounded-full aurora-shimmer" />
            <div className="h-7 w-72 rounded-lg aurora-shimmer" />
            <div className="h-4 w-64 rounded-full aurora-shimmer" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 grid md:grid-cols-2 gap-5">
            <div className="h-80 rounded-2xl aurora-shimmer" />
            <div className="h-80 rounded-2xl aurora-shimmer" />
          </div>
          <div className="lg:col-span-4 h-64 rounded-2xl aurora-shimmer" />
        </div>
      </div>
    );
  }

  if (!schedule || !bus) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 text-center">
        <p className="text-rose-600 dark:text-rose-400 font-medium">{error || 'Schedule not found.'}</p>
        <button type="button" onClick={onBack} className="mt-4 px-4 py-2 rounded-xl aurora-btn-secondary text-sm cursor-pointer">
          Back to Search
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#625878] dark:text-[#94A3B8] hover:text-[#1E1730] dark:hover:text-[#C49A45] cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <span className="text-xs text-[#625878] dark:text-[#94A3B8]">
          {wsConnected ? t('seat.liveSync') : 'Syncing seats...'}
        </span>
      </div>

      {/* Bus Summary Header */}
      <div className="rounded-2xl aurora-card p-5 flex flex-col md:flex-row gap-5 items-stretch">
        <div className="md:w-48 h-32 rounded-xl overflow-hidden shrink-0 border border-[#E4DCF0] dark:border-white/[0.08]">
          <BusImage src={bus.imageUrl} alt={bus.operatorName} fallbackLabel={bus.operatorName} />
        </div>
        <div className="flex-1 flex flex-col justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5227FF] dark:text-[#38BDF8] mb-1">
              Smart Seat Studio
            </p>
            <p className="text-xs text-[#625878] dark:text-[#94A3B8] font-mono">
              {bus.registrationNumber} · {bus.busType}
            </p>
            <h1 className="font-display text-2xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">
              {bus.operatorName} — {bus.busName}
            </h1>
          </div>
          <p className="text-sm font-medium text-[#1E1730] dark:text-[#E2E8F0] tabular-nums">
            {schedule.from} ({schedule.departureTime}) → {schedule.to} ({schedule.arrivalTime}) · {schedule.travelDate} · {formatDuration(schedule.durationMinutes)}
          </p>
        </div>
        <div className="md:text-right flex md:flex-col justify-between items-end shrink-0">
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            {bus.rating.toFixed(1)}
          </span>
          <span className="text-xs text-[#625878] dark:text-[#94A3B8] tabular-nums">
            {seats.filter((s) => s.status === 'available').length} {t('search.seatsLeft')}
          </span>
        </div>
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#625878] dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-md border border-[#B497CF] dark:border-[#38BDF8]/60 bg-[#F1EBFA] dark:bg-sky-900/30" />
              {t('seat.available')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-4 h-4 rounded-md"
                style={{ background: 'linear-gradient(135deg, #5227FF 0%, #7A56FF 65%, #B497CF 100%)' }}
              />
              {t('seat.selected')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-md border border-amber-500 bg-amber-100 dark:bg-amber-950/50" />
              {t('seat.reserved')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-md border border-[#E4DCF0] dark:border-white/10 bg-slate-200 dark:bg-[#152036]" />
              {t('seat.booked')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-md border border-pink-400 dark:border-[#EC4899]/60 bg-pink-50 dark:bg-[#3B1D38]" />
              {t('seat.ladies')}
            </span>
          </div>

          <div className={`grid gap-5 ${upperSeats.length > 0 ? 'md:grid-cols-2' : 'grid-cols-1 max-w-md'}`}>
            {renderDeck(t('seat.lowerDeck'), lowerSeats)}
            {upperSeats.length > 0 && renderDeck(t('seat.upperDeck'), upperSeats)}
          </div>

          {/* Reviews */}
          {reviews.length > 0 && (
            <div className="pt-4 border-t border-[#E4DCF0] dark:border-white/[0.08] space-y-3">
              <h3 className="font-display text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('search.reviews')}</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                {reviews.slice(0, 4).map((r) => (
                  <div key={r._id} className="p-4 rounded-2xl aurora-card text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-[#1E1730] dark:text-[#FFFFFF]">{r.userName}</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-400 font-mono">
                        <Star className="w-3 h-3 fill-amber-400" /> {r.rating}
                      </span>
                    </div>
                    <p className="text-[#625878] dark:text-[#94A3B8] leading-relaxed">{r.comment}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Floating Booking Summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 rounded-2xl aurora-card overflow-hidden shadow-[0_20px_50px_-20px_rgba(0,0,0,0.5)]">
          <div className="h-[2px] bg-gradient-to-r from-[#5227FF] via-[#7A56FF] to-[#5227FF]" />
          <div className="p-5 space-y-4">
          <div className="flex items-center gap-2 text-[#1E1730] dark:text-[#FFFFFF] font-display text-lg font-bold">
            <Lock className="w-4 h-4 text-[#5227FF] dark:text-[#38BDF8]" />
            <span>{t('seat.title')}</span>
          </div>

          <p className="text-xs text-[#625878] dark:text-[#94A3B8] leading-relaxed">
            When you continue, selected seats are locked atomically on the server for exactly <strong className="text-[#1E1730] dark:text-[#FFFFFF]">5 minutes</strong> so no other user can reserve them simultaneously.
          </p>

          <div className="py-3 border-y border-[#E4DCF0] dark:border-white/[0.08] space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#625878] dark:text-[#94A3B8]">{t('seat.selectedCount')}</span>
              <span className="font-mono font-semibold text-[#5227FF] dark:text-[#38BDF8]">
                {selectedSeats.length > 0 ? selectedSeats.join(', ') : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#625878] dark:text-[#94A3B8]">{t('seat.totalFare')}</span>
              <span className="font-mono text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums">
                {formatCurrency(totalFare)}
              </span>
            </div>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-medium">
              {error}
            </div>
          )}

          {!user && (
            <p className="text-xs text-amber-700 dark:text-amber-300">{t('seat.loginRequired')}</p>
          )}

          <button
            type="button"
            onClick={handleLockAndContinue}
            disabled={locking || selectedSeats.length === 0}
            className="w-full py-3 px-4 rounded-xl aurora-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {locking && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{locking ? t('seat.locking') : t('seat.lockButton')}</span>
          </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
