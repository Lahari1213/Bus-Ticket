import React from 'react';
import { Globe, Mail, MapPin, ShieldCheck } from 'lucide-react';
import type { AppPage } from './Navbar.tsx';
import type { SupportTopic } from './SupportModal.tsx';

interface FooterProps {
  onNavigate: (page: AppPage) => void;
  onJumpSection: (sectionId: string) => void;
  onOpenSupport: (topic: SupportTopic) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate, onJumpSection, onOpenSupport }) => {
  return (
    <footer className="border-t border-[#5227FF]/35 dark:border-slate-700 bg-gradient-to-r from-[#17102E] via-[#211740] to-[#1A1233] dark:bg-none dark:bg-[#0B1220] text-[#F1EBFA] dark:text-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-14">
        <div className="grid grid-cols-2 md:grid-cols-12 gap-8 sm:gap-10">
          {/* Brand Column */}
          <div className="col-span-2 md:col-span-4 space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-gradient-to-br from-[#5227FF] to-[#B497CF] dark:bg-none dark:bg-[#0284C7] border border-[#FF9FFC]/40 dark:border-transparent text-white shadow-sm">
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4" y="4" width="16" height="13" rx="3" />
                  <path d="M4 11h16" />
                  <circle cx="8" cy="17.5" r="1.5" fill="currentColor" />
                  <circle cx="16" cy="17.5" r="1.5" fill="currentColor" />
                </svg>
              </span>
              <div>
                <span className="font-display text-lg font-bold tracking-tight text-white block leading-none">
                  BusGo
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FF9FFC] dark:text-sky-300 block mt-1">
                  Beyond the Journey.
                </span>
              </div>
            </div>
            <p className="text-sm text-[#DDD4EC] dark:text-slate-300 leading-relaxed max-w-sm">
              A modern intercity bus booking platform with live seat availability, interactive cabin maps, multi-language support, and instant digital QR boarding passes.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#E5DDF3] dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#FF9FFC] dark:text-sky-300" />
                Server-validated bookings
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#B497CF] dark:text-sky-300" />
                6 Languages
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B497CF] dark:text-sky-300">Quick Links</h3>
            <ul className="space-y-2 text-sm text-[#DDD4EC] dark:text-slate-300">
              <li><button type="button" onClick={() => onNavigate('home')} className="hover:text-white transition-colors cursor-pointer">Home</button></li>
              <li><button type="button" onClick={() => onJumpSection('search')} className="hover:text-white transition-colors cursor-pointer">Search Buses</button></li>
              <li><button type="button" onClick={() => onNavigate('offers')} className="hover:text-white transition-colors cursor-pointer">Festive Offers</button></li>
              <li><button type="button" onClick={() => onNavigate('bookings')} className="hover:text-white transition-colors cursor-pointer">My Bookings</button></li>
              <li><button type="button" onClick={() => onNavigate('track')} className="hover:text-white transition-colors cursor-pointer">Track Bus</button></li>
            </ul>
          </div>

          {/* Popular Routes */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B497CF] dark:text-sky-300">Popular Routes</h3>
            <ul className="space-y-2 text-sm text-[#DDD4EC] dark:text-slate-300">
              <li><button type="button" onClick={() => onJumpSection('routes')} className="hover:text-white transition-colors cursor-pointer">Tirupati → Bengaluru</button></li>
              <li><button type="button" onClick={() => onJumpSection('routes')} className="hover:text-white transition-colors cursor-pointer">Bengaluru → Hyderabad</button></li>
              <li><button type="button" onClick={() => onJumpSection('routes')} className="hover:text-white transition-colors cursor-pointer">Hyderabad → Chennai</button></li>
              <li><button type="button" onClick={() => onJumpSection('routes')} className="hover:text-white transition-colors cursor-pointer">Chennai → Tirupati</button></li>
            </ul>
          </div>

          {/* Support */}
          <div className="col-span-2 md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#B497CF] dark:text-sky-300">Support</h3>
            <ul className="space-y-2 text-sm text-[#DDD4EC] dark:text-slate-300">
              <li><button type="button" onClick={() => onOpenSupport('faq')} className="hover:text-white transition-colors cursor-pointer">FAQs</button></li>
              <li><button type="button" onClick={() => onOpenSupport('booking')} className="hover:text-white transition-colors cursor-pointer">Booking Help</button></li>
              <li><button type="button" onClick={() => onOpenSupport('cancellation')} className="hover:text-white transition-colors cursor-pointer">Cancellation & Refunds</button></li>
              <li><button type="button" onClick={() => onOpenSupport('payment')} className="hover:text-white transition-colors cursor-pointer">Payment Help</button></li>
              <li>
                <button type="button" onClick={() => onOpenSupport('contact')} className="hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer">
                  <Mail className="w-3.5 h-3.5 text-[#FF9FFC] dark:text-sky-300" />
                  Contact Support
                </button>
              </li>
            </ul>
            <p className="text-xs text-[#C6BBD9] dark:text-slate-400 pt-1 inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#FF9FFC] dark:text-sky-300 shrink-0" />
              South India Intercity Network
            </p>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/12 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#C6BBD9] dark:text-slate-400">
          <p>© {new Date().getFullYear()} BusGo. All rights reserved.</p>
          <p>Digital QR tickets, real-time seat lock protection, and self-service booking management.</p>
        </div>
      </div>
    </footer>
  );
};
