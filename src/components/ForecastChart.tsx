import React from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ForecastResult } from '../domain/types';

interface ForecastChartProps {
  forecast: ForecastResult | undefined;
  facilityName: string;
  medicineName: string;
}

export const ForecastChart: React.FC<ForecastChartProps> = ({
  forecast,
  facilityName,
  medicineName,
}) => {
  if (!forecast) {
    return <p className="text-base text-slate-600">No forecast data available.</p>;
  }

  const stockoutPoint = forecast.projectionSeries.find((p) => p.isStockoutDay);

  return (
    <div className="flex flex-col gap-2">
      <div
        className="h-52 w-full"
        role="region"
        aria-label={`14-day stock projection chart for ${medicineName} at ${facilityName}. ${
          forecast.stockoutDate
            ? `Projected to reach zero on ${forecast.stockoutDate}.`
            : 'Stock remains above zero for the next 14 days.'
        }`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={forecast.projectionSeries}
            margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="day"
              tickFormatter={(d: number) => (d === 0 ? 'Today' : `Day ${d}`)}
              stroke="#64748b"
              fontSize={12}
            />
            <YAxis stroke="#64748b" fontSize={12} width={40} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#ffffff',
                borderColor: '#cbd5e1',
                borderRadius: '0.5rem',
                color: '#0f172a',
                fontSize: '14px',
              }}
              formatter={(value: number) => [`${value} units`, 'Estimated stock']}
              labelFormatter={(day: number, payload) => {
                const date = payload?.[0]?.payload?.date as string | undefined;
                return `${day === 0 ? 'Today' : `Day +${day}`}${date ? ` (${date})` : ''}`;
              }}
            />
            <Line
              type="monotone"
              dataKey="projectedStock"
              stroke="#0d9488"
              strokeWidth={3}
              dot={false}
              activeDot={{ r: 5, fill: '#0d9488' }}
            />
            {stockoutPoint && (
              <ReferenceDot
                x={stockoutPoint.day}
                y={stockoutPoint.projectedStock}
                r={6}
                fill="#e11d48"
                stroke="#ffffff"
                strokeWidth={2}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="text-sm text-slate-600">
        {stockoutPoint ? (
          <>
            <span className="font-semibold text-rose-700">
              Reaches 0 units in {stockoutPoint.day} days ({stockoutPoint.date})
            </span>{' '}
            at {forecast.projectedDailyDemand} units used per day.
          </>
        ) : (
          <>
            <span className="font-semibold text-teal-700">
              {forecast.daysOfCover} days of stock left
            </span>{' '}
            at {forecast.projectedDailyDemand} units used per day.
          </>
        )}
      </p>
    </div>
  );
};
