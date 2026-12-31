'use client';

import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StarDisplayProps {
  rating: number;
  size?: number;
  className?: string;
}

export function StarDisplay({ rating, size = 14, className }: StarDisplayProps) {
  const rounded = Math.round(rating);
  return (
    <span
      className={cn('inline-flex items-center gap-0.5 shrink-0', className)}
      aria-label={`${rating.toFixed(1)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          strokeWidth={1.75}
          className={
            n <= rounded
              ? 'fill-[#9A7426] text-[#9A7426]'
              : 'fill-transparent text-[#D6D0C4]'
          }
        />
      ))}
    </span>
  );
}

interface StarSelectorProps {
  value: number;
  onChange: (value: number) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Needs care',
  2: 'Below par',
  3: 'Good',
  4: 'Very good',
  5: 'Exceptional',
};

export function StarSelector({ value, onChange }: StarSelectorProps) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Service rating from 1 to 5">
        {[1, 2, 3, 4, 5].map((n) => {
          const isFilled = n <= value;
          const isExact = n === value;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={isExact}
              aria-label={`Rate ${n} out of 5 — ${RATING_LABELS[n]}`}
              onClick={() => onChange(n)}
              className={cn(
                'h-14 rounded-lg border transition-all duration-150 flex flex-col items-center justify-center gap-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A7426]',
                isFilled
                  ? 'bg-[#F6EFE0] border-[#9A7426] text-[#1C1A17]'
                  : 'bg-[#FAF9F6] border-[#E7E3DA] text-[#7A7367] hover:border-[#C7BFA9] hover:text-[#1C1A17]'
              )}
            >
              <Star
                size={17}
                strokeWidth={1.8}
                className={
                  isFilled
                    ? 'fill-[#9A7426] text-[#9A7426]'
                    : 'fill-transparent text-[#C7BFA9]'
                }
              />
              <span className="text-xs font-semibold tabular-nums">{n}</span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-xs text-[#6C655A]">
        <span>Selected: {value} / 5 stars</span>
        <span>{RATING_LABELS[value]}</span>
      </div>
    </div>
  );
}
