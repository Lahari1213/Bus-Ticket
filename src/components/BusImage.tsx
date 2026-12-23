import React, { useState } from 'react';
import { Bus } from 'lucide-react';

interface BusImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const BusImage: React.FC<BusImageProps> = ({ src, alt, className = 'w-full h-full object-cover', fallbackLabel }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F1EBFA] via-[#F8F5FC] to-[#F1EBFA] dark:from-[#1E293B] dark:to-[#0F172A] text-[#625878] dark:text-slate-400 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Bus className="w-8 h-8 mb-1.5 text-[#5227FF] dark:text-[#38BDF8] opacity-80" />
        {fallbackLabel && <span className="text-xs font-medium px-2 text-center truncate max-w-full">{fallbackLabel}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
};
