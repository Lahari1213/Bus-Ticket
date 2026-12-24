import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bus,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  CreditCard,
  Headphones,
  HelpCircle,
  Info,
  MapPin,
  Navigation,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Ticket,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, formatCurrency, formatDuration, todayYmd } from '../services/api.ts';
import { BusImage } from '../components/BusImage.tsx';
import { CompareModal, type CompareBusItem } from '../components/CompareModal.tsx';
import LiquidEther from '../components/LiquidEther.tsx';
import type { SupportTopic } from '../components/SupportModal.tsx';

export interface SearchResultBus {
  scheduleId: string;
  busId: string;
  operatorName: string;
  busName: string;
  registrationNumber: string;
  busType: string;
  isAC: boolean;
  layoutType: string;
  imageUrl: string;
  amenities: string[];
  rating: number;
  reviewCount: number;
  pickTag: string;
  from: string;
  to: string;
  travelDate: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  boardingPoints: string[];
  droppingPoints: string[];
  basePrice: number;
  availableSeats: number;
  totalSeats: number;
}

interface HomePageProps {
  onSelectSchedule: (scheduleId: string) => void;
  onNavigateOffers: () => void;
  onNavigatePicks: () => void;
  onOpenSupport: (topic: SupportTopic) => void;
  initialView?: 'home' | 'search' | 'picks' | 'offers' | 'support';
  sectionTick?: number;
}

const HERO_IMAGE = '/src/assets/images/hero_busgo_coach_1798014609891.jpg';

const FEATURED_DESTINATIONS = [
  {
    name: 'Tirupati',
    tagline: 'Sacred hills & express departures',
    image: '/src/assets/images/dest_tirupati_hills_1798017265904.jpg',
  },
  {
    name: 'Bengaluru',
    tagline: 'Garden city skyline & overnight sleepers',
    image: '/src/assets/images/dest_bengaluru_skyline_1798017264638.jpg',
  },
  {
    name: 'Hyderabad',
    tagline: 'Pearl city corridors & luxury coaches',
    image: '/src/assets/images/dest_hyderabad_twilight_1798017264379.jpg',
  },
  {
    name: 'Chennai',
    tagline: 'Coastal boulevards & daily express buses',
    image: '/src/assets/images/dest_chennai_coast_1798017266471.jpg',
  },
];

const FESTIVAL_THEMES = [
  {
    id: 'sankranti',
    label: 'Sankranti',
    subtitle: 'Harvest homecoming travel across South India',
    gradient: 'linear-gradient(125deg, #5227FF 0%, #7A56FF 56%, #B497CF 100%)',
    accent: '#FF9FFC',
    matchKey: 'sankranti',
  },
  {
    id: 'ugadi',
    label: 'Ugadi',
    subtitle: 'Fresh journeys for the Telugu & Kannada New Year',
    gradient: 'linear-gradient(125deg, #2D186E 0%, #5227FF 54%, #B497CF 100%)',
    accent: '#FFFFFF',
    matchKey: 'ugadi',
  },
  {
    id: 'dasara',
    label: 'Dasara',
    subtitle: 'Festive getaway coaches for family celebrations',
    gradient: 'linear-gradient(125deg, #431BD9 0%, #8656E8 52%, #FF9FFC 100%)',
    accent: '#FFFFFF',
    matchKey: 'dasara',
  },
  {
    id: 'diwali',
    label: 'Diwali',
    subtitle: 'Festival of lights specials on AC sleepers & lounges',
    gradient: 'linear-gradient(125deg, #24145C 0%, #6D42FF 52%, #FF9FFC 100%)',
    accent: '#FFFFFF',
    matchKey: 'diwali',
  },
  {
    id: 'christmas',
    label: 'Christmas',
    subtitle: 'Winter holiday routes with comfortable overnight berths',
    gradient: 'linear-gradient(125deg, #1E1145 0%, #5227FF 54%, #B497CF 100%)',
    accent: '#FF9FFC',
    matchKey: 'christmas',
  },
  {
    id: 'newyear',
    label: 'New Year',
    subtitle: 'Ring in new destinations with BusGo express coaches',
    gradient: 'linear-gradient(125deg, #5227FF 0%, #B497CF 52%, #FF9FFC 100%)',
    accent: '#FFFFFF',
    matchKey: 'new year',
  },
];

const SHOWCASE_ROUTES = [
  { from: 'Tirupati', to: 'Bengaluru' },
  { from: 'Bengaluru', to: 'Hyderabad' },
  { from: 'Hyderabad', to: 'Chennai' },
  { from: 'Chennai', to: 'Tirupati' },
  { from: 'Tirupati', to: 'Hyderabad' },
  { from: 'Bengaluru', to: 'Chennai' },
];

