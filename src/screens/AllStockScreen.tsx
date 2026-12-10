import React, { useMemo, useState } from 'react';
import { ArrowRight, Snowflake, X } from 'lucide-react';
import { StatusBadge, type BadgeVariant } from '../components/StatusBadge';
import { keyFor } from '../domain/redistribution';
import { useSupply } from '../state/SupplyContext';

function getCellStatus(
  daysOfCover: number,
  unitsAtRiskOfExpiry: number,
): { label: string; variant: BadgeVariant; cellClass: string } {
  if (daysOfCover <= 5) {
    return {
      label: 'Urgent',
      variant: 'urgent',
      cellClass: 'border-rose-200 bg-rose-50/70 hover:border-rose-400',
    };
  }
  if (daysOfCover <= 10 || unitsAtRiskOfExpiry > 0) {
    return {
      label: unitsAtRiskOfExpiry > 0 ? 'Surplus' : 'Watch',
      variant: unitsAtRiskOfExpiry > 0 ? 'surplus' : 'watch',
      cellClass:
        unitsAtRiskOfExpiry > 0
          ? 'border-amber-200 bg-amber-50/60 hover:border-amber-400'
          : 'border-amber-200 bg-amber-50/40 hover:border-amber-400',
    };
  }
  if (daysOfCover >= 22) {
    return {
      label: 'Surplus',
      variant: 'surplus',
      cellClass: 'border-emerald-200 bg-emerald-50/60 hover:border-emerald-400',
    };
  }
  return {
    label: 'OK',
    variant: 'ok',
    cellClass: 'border-slate-200 bg-white hover:border-teal-400',
  };
}

export const AllStockScreen: React.FC = () => {
  const { facilities, medicines, engine, openDecision } = useSupply();
  const [selectedCell, setSelectedCell] = useState<{
    facilityId: string;
    medicineId: string;
  } | null>(null);

  const selectedDetails = useMemo(() => {
    if (!selectedCell) return null;
    const fac = facilities.find((f) => f.id === selectedCell.facilityId);
    const med = medicines.find((m) => m.id === selectedCell.medicineId);
    const k = keyFor(selectedCell.facilityId, selectedCell.medicineId);
    const fc = engine.forecasts.get(k);
    const exp = engine.expiries.get(k);
    if (!fac || !med || !fc || !exp) return null;
    return { fac, med, fc, exp };
  }, [selectedCell, facilities, medicines, engine.forecasts, engine.expiries]);

  return (
    <div className="space-y-6">
      <div className="max-w-3xl">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">All Stock</h2>
        <p className="mt-1 text-base text-slate-600">
          Days of stock left for every medicine across all 4 clinics. Click any cell to inspect
          batches and expiry dates.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700">
              <th className="px-5 py-4">Medicine</th>
              {facilities.map((fac) => (
                <th key={fac.id} className="px-4 py-4 text-center">
                  <span className="block text-slate-900">{fac.code}</span>
                  <span className="text-xs font-normal text-slate-500">{fac.region}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {medicines.map((med) => (
              <tr key={med.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-4">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-medium text-slate-900">{med.name}</span>
                    {med.requiresColdChain && (
                      <Snowflake
                        className="h-4 w-4 shrink-0 text-teal-700"
                        aria-label="Requires cold-chain storage"
                      />
                    )}
                  </div>
                  <span className="text-xs text-slate-500">{med.category}</span>
                </td>

                {facilities.map((fac) => {
                  const k = keyFor(fac.id, med.id);
                  const fc = engine.forecasts.get(k);
                  const exp = engine.expiries.get(k);
                  const days = Math.round(fc?.daysOfCover ?? 0);
                  const status = getCellStatus(fc?.daysOfCover ?? 0, exp?.totalUnitsAtRisk ?? 0);
                  const isSelected =
                    selectedCell?.facilityId === fac.id && selectedCell?.medicineId === med.id;

                  return (
                    <td key={fac.id} className="p-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => setSelectedCell({ facilityId: fac.id, medicineId: med.id })}
                        aria-label={`${med.name} at ${fac.name}: ${days} days of stock left, status ${status.label}`}
                        className={`flex min-h-[64px] w-full flex-col items-center justify-center gap-1 rounded-xl border px-3 py-2 transition ${status.cellClass} ${
                          isSelected ? 'ring-2 ring-teal-600' : ''
                        }`}
                      >
                        <span className="text-base font-bold text-slate-900">
                          {days} {days === 1 ? 'day' : 'days'}
                        </span>
                        <StatusBadge variant={status.variant} label={status.label} />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Selected cell detail panel */}
      {selectedDetails && (
        <section
          aria-label="Batch and expiry details"
          className="rounded-2xl border border-teal-200 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-xl font-semibold text-slate-900">
                {selectedDetails.med.name} at {selectedDetails.fac.name}
              </h3>
              <p className="mt-1 text-base text-slate-600">
                {selectedDetails.fc.currentStock} {selectedDetails.med.unit} on hand ·{' '}
                {selectedDetails.fc.daysOfCover} days of stock left (
                {selectedDetails.fc.projectedDailyDemand} {selectedDetails.med.unit}/day)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  openDecision(
                    selectedDetails.fac.id,
                    selectedDetails.med.id,
                    selectedDetails.exp.totalUnitsAtRisk > 0 ? 'expiry' : 'stockout',
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <span>Open Decision View</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                aria-label="Close batch details"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 p-2.5 text-slate-600 hover:bg-slate-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Lot number</th>
                  <th className="py-2.5 pr-4 text-right">Quantity</th>
                  <th className="py-2.5 pr-4">Expiry date</th>
                  <th className="py-2.5 pr-4 text-right">Expiring unused</th>
                  <th className="py-2.5">Guidance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedDetails.exp.batches.map((b) => (
                  <tr key={b.batchId}>
                    <td className="py-3 pr-4 font-mono text-slate-800">{b.lotNumber}</td>
                    <td className="py-3 pr-4 text-right font-semibold text-slate-900">
                      {b.quantity} {selectedDetails.med.unit}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {b.expiryDate} ({b.daysUntilExpiry} days)
                    </td>
                    <td className="py-3 pr-4 text-right">
                      {b.unitsAtRiskOfExpiry > 0 ? (
                        <span className="font-semibold text-amber-700">
                          {b.unitsAtRiskOfExpiry} {selectedDetails.med.unit}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-3">
                      <StatusBadge
                        variant={
                          b.unitsAtRiskOfExpiry > 0
                            ? 'expiry'
                            : b.recommendedAction === 'EXPIRED'
                              ? 'urgent'
                              : 'ok'
                        }
                        label={b.recommendedAction.replace('_', ' ')}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
