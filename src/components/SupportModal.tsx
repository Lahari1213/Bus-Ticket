import React from 'react';
import { CreditCard, FileText, Headphones, HelpCircle, Shield, Ticket, X, RotateCcw } from 'lucide-react';
import type { AppPage } from './Navbar.tsx';

export type SupportTopic = 'contact' | 'faq' | 'booking' | 'cancellation' | 'payment' | 'privacy' | 'terms';

interface SupportModalProps {
  topic: SupportTopic | null;
  onChangeTopic: (topic: SupportTopic) => void;
  onClose: () => void;
  onNavigate: (page: AppPage) => void;
}

const TOPICS: Array<{ id: SupportTopic; label: string; icon: React.ReactNode }> = [
  { id: 'faq', label: 'FAQ', icon: <HelpCircle className="w-3.5 h-3.5" /> },
  { id: 'booking', label: 'Booking Help', icon: <Ticket className="w-3.5 h-3.5" /> },
  { id: 'cancellation', label: 'Cancellation', icon: <RotateCcw className="w-3.5 h-3.5" /> },
  { id: 'payment', label: 'Payments', icon: <CreditCard className="w-3.5 h-3.5" /> },
  { id: 'contact', label: 'Contact', icon: <Headphones className="w-3.5 h-3.5" /> },
  { id: 'privacy', label: 'Privacy', icon: <Shield className="w-3.5 h-3.5" /> },
  { id: 'terms', label: 'Terms', icon: <FileText className="w-3.5 h-3.5" /> },
];

export const SupportModal: React.FC<SupportModalProps> = ({ topic, onChangeTopic, onClose, onNavigate }) => {
  if (!topic) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="BusGo Help Centre"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl aurora-card overflow-hidden my-8 animate-fade-in shadow-2xl"
      >
        <div className="px-6 py-5 bg-[#5227FF] dark:bg-[#0B1F42] text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FFFFFF]/15 flex items-center justify-center">
              <Headphones className="w-5 h-5 text-[#FF9FFC] dark:text-sky-300" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold leading-tight">BusGo Help Centre</h2>
              <p className="text-xs text-[#F1EBFA] dark:text-sky-100">Clear guidance for bookings, seats, cancellations & payments</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help centre"
            className="w-8 h-8 rounded-full bg-[#FFFFFF]/15 hover:bg-[#FFFFFF]/25 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-[#E4DCF0] dark:border-slate-700 bg-[#F8F5FC] dark:bg-[#0F172A] flex gap-1.5 overflow-x-auto no-scrollbar">
          {TOPICS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTopic(item.id)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                topic === item.id
                  ? 'bg-[#5227FF] dark:bg-[#0284C7] text-white'
                  : 'text-[#625878] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="p-6 space-y-4 text-sm text-[#625878] dark:text-slate-300 leading-relaxed max-h-[60vh] overflow-y-auto">
          {topic === 'faq' && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl aurora-elevated">
                <h3 className="font-semibold text-[#1E1730] dark:text-white">How long are my selected seats held?</h3>
                <p className="text-xs mt-1">Once you select seats and proceed to checkout, BusGo locks them atomically on the server for exactly 5 minutes so nobody else can book them simultaneously.</p>
              </div>
              <div className="p-4 rounded-xl aurora-elevated">
                <h3 className="font-semibold text-[#1E1730] dark:text-white">Where can I find my QR boarding pass?</h3>
                <p className="text-xs mt-1">Open My Bookings after confirmation to view your digital boarding pass, scan-ready QR code, print layout, or PDF download.</p>
              </div>
              <div className="p-4 rounded-xl aurora-elevated">
                <h3 className="font-semibold text-[#1E1730] dark:text-white">Are live GPS coordinates real?</h3>
                <p className="text-xs mt-1">The Track page currently displays simulated corridor coordinates clearly labeled for demonstration alongside real schedule and route stops.</p>
              </div>
            </div>
          )}

          {topic === 'booking' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-[#1E1730] dark:text-white">Booking Information</h3>
              <p className="text-xs">1. Pick your departure city, destination, date, and passenger count in the Search panel.</p>
              <p className="text-xs">2. Compare available coaches, check amenities, and open Seat Selection to choose up to 6 seats.</p>
              <p className="text-xs">3. Complete passenger details within the 5-minute countdown, apply any eligible coupon code, and confirm to receive your QR ticket.</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('search');
                }}
                className="mt-2 px-4 py-2 rounded-lg aurora-btn-primary text-xs font-semibold cursor-pointer"
              >
                Go to Bus Search
              </button>
            </div>
          )}

          {topic === 'cancellation' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-[#1E1730] dark:text-white">Cancellation Policy</h3>
              <p className="text-xs">You can cancel eligible upcoming bookings directly from the My Bookings page prior to departure. Upon cancellation, seats are released back to live inventory and booking status updates immediately on the server.</p>
              <p className="text-xs">For demo bookings created with demo payment mode, no real funds are charged or refunded.</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('bookings');
                }}
                className="mt-2 px-4 py-2 rounded-lg aurora-btn-primary text-xs font-semibold cursor-pointer"
              >
                Open My Bookings
              </button>
            </div>
          )}

          {topic === 'payment' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-[#1E1730] dark:text-white">Payment & Coupons Help</h3>
              <p className="text-xs">Coupons are validated strictly on the server against minimum booking value, active date window, and per-user usage limits.</p>
              <p className="text-xs">This environment uses demo payment checkout controls (Success, Pending, and Failure) so you can safely test every booking status without charging a real card.</p>
            </div>
          )}

          {topic === 'contact' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-[#1E1730] dark:text-white">Contact Support</h3>
              <p className="text-xs">No external live phone line or ticket inbox email is configured in this demonstration environment. Use the built-in BusGo Travel Assistant (bottom-right button), My Bookings, or Track Bus for instant self-service help.</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('track');
                  }}
                  className="px-4 py-2 rounded-lg aurora-btn-secondary text-xs font-semibold cursor-pointer"
                >
                  Track a Journey
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('bookings');
                  }}
                  className="px-4 py-2 rounded-lg aurora-btn-primary text-xs font-semibold cursor-pointer"
                >
                  Manage My Bookings
                </button>
              </div>
            </div>
          )}

          {topic === 'privacy' && (
            <div className="space-y-2.5 text-xs">
              <h3 className="font-display text-base font-bold text-[#1E1730] dark:text-white">Privacy Policy</h3>
              <p>BusGo stores your account details, saved passengers, and booking records solely to manage reservations, seat locks, notifications, and QR boarding passes. Authentication tokens use secure HTTP-only cookies and are never stored in browser localStorage.</p>
            </div>
          )}

          {topic === 'terms' && (
            <div className="space-y-2.5 text-xs">
              <h3 className="font-display text-base font-bold text-[#1E1730] dark:text-white">Terms and Conditions</h3>
              <p>All seat reservations are subject to real-time availability and expire automatically if checkout is not completed within 5 minutes. Promotional codes apply only when all server-side eligibility rules are satisfied.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
