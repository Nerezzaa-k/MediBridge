import React from 'react';
import { CheckCircle2, ClipboardList, ShieldCheck, Sparkles } from 'lucide-react';
import { useSupply } from '../state/SupplyContext';

export const ReportsScreen: React.FC = () => {
  const { approvedTransfers, auditLog, medicines } = useSupply();
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));

  const stockoutsPrevented = approvedTransfers.filter((t) => t.preventedStockout).length;
  const unitsSavedFromExpiry = approvedTransfers.reduce(
    (sum, t) => sum + t.unitsSavedFromExpiry,
    0,
  );
  const totalUnitsMoved = approvedTransfers.reduce((sum, t) => sum + t.quantity, 0);
  const valueSavedUsd = approvedTransfers.reduce((sum, t) => {
    const med = medicineMap.get(t.medicineId);
    return sum + t.unitsSavedFromExpiry * (med?.unitCostUsd ?? 20);
  }, 0);

  return (
    <div className="space-y-6">
      {/* Impact KPIs */}
      <section
        aria-label="Network impact summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-emerald-500/30 bg-navy-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-emerald-300">
              Stockouts Prevented
            </span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-emerald-300">{stockoutsPrevented}</p>
          <p className="mt-1 text-xs text-slate-400">At-risk facilities stabilized via transfer</p>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-navy-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-amber-300">
              Units Saved From Expiry
            </span>
            <Sparkles className="h-4 w-4 text-amber-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-amber-300">{unitsSavedFromExpiry}</p>
          <p className="mt-1 text-xs text-slate-400">Near-expiry units reallocated</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-navy-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Approved Transfers
            </span>
            <CheckCircle2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-100">{approvedTransfers.length}</p>
          <p className="mt-1 text-xs text-slate-400">{totalUnitsMoved} total units redistributed</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-navy-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Waste Value Saved
            </span>
            <ClipboardList className="h-4 w-4 text-purple-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-purple-300">
            ${valueSavedUsd.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-400">Estimated direct drug cost avoided</p>
        </div>
      </section>

      {/* Audit Log */}
      <section className="rounded-xl border border-slate-800 bg-navy-900 p-5">
        <h2 className="mb-4 text-base font-semibold text-slate-100">Supply Chain Audit Log</h2>
        <div className="space-y-2.5">
          {auditLog.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col gap-1 rounded-lg border border-slate-800 bg-navy-950/60 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-sm font-medium text-slate-100">{entry.title}</p>
                <p className="text-xs text-slate-400">{entry.detail}</p>
              </div>
              <time className="shrink-0 font-mono text-xs text-slate-500">
                {entry.timestamp.replace('T', ' ').slice(0, 19)}
              </time>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
