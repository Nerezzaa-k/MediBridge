import React, { useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import { DEFAULT_UNIT_COST_USD } from '../domain/constants';
import { useSupply } from '../state/SupplyContext';

export const HistoryScreen: React.FC = () => {
  const { approvedTransfers, auditLog, medicines, resetDemo } = useSupply();

  const { stockoutsPrevented, unitsSavedFromExpiry, valueSavedUsd } = useMemo(() => {
    const medicineMap = new Map(medicines.map((m) => [m.id, m]));
    return {
      stockoutsPrevented: approvedTransfers.filter((t) => t.preventedStockout).length,
      unitsSavedFromExpiry: approvedTransfers.reduce((sum, t) => sum + t.unitsSavedFromExpiry, 0),
      valueSavedUsd: approvedTransfers.reduce((sum, t) => {
        const med = medicineMap.get(t.medicineId);
        return sum + t.unitsSavedFromExpiry * (med?.unitCostUsd ?? DEFAULT_UNIT_COST_USD);
      }, 0),
    };
  }, [approvedTransfers, medicines]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-rule pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-ink">
            Decision History &amp; Impact
          </h1>
          <p className="mt-1 text-sm text-muted">
            Log of authorised transfer approvals, rejections, and prevented waste.
          </p>
        </div>

        <button
          type="button"
          onClick={resetDemo}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-rule bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-sheet"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset simulated data</span>
        </button>
      </div>

      {/* Impact Summary Strip */}
      <section
        aria-label="Impact summary"
        className="grid grid-cols-1 divide-y divide-rule rounded-[6px] border border-rule bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Stockouts Prevented
          </p>
          <p className="mt-1 font-serif text-3xl font-bold text-primary tabular-nums">
            {stockoutsPrevented}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Units Saved From Expiry
          </p>
          <p className="mt-1 font-serif text-3xl font-bold text-primary tabular-nums">
            {unitsSavedFromExpiry}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Waste Value Avoided
          </p>
          <p className="mt-1 font-serif text-3xl font-bold text-ink tabular-nums">
            ${valueSavedUsd.toLocaleString()}
          </p>
        </div>
      </section>

      {/* Audit Ledger */}
      <section
        aria-label="Approval and rejection log"
        className="rounded-[6px] border border-rule bg-white"
      >
        <div className="border-b border-rule bg-sheet px-5 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Ledger Entries ({auditLog.length})
          </h2>
        </div>
        <ul className="divide-y divide-rule">
          {auditLog.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-semibold text-ink">{entry.title}</p>
                <p className="text-sm text-muted">{entry.detail}</p>
              </div>
              <time className="shrink-0 font-mono text-xs text-muted tabular-nums">
                {entry.timestamp.replace('T', ' ').slice(0, 19)}
              </time>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
