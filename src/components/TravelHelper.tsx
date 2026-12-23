import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  MapPin,
  Navigation,
  Send,
  Sparkles,
  Tag,
  Ticket,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../services/api.ts';
import type { AppPage } from './Navbar.tsx';

interface TravelHelperProps {
  onNavigate: (page: AppPage) => void;
  onSelectSchedule: (scheduleId: string) => void;
}

type ChatMessage = {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  actions?: Array<{
    label: string;
    icon?: 'search' | 'track' | 'ticket' | 'tag';
    onClick: () => void;
  }>;
  offers?: any[];
  picks?: any[];
};

const SUGGESTED_QUESTIONS = [
  'Find buses to my destination.',
  'Explain my booking details.',
  'Help me understand the cancellation process.',
  'Show available travel options.',
];

export const TravelHelper: React.FC<TravelHelperProps> = ({ onNavigate, onSelectSchedule }) => {
  const { addToast } = useApp();
  const [open, setOpen] = useState(false);
  const [offers, setOffers] = useState<any[]>([]);
  const [picks, setPicks] = useState<any[]>([]);
  const [copied, setCopied] = useState('');
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome! I can help you explore live BusGo routes, active coupons, booking details, and cancellation steps. Note: No live external AI chat service is connected here, so replies use existing BusGo data and built-in guidance.',
    },
  ]);

  useEffect(() => {
    if (!open || (offers.length > 0 && picks.length > 0)) return;
    apiRequest<{ offers: any[] }>('/api/offers')
      .then((res) => setOffers((res.offers || []).slice(0, 3)))
      .catch(() => {});
    apiRequest<{ picks: any[] }>('/api/buses/picks')
      .then((res) => setPicks((res.picks || []).slice(0, 3)))
      .catch(() => {});
  }, [open, offers.length, picks.length]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, typing, open]);

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(code);
    addToast(`Coupon ${code} copied.`, 'success');
    setTimeout(() => setCopied(''), 1800);
  };

  const navigateAndClose = (page: AppPage) => {
    onNavigate(page);
    setOpen(false);
  };

  const buildReply = (prompt: string): ChatMessage => {
    const q = prompt.toLowerCase();
    const id = `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (q.includes('find') || q.includes('destination') || q.includes('search')) {
      return {
        id,
        role: 'assistant',
        text: 'Use the Search panel on the Home page to pick your departure city, destination, date, and passengers. Here are a few popular departures currently available from BusGo:',
        picks: picks.length > 0 ? picks : undefined,
        actions: [
          {
            label: 'Open Search Panel',
            icon: 'search',
            onClick: () => navigateAndClose('search'),
          },
        ],
      };
    }

    if (q.includes('explain') || q.includes('booking') || q.includes('ticket') || q.includes('qr')) {
      return {
        id,
        role: 'assistant',
        text: 'Every confirmed reservation includes a unique booking reference, seat numbers, departure details, and a QR boarding pass you can print or download as PDF from My Bookings. Selected seats are held atomically for 5 minutes during checkout.',
        actions: [
          {
            label: 'Go to My Bookings',
            icon: 'ticket',
            onClick: () => navigateAndClose('bookings'),
          },
          {
            label: 'Track a Bus',
            icon: 'track',
            onClick: () => navigateAndClose('track'),
          },
        ],
      };
    }

    if (q.includes('cancel') || q.includes('refund')) {
      return {
        id,
        role: 'assistant',
        text: 'To cancel a trip, open My Bookings, find your confirmed booking, and select the cancellation option before departure. Refund eligibility and any updated booking status are processed directly by the BusGo server.',
        actions: [
          {
            label: 'Manage My Bookings',
            icon: 'ticket',
            onClick: () => navigateAndClose('bookings'),
          },
        ],
      };
    }

    if (q.includes('available') || q.includes('travel option') || q.includes('offer') || q.includes('coupon') || q.includes('deal')) {
      return {
        id,
        role: 'assistant',
        text: 'Here are the current BusGo featured buses and active promo codes loaded from the live catalog:',
        picks: picks.length > 0 ? picks : undefined,
        offers: offers.length > 0 ? offers : undefined,
        actions: [
          {
            label: 'View All Offers',
            icon: 'tag',
            onClick: () => navigateAndClose('offers'),
          },
        ],
      };
    }

    if (q.includes('track') || q.includes('live') || q.includes('gps') || q.includes('status')) {
      return {
        id,
        role: 'assistant',
        text: 'Open Track Bus to view the route stops, progress bar, and simulated corridor telemetry for active schedules.',
        actions: [
          {
            label: 'Open Live Tracking',
            icon: 'track',
            onClick: () => navigateAndClose('track'),
          },
        ],
      };
    }

    return {
      id,
      role: 'assistant',
      text: 'A live AI chat backend is not connected in this interface, so I can only answer built-in topics using live BusGo routes and offers. Try one of the suggested questions below or jump straight to Search, Offers, or My Bookings.',
      actions: [
        {
          label: 'Search Buses',
          icon: 'search',
          onClick: () => navigateAndClose('search'),
        },
        {
          label: 'View Offers',
          icon: 'tag',
          onClick: () => navigateAndClose('offers'),
        },
      ],
    };
  };

  const sendPrompt = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || typing) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setTyping(true);
    window.setTimeout(() => {
      setMessages((prev) => [...prev, buildReply(trimmed)]);
      setTyping(false);
    }, 380);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const renderActionIcon = (icon?: 'search' | 'track' | 'ticket' | 'tag') => {
    if (icon === 'track') return <Navigation className="w-3.5 h-3.5 text-[#5227FF] dark:text-[#38BDF8]" />;
    if (icon === 'ticket') return <Ticket className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
    if (icon === 'tag') return <Tag className="w-3.5 h-3.5 text-[#5227FF] dark:text-[#38BDF8]" />;
    return <MapPin className="w-3.5 h-3.5 text-[#5227FF] dark:text-[#38BDF8]" />;
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 no-print">
      {open && (
        <div
          role="dialog"
          aria-label="Meet Your BusGo Travel Assistant"
          className="w-[min(370px,calc(100vw-2rem))] max-h-[min(560px,calc(100vh-6rem))] flex flex-col rounded-2xl aurora-card overflow-hidden shadow-2xl animate-fade-in"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#5227FF] dark:bg-[#0B1F42] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#FFFFFF]/15 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-[#FF9FFC] dark:text-sky-300" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold leading-tight truncate">
                  Meet Your BusGo Travel Assistant
                </h2>
                <p className="text-[10px] text-[#F1EBFA] dark:text-sky-100 leading-tight truncate">
                  Guided helper · No external AI connected
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-7 h-7 rounded-lg hover:bg-[#FFFFFF]/15 inline-flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              aria-label="Close BusGo Travel Assistant"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Chat Thread */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3 text-xs bg-[#F8F5FC] dark:bg-[#0F172A]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#5227FF] dark:bg-[#0284C7] text-white rounded-br-md'
                      : 'bg-[#FFFFFF] dark:bg-[#1E293B] text-[#1E1730] dark:text-slate-200 border border-[#E4DCF0] dark:border-slate-700 rounded-bl-md'
                  }`}
                >
                  <p>{msg.text}</p>

                  {msg.picks && msg.picks.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {msg.picks.map((p) => (
                        <button
                          key={p.busId}
                          type="button"
                          onClick={() => {
                            if (p.sampleScheduleId) {
                              onSelectSchedule(p.sampleScheduleId);
                              setOpen(false);
                            }
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-lg bg-[#F8F5FC] dark:bg-[#0F172A] border border-[#E4DCF0] dark:border-slate-700 hover:border-[#5227FF] transition-colors cursor-pointer"
                        >
                          <p className="font-semibold text-[#1E1730] dark:text-white truncate">
                            {p.operatorName}
                          </p>
                          <p className="text-[10px] text-[#625878] dark:text-slate-400 truncate">
                            {p.from} → {p.to} · {p.departureTime}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}

                  {msg.offers && msg.offers.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {msg.offers.map((o) => (
                        <div
                          key={o._id}
                          className="px-2.5 py-2 rounded-lg bg-[#F8F5FC] dark:bg-[#0F172A] border border-[#E4DCF0] dark:border-slate-700 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#1E1730] dark:text-white truncate">
                              {o.discountLabel}
                            </p>
                            <p className="text-[10px] text-[#625878] dark:text-slate-400 truncate">
                              {o.name}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyCode(o.couponCode)}
                            className="px-2 py-1 rounded-md aurora-btn-secondary font-mono text-[10px] font-bold text-[#5227FF] dark:text-[#38BDF8] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            {copied === o.couponCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            {o.couponCode}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {msg.actions.map((action) => (
                        <button
                          key={action.label}
                          type="button"
                          onClick={action.onClick}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F1EBFA] dark:bg-slate-700 hover:bg-[#F1EBFA] dark:hover:bg-slate-600 border border-[#E4DCF0] dark:border-slate-600 text-[11px] font-semibold text-[#5227FF] dark:text-white transition-colors cursor-pointer"
                        >
                          {renderActionIcon(action.icon)}
                          <span>{action.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {typing && (
              <div className="flex items-start" aria-label="Assistant is typing">
                <div className="rounded-2xl rounded-bl-md px-3.5 py-2.5 bg-[#FFFFFF] dark:bg-[#1E293B] border border-[#E4DCF0] dark:border-slate-700 flex items-center gap-1.5">
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#5227FF] dark:bg-[#38BDF8]" />
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#5227FF] dark:bg-[#38BDF8]" />
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#5227FF] dark:bg-[#38BDF8]" />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Suggested Question Chips */}
          <div className="px-3.5 py-2.5 border-t border-[#E4DCF0] dark:border-slate-700 bg-[#FFFFFF] dark:bg-[#1E293B] shrink-0">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendPrompt(q)}
                  disabled={typing}
                  className="shrink-0 px-2.5 py-1.5 rounded-full bg-[#F1EBFA] dark:bg-[#0F172A] border border-[#E4DCF0] dark:border-slate-600 hover:border-[#5227FF] text-[11px] font-medium text-[#5227FF] dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 border-t border-[#E4DCF0] dark:border-slate-700 bg-[#FFFFFF] dark:bg-[#1E293B] flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about routes, offers, or cancellations..."
              aria-label="Ask BusGo Travel Assistant"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg aurora-input text-xs outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || typing}
              aria-label="Send message"
              className="w-9 h-9 rounded-lg aurora-btn-primary inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Circular Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'Close BusGo Travel Assistant' : 'Open BusGo Travel Assistant'}
        className="w-14 h-14 rounded-full aurora-btn-primary assistant-glow inline-flex items-center justify-center cursor-pointer transition-transform hover:scale-105"
      >
        {open ? <X className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
      </button>
    </div>
  );
};
