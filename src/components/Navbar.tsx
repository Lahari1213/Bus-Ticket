import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Globe,
  Headphones,
  Home,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Navigation,
  Search,
  Shield,
  Sun,
  Ticket,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { LANGUAGES } from '../translations/index.ts';

export type AppPage =
  | 'home'
  | 'search'
  | 'picks'
  | 'offers'
  | 'bookings'
  | 'track'
  | 'support'
  | 'dashboard'
  | 'admin'
  | 'seats'
  | 'checkout';

interface NavbarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentPage, onNavigate }) => {
  const {
    theme,
    toggleTheme,
    lang,
    setLang,
    t,
    user,
    logoutUser,
    openAuthModal,
    notifications,
    unreadCount,
    markAllNotificationsRead,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showLangs, setShowLangs] = useState(false);

  const accountRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
        setShowNotifs(false);
        setShowLangs(false);
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountOpen(false);
        setShowNotifs(false);
        setShowLangs(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const navItems: Array<{ id: AppPage; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'HOME', icon: <Home className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'search', label: 'SEARCH', icon: <Search className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'track', label: 'TRACK', icon: <Navigation className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'bookings', label: 'MY BOOKINGS', icon: <Ticket className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'support', label: 'SUPPORT', icon: <Headphones className="w-3.5 h-3.5 shrink-0" /> },
  ];

  const handleNav = (page: AppPage) => {
    setMobileMenuOpen(false);
    if ((page === 'bookings' || page === 'dashboard') && !user) {
      openAuthModal(() => onNavigate(page));
      return;
    }
    onNavigate(page);
  };

  const isNavActive = (id: AppPage) =>
    currentPage === id ||
    (id === 'search' && (currentPage === 'seats' || currentPage === 'checkout')) ||
    (id === 'home' && (currentPage === 'picks' || currentPage === 'offers'));

