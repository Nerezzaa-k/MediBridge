import React from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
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
  safetyStockDays: number;
}

export const ForecastChart: React.FC<ForecastChartProps> = ({
  forecast,
  facilityName,
  medicineName,
  safetyStockDays,
}) => {
  if (!forecast) {
    return <p className="text-sm text-slate-400">No forecast data available.</p>;
  }

  const stockoutPoint = forecast.projectionSeries.find((p) => p.isStockoutDay);
  const safetyUnits = Math.ceil(forecast.projectedDailyDemand * safetyStockDays);

  return (
    <div className="flex flex-col gap-2">
      <div
        className="h-56 w-full"
        role="region"
        aria-label={`14-day stockout forecast chart for ${medicineName} at ${facilityName}. ${
          forecast.stockoutDate
            ? `Projected stockout on ${forecast.stockoutDate}.`
            : `No stockout projected within ${forecast.projectionSeries.length - 1} days.`
        }`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={forecast.projectionSeries}
            margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis
              dataKey="day"
              tickFormatter={(d: number) => `D+${d}`}
              stroke="#94a3b8"
              fontSize={11}
            />
            <YAxis stroke="#94a3b8" fontSize={11} width={38} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0b1324',
                borderColor: '#334155',
                borderRadius: '0.5rem',
                color: '#f1f5f9',
                fontSize: '12px',
              }}
              formatter={(value: number) => [`${value} units`, 'Projected stock']}
              labelFormatter={(day: number, payload) => {
                const date = payload?.[0]?.payload?.date as string | undefined;
                return `Day +${day}${date ? ` (${date})` : ''}`;
              }}
            />
            <ReferenceLine
              y={safetyUnits}
              stroke="#a855f7"
              strokeDasharray="4 4"
              label={{
                value: `Safety (${safetyUnits}u)`,
                position: 'insideTopRight',
                fill: '#d8b4fe',
                fontSize: 10,
              }}
            />
            <Line
              type="monotone"
              dataKey="projectedStock"
              stroke="#38bdf8"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 5, fill: '#38bdf8' }}
            />
            {stockoutPoint && (
              <ReferenceDot
                x={stockoutPoint.day}
                y={stockoutPoint.projectedStock}
                r={6}
                fill="#f43f5e"
                stroke="#ffe4e6"
                strokeWidth={2}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="text-xs text-slate-400">
        {stockoutPoint ? (
          <>
            <span className="font-semibold text-rose-300">
              Stockout marker on Day +{stockoutPoint.day} ({stockoutPoint.date})
            </span>{' '}
            · Demand: {forecast.projectedDailyDemand} units/day · Confidence: {forecast.confidence}
          </>
        ) : (
          <>
            <span className="font-semibold text-emerald-300">
              No stockout within forecast window
            </span>{' '}
            · {forecast.daysOfCover} days of cover · Demand: {forecast.projectedDailyDemand}{' '}
            units/day
          </>
        )}
      </p>
    </div>
  );
};
