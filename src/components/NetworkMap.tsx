import React from 'react';
import { keyFor } from '../domain/redistribution';
import type {
  ExpirySummary,
  Facility,
  ForecastResult,
  RedistributionRecommendation,
} from '../domain/types';

interface NetworkMapProps {
  facilities: Facility[];
  selectedMedicineId: string;
  selectedFacilityId: string;
  onSelectFacility: (facilityId: string) => void;
  forecasts: Map<string, ForecastResult>;
  expiries: Map<string, ExpirySummary>;
  redistributions: RedistributionRecommendation[];
}

export const NetworkMap: React.FC<NetworkMapProps> = ({
  facilities,
  selectedMedicineId,
  selectedFacilityId,
  onSelectFacility,
  forecasts,
  expiries,
  redistributions,
}) => {
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const activeTransfers = redistributions.filter((r) => r.medicineId === selectedMedicineId);

  const facilityStatus = facilities.map((fac) => {
    const fc = forecasts.get(keyFor(fac.id, selectedMedicineId));
    const exp = expiries.get(keyFor(fac.id, selectedMedicineId));
    const isAtRisk = (fc?.daysOfCover ?? 99) <= 7;
    const isSurplus = (exp?.totalUnitsAtRisk ?? 0) > 0 || (fc?.daysOfCover ?? 0) >= 20;
    return { fac, fc, exp, isAtRisk, isSurplus };
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-lg border border-slate-800 bg-navy-950/90 p-2">
        <svg
          viewBox="0 0 600 330"
          role="img"
          aria-labelledby="network-map-title network-map-desc"
          className="h-56 w-full"
        >
          <title id="network-map-title">Regional Healthcare Facility Supply Network Map</title>
          <desc id="network-map-desc">
            {`Map showing ${facilities.length} facilities for selected medicine. ${
              activeTransfers.length > 0
                ? `${activeTransfers.length} active transfer route(s) recommended.`
                : 'No active transfer routes for this medicine.'
            }`}
          </desc>

          <defs>
            <marker
              id="arrow-green"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
            </marker>
          </defs>

          {/* Subtle grid lines */}
          <g stroke="#1e293b" strokeWidth="1" opacity="0.45">
            <line x1="0" y1="110" x2="600" y2="110" />
            <line x1="0" y1="220" x2="600" y2="220" />
            <line x1="200" y1="0" x2="200" y2="330" />
            <line x1="400" y1="0" x2="400" y2="330" />
          </g>

          {/* Base network links */}
          <g stroke="#334155" strokeWidth="1.5" strokeDasharray="4 4">
            <line x1="105" y1="95" x2="280" y2="190" />
            <line x1="455" y1="80" x2="280" y2="190" />
            <line x1="105" y1="95" x2="455" y2="80" />
            <line x1="280" y1="190" x2="495" y2="260" />
            <line x1="280" y1="190" x2="120" y2="265" />
          </g>

          {/* Active transfer arrows */}
          {activeTransfers.map((tx) => {
            const from = facilityMap.get(tx.fromFacilityId);
            const to = facilityMap.get(tx.toFacilityId);
            if (!from || !to) return null;
            const midX = (from.coordinates.x + to.coordinates.x) / 2;
            const midY = (from.coordinates.y + to.coordinates.y) / 2 - 18;
            return (
              <g key={tx.id}>
                <path
                  d={`M ${from.coordinates.x} ${from.coordinates.y} Q ${midX} ${midY} ${to.coordinates.x} ${to.coordinates.y}`}
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="3"
                  markerEnd="url(#arrow-green)"
                />
                <rect
                  x={midX - 30}
                  y={midY - 12}
                  width="60"
                  height="20"
                  rx="6"
                  fill="#064e3b"
                  stroke="#34d399"
                  strokeWidth="1"
                />
                <text
                  x={midX}
                  y={midY + 2}
                  textAnchor="middle"
                  fill="#a7f3d0"
                  fontSize="11"
                  fontWeight="600"
                >
                  {tx.quantity}u / {tx.transitDays}d
                </text>
              </g>
            );
          })}

          {/* Facility nodes */}
          {facilityStatus.map(({ fac, fc, isAtRisk, isSurplus }) => {
            const isSelected = fac.id === selectedFacilityId;
            const fill = isAtRisk ? '#be123c' : isSurplus ? '#047857' : '#1d4ed8';
            const stroke = isSelected
              ? '#38bdf8'
              : isAtRisk
                ? '#fb7185'
                : isSurplus
                  ? '#34d399'
                  : '#60a5fa';
            const tag = isAtRisk ? 'AT RISK' : isSurplus ? 'SURPLUS' : 'HEALTHY';

            return (
              <g
                key={fac.id}
                transform={`translate(${fac.coordinates.x}, ${fac.coordinates.y})`}
                onClick={() => onSelectFacility(fac.id)}
                className="cursor-pointer"
              >
                <circle
                  r={isSelected ? 22 : 18}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isSelected ? 3 : 2}
                />
                <text y="4" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="700">
                  {fac.code.replace('Facility ', '')}
                </text>
                <text y="34" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="600">
                  {fac.code} ({fc?.currentStock ?? 0}u)
                </text>
                <text
                  y="47"
                  textAnchor="middle"
                  fill={isAtRisk ? '#fda4af' : isSurplus ? '#6ee7b7' : '#93c5fd'}
                  fontSize="9.5"
                  fontWeight="700"
                >
                  {tag} · {fc?.daysOfCover ?? 0}d
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Text alternative for screen readers & quick glance */}
      <ul
        className="grid grid-cols-1 gap-1.5 text-xs text-slate-300 sm:grid-cols-2"
        aria-label="Facility network status summary"
      >
        {facilityStatus.map(({ fac, fc, isAtRisk, isSurplus }) => (
          <li key={fac.id}>
            <button
              type="button"
              onClick={() => onSelectFacility(fac.id)}
              className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left transition ${
                fac.id === selectedFacilityId
                  ? 'border-sky-500/60 bg-sky-500/10 text-slate-100'
                  : 'border-slate-800 bg-navy-950/50 hover:border-slate-700'
              }`}
            >
              <span className="font-medium">{fac.code}</span>
              <span
                className={
                  isAtRisk ? 'text-rose-300' : isSurplus ? 'text-emerald-300' : 'text-sky-300'
                }
              >
                {isAtRisk ? 'At risk' : isSurplus ? 'Surplus' : 'Healthy'} · {fc?.currentStock ?? 0}
                u ({fc?.daysOfCover ?? 0}d)
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
