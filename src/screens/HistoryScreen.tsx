import React from 'react';
import { RotateCcw } from 'lucide-react';
import { useSupply } from '../state/SupplyContext';

export const HistoryScreen: React.FC = () => {
  const { approvedTransfers, auditLog, medicines, resetDemo } = useSupply();
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));

  const stockoutsPrevented = approvedTransfers.filter((t) => t.preventedStockout).length;
  const unitsSavedFromExpiry = approvedTransfers.reduce(
    (sum, t) => sum + t.unitsSavedFromExpiry,
    0,
  );
  const valueSavedUsd = approvedTransfers.reduce((sum, t) => {
    const med = medicineMap.get(t.medicineId);
    return sum + t.unitsSavedFromExpiry * (med?.unitCostUsd ?? 20);
  }, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#DDD8CC] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[#1C211E]">
            Decision History &amp; Impact
          </h1>
          <p className="mt-1 text-sm text-[#57605B]">
            Log of authorised transfer approvals, rejections, and prevented waste.
          </p>
        </div>

        <button
          type="button"
          onClick={resetDemo}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[#DDD8CC] bg-white px-4 py-2 text-sm font-semibold text-[#1C211E] hover:bg-[#F6F4EE]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset simulated data</span>
        </button>
      </div>

      {/* Impact Summary Strip */}
      <section
        aria-label="Impact summary"
        className="grid grid-cols-1 divide-y divide-[#DDD8CC] rounded-[6px] border border-[#DDD8CC] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#57605B]">
            Stockouts Prevented
          </p>
          <p className="mt-1 font-serif text-3xl font-bold text-[#0F5C4D] tabular-nums">
            {stockoutsPrevented}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#57605B]">
            Units Saved From Expiry
          </p>
          <p className="mt-1 font-serif text-3xl font-bold text-[#0F5C4D] tabular-nums">
            {unitsSavedFromExpiry}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#57605B]">
            Waste Value Avoided
          </p>
          <p className="mt-1 font-serif text-3xl font-bold text-[#1C211E] tabular-nums">
            ${valueSavedUsd.toLocaleString()}
          </p>
        </div>
      </section>

      {/* Audit Ledger */}
      <section
        aria-label="Approval and rejection log"
        className="rounded-[6px] border border-[#DDD8CC] bg-white"
      >
        <div className="border-b border-[#DDD8CC] bg-[#F6F4EE] px-5 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57605B]">
            Ledger Entries ({auditLog.length})
          </h2>
        </div>
        <ul className="divide-y divide-[#DDD8CC]">
          {auditLog.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-semibold text-[#1C211E]">{entry.title}</p>
                <p className="text-sm text-[#57605B]">{entry.detail}</p>
              </div>
              <time className="shrink-0 font-mono text-xs text-[#57605B] tabular-nums">
                {entry.timestamp.replace('T', ' ').slice(0, 19)}
              </time>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
