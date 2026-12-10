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
      className="rounded-[6px] border border-rule bg-sheet/60 p-4"
      role="region"
      aria-label={`14-day stock timeline. ${
        approved
          ? `Transfer approved; stockout resolved with ${forecast.daysOfCover} days left.`
          : stockoutDay
            ? `Reaches zero on day ${stockoutDay}.`
            : `Remains in stock for all 14 days.`
      }${transitDays !== null ? ` Transfer arrives on day ${transitDays}.` : ''}`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="font-semibold uppercase tracking-wider text-ink">
          14-Day Stock Timeline
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
            <span>In stock</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-urgent" aria-hidden="true" />
            <span>Stockout day</span>
          </span>
          {transitDays !== null && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
              <span
                className="h-2.5 w-2.5 rounded-full border-2 border-primary bg-white"
                aria-hidden="true"
              />
              <span>Arrival (D+{transitDays})</span>
            </span>
          )}
        </div>
      </div>

      <ol className="grid grid-cols-7 gap-2 sm:grid-cols-14">
        {days.map((point) => {
          const isZero = point.projectedStock <= 0;
          const isStockout = point.isStockoutDay;
          const isArrival = transitDays !== null && point.day === transitDays;
          const statusNote = isArrival
            ? 'transfer arrives'
            : isStockout
              ? 'stockout day'
              : isZero
                ? 'out of stock'
                : 'in stock';

          return (
            <li
              key={point.day}
              tabIndex={0}
              aria-label={`Day ${point.day} (${point.date}): ${point.projectedStock} units, ${statusNote}`}
              className="flex flex-col items-center gap-1 rounded-[4px] p-0.5"
            >
              <span
                aria-hidden="true"
                className={`flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-semibold tabular-nums ${
                  isStockout || isZero
                    ? 'border-urgent bg-urgent text-white'
                    : isArrival
                      ? 'border-2 border-primary bg-white text-primary'
                      : 'border-primary/40 bg-primary/15 text-primary'
                }`}
              >
                {point.day}
              </span>
              <span aria-hidden="true" className="text-[10px] text-muted tabular-nums">
                {isArrival ? 'Arr' : isStockout ? 'Out' : `${Math.round(point.projectedStock)}u`}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