  const currentLangObj = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  return (
    <header
      ref={mobileMenuRef}
      className="sticky top-0 z-40 border-b border-[#E4DCF0] dark:border-slate-700 bg-[#F8F5FC]/95 dark:bg-[#0F172A] shadow-[0_4px_20px_-10px_rgba(30,23,48,0.14)] dark:shadow-xs"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left Side: BusGo Logo and Brand Name */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5227FF] rounded-lg cursor-pointer group"
        >
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-gradient-to-br from-[#5227FF] to-[#7A56FF] dark:bg-none dark:bg-[#0284C7] border border-[#B497CF]/40 dark:border-transparent text-[#FFFFFF] shadow-sm transition-transform group-hover:scale-105">
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="4" y="4" width="16" height="13" rx="3" />
              <path d="M4 11h16" />
              <circle cx="8" cy="17.5" r="1.5" fill="currentColor" />
              <circle cx="16" cy="17.5" r="1.5" fill="currentColor" />
            </svg>
          </span>
          <span className="text-left leading-none">
            <span className="font-display text-lg font-bold tracking-tight text-[#1E1730] dark:text-white block">
              BusGo
            </span>
            <span className="hidden xl:block text-[9px] font-semibold uppercase tracking-[0.14em] text-[#B497CF] dark:text-[#38BDF8] mt-0.5">
              Beyond the Journey
            </span>
          </span>
        </button>

        {/* Right Side: HOME | SEARCH | TRACK | MY BOOKINGS | SUPPORT | Theme Toggle | Profile Icon */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <nav
            aria-label="Primary navigation"
            className="hidden sm:flex items-center gap-1 sm:gap-1.5 lg:gap-2"
          >
            {navItems.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleNav(item.id)}
                  className={`relative h-9 px-2 md:px-2.5 lg:px-3 rounded-lg border text-[11px] lg:text-xs font-semibold tracking-[0.03em] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5227FF] ${
                    active
                      ? 'bg-[#5227FF] dark:bg-[#0284C7] border-[#5227FF] dark:border-[#0284C7] text-[#FFFFFF] shadow-[0_6px_14px_-6px_rgba(82,39,255,0.55)] dark:shadow-xs'
                      : 'bg-[#FFFFFF] dark:bg-[#1E293B] border-[#E4DCF0] dark:border-slate-700 text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 hover:border-[#B497CF] dark:hover:border-[#38BDF8] hover:text-[#5227FF] dark:hover:text-white'
                  }`}
                >
                  <span className={`hidden lg:inline-flex ${active ? 'text-[#FF9FFC] dark:text-white' : 'text-[#5227FF] dark:text-[#38BDF8]'}`}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 -bottom-[1px] h-[2px] rounded-full bg-[#B497CF] dark:bg-white/80"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Sun/Moon Theme Toggle — immediately right of the 5 nav buttons */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? t('nav.themeDark') : t('nav.themeLight')}
            title={theme === 'light' ? t('nav.themeDark') : t('nav.themeLight')}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E4DCF0] dark:border-slate-700 bg-[#FFFFFF] dark:bg-[#1E293B] text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 hover:border-[#B497CF] dark:hover:border-[#38BDF8] hover:text-[#5227FF] dark:hover:text-white transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5227FF]"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          {/* Profile Icon — immediately right of the Sun/Moon toggle */}
          <div className="relative shrink-0" ref={accountRef}>
            <button
              type="button"
              onClick={() => setAccountOpen((o) => !o)}
              aria-label={user ? 'User profile menu' : 'Account menu'}
              aria-expanded={accountOpen}
              title={user ? user.name : 'Account'}
              className={`relative w-9 h-9 inline-flex items-center justify-center rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5227FF] ${
                user
                  ? 'bg-gradient-to-br from-[#5227FF] to-[#B497CF] dark:bg-none dark:bg-[#0284C7] border-[#5227FF] dark:border-[#0284C7] text-[#FFFFFF] hover:opacity-95'
                  : 'bg-[#FFFFFF] dark:bg-[#1E293B] border-[#E4DCF0] dark:border-slate-700 text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 hover:border-[#B497CF] dark:hover:border-[#38BDF8] hover:text-[#5227FF] dark:hover:text-white'
              }`}
            >
              {user ? (
                <span className="text-xs font-bold leading-none">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
              ) : (
                <User className="w-4 h-4" />
              )}
              {user && unreadCount > 0 && (
                <span
                  aria-label={`${unreadCount} unread notifications`}
                  className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#B497CF] dark:bg-[#0EA5E9] border-2 border-[#F8F5FC] dark:border-[#0F172A]"
                />
              )}
            </button>

            {accountOpen && (
              <div className="absolute right-0 mt-2 w-64 max-w-[90vw] rounded-xl border border-[#E4DCF0] dark:border-slate-700 bg-[#FFFFFF] dark:bg-[#1E293B] shadow-xl py-1.5 z-50 text-sm">
                {user ? (
                  <>
                    <div className="px-3.5 py-2.5 border-b border-[#E4DCF0] dark:border-slate-700">
                      <p className="font-semibold text-[#1E1730] dark:text-white truncate">{user.name}</p>
                      <p className="text-xs text-[#625878] dark:text-slate-400 truncate">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        onNavigate('dashboard');
                      }}
                      className="w-full px-3.5 py-2 text-left text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 flex items-center gap-2.5 cursor-pointer"
                    >
                      <User className="w-4 h-4 text-[#5227FF] dark:text-[#38BDF8]" />
                      <span>{t('nav.dashboard')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        onNavigate('bookings');
                      }}
                      className="w-full px-3.5 py-2 text-left text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Ticket className="w-4 h-4 text-[#7A56FF] dark:text-emerald-400" />
                      <span>My Bookings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNotifs((v) => !v);
                        setShowLangs(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Bell className="w-4 h-4 text-[#B497CF] dark:text-[#38BDF8]" />
                        <span>{t('nav.notifications')}</span>
                      </span>
                      {unreadCount > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#5227FF] dark:bg-[#0284C7] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      )}
                    </button>
                    {showNotifs && (
                      <div className="mx-2 my-1 rounded-lg border border-[#E4DCF0] dark:border-slate-700 bg-[#F8F5FC] dark:bg-[#0F172A] overflow-hidden">
                        <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#E4DCF0] dark:border-slate-700">
                          <span className="text-[11px] font-semibold text-[#625878] dark:text-slate-300">Recent Alerts</span>
                          {unreadCount > 0 && (
                            <button
                              type="button"
                              onClick={markAllNotificationsRead}
                              className="text-[11px] font-medium text-[#5227FF] dark:text-[#38BDF8] hover:underline cursor-pointer"
                            >
                              {t('dash.markAllRead')}
                            </button>
                          )}
                        </div>
                        <div className="max-h-44 overflow-y-auto divide-y divide-[#E4DCF0] dark:divide-slate-700">
                          {notifications.length === 0 ? (
                            <p className="p-3 text-xs text-[#625878] dark:text-slate-400 text-center">No notifications yet.</p>
                          ) : (
                            notifications.slice(0, 6).map((n) => (
                              <div key={n._id} className={`px-3 py-2 text-xs ${!n.read ? 'bg-[#F1EBFA] dark:bg-slate-800/70' : ''}`}>
                                <p className="font-semibold text-[#1E1730] dark:text-white">{n.title}</p>
                                <p className="text-[#625878] dark:text-slate-300 mt-0.5 leading-snug">{n.message}</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        onNavigate('admin');
                      }}
                      className="w-full px-3.5 py-2 text-left text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Shield className="w-4 h-4 text-[#5227FF] dark:text-sky-400" />
                      <span>{t('nav.admin')}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        openAuthModal();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 flex items-center gap-2.5 font-medium cursor-pointer"
                    >
                      <LogIn className="w-4 h-4 text-[#5227FF] dark:text-[#38BDF8]" />
                      <span>Login</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        openAuthModal();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-[#5227FF] dark:text-[#38BDF8] hover:bg-[#F1EBFA] dark:hover:bg-slate-700 flex items-center gap-2.5 font-semibold cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Register</span>
                    </button>
                  </>
                )}

                <div className="my-1 border-t border-[#E4DCF0] dark:border-slate-700" />

                <button
                  type="button"
                  onClick={() => {
                    setShowLangs((v) => !v);
                    setShowNotifs(false);
                  }}
                  className="w-full px-3.5 py-2 text-left text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Globe className="w-4 h-4 text-[#B497CF] dark:text-[#38BDF8]" />
                    <span>{t('nav.language')}</span>
                  </span>
                  <span className="text-xs font-semibold text-[#625878] dark:text-slate-400">
                    {currentLangObj.code.toUpperCase()}
                  </span>
                </button>
                {showLangs && (
                  <div className="mx-2 my-1 rounded-lg border border-[#E4DCF0] dark:border-slate-700 bg-[#F8F5FC] dark:bg-[#0F172A] py-1">
                    {LANGUAGES.map((item) => (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => {
                          setLang(item.code);
                          setShowLangs(false);
                          setAccountOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                          lang === item.code
                            ? 'bg-[#FF9FFC]/60 dark:bg-slate-700 text-[#5227FF] dark:text-[#38BDF8] font-semibold'
                            : 'text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{item.nativeLabel}</span>
                        <span className="text-[#625878] dark:text-slate-400">{item.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {user && (
                  <>
                    <div className="my-1 border-t border-[#E4DCF0] dark:border-slate-700" />
                    <button
                      type="button"
                      onClick={() => {
                        setAccountOpen(false);
                        logoutUser();
                        if (currentPage === 'dashboard' || currentPage === 'bookings') onNavigate('home');
                      }}
                      className="w-full px-3.5 py-2 text-left text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{t('nav.signout')}</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Mobile Menu Toggle (only on phones < sm / 640px) */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen((o) => !o);
              setAccountOpen(false);
            }}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="sm:hidden w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#E4DCF0] dark:border-slate-700 bg-[#FFFFFF] dark:bg-[#1E293B] text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 hover:border-[#B497CF] dark:hover:border-[#38BDF8] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5227FF]"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="sm:hidden absolute inset-x-0 top-full border-b border-[#E4DCF0] dark:border-slate-700 bg-[#F8F5FC] dark:bg-[#0F172A] shadow-lg px-4 py-3 z-50"
        >
          <div className="flex flex-col gap-1.5 max-w-md mx-auto">
            {navItems.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleNav(item.id)}
                  className={`w-full h-10 px-3.5 rounded-lg border text-xs font-semibold tracking-[0.04em] flex items-center gap-2.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#5227FF] dark:bg-[#0284C7] border-[#5227FF] dark:border-[#0284C7] text-[#FFFFFF]'
                      : 'bg-[#FFFFFF] dark:bg-[#1E293B] border-[#E4DCF0] dark:border-slate-700 text-[#1E1730] dark:text-slate-200 hover:bg-[#F1EBFA] dark:hover:bg-slate-700 hover:border-[#B497CF] hover:text-[#5227FF] dark:hover:text-white'
                  }`}
                >
                  <span className={active ? 'text-[#FF9FFC] dark:text-white' : 'text-[#5227FF] dark:text-[#38BDF8]'}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
};