export const HomePage: React.FC<HomePageProps> = ({
  onSelectSchedule,
  onNavigateOffers,
  onOpenSupport,
  initialView = 'home',
  sectionTick = 0,
}) => {
  const { t, addToast } = useApp();

  const [fromCity, setFromCity] = useState('');
  const [toCity, setToCity] = useState('');
  const [travelDate, setTravelDate] = useState(todayYmd(0));
  const [passengers, setPassengers] = useState(1);
  const [swapAngle, setSwapAngle] = useState(0);

  const [allCities, setAllCities] = useState<string[]>([]);
  const [fromFocused, setFromFocused] = useState(false);
  const [toFocused, setToFocused] = useState(false);

  const [searchError, setSearchError] = useState('');
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<SearchResultBus[]>([]);
  const [acFilter, setAcFilter] = useState<'' | 'ac' | 'nonac'>('');
  const [layoutFilter, setLayoutFilter] = useState<'' | 'sleeper' | 'seater'>('');
  const [sortBy, setSortBy] = useState('departure');
  const [expandedBus, setExpandedBus] = useState<string | null>(null);

  const [popularRoutes, setPopularRoutes] = useState<any[]>([]);
  const [picks, setPicks] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [reviews, setReviews] = useState<Array<any>>([]);
  const [copiedCode, setCopiedCode] = useState('');
  const [selectedOffer, setSelectedOffer] = useState<any | null>(null);
  const [activeFestivalId, setActiveFestivalId] = useState<string>('diwali');

  const [compareItems, setCompareItems] = useState<CompareBusItem[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const fromInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLFormElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const operatorsRef = useRef<HTMLDivElement>(null);
  const offersRef = useRef<HTMLDivElement>(null);
  const supportRef = useRef<HTMLDivElement>(null);
  const operatorCarouselRef = useRef<HTMLDivElement>(null);
  const offerCarouselRef = useRef<HTMLDivElement>(null);
  const reviewCarouselRef = useRef<HTMLDivElement>(null);

  const scrollCarousel = (ref: React.RefObject<HTMLDivElement | null>, dir: -1 | 1) => {
    ref.current?.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  useEffect(() => {
    apiRequest<{ cities: string[] }>('/api/buses/cities')
      .then((res) => setAllCities(res.cities || []))
      .catch(() => {});
    apiRequest<{ routes: any[] }>('/api/buses/popular-routes')
      .then((res) => setPopularRoutes(res.routes || []))
      .catch(() => {});
    apiRequest<{ offers: any[] }>('/api/offers')
      .then((res) => setOffers(res.offers || []))
      .catch(() => {});
    apiRequest<{ picks: any[] }>('/api/buses/picks')
      .then((res) => {
        const list = res.picks || [];
        setPicks(list);
        // Load real seeded reviews from existing schedule detail endpoint
        const scheduleIds = list
          .map((p: any) => p.sampleScheduleId)
          .filter(Boolean)
          .slice(0, 3);
        if (scheduleIds.length > 0) {
          Promise.all(
            scheduleIds.map((sid: string) =>
              apiRequest<any>(`/api/buses/schedules/${sid}`)
                .then((detail) =>
                  (detail.reviews || []).map((r: any) => ({
                    ...r,
                    operatorName: detail.bus?.operatorName || '',
                    routeLabel: detail.schedule ? `${detail.schedule.from} → ${detail.schedule.to}` : '',
                  }))
                )
                .catch(() => [])
            )
          ).then((groups) => {
            const seen = new Set<string>();
            const flat: any[] = [];
            for (const g of groups) {
              for (const r of g) {
                const key = r._id || `${r.userName}-${r.comment}`;
                if (!seen.has(key)) {
                  seen.add(key);
                  flat.push(r);
                }
              }
            }
            setReviews(flat.slice(0, 8));
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialView === 'search' && searchRef.current) {
      searchRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => fromInputRef.current?.focus(), 380);
    } else if (initialView === 'picks' && operatorsRef.current) {
      operatorsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (initialView === 'offers' && offersRef.current) {
      offersRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (initialView === 'support' && supportRef.current) {
      supportRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [initialView, sectionTick]);

  const filteredFrom = useMemo(
    () => allCities.filter((c) => c.toLowerCase().includes(fromCity.trim().toLowerCase())),
    [allCities, fromCity]
  );
  const filteredTo = useMemo(
    () => allCities.filter((c) => c.toLowerCase().includes(toCity.trim().toLowerCase())),
    [allCities, toCity]
  );

  // Merge exact requested 6 routes with verified backend distance/duration/fare only when matched
  const displayedRoutes = useMemo(() => {
    const matchRoute = (from: string, to: string) =>
      popularRoutes.find(
        (r) =>
          String(r.from || '').toLowerCase() === from.toLowerCase() &&
          String(r.to || '').toLowerCase() === to.toLowerCase()
      );
    const merged = SHOWCASE_ROUTES.map((pair) => {
      const real = matchRoute(pair.from, pair.to);
      return {
        key: `${pair.from}-${pair.to}`,
        from: pair.from,
        to: pair.to,
        distanceKm: real?.distanceKm || null,
        durationMinutes: real?.durationMinutes || null,
        startingPrice: real?.startingPrice || null,
      };
    });
    return merged;
  }, [popularRoutes]);

  const runSearch = async (
    fromVal: string,
    toVal: string,
    dateVal: string,
    paxVal: number,
    ac = acFilter,
    layout = layoutFilter,
    sort = sortBy
  ) => {
    setSearchError('');
    if (!fromVal.trim() || !toVal.trim()) {
      setSearchError(t('search.validationCities'));
      return;
    }
    if (fromVal.trim().toLowerCase() === toVal.trim().toLowerCase()) {
      setSearchError(t('search.validationSame'));
      return;
    }
    if (!dateVal) {
      setSearchError(t('search.validationDate'));
      return;
    }

    setSearching(true);
    setHasSearched(true);
    try {
      const qs = new URLSearchParams({
        from: fromVal.trim(),
        to: toVal.trim(),
        date: dateVal,
        passengers: String(paxVal),
        ...(ac ? { ac } : {}),
        ...(layout ? { layout } : {}),
        sort,
      });
      const res = await apiRequest<{ results: SearchResultBus[] }>(`/api/buses/search?${qs.toString()}`);
      setResults(res.results || []);
      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } catch (err: any) {
      setSearchError(err.message || 'Unable to search buses.');
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(fromCity, toCity, travelDate, passengers);
  };

  const handleSwap = () => {
    setSwapAngle((prev) => prev + 180);
    const tmp = fromCity;
    setFromCity(toCity);
    setToCity(tmp);
  };

  const handleExploreDestination = (city: string) => {
    setToCity(city);
    setSearchError('');
    searchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      fromInputRef.current?.focus();
    }, 380);
    addToast(`${city} selected as destination. Pick your departure city to search.`, 'info');
  };

  const handleCopyCoupon = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    addToast(`Coupon ${code} copied to clipboard.`, 'success');
    setTimeout(() => setCopiedCode(''), 2000);
  };

  const toggleCompare = (item: CompareBusItem) => {
    setCompareItems((prev) => {
      if (prev.some((x) => x.id === item.id)) {
        return prev.filter((x) => x.id !== item.id);
      }
      if (prev.length >= 3) {
        addToast('You can compare up to 3 buses at once.', 'warning');
        return prev;
      }
      return [...prev, item];
    });
  };

  const activeFestival = FESTIVAL_THEMES.find((f) => f.id === activeFestivalId) || FESTIVAL_THEMES[0];
  const matchedFestivalOffer = offers.find(
    (o) =>
      String(o.category || '').toLowerCase().includes(activeFestival.matchKey) ||
      String(o.name || '').toLowerCase().includes(activeFestival.matchKey) ||
      String(o.couponCode || '').toLowerCase().includes(activeFestival.matchKey.replace(/\s+/g, ''))
  );
  const bannerOffer = matchedFestivalOffer || offers[0] || null;

  return (
    <div className="space-y-4 sm:space-y-6 pb-16">
      {/* ====================================================================
          SECTION 1: HERO SECTION – YOUR JOURNEY BEGINS HERE
      ==================================================================== */}
      <section
        id="hero"
        className="relative overflow-hidden border-b border-[#E4DCF0] dark:border-[#3B2A6B]/55 bg-[#FFFFFF] dark:bg-[#0F0A1F]"
      >
        {/* Clean Light/Dark Hero Base */}
        <div className="absolute inset-0 z-0 pointer-events-none">
          <div className="absolute inset-0 bg-[#FFFFFF] dark:hidden" />
          <div
            className="absolute inset-0 hidden dark:block"
            style={{
              background:
                'linear-gradient(130deg, #0F0A1F 0%, #181033 52%, #221545 100%)',
            }}
          />
          <BusImage
            src={HERO_IMAGE}
            alt="Modern BusGo intercity coach on a coastal expressway at twilight"
            className="w-full h-full object-cover object-center scale-[1.02] opacity-[0.04] dark:opacity-[0.10] mix-blend-multiply dark:mix-blend-luminosity"
          />
        </div>

        {/* Exact React Bits-style Liquid Ether animated background (#5227FF, #FF9FFC, #B497CF) */}
        <div className="absolute inset-0 z-[1] pointer-events-none overflow-hidden">
          <LiquidEther
            colors={['#5227FF', '#FF9FFC', '#B497CF']}
            mouseForce={20}
            cursorSize={100}
            persistence={0.75}
            autoDemo={true}
            autoSpeed={0.5}
            autoIntensity={2.2}
          />
        </div>

        {/* Soft readability veil behind left headline so text stays sharp over moving fluid */}
        <div
          className="absolute inset-0 z-[2] pointer-events-none dark:hidden"
          style={{
            background:
              'linear-gradient(105deg, rgba(255,255,255,0.82) 0%, rgba(255,255,255,0.44) 50%, rgba(255,255,255,0.06) 100%)',
          }}
        />
        <div
          className="absolute inset-0 z-[2] pointer-events-none hidden dark:block"
          style={{
            background:
              'linear-gradient(105deg, rgba(15,10,31,0.72) 0%, rgba(24,16,51,0.34) 54%, rgba(15,10,31,0.08) 100%)',
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-18 sm:pb-20">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/92 dark:bg-[#1B1236]/85 border border-[#B497CF]/55 dark:border-[#B497CF]/40 text-xs font-medium text-[#1E1730] dark:text-[#F8F5FC] mb-5 shadow-xs">
              <span className="font-display font-bold tracking-tight text-[#5227FF] dark:text-[#FF9FFC]">BusGo</span>
              <span className="opacity-50">·</span>
              <Sparkles className="w-3.5 h-3.5 text-[#5227FF] dark:text-[#FF9FFC]" />
              <span>Beyond the Journey</span>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[62px] font-bold tracking-tight text-[#1E1730] dark:text-white leading-[1.05] text-balance">
              Your Journey{' '}
              <span className="text-[#5227FF] dark:text-[#FF9FFC]">
                Begins Here.
              </span>
            </h1>
            <p className="mt-4 text-lg sm:text-xl font-semibold text-[#1E1730] dark:text-[#F1EBFA]">
              Travel smarter. Travel better.
            </p>
            <p className="mt-2.5 text-sm sm:text-base text-[#4A4361] dark:text-[#E5DDF3] leading-relaxed max-w-2xl">
              {t('hero.subtitle')}
            </p>
          </div>

          {/* Search Panel */}
          <form
            id="search"
            ref={searchRef}
            onSubmit={handleSubmit}
            className="mt-9 sm:mt-11 relative rounded-2xl overflow-visible border border-[#E4DCF0] dark:border-white/15 bg-[#FFFFFF] dark:bg-[#1E293B]/86 shadow-[0_24px_60px_-16px_rgba(30,23,48,0.38)] dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.58)] p-4 sm:p-5 scroll-mt-24"
          >
            <div className="absolute inset-x-0 top-0 h-[3px] rounded-t-2xl bg-gradient-to-r from-[#5227FF] via-[#B497CF] to-[#7A56FF]" />
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              {/* FROM */}
              <div className="md:col-span-3 relative">
                <label className="block text-xs font-semibold text-[#625878] dark:text-[#94A3B8] mb-1.5">
                  {t('search.from')}
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-[#5227FF] dark:text-[#38BDF8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={fromInputRef}
                    type="text"
                    value={fromCity}
                    onFocus={() => setFromFocused(true)}
                    onBlur={() => setTimeout(() => setFromFocused(false), 160)}
                    onChange={(e) => setFromCity(e.target.value)}
                    placeholder={t('search.fromPlaceholder')}
                    aria-label={t('search.from')}
                    autoComplete="off"
                    className="w-full h-12 pl-10 pr-3 rounded-xl aurora-input text-sm font-medium"
                  />
                </div>
                {fromFocused && filteredFrom.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-[#E4DCF0] dark:border-white/[0.12] bg-[#FFFFFF] dark:bg-[#1E293B] shadow-2xl z-30 py-1">
                    {filteredFrom.map((city) => (
                      <button
                        key={city}
                        type="button"
                        onMouseDown={() => {
                          setFromCity(city);
                          setFromFocused(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-sm text-[#1E1730] dark:text-[#FFFFFF] hover:bg-[#F1EBFA] dark:hover:bg-[#334155] hover:text-[#5227FF] dark:hover:text-[#C49A45] transition-colors cursor-pointer"
                      >
                        {city}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* SWAP */}
              <div className="md:col-span-1 flex md:justify-center">
                <button
                  type="button"
                  onClick={handleSwap}
                  title={t('search.swap')}
                  aria-label={t('search.swap')}
                  className="h-12 w-full md:w-12 inline-flex items-center justify-center rounded-xl aurora-btn-secondary cursor-pointer"
                >
                  <ArrowLeftRight
                    className="w-4 h-4 transition-transform duration-300 ease-out"
                    style={{ transform: `rotate(${swapAngle}deg)` }}
                  />
                </button>
              </div>

              {/* TO */}
              <div className="md:col-span-3 relative">
                <label className="block text-xs font-semibold text-[#625878] dark:text-[#94A3B8] mb-1.5">
                  {t('search.to')}
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-[#5227FF] dark:text-[#38BDF8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={toCity}
                    onFocus={() => setToFocused(true)}
                    onBlur={() => setTimeout(() => setToFocused(false), 160)}
                    onChange={(e) => setToCity(e.target.value)}
                    placeholder={t('search.toPlaceholder')}
                    aria-label={t('search.to')}
                    autoComplete="off"
                    className="w-full h-12 pl-10 pr-3 rounded-xl aurora-input text-sm font-medium"
                  />
                </div>
                {toFocused && filteredTo.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-[#E4DCF0] dark:border-white/[0.12] bg-[#FFFFFF] dark:bg-[#1E293B] shadow-2xl z-30 py-1">
                    {filteredTo.map((city) => (
                      <button
                        key={city}
                        type="button"
                        onMouseDown={() => {
                          setToCity(city);
                          setToFocused(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-sm text-[#1E1730] dark:text-[#FFFFFF] hover:bg-[#F1EBFA] dark:hover:bg-[#334155] hover:text-[#5227FF] dark:hover:text-[#C49A45] transition-colors cursor-pointer"
                      >
                        {city}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* DATE */}
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#625878] dark:text-[#94A3B8] mb-1.5">
                  {t('search.date')}
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={travelDate}
                    min={todayYmd(0)}
                    onChange={(e) => setTravelDate(e.target.value)}
                    aria-label={t('search.date')}
                    className="w-full h-12 pl-9 pr-2 rounded-xl aurora-input text-sm font-medium"
                  />
                </div>
              </div>

              {/* PASSENGERS */}
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-[#625878] dark:text-[#94A3B8] mb-1.5">
                  {t('search.passengers')}
                </label>
                <div className="relative">
                  <Users className="w-3.5 h-3.5 text-slate-400 dark:text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={passengers}
                    onChange={(e) => setPassengers(Number(e.target.value))}
                    aria-label={t('search.passengers')}
                    className="w-full h-12 pl-8 pr-2 rounded-xl aurora-input text-sm font-medium"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* SUBMIT */}
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={searching}
                  className="w-full h-12 px-4 rounded-xl aurora-btn-primary text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>{searching ? t('common.loading') : t('search.submit')}</span>
                </button>
              </div>
            </div>

            {searchError && (
              <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">{searchError}</p>
            )}
          </form>
        </div>
      </section>

      {/* Search Results (shown dynamically when user runs a search) */}
      {hasSearched && (
        <section ref={resultsRef} className="max-w-7xl mx-auto px-4 sm:px-6 animate-fade-in scroll-mt-20">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E4DCF0] dark:border-white/[0.08]">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">
                {t('search.resultsTitle')}: <span className="aurora-gradient-text">{fromCity} → {toCity}</span>
              </h2>
              <p className="text-xs text-[#625878] dark:text-[#94A3B8] mt-1 tabular-nums">
                {travelDate} · {passengers} {t('search.passengers')} · {results.length} buses found
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl aurora-elevated">
                {[
                  { id: '', label: t('search.filterAll') },
                  { id: 'ac', label: t('search.filterAC') },
                  { id: 'nonac', label: t('search.filterNonAC') },
                ].map((opt) => (
                  <button
                    key={opt.id || 'all'}
                    type="button"
                    onClick={() => {
                      const next = opt.id as '' | 'ac' | 'nonac';
                      setAcFilter(next);
                      runSearch(fromCity, toCity, travelDate, passengers, next, layoutFilter, sortBy);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                      acFilter === opt.id
                        ? 'bg-[#FFFFFF] dark:bg-[#1E293B] text-[#5227FF] dark:text-[#38BDF8] shadow-xs border border-transparent dark:border-[#38BDF8]/30'
                        : 'text-[#625878] dark:text-[#94A3B8] hover:text-[#1E1730] dark:hover:text-[#FFFFFF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl aurora-elevated">
                {[
                  { id: '', label: t('search.filterAll') },
                  { id: 'sleeper', label: t('search.filterSleeper') },
                  { id: 'seater', label: t('search.filterSeater') },
                ].map((opt) => (
                  <button
                    key={opt.id || 'all_l'}
                    type="button"
                    onClick={() => {
                      const next = opt.id as '' | 'sleeper' | 'seater';
                      setLayoutFilter(next);
                      runSearch(fromCity, toCity, travelDate, passengers, acFilter, next, sortBy);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                      layoutFilter === opt.id
                        ? 'bg-[#FFFFFF] dark:bg-[#1E293B] text-[#5227FF] dark:text-[#38BDF8] shadow-xs border border-transparent dark:border-[#38BDF8]/30'
                        : 'text-[#625878] dark:text-[#94A3B8] hover:text-[#1E1730] dark:hover:text-[#FFFFFF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <select
                value={sortBy}
                onChange={(e) => {
                  const next = e.target.value;
                  setSortBy(next);
                  runSearch(fromCity, toCity, travelDate, passengers, acFilter, layoutFilter, next);
                }}
                aria-label={t('search.sortBy')}
                className="h-9 px-3 rounded-xl aurora-input text-xs font-medium"
              >
                <option value="departure">{t('search.sortDeparture')}</option>
                <option value="price_asc">{t('search.sortPriceAsc')}</option>
                <option value="price_desc">{t('search.sortPriceDesc')}</option>
                <option value="rating">{t('search.sortRating')}</option>
              </select>
            </div>
          </div>

          {searching ? (
            <div className="py-6 grid gap-4">
              {[1, 2, 3].map((k) => (
                <div key={k} className="rounded-2xl aurora-card p-5 flex flex-col lg:flex-row gap-5">
                  <div className="lg:w-56 h-36 rounded-xl aurora-shimmer shrink-0" />
                  <div className="flex-1 space-y-4">
                    <div className="h-6 w-52 rounded-lg aurora-shimmer" />
                    <div className="h-10 w-full rounded-xl aurora-shimmer" />
                    <div className="h-3.5 w-3/4 rounded-full aurora-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="mt-6 py-16 px-6 text-center rounded-2xl aurora-card space-y-4">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#5227FF]/15 via-[#7A56FF]/15 to-[#5227FF]/20 border border-[#E4DCF0] dark:border-[#38BDF8]/25 flex items-center justify-center float-soft">
                <Bus className="w-8 h-8 text-[#5227FF] dark:text-[#38BDF8]" />
              </div>
              <div>
                <p className="font-display text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF]">{t('search.noResults')}</p>
                <p className="text-sm text-[#625878] dark:text-[#94A3B8] mt-1 max-w-md mx-auto">{t('search.noResultsHint')}</p>
              </div>
              {(acFilter || layoutFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setAcFilter('');
                    setLayoutFilter('');
                    runSearch(fromCity, toCity, travelDate, passengers, '', '', sortBy);
                  }}
                  className="aurora-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {results.map((bus) => {
                const isExpanded = expandedBus === bus.scheduleId;
                const isCompared = compareItems.some((x) => x.id === bus.scheduleId);
                return (
                  <article key={bus.scheduleId} className="rounded-2xl aurora-card aurora-card-hover  overflow-hidden">
                    <div className="p-4 sm:p-5 flex flex-col lg:flex-row gap-5 items-stretch">
                      <div className="lg:w-56 h-40 lg:h-auto aspect-[4/3] rounded-xl overflow-hidden shrink-0 border border-[#E4DCF0] dark:border-white/[0.08] group">
                        <BusImage
                          src={bus.imageUrl}
                          alt={`${bus.operatorName} ${bus.busName}`}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          fallbackLabel={bus.operatorName}
                        />
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2 text-xs text-[#625878] dark:text-[#94A3B8]">
                              <span className="font-mono">{bus.registrationNumber}</span>
                              {bus.pickTag && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-[#5227FF] dark:text-[#38BDF8]">{bus.pickTag}</span>
                                </>
                              )}
                            </div>
                            <h3 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF] mt-0.5">
                              {bus.operatorName}
                            </h3>
                            <p className="text-sm text-[#625878] dark:text-[#94A3B8]">
                              {bus.busName} · {bus.busType}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums">
                            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                            <span>{bus.rating.toFixed(1)}</span>
                            <span className="text-xs font-normal text-[#625878] dark:text-[#94A3B8]">({bus.reviewCount})</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-6 py-2.5 border-y border-[#E4DCF0] dark:border-white/[0.08]">
                          <div>
                            <span className="font-mono text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums">{bus.departureTime}</span>
                            <span className="block text-xs text-[#625878] dark:text-[#94A3B8]">{bus.from}</span>
                          </div>
                          <div className="text-xs text-[#625878] dark:text-[#94A3B8] flex items-center gap-2">
                            <span className="w-10 h-[2px] rounded-full" style={{ background: 'linear-gradient(90deg, #5227FF 0%, #7A56FF 100%)' }} />
                            <span className="font-mono tabular-nums">{formatDuration(bus.durationMinutes)}</span>
                            <span className="w-10 h-[2px] rounded-full" style={{ background: 'linear-gradient(90deg, #7A56FF 0%, #B497CF 100%)' }} />
                          </div>
                          <div>
                            <span className="font-mono text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums">{bus.arrivalTime}</span>
                            <span className="block text-xs text-[#625878] dark:text-[#94A3B8]">{bus.to}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs text-[#625878] dark:text-[#94A3B8] flex flex-wrap items-center gap-x-2 gap-y-1">
                            {bus.amenities.slice(0, 5).map((am, idx) => (
                              <React.Fragment key={am}>
                                {idx > 0 && <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">·</span>}
                                <span>{am}</span>
                              </React.Fragment>
                            ))}
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                toggleCompare({
                                  id: bus.scheduleId,
                                  scheduleId: bus.scheduleId,
                                  operatorName: bus.operatorName,
                                  busName: bus.busName,
                                  busType: bus.busType,
                                  imageUrl: bus.imageUrl,
                                  isAC: bus.isAC,
                                  rating: bus.rating,
                                  reviewCount: bus.reviewCount,
                                  price: bus.basePrice,
                                  durationMinutes: bus.durationMinutes,
                                  departureTime: bus.departureTime,
                                  arrivalTime: bus.arrivalTime,
                                  availableSeats: bus.availableSeats,
                                  amenities: bus.amenities,
                                  routeLabel: `${bus.from} → ${bus.to}`,
                                })
                              }
                              className={`text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                isCompared
                                  ? 'text-[#5227FF] dark:text-[#38BDF8]'
                                  : 'text-[#625878] dark:text-[#94A3B8] hover:text-[#5227FF] dark:hover:text-[#C49A45]'
                              }`}
                            >
                              <Scale className="w-3.5 h-3.5" />
                              <span>{isCompared ? 'Compared' : 'Compare'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpandedBus(isExpanded ? null : bus.scheduleId)}
                              className="text-xs font-medium text-[#5227FF] dark:text-[#38BDF8] inline-flex items-center gap-1 hover:underline cursor-pointer"
                            >
                              <span>{t('search.boardingPoints')} & {t('search.droppingPoints')}</span>
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="lg:w-44 lg:border-l border-[#E4DCF0] dark:border-white/[0.08] lg:pl-5 flex lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0">
                        <div className="lg:text-right">
                          <span className="font-mono text-2xl font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums">
                            {formatCurrency(bus.basePrice)}
                          </span>
                          <span className="block text-xs text-[#625878] dark:text-[#94A3B8] tabular-nums mt-0.5">
                            {bus.availableSeats} {t('search.seatsLeft')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectSchedule(bus.scheduleId)}
                          className="px-4 py-2.5 rounded-xl aurora-btn-primary text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          {t('search.selectSeats')}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-5 py-4 bg-[#F8F5FC]/80 dark:bg-[#1E293B]/80 border-t border-[#E4DCF0] dark:border-white/[0.08] grid sm:grid-cols-2 gap-4 text-xs">
                        <div>
                          <h4 className="font-semibold text-[#1E1730] dark:text-[#FFFFFF] mb-1.5">{t('search.boardingPoints')}</h4>
                          <ul className="space-y-1 text-[#625878] dark:text-[#94A3B8]">
                            {bus.boardingPoints.map((pt) => <li key={pt}>{pt}</li>)}
                          </ul>
                        </div>
                        <div>
                          <h4 className="font-semibold text-[#1E1730] dark:text-[#FFFFFF] mb-1.5">{t('search.droppingPoints')}</h4>
                          <ul className="space-y-1 text-[#625878] dark:text-[#94A3B8]">
                            {bus.droppingPoints.map((pt) => <li key={pt}>{pt}</li>)}
                          </ul>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ====================================================================
          SECTION 2: POPULAR DESTINATIONS
      ==================================================================== */}
      <section id="destinations" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6 scroll-mt-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-[#F1EBFA] dark:bg-transparent dark:px-0 dark:py-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5227FF] dark:text-[#38BDF8]">
              Destination Discovery
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#1E1730] dark:text-[#FFFFFF] tracking-tight mt-2">
              Explore Popular Destinations
            </h2>
            <p className="text-sm text-[#625878] dark:text-[#94A3B8] mt-1">
              Discover your next favourite journey with BusGo.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {FEATURED_DESTINATIONS.map((dest, destIdx) => {
            const matchingRoutes = popularRoutes.filter(
              (r) => String(r.to || '').toLowerCase() === dest.name.toLowerCase()
            );
            const lowestFare = matchingRoutes.length > 0
              ? Math.min(...matchingRoutes.map((r) => Number(r.startingPrice || 0)).filter(Boolean))
              : 0;
            const lightOverlays = [
              'linear-gradient(180deg, rgba(233,217,181,0.12) 0%, rgba(30,23,48,0.40) 50%, rgba(28,36,28,0.92) 100%)',
              'linear-gradient(180deg, rgba(239,233,220,0.14) 0%, rgba(82,39,255,0.44) 50%, rgba(16,47,36,0.92) 100%)',
              'linear-gradient(180deg, rgba(233,217,181,0.16) 0%, rgba(92,70,38,0.42) 52%, rgba(30,23,48,0.92) 100%)',
              'linear-gradient(180deg, rgba(239,233,220,0.14) 0%, rgba(39,134,106,0.40) 52%, rgba(22,42,33,0.92) 100%)',
            ];
            return (
              <div
                key={dest.name}
                className="group relative h-80 rounded-3xl overflow-hidden aurora-card aurora-card-hover flex flex-col justify-between"
              >
                <BusImage
                  src={dest.image}
                  alt={`${dest.name} destination view`}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                  fallbackLabel={dest.name}
                />
                <div
                  className="absolute inset-0 dark:hidden"
                  style={{ background: lightOverlays[destIdx % lightOverlays.length] }}
                />
                <div
                  className="absolute inset-0 hidden dark:block"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(15,43,91,0.22) 0%, rgba(15,43,91,0.45) 48%, rgba(15,43,91,0.94) 100%)',
                  }}
                />
                <div className="relative p-5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1E1730]/60 border border-[#FF9FFC]/35 text-[11px] font-medium text-[#F8F5FC]">
                    <MapPin className="w-3 h-3 text-[#FF9FFC]" />
                    South India
                  </span>
                  {lowestFare > 0 && (
                    <span className="font-mono text-[11px] font-bold text-[#FFFFFF] bg-[#5227FF]/90 px-2.5 py-1 rounded-full border border-[#FF9FFC]/35 tabular-nums">
                      from {formatCurrency(lowestFare)}
                    </span>
                  )}
                </div>

                <div className="relative p-5 space-y-3">
                  <div>
                    <h3 className="font-display text-2xl font-bold text-[#FFFFFF] leading-tight">{dest.name}</h3>
                    <p className="text-xs text-[#F1EBFA] mt-1">{dest.tagline}</p>
                    {matchingRoutes.length > 0 && (
                      <p className="text-[11px] font-mono text-[#FF9FFC] mt-1 tabular-nums">
                        {matchingRoutes.length} popular route{matchingRoutes.length > 1 ? 's' : ''} available
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExploreDestination(dest.name)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#FFFFFF]/18 hover:bg-gradient-to-r hover:from-[#5227FF] hover:to-[#B497CF] border border-[#FF9FFC]/45 text-xs font-semibold text-[#FFFFFF] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <span>Explore Buses</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ====================================================================
          SECTION 3: BUS OPERATORS
      ==================================================================== */}
      {picks.length > 0 && (
        <section id="operators" ref={operatorsRef} className="light-band-sky py-12 sm:py-16 scroll-mt-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-[#FFFFFF] dark:bg-transparent dark:px-0 dark:py-0 border border-[#E4DCF0] dark:border-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5227FF] dark:text-[#38BDF8]">
                Verified Fleet Catalog
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1730] dark:text-[#FFFFFF] mt-2">
                Travel With Trusted Bus Operators
              </h2>
              <p className="text-sm text-[#625878] dark:text-[#94A3B8] mt-1">
                Explore coaches and amenities directly from the live BusGo database.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollCarousel(operatorCarouselRef, -1)}
                aria-label="Scroll operators left"
                className="w-9 h-9 rounded-full aurora-btn-secondary inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollCarousel(operatorCarouselRef, 1)}
                aria-label="Scroll operators right"
                className="w-9 h-9 rounded-full aurora-btn-secondary inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={operatorCarouselRef}
            className="flex gap-5 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory"
          >
            {picks.map((pick) => {
              const isCompared = compareItems.some((x) => x.id === pick.busId);
              const initials = String(pick.operatorName || 'BG')
                .split(/\s+/)
                .map((w) => w[0])
                .slice(0, 2)
                .join('')
                .toUpperCase();
              return (
                <article
                  key={pick.busId}
                  className="min-w-[290px] sm:min-w-[335px] snap-start shrink-0 rounded-2xl aurora-card aurora-card-hover overflow-hidden flex flex-col"
                >
                  <div className="h-40 overflow-hidden bg-[#F1EBFA] dark:bg-[#1E293B] relative">
                    <BusImage
                      src={pick.imageUrl}
                      alt={`${pick.operatorName} ${pick.busName}`}
                      className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                      fallbackLabel={pick.operatorName}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1E1730]/85 via-[#1E1730]/15 to-transparent pointer-events-none" />
                    <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5227FF] to-[#B497CF] dark:from-[#0284C7] dark:to-[#0F2B5B] text-[#FFFFFF] font-display font-bold text-sm flex items-center justify-center shadow-lg shrink-0">
                        {initials}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1E1730]/80 border border-[#FF9FFC]/30 text-xs font-semibold text-[#FFFFFF] tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-[#B497CF] text-[#B497CF]" />
                        {Number(pick.rating || 0).toFixed(1)}
                        <span className="text-[10px] text-[#FF9FFC] font-normal">({pick.reviewCount || 0})</span>
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div>
                        <p className="text-[11px] font-semibold text-[#5227FF] dark:text-[#38BDF8]">{pick.pickTag}</p>
                        <h3 className="font-display text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF] leading-tight">
                          {pick.operatorName}
                        </h3>
                        <p className="text-xs text-[#625878] dark:text-[#94A3B8] mt-0.5">
                          {pick.busName} · {pick.busType}
                        </p>
                      </div>
                      {pick.amenities?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {pick.amenities.slice(0, 4).map((am: string) => (
                            <span
                              key={am}
                              className="px-2 py-0.5 rounded-md bg-[#F1EBFA] dark:bg-[#334155] border border-[#E4DCF0] dark:border-white/[0.08] text-[10px] text-[#625878] dark:text-[#CBD5E1]"
                            >
                              {am}
                            </span>
                          ))}
                        </div>
                      )}
                      {pick.from && pick.to && (
                        <p className="text-xs text-[#1E1730] dark:text-[#E2E8F0] font-medium tabular-nums">
                          {pick.from} → {pick.to} · {pick.departureTime}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E4DCF0] dark:border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() =>
                          toggleCompare({
                            id: pick.busId,
                            scheduleId: pick.sampleScheduleId || null,
                            operatorName: pick.operatorName,
                            busName: pick.busName,
                            busType: pick.busType,
                            imageUrl: pick.imageUrl,
                            isAC: pick.isAC,
                            rating: pick.rating,
                            reviewCount: pick.reviewCount,
                            price: pick.price,
                            departureTime: pick.departureTime,
                            availableSeats: pick.availableSeats,
                            amenities: pick.amenities,
                            routeLabel: pick.from && pick.to ? `${pick.from} → ${pick.to}` : undefined,
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          isCompared
                            ? 'border-[#5227FF] bg-[#F1EBFA] dark:bg-[#1E3A5F] text-[#5227FF] dark:text-[#38BDF8]'
                            : 'aurora-btn-secondary'
                        }`}
                      >
                        <Scale className="w-3 h-3" />
                        <span>{isCompared ? 'Added' : 'Compare'}</span>
                      </button>
                      {pick.sampleScheduleId && (
                        <button
                          type="button"
                          onClick={() => onSelectSchedule(pick.sampleScheduleId)}
                          className="px-3.5 py-1.5 rounded-lg aurora-btn-primary text-xs font-semibold cursor-pointer"
                        >
                          {t('picks.bookRoute')}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          </div>
        </section>
      )}

      {/* ====================================================================
          SECTION 4: POPULAR BUS ROUTES
      ==================================================================== */}
      <section id="routes" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6 scroll-mt-20">
        <div>
          <span className="inline-block px-3 py-1 rounded-full bg-[#F1EBFA] dark:bg-transparent dark:px-0 dark:py-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5227FF] dark:text-[#38BDF8]">
            Express Corridors
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1730] dark:text-[#FFFFFF] mt-2">
            Popular Routes
          </h2>
          <p className="text-sm text-[#625878] dark:text-[#94A3B8] mt-1">
            Select a corridor to jump straight to live bus availability for your journey date.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayedRoutes.map((route) => (
            <div
              key={route.key}
              className="rounded-2xl light-card-route aurora-card-hover p-5 flex flex-col justify-between gap-4 relative overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] uppercase tracking-wider text-[#625878] dark:text-[#94A3B8] block">From</span>
                  <span className="font-display text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF] truncate block">
                    {route.from}
                  </span>
                </div>

                {/* Small curved route illustration */}
                <svg viewBox="0 0 96 28" className="w-20 h-7 shrink-0" aria-hidden="true">
                  <defs>
                    <linearGradient id={`rt-${route.key}`} x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#5227FF" />
                      <stop offset="100%" stopColor="#B497CF" />
                    </linearGradient>
                  </defs>
                  <path d="M 8 18 Q 48 2, 88 18" fill="none" stroke={`url(#rt-${route.key})`} strokeWidth="2.4" strokeDasharray="5 4" className="route-dash-flow" />
                  <circle cx="8" cy="18" r="3.5" fill="#5227FF" />
                  <circle cx="88" cy="18" r="3.5" fill="#B497CF" />
                </svg>

                <div className="text-right min-w-0">
                  <span className="text-[10px] uppercase tracking-wider text-[#625878] dark:text-[#94A3B8] block">To</span>
                  <span className="font-display text-lg font-bold text-[#1E1730] dark:text-[#FFFFFF] truncate block">
                    {route.to}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E4DCF0] dark:border-white/[0.08] flex items-center justify-between gap-3">
                <div className="text-xs text-[#625878] dark:text-[#94A3B8] tabular-nums">
                  {route.distanceKm && route.durationMinutes ? (
                    <span>{route.distanceKm} km · {formatDuration(route.durationMinutes)}</span>
                  ) : (
                    <span>Check live schedules</span>
                  )}
                  {route.startingPrice && (
                    <span className="block font-mono font-bold text-[#5227FF] dark:text-[#38BDF8] mt-0.5">
                      from {formatCurrency(route.startingPrice)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFromCity(route.from);
                    setToCity(route.to);
                    runSearch(route.from, route.to, travelDate, passengers);
                  }}
                  className="px-4 py-2 rounded-xl aurora-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <span>View Buses</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ====================================================================
          SECTION 5: FESTIVE TRAVEL OFFERS
      ==================================================================== */}
      <section id="offers" ref={offersRef} className="light-band-lavender py-12 sm:py-16 scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-[#FFFFFF] dark:bg-transparent dark:px-0 dark:py-0 border border-[#E4DCF0] dark:border-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5227FF] dark:text-[#38BDF8]">
              Seasonal Themes & Verified Coupons
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1730] dark:text-[#FFFFFF] mt-2">
              Celebrate Every Journey With BusGo
            </h2>
            <p className="text-sm text-[#625878] dark:text-[#94A3B8] mt-1">
              Preview seasonal festival themes and copy real active coupons from our database.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollCarousel(offerCarouselRef, -1)}
              aria-label="Scroll offers left"
              className="w-9 h-9 rounded-full aurora-btn-secondary inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollCarousel(offerCarouselRef, 1)}
              aria-label="Scroll offers right"
              className="w-9 h-9 rounded-full aurora-btn-secondary inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNavigateOffers}
              className="ml-1 text-sm font-semibold text-[#5227FF] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              All Offers
            </button>
          </div>
        </div>

        {/* 6 Festival Theme Selector Strip */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {FESTIVAL_THEMES.map((fest) => {
            const active = fest.id === activeFestivalId;
            return (
              <button
                key={fest.id}
                type="button"
                onClick={() => setActiveFestivalId(fest.id)}
                className={`shrink-0 px-4 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  active
                    ? 'text-white border-transparent shadow-lg'
                    : 'aurora-btn-secondary'
                }`}
                style={active ? { background: fest.gradient } : undefined}
              >
                {fest.label}
              </button>
            );
          })}
        </div>

        {/* Adaptive Festive Highlight Banner */}
        <div
          className="relative rounded-2xl overflow-hidden border border-white/15 p-6 sm:p-8 text-white shadow-lg transition-all duration-300"
          style={{ background: activeFestival.gradient }}
        >
          <div
            aria-hidden="true"
            className="hidden md:flex absolute right-8 top-6 w-14 h-14 rounded-2xl bg-[#FFFFFF]/10 border border-white/20 items-center justify-center pointer-events-none"
            style={{ color: activeFestival.accent }}
          >
            <Tag className="w-6 h-6" />
          </div>

          <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <span
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em]"
                style={{ color: activeFestival.accent }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {matchedFestivalOffer
                  ? `Active ${activeFestival.label} Offer`
                  : `${activeFestival.label} Seasonal Preview`}
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
                {matchedFestivalOffer
                  ? `${matchedFestivalOffer.name} — ${matchedFestivalOffer.discountLabel}`
                  : `${activeFestival.label} Travel Theme`}
              </h3>
              <p className="text-sm text-[#E2EBFF]">
                {matchedFestivalOffer
                  ? matchedFestivalOffer.description
                  : `${activeFestival.subtitle}. No separate ${activeFestival.label} coupon is currently configured — browse active verified offers below.`}
              </p>
              {bannerOffer && matchedFestivalOffer && (
                <p className="text-xs text-[#FF9FFC] font-mono tabular-nums">
                  Min {formatCurrency(bannerOffer.minAmount)} · Max savings {formatCurrency(bannerOffer.maxDiscount)}
                </p>
              )}
            </div>

            {bannerOffer && (
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <span
                  className="font-mono text-sm font-bold tracking-widest px-4 py-2.5 rounded-xl bg-[#0F172A]/65 border border-dashed text-white"
                  style={{ borderColor: activeFestival.accent }}
                >
                  {bannerOffer.couponCode}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedOffer(bannerOffer)}
                  className="px-4 py-2.5 rounded-xl bg-[#FFFFFF]/12 hover:bg-[#FFFFFF]/20 border border-white/25 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>View Offer</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyCoupon(bannerOffer.couponCode)}
                  className={`px-5 py-2.5 rounded-xl aurora-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    copiedCode === bannerOffer.couponCode ? 'coupon-pop' : ''
                  }`}
                >
                  {copiedCode === bannerOffer.couponCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedCode === bannerOffer.couponCode ? t('offers.copied') : t('offers.copyCode')}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Verified Active Offers Carousel / Grid */}
        {offers.length > 0 && (
          <div
            ref={offerCarouselRef}
            className={
              initialView === 'offers'
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5'
                : 'flex gap-5 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory'
            }
          >
            {offers.map((offer, offerIdx) => {
              const offerGradients = [
                'linear-gradient(180deg, rgba(82,39,255,0.22) 0%, rgba(14,46,35,0.92) 100%)',
                'linear-gradient(180deg, rgba(180,151,207,0.24) 0%, rgba(62,46,20,0.92) 100%)',
                'linear-gradient(180deg, rgba(39,134,106,0.22) 0%, rgba(23,44,35,0.92) 100%)',
                'linear-gradient(180deg, rgba(158,107,36,0.24) 0%, rgba(30,23,48,0.92) 100%)',
              ];
              return (
              <div
                key={offer._id}
                className={`${
                  initialView === 'offers' ? '' : 'min-w-[290px] sm:min-w-[330px] snap-start shrink-0'
                } rounded-2xl aurora-card aurora-card-hover overflow-hidden flex flex-col`}
              >
                <div className="h-36 relative overflow-hidden">
                  <BusImage src={offer.imageUrl} alt={offer.name} className="w-full h-full object-cover" />
                  <div
                    className="absolute inset-0 flex flex-col justify-end p-4 dark:hidden"
                    style={{ background: offerGradients[offerIdx % offerGradients.length] }}
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#FF9FFC]">{offer.category}</span>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-[#FFFFFF] truncate">{offer.name}</h3>
                      <span className="font-mono text-sm font-bold text-[#FF9FFC] shrink-0">{offer.discountLabel}</span>
                    </div>
                  </div>
                  <div
                    className="absolute inset-0 hidden dark:flex flex-col justify-end p-4"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(15,43,91,0.18) 0%, rgba(15,43,91,0.92) 100%)',
                    }}
                  >
                    <span className="text-xs font-medium text-[#B497CF]">{offer.category}</span>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-[#FFFFFF] truncate">{offer.name}</h3>
                      <span className="font-mono text-sm font-bold text-[#B497CF] shrink-0">{offer.discountLabel}</span>
                    </div>
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#625878] dark:text-[#CBD5E1] leading-relaxed">{offer.description}</p>
                    <p className="text-[11px] text-[#625878] dark:text-[#94A3B8] mt-2 tabular-nums">
                      {t('offers.minBooking')}: {formatCurrency(offer.minAmount)} · {t('offers.maxDiscount')}: {formatCurrency(offer.maxDiscount)}
                    </p>
                  </div>
                  <div className="relative pt-3 ticket-perforation flex items-center justify-between gap-2">
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded-full bg-[#F1EBFA] dark:bg-[#0F172A] border border-[#E4DCF0] dark:border-white/[0.1] absolute -top-2 -left-6"
                    />
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded-full bg-[#F1EBFA] dark:bg-[#0F172A] border border-[#E4DCF0] dark:border-white/[0.1] absolute -top-2 -right-6"
                    />
                    <span className="font-mono text-xs font-bold tracking-wider px-2.5 py-1 rounded-lg bg-[#F1EBFA] dark:bg-[#0F172A]/80 border border-dashed border-[#B497CF] dark:border-[#38BDF8]/35 text-[#1E1730] dark:text-[#38BDF8]">
                      {offer.couponCode}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedOffer(offer)}
                        className="px-2.5 py-1.5 rounded-lg aurora-btn-secondary text-[11px] font-semibold cursor-pointer"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyCoupon(offer.couponCode)}
                        className={`px-3 py-1.5 rounded-lg aurora-btn-secondary text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-all ${
                          copiedCode === offer.couponCode
                            ? 'coupon-pop border-emerald-400/70 text-emerald-600 dark:text-emerald-300'
                            : 'text-[#5227FF] dark:text-[#38BDF8]'
                        }`}
                      >
                        {copiedCode === offer.couponCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedCode === offer.couponCode ? t('offers.copied') : t('offers.copyCode')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )}
        </div>
      </section>

      {/* ====================================================================
          SECTION 6: WHY CHOOSE BUSGO? (Bento Layout)
      ==================================================================== */}
      <section id="why-busgo" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-8 scroll-mt-20">
        <div className="max-w-2xl">
          <span className="inline-block px-3 py-1 rounded-full bg-pink-100/80 dark:bg-transparent dark:px-0 dark:py-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#B497CF] dark:text-[#38BDF8]">
            Engineered for Comfort
          </span>
          <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#1E1730] dark:text-[#FFFFFF] mt-2 tracking-tight">
            Why Choose BUSGO?
          </h2>
          <p className="text-sm sm:text-base text-[#625878] dark:text-[#94A3B8] mt-1.5">
            Everything you need for a comfortable journey.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {[
            {
              span: 'md:col-span-5',
              icon: <Zap className="w-5 h-5" />,
              cardBg: 'bg-[#FFFFFF] border-[#E4DCF0] dark:bg-none dark:bg-[#1E293B] dark:border-[#334155]',
              accent: 'bg-[#5227FF] text-[#FFFFFF] border-[#B497CF]/40 shadow-sm dark:bg-gradient-to-br dark:from-[#0284C7]/20 dark:to-[#0284C7]/15 dark:text-[#38BDF8] dark:border-[#334155]',
              title: 'Easy Booking',
              desc: 'Book your bus tickets through a simple and convenient experience with instant seat lock protection.',
            },
            {
              span: 'md:col-span-7',
              icon: <ShieldCheck className="w-5 h-5" />,
              cardBg: 'bg-[#FFFFFF] border-[#E4DCF0] dark:bg-none dark:bg-[#1E293B] dark:border-[#334155]',
              accent: 'bg-[#7A56FF] text-[#FFFFFF] border-[#B497CF]/40 shadow-sm dark:bg-gradient-to-br dark:from-[#0284C7]/20 dark:to-[#0F2B5B]/30 dark:text-[#38BDF8] dark:border-[#334155]',
              title: 'Secure Payments',
              desc: 'A secure payment experience using the existing server-validated payment integration and coupon eligibility checks.',
            },
            {
              span: 'md:col-span-4',
              icon: <Navigation className="w-5 h-5" />,
              cardBg: 'bg-[#FFFFFF] border-[#E4DCF0] dark:bg-none dark:bg-[#1E293B] dark:border-[#334155]',
              accent: 'bg-[#5227FF] text-[#FFFFFF] border-[#B497CF]/40 shadow-sm dark:bg-gradient-to-br dark:from-[#0284C7]/20 dark:to-[#06B6D4]/10 dark:text-[#38BDF8] dark:border-[#334155]',
              title: 'Real-Time Tracking',
              desc: 'Track your journey using available route stops, progress visualization, and simulated corridor telemetry.',
            },
            {
              span: 'md:col-span-4',
              icon: <Bus className="w-5 h-5" />,
              cardBg: 'bg-[#FFFFFF] border-[#E4DCF0] dark:bg-none dark:bg-[#1E293B] dark:border-[#334155]',
              accent: 'bg-gradient-to-br from-[#5227FF] to-[#B497CF] text-[#FFFFFF] border-transparent shadow-sm dark:from-[#0284C7]/20 dark:to-[#0F2B5B]/30 dark:text-[#38BDF8] dark:border-[#334155]',
              title: 'Wide Bus Selection',
              desc: 'Explore available AC sleepers, semi-sleepers, and express operators from one unified platform.',
            },
            {
              span: 'md:col-span-4',
              icon: <Sparkles className="w-5 h-5" />,
              cardBg: 'bg-[#FFFFFF] border-[#E4DCF0] dark:bg-none dark:bg-[#1E293B] dark:border-[#334155]',
              accent: 'bg-[#B497CF] text-[#FFFFFF] border-transparent shadow-sm dark:bg-gradient-to-br dark:from-[#0284C7]/20 dark:to-[#1E293B] dark:text-[#38BDF8] dark:border-[#334155]',
              title: 'Comfortable Travel',
              desc: 'Discover buses with different amenities, ladies seats, and interactive cabin seating options.',
            },
            {
              span: 'md:col-span-12',
              icon: <Headphones className="w-5 h-5" />,
              cardBg: 'bg-gradient-to-r from-[#FFFFFF] via-[#F1EBFA] to-[#FF9FFC]/55 border-[#E4DCF0] dark:bg-none dark:bg-[#1E293B] dark:border-[#334155]',
              accent: 'bg-gradient-to-br from-[#5227FF] to-[#7A56FF] text-[#FFFFFF] border-[#B497CF]/40 shadow-sm dark:from-[#0284C7]/20 dark:via-[#0284C7]/10 dark:to-[#1E293B] dark:text-[#38BDF8] dark:border-[#334155]',
              title: '24/7 Support',
              desc: 'Get assistance through the available self-service Help Centre, booking tools, and built-in Travel Assistant whenever you need help.',
              horizontal: true,
            },
          ].map((feat) => (
            <div
              key={feat.title}
              className={`${feat.span} rounded-3xl border shadow-[0_8px_24px_-12px_rgba(30,23,48,0.12)] dark:shadow-[0_4px_14px_-4px_rgba(2,6,23,0.45)] aurora-card-hover p-6 ${feat.cardBg} ${
                feat.horizontal ? 'flex flex-col sm:flex-row sm:items-center gap-5' : 'space-y-4'
              }`}
            >
              <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${feat.accent}`}>
                {feat.icon}
              </div>
              <div className="space-y-1.5 flex-1">
                <h3 className="font-display text-xl font-bold text-[#1E1730] dark:text-[#FFFFFF]">
                  {feat.title}
                </h3>
                <p className="text-sm text-[#625878] dark:text-[#94A3B8] leading-relaxed">
                  {feat.desc}
                </p>
              </div>
              {feat.horizontal && (
                <button
                  type="button"
                  onClick={() => onOpenSupport('faq')}
                  className="px-5 py-2.5 rounded-xl aurora-btn-primary text-xs font-semibold cursor-pointer shrink-0"
                >
                  Open Help Centre
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ====================================================================
          SECTION 7: PASSENGER REVIEWS (Seeded Real DB Reviews)
      ==================================================================== */}
      <section id="reviews" className="light-band-mint py-12 sm:py-16 scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-block px-3 py-1 rounded-full bg-[#FFFFFF] dark:bg-transparent dark:px-0 dark:py-0 border border-[#E4DCF0] dark:border-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5227FF] dark:text-[#38BDF8]">
              Demo / Seeded Passenger Reviews
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1E1730] dark:text-[#FFFFFF] mt-2">
              What Our Passengers Say
            </h2>
            <p className="text-sm text-[#625878] dark:text-[#94A3B8] mt-1">
              Experiences that make every journey special. (Sample reviews loaded from the BusGo database.)
            </p>
          </div>
          {reviews.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollCarousel(reviewCarouselRef, -1)}
                aria-label="Scroll reviews left"
                className="w-9 h-9 rounded-full aurora-btn-secondary inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollCarousel(reviewCarouselRef, 1)}
                aria-label="Scroll reviews right"
                className="w-9 h-9 rounded-full aurora-btn-secondary inline-flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {reviews.length === 0 ? (
          <div className="grid sm:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-2xl aurora-shimmer" />
            ))}
          </div>
        ) : (
          <div
            ref={reviewCarouselRef}
            className="flex gap-5 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory"
          >
            {reviews.map((r, idx) => {
              const initials = String(r.userName || 'P')
                .split(/\s+/)
                .map((w) => w[0])
                .slice(0, 2)
                .join('')
                .toUpperCase();
              return (
                <article
                  key={r._id || idx}
                  className="min-w-[290px] sm:min-w-[350px] snap-start shrink-0 rounded-2xl aurora-card aurora-card-hover p-5 flex flex-col justify-between gap-4 border border-[#E4DCF0] dark:border-[#38BDF8]/15"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5 text-amber-400">
                        {Array.from({ length: 5 }).map((_, sIdx) => (
                          <Star
                            key={sIdx}
                            className={`w-3.5 h-3.5 ${sIdx < Math.round(r.rating || 5) ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'}`}
                          />
                        ))}
                      </div>
                      <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#F1EBFA] text-[#5227FF] dark:bg-transparent dark:text-[#94A3B8]">
                        Sample
                      </span>
                    </div>
                    <p className="text-sm text-[#1E1730]/85 dark:text-[#DCE4F7] leading-relaxed">
                      “{r.comment}”
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#E4DCF0] dark:border-white/[0.08] flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#5227FF] via-[#B497CF] to-[#B497CF] text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-xs">
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-[#1E1730] dark:text-[#FFFFFF] truncate">
                        {r.userName}
                      </p>
                      <p className="text-[11px] text-[#625878] dark:text-[#94A3B8] truncate">
                        {r.routeLabel || r.operatorName || 'BusGo Journey'}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        </div>
      </section>

      {/* ====================================================================
          SECTION 8: NEED SUPPORT?
      ==================================================================== */}
      <section id="support" ref={supportRef} className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 scroll-mt-20">
        <div
          className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#24145C] via-[#5227FF] to-[#8C5BFF] dark:bg-none dark:bg-[#1E293B] border border-[#B497CF]/45 dark:border-slate-700 p-8 sm:p-12 text-[#FFFFFF] shadow-[0_20px_50px_-16px_rgba(82,39,255,0.42)] dark:shadow-lg"
        >
          <div
            aria-hidden="true"
            className="dark:hidden absolute -top-20 -right-16 w-72 h-72 rounded-full bg-[#B497CF]/25 blur-3xl pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="dark:hidden absolute -bottom-24 left-12 w-72 h-72 rounded-full bg-[#FF9FFC]/18 blur-3xl pointer-events-none"
          />

          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-3 max-w-xl">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#FF9FFC] dark:text-[#38BDF8]">
                <Headphones className="w-4 h-4" />
                BusGo Help & Guidance
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                Need Help With Your Journey?
              </h2>
              <p className="text-sm sm:text-base text-[#F1EBFA] dark:text-white/90 leading-relaxed">
                We're here to make your travel experience easier. Explore instant self-service answers for bookings, cancellations, and payments.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 shrink-0">
              {[
                { id: 'contact' as SupportTopic, label: 'Contact Support', icon: <Headphones className="w-4 h-4" />, primary: true },
                { id: 'faq' as SupportTopic, label: 'Frequently Asked Questions', icon: <HelpCircle className="w-4 h-4" /> },
                { id: 'booking' as SupportTopic, label: 'Booking Help', icon: <Ticket className="w-4 h-4" /> },
                { id: 'cancellation' as SupportTopic, label: 'Cancellation Help', icon: <RotateCcw className="w-4 h-4" /> },
                { id: 'payment' as SupportTopic, label: 'Payment Help', icon: <CreditCard className="w-4 h-4" /> },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onOpenSupport(btn.id)}
                  className={`px-4 py-3 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
                    btn.primary
                      ? 'bg-[#B497CF] text-[#1A241E] hover:bg-[#D4AD5A] shadow-md dark:aurora-btn-primary dark:text-white'
                      : 'bg-[#FFFFFF]/12 hover:bg-[#B497CF]/25 border border-[#FF9FFC]/40 text-[#FFFFFF]'
                  }`}
                >
                  {btn.icon}
                  <span>{btn.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Floating Compare Buses Dock */}
      {compareItems.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 no-print">
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="px-5 py-3 rounded-full aurora-btn-primary text-xs font-semibold inline-flex items-center gap-2 shadow-[0_14px_34px_-8px_rgba(82,39,255,0.48)] cursor-pointer"
          >
            <Scale className="w-4 h-4" />
            <span>Compare {compareItems.length} Bus{compareItems.length > 1 ? 'es' : ''}</span>
          </button>
        </div>
      )}

      {/* Compare Modal */}
      {compareOpen && (
        <CompareModal
          items={compareItems}
          onClose={() => setCompareOpen(false)}
          onRemove={(id) => setCompareItems((prev) => prev.filter((x) => x.id !== id))}
          onSelect={(sid) => onSelectSchedule(sid)}
        />
      )}

      {/* Offer Details Modal */}
      {selectedOffer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040711]/75  p-4"
          onClick={() => setSelectedOffer(null)}
        >
          <div
            role="dialog"
            aria-label={selectedOffer.name}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl aurora-card overflow-hidden animate-fade-in shadow-2xl border border-[#E4DCF0] dark:border-[#38BDF8]/25"
          >
            <div className="h-36 relative">
              <BusImage src={selectedOffer.imageUrl} alt={selectedOffer.name} className="w-full h-full object-cover" />
              <div
                className="absolute inset-0 flex flex-col justify-between p-4"
                style={{ background: 'linear-gradient(180deg, rgba(15,43,91,0.35) 0%, rgba(15,43,91,0.92) 100%)' }}
              >
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5227FF] bg-[#0F172A]/60 px-2.5 py-1 rounded-full border border-white/15">
                    {selectedOffer.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedOffer(null)}
                    className="w-8 h-8 rounded-full bg-[#FFFFFF]/15 hover:bg-[#FFFFFF]/25 inline-flex items-center justify-center text-white cursor-pointer"
                    aria-label={t('common.close')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-xl font-bold text-white">{selectedOffer.name}</h3>
                  <span className="font-mono text-base font-bold text-[#5227FF]">{selectedOffer.discountLabel}</span>
                </div>
              </div>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <p className="text-[#625878] dark:text-[#CBD5E1] leading-relaxed">{selectedOffer.description}</p>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl aurora-elevated">
                  <span className="text-[#625878] dark:text-[#94A3B8] block">{t('offers.minBooking')}</span>
                  <span className="font-mono font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums mt-0.5 block">
                    {formatCurrency(selectedOffer.minAmount)}
                  </span>
                </div>
                <div className="p-3 rounded-xl aurora-elevated">
                  <span className="text-[#625878] dark:text-[#94A3B8] block">{t('offers.maxDiscount')}</span>
                  <span className="font-mono font-bold text-[#1E1730] dark:text-[#FFFFFF] tabular-nums mt-0.5 block">
                    {formatCurrency(selectedOffer.maxDiscount)}
                  </span>
                </div>
              </div>
              {selectedOffer.validUntil && (
                <p className="text-xs text-[#625878] dark:text-[#94A3B8] font-mono">
                  Valid until: {selectedOffer.validUntil}
                </p>
              )}
              <div className="pt-4 ticket-perforation flex items-center justify-between gap-3">
                <span className="font-mono text-sm font-bold tracking-widest text-[#5227FF] dark:text-[#38BDF8]">
                  {selectedOffer.couponCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyCoupon(selectedOffer.couponCode)}
                  className="px-4 py-2 rounded-xl aurora-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedCode === selectedOffer.couponCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode === selectedOffer.couponCode ? t('offers.copied') : t('offers.copyCode')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
