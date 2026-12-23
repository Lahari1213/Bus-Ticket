import React from 'react';
import { Scale, Star, X } from 'lucide-react';
import { formatCurrency, formatDuration } from '../services/api.ts';
import { BusImage } from './BusImage.tsx';

export interface CompareBusItem {
  id: string;
  scheduleId: string | null;
  operatorName: string;
  busName: string;
  busType: string;
  imageUrl?: string;
  isAC?: boolean;
  rating?: number;
  reviewCount?: number;
  price?: number | null;
  durationMinutes?: number | null;
  departureTime?: string | null;
  arrivalTime?: string | null;
  availableSeats?: number | null;
  amenities?: string[];
  routeLabel?: string;
}

interface CompareModalProps {
  items: CompareBusItem[];
  onClose: () => void;
  onRemove: (id: string) => void;
  onSelect: (scheduleId: string) => void;
}

export const CompareModal: React.FC<CompareModalProps> = ({ items, onClose, onRemove, onSelect }) => {
  if (items.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Compare Buses"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-2xl aurora-card overflow-hidden my-8 animate-fade-in shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-[#E4DCF0] dark:border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Scale className="w-5 h-5 text-[#5227FF] dark:text-[#38BDF8]" />
            <h2 className="font-display text-lg font-bold text-[#1E1730] dark:text-white">
              Compare Buses ({items.length}/3)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="w-8 h-8 rounded-full aurora-btn-secondary inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-x-auto">
          <div className={`grid gap-4 min-w-[540px] ${items.length === 1 ? 'grid-cols-1 max-w-sm' : items.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {items.map((item) => (
              <div key={item.id} className="rounded-xl aurora-elevated overflow-hidden flex flex-col">
                <div className="relative h-32">
                  <BusImage
                    src={item.imageUrl}
                    alt={item.operatorName}
                    className="w-full h-full object-cover"
                    fallbackLabel={item.operatorName}
                  />
                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    aria-label={`Remove ${item.operatorName}`}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-900/75 text-white inline-flex items-center justify-center cursor-pointer hover:bg-rose-600 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-4 text-xs">
                  <div className="space-y-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-[#1E1730] dark:text-white">
                        {item.operatorName}
                      </h3>
                      <p className="text-[#625878] dark:text-slate-400">{item.busName} · {item.busType}</p>
                    </div>
                    <div className="space-y-1.5 pt-2 border-t border-[#E4DCF0] dark:border-slate-700">
                      <div className="flex justify-between">
                        <span className="text-[#625878] dark:text-slate-400">Fare</span>
                        <span className="font-mono font-bold text-[#5227FF] dark:text-[#38BDF8] tabular-nums">
                          {item.price ? formatCurrency(item.price) : '—'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#625878] dark:text-slate-400">Rating</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1E1730] dark:text-white tabular-nums">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {item.rating ? item.rating.toFixed(1) : '—'}
                        </span>
                      </div>
                      {item.routeLabel && (
                        <div className="flex justify-between gap-2">
                          <span className="text-[#625878] dark:text-slate-400">Route</span>
                          <span className="font-medium text-[#1E1730] dark:text-white truncate">{item.routeLabel}</span>
                        </div>
                      )}
                      {item.departureTime && (
                        <div className="flex justify-between">
                          <span className="text-[#625878] dark:text-slate-400">Timing</span>
                          <span className="font-mono tabular-nums text-[#1E1730] dark:text-white">
                            {item.departureTime}{item.arrivalTime ? ` → ${item.arrivalTime}` : ''}
                          </span>
                        </div>
                      )}
                      {item.durationMinutes ? (
                        <div className="flex justify-between">
                          <span className="text-[#625878] dark:text-slate-400">Duration</span>
                          <span className="font-mono tabular-nums">{formatDuration(item.durationMinutes)}</span>
                        </div>
                      ) : null}
                      {item.availableSeats !== null && item.availableSeats !== undefined && (
                        <div className="flex justify-between">
                          <span className="text-[#625878] dark:text-slate-400">Seats Left</span>
                          <span className="font-mono font-semibold tabular-nums">{item.availableSeats}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-[#625878] dark:text-slate-400">Climate</span>
                        <span>{item.isAC ? 'AC Coach' : 'Non-AC'}</span>
                      </div>
                    </div>
                    {item.amenities && item.amenities.length > 0 && (
                      <div className="pt-2 border-t border-[#E4DCF0] dark:border-slate-700 flex flex-wrap gap-1">
                        {item.amenities.slice(0, 6).map((a) => (
                          <span
                            key={a}
                            className="px-2 py-0.5 rounded-md bg-[#FFFFFF] dark:bg-[#1E293B] border border-[#E4DCF0] dark:border-slate-600 text-[10px] text-[#625878] dark:text-slate-300"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {item.scheduleId && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelect(item.scheduleId!);
                      }}
                      className="w-full py-2 rounded-lg aurora-btn-primary text-xs font-semibold cursor-pointer"
                    >
                      Select Seats
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
