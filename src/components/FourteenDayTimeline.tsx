import React from 'react';
import type { ForecastResult } from '../domain/types';

interface FourteenDayTimelineProps {
  forecast: ForecastResult;
  transitDays: number | null;
  approved: boolean;
}

export const FourteenDayTimeline: React.FC<FourteenDayTimelineProps> = ({
  forecast,
  transitDays,
  approved,
}) => {
  const days = forecast.projectionSeries.slice(1, 15);
  const stockoutDay = days.find((d) => d.isStockoutDay)?.day ?? null;

  return (
    <div
      className="rounded-[6px] border border-[#DDD8CC] bg-[#F6F4EE]/60 p-4"
      role="region"
      aria-label={`14-day stock timeline. ${
        approved
          ? `Transfer approved; stockout resolved with ${forecast.daysOfCover} days left.`
          : stockoutDay
            ? `Reaches zero on day ${stockoutDay}.`
            : `Remains in stock for all 14 days.`
      }${transitDays !== null ? ` Transfer arrives on day ${transitDays}.` : ''}`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#57605B]">
        <span className="font-semibold uppercase tracking-wider text-[#1C211E]">
          14-Day Stock Timeline
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0F5C4D]" aria-hidden="true" />
            <span>In stock</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#B3261E]" aria-hidden="true" />
            <span>Stockout day</span>
          </span>
          {transitDays !== null && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F5C4D]">
              <span
                className="h-2.5 w-2.5 rounded-full border-2 border-[#0F5C4D] bg-white"
                aria-hidden="true"
              />
              <span>Arrival (D+{transitDays})</span>
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-2 sm:grid-cols-14">
        {days.map((point) => {
          const isZero = point.projectedStock <= 0;
          const isStockout = point.isStockoutDay;
          const isArrival = transitDays !== null && point.day === transitDays;

          return (
            <div key={point.day} className="flex flex-col items-center gap-1">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-semibold tabular-nums ${
                  isStockout || isZero
                    ? 'border-[#B3261E] bg-[#B3261E] text-white'
                    : isArrival
                      ? 'border-2 border-[#0F5C4D] bg-white text-[#0F5C4D]'
                      : 'border-[#0F5C4D]/40 bg-[#0F5C4D]/15 text-[#0F5C4D]'
                }`}
                title={`Day +${point.day} (${point.date}): ${point.projectedStock} units`}
              >
                {point.day}
              </span>
              <span className="text-[10px] text-[#57605B] tabular-nums">
                {isArrival ? 'Arr' : isStockout ? 'Out' : `${Math.round(point.projectedStock)}u`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
