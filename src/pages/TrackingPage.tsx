import React, { useCallback, useEffect, useState } from 'react';
import { Bus, ChevronDown, ChevronUp, Clock, MapPin, Navigation, Search } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, formatDuration } from '../services/api.ts';

interface TrackingPageProps {
  initialQuery?: string;
}

export const TrackingPage: React.FC<TrackingPageProps> = ({ initialQuery = '' }) => {
  const { t } = useApp();
  const [query, setQuery] = useState(initialQuery);
  const [sampleTrips, setSampleTrips] = useState<any[]>([]);
  const [tracking, setTracking] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(true);

  const fetchTracking = useCallback(async (q: string) => {
    if (!q.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/api/buses/tracking/${encodeURIComponent(q.trim())}`);
      setTracking(res);
    } catch (err: any) {
      setError(err.message || 'Trip not found.');
      setTracking(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    apiRequest<{ trips: any[] }>('/api/buses/tracking-list')
      .then((res) => {
        setSampleTrips(res.trips || []);
        if (initialQuery) {
          fetchTracking(initialQuery);
        } else if (res.trips?.[0]) {
          fetchTracking(res.trips[0].scheduleId);
        }
      })
      .catch(() => {});
  }, [initialQuery, fetchTracking]);

  useEffect(() => {
    if (!tracking?.scheduleId) return;
    const target = tracking.bookingCode || tracking.scheduleId;
    const id = setInterval(() => {
      apiRequest(`/api/buses/tracking/${encodeURIComponent(target)}`)
        .then(setTracking)
        .catch(() => {});
    }, 6000);
    return () => clearInterval(id);
  }, [tracking?.scheduleId, tracking?.bookingCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTracking(query);
  };

  const stops: any[] = tracking?.stops || [];
  const progress = Math.max(0, Math.min(100, Number(tracking?.progressPct || 0)));

  // Determine visual journey state cleanly from real API status & progress
  const activeStage = (() => {
    const raw = String(tracking?.status || '').toLowerCase();
    if (progress >= 99 || raw.includes('arriv') || raw.includes('complet')) return 3;
    if (progress > 5 || raw.includes('transit') || raw.includes('route')) return 2;
    if (progress > 0 || raw.includes('board')) return 1;
    return 0;
  })();

  const stages = [
    { label: 'Scheduled', tone: 'text-[#625878] dark:text-[#94A3B8]' },
    { label: 'Boarding', tone: 'text-amber-600 dark:text-amber-400' },
    { label: 'In Transit', tone: 'text-[#5227FF] dark:text-[#38BDF8]' },
    { label: 'Arrived', tone: 'text-emerald-600 dark:text-emerald-400' },
  ];

  // Single exact curve formula shared by SVG path, stops, and live bus marker
  const routePoint = (ratio: number) => {
    const tClamped = Math.max(0, Math.min(1, ratio));
    const x = 60 + tClamped * 520;
    const y = 96 + Math.sin(tClamped * Math.PI * 2) * -32;
    return { x, y };
  };
  const routePathD = Array.from({ length: 49 })
    .map((_, i) => {
      const pt = routePoint(i / 48);
      return `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    })
    .join(' ');
  const markerPt = routePoint(progress / 100);
  const markerX = markerPt.x;
  const markerY = markerPt.y;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5227FF] dark:text-[#38BDF8]">
            Animated Journey Route
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1E1730] dark:text-[#FFFFFF] mt-0.5 tracking-tight">
            {t('track.title')}
          </h1>
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mt-1">
            {t('track.demoBanner')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('track.inputPlaceholder')}
            className="flex-1 sm:w-72 px-3.5 py-2.5 rounded-xl aurora-input text-sm font-mono"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2.5 rounded-xl aurora-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{t('track.button')}</span>
          </button>
        </form>
      </div>

      {/* Quick Demo Trip Picker */}
      {sampleTrips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {sampleTrips.map((trip) => (
            <button
              key={trip.scheduleId}
              type="button"
              onClick={() => {
                setQuery(trip.registrationNumber);
                fetchTracking(trip.scheduleId);
              }}
              className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                tracking?.scheduleId === trip.scheduleId
                  ? 'border-[#5227FF] dark:border-[#38BDF8] bg-[#F1EBFA] dark:bg-[#334155] text-[#5227FF] dark:text-[#38BDF8] font-semibold'
                  : 'border-[#E4DCF0] dark:border-white/[0.1] bg-[#FFFFFF]/80 dark:bg-[#1E293B]/80 text-[#1E1730] dark:text-[#94A3B8] hover:border-[#5227FF]/50 dark:hover:border-[#C49A45]/50'
              }`}
            >
              {trip.from} → {trip.to} · {trip.departureTime}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      )}

      {loading && !tracking && (
        <div className="rounded-3xl aurora-card p-6 space-y-5">
          <div className="h-12 w-1/2 rounded-xl aurora-shimmer" />
          <div className="h-52 w-full rounded-2xl aurora-shimmer" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => <div key={i} className="h-20 rounded-xl aurora-shimmer" />)}
          </div>
        </div>
      )}

      {tracking && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 rounded-3xl aurora-card overflow-hidden">
            <div className="h-[2px] bg-gradient-to-r from-[#5227FF] via-[#7A56FF] to-[#5227FF]" />
            <div className="p-6 space-y-6">
              {/* Origin & Destination Headline */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E4DCF0] dark:border-white/[0.08]">
                <div className="flex items-center gap-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[#625878] dark:text-[#94A3B8] block">Origin</span>
                    <span className="font-display text-2xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">{tracking.from}</span>
                    <span className="block font-mono text-xs text-[#5227FF] dark:text-[#38BDF8] tabular-nums">{tracking.departureTime}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-400 dark:text-[#94A3B8]">
                    <span className="w-8 sm:w-12 h-[2px] bg-gradient-to-r from-[#5227FF] to-[#B497CF] rounded-full" />
                    <span className="font-mono text-[11px] tabular-nums">{tracking.totalDistanceKm} km</span>
                    <span className="w-8 sm:w-12 h-[2px] bg-gradient-to-r from-[#5227FF] to-[#5227FF] rounded-full" />
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[#625878] dark:text-[#94A3B8] block">Destination</span>
                    <span className="font-display text-2xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">{tracking.to}</span>
                    <span className="block font-mono text-xs text-[#5227FF] dark:text-[#38BDF8] tabular-nums">{tracking.arrivalTime}</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className={`text-xs font-bold uppercase tracking-wider ${stages[activeStage].tone}`}>
                    {stages[activeStage].label}
                  </span>
                  <p className="text-[11px] font-mono text-[#625878] dark:text-[#94A3B8] mt-0.5">
                    {tracking.registrationNumber}
                  </p>
                </div>
              </div>

              {/* 4-Stage Visual Journey Stepper */}
              <div className="grid grid-cols-4 gap-2">
                {stages.map((st, idx) => {
                  const done = idx <= activeStage;
                  return (
                    <div key={st.label} className="space-y-1.5">
                      <div className="h-1.5 rounded-full overflow-hidden bg-slate-200 dark:bg-[#334155]">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: done ? '100%' : '0%',
                            background: 'linear-gradient(90deg, #5227FF 0%, #7A56FF 55%, #B497CF 100%)',
                          }}
                        />
                      </div>
                      <p className={`text-[11px] font-semibold ${done ? 'text-[#1E1730] dark:text-[#FFFFFF]' : 'text-slate-400 dark:text-[#6B7B9E]'}`}>
                        {st.label}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Curved Glowing SVG Route Map with Moving Bus Indicator */}
              <div className="relative rounded-2xl bg-[#F8F5FC] dark:bg-[#0F172A] border border-[#E4DCF0] dark:border-white/[0.08] p-5 overflow-hidden">
                <svg viewBox="0 0 640 180" className="w-full h-44 sm:h-48 overflow-visible" role="img" aria-label="Curved glowing journey route">
                  <defs>
                    <pattern id="mapgrid" width="32" height="32" patternUnits="userSpaceOnUse">
                      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="currentColor" className="text-slate-200/80 dark:text-white/[0.05]" strokeWidth="0.7" />
                    </pattern>
                    <linearGradient id="auroraRoute" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#5227FF" />
                      <stop offset="100%" stopColor="#B497CF" />
                    </linearGradient>
                  </defs>
                  <rect width="640" height="180" fill="url(#mapgrid)" rx="12" />

                  {/* Background route rail */}
                  <path
                    d={routePathD}
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-300 dark:text-[#1D2D4F]"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  {/* Completed glowing aurora line */}
                  <path
                    d={routePathD}
                    fill="none"
                    stroke="url(#auroraRoute)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={`${progress} 100`}
                    
                  />

                  {/* Subtle dashed remaining path flow */}
                  <path
                    d={routePathD}
                    fill="none"
                    stroke="#B497CF"
                    strokeWidth="1.5"
                    strokeDasharray="6 8"
                    opacity="0.55"
                    className="route-dash-flow"
                  />

                  {/* Intermediate Stops seated precisely on the curve */}
                  {stops.map((st, idx) => {
                    const ratio = stops.length > 1 ? idx / (stops.length - 1) : 0;
                    const { x, y } = routePoint(ratio);
                    const reached = (st.km / (tracking.totalDistanceKm || 1)) * 100 <= progress;
                    const isEndpoint = idx === 0 || idx === stops.length - 1;
                    return (
                      <g key={st.name}>
                        <circle
                          cx={x}
                          cy={y}
                          r={isEndpoint ? 8.5 : 6}
                          fill={reached ? (idx === stops.length - 1 ? '#B497CF' : '#5227FF') : '#625878'}
                          stroke="#FFFFFF"
                          strokeWidth="2.5"
                        />
                        <text x={x} y={y + 26} textAnchor="middle" className="fill-[#1E1730] dark:fill-[#FFFFFF] text-[11px] font-semibold">
                          {st.name}
                        </text>
                        <text x={x} y={y + 40} textAnchor="middle" className="fill-[#625878] dark:fill-[#94A3B8] text-[9.5px] font-mono">
                          {st.km} km
                        </text>
                      </g>
                    );
                  })}

                  {/* Positioned Bus Marker at real progress percentage */}
                  <g transform={`translate(${markerX}, ${markerY - 18})`} style={{ transition: 'transform 700ms cubic-bezier(0.16, 1, 0.3, 1)' }}>
                    <circle cx="0" cy="-2" r="17" fill="#B497CF" opacity="0.22">
                      <animate attributeName="r" values="14;23;14" dur="2.2s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.3;0.05;0.3" dur="2.2s" repeatCount="indefinite" />
                    </circle>
                    <rect x="-13" y="-11" width="26" height="18" rx="6" fill="#5227FF" />
                    <rect x="-9" y="-7" width="18" height="8" rx="2.5" fill="#FFFFFF" />
                    <circle cx="-6" cy="7" r="2.2" fill="#1E1730" stroke="#FF9FFC" strokeWidth="1" />
                    <circle cx="6" cy="7" r="2.2" fill="#1E1730" stroke="#FF9FFC" strokeWidth="1" />
                  </g>
                </svg>

                {/* Stylish Linear Progress Summary */}
                <div className="mt-4 space-y-2">
                  <div className="h-2 rounded-full bg-[#E4DCF0] dark:bg-[#334155] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${progress}%`,
                        background: 'linear-gradient(90deg, #5227FF 0%, #7A56FF 55%, #B497CF 100%)',
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#625878] dark:text-[#94A3B8]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#5227FF] dark:text-[#38BDF8]">
                      <Bus className="w-4 h-4" />
                      {tracking.currentLocation?.label}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#1E1730] dark:text-[#FFFFFF]">
                      {progress}% complete · {tracking.currentLocation?.lat}, {tracking.currentLocation?.lng}
                    </span>
                  </div>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-3.5 rounded-2xl aurora-elevated">
                  <span className="text-[11px] text-[#625878] dark:text-[#94A3B8] flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#5227FF] dark:text-[#38BDF8]" /> {t('track.eta')}
                  </span>
                  <span className="font-mono text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums mt-1 block">
                    {formatDuration(tracking.etaMinutes)}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl aurora-elevated">
                  <span className="text-[11px] text-[#625878] dark:text-[#94A3B8] flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#5227FF] dark:text-[#38BDF8]" /> {t('track.remaining')}
                  </span>
                  <span className="font-mono text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums mt-1 block">
                    {tracking.distanceRemainingKm} km
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl aurora-elevated">
                  <span className="text-[11px] text-[#625878] dark:text-[#94A3B8] flex items-center gap-1">
                    <Navigation className="w-3 h-3 text-[#5227FF] dark:text-[#38BDF8]" /> {t('track.speed')}
                  </span>
                  <span className="font-mono text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums mt-1 block">
                    {tracking.speedKmh} km/h
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl aurora-elevated">
                  <span className="text-[11px] text-[#625878] dark:text-[#94A3B8] block">Operator</span>
                  <span className="font-display text-sm font-bold text-[#1E1730] dark:text-[#FFFFFF] mt-1 block truncate">
                    {tracking.operatorName}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Expandable Route Details Panel */}
          <aside className="lg:col-span-4 rounded-3xl aurora-card overflow-hidden text-sm">
            <button
              type="button"
              onClick={() => setDetailsOpen((prev) => !prev)}
              className="w-full px-5 py-4 flex items-center justify-between text-left border-b border-[#E4DCF0] dark:border-white/[0.08] cursor-pointer"
            >
              <div>
                <h3 className="font-display text-base font-bold text-[#1E1730] dark:text-[#FFFFFF]">Route Details</h3>
                <p className="text-[11px] text-[#625878] dark:text-[#94A3B8]">Stops, boarding & dropping points</p>
              </div>
              {detailsOpen ? <ChevronUp className="w-4 h-4 text-[#5227FF]" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
            </button>

            {detailsOpen && (
              <div className="p-5 space-y-5">
                {stops.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#625878] dark:text-[#94A3B8] mb-2.5">
                      Corridor Stops
                    </h4>
                    <ol className="space-y-2 text-xs">
                      {stops.map((st, idx) => {
                        const reached = (st.km / (tracking.totalDistanceKm || 1)) * 100 <= progress;
                        return (
                          <li key={st.name} className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-[#1E1730] dark:text-[#FFFFFF]">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  reached ? 'bg-[#5227FF]' : 'bg-slate-300 dark:bg-[#2A3B5E]'
                                }`}
                              />
                              <span className={reached ? 'font-semibold' : 'text-[#625878] dark:text-[#94A3B8]'}>
                                {idx + 1}. {st.name}
                              </span>
                            </span>
                            <span className="font-mono text-[#625878] dark:text-[#94A3B8] tabular-nums">{st.km} km</span>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                )}

                <div className="pt-4 border-t border-[#E4DCF0] dark:border-white/[0.08]">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#625878] dark:text-[#94A3B8] mb-2">
                    {t('search.boardingPoints')}
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#625878] dark:text-[#94A3B8]">
                    {(tracking.boardingPoints || []).map((pt: string) => (
                      <li key={pt} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#5227FF] shrink-0" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-[#E4DCF0] dark:border-white/[0.08]">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[#625878] dark:text-[#94A3B8] mb-2">
                    {t('search.droppingPoints')}
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#625878] dark:text-[#94A3B8]">
                    {(tracking.droppingPoints || []).map((pt: string) => (
                      <li key={pt} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#5227FF] shrink-0" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="pt-3 border-t border-[#E4DCF0] dark:border-white/[0.08] text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
                  Coordinates and live progress shown above are simulated for demonstration.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
