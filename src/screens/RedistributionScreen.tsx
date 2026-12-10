import React from 'react';
import { ArrowRight, CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useSupply } from '../state/SupplyContext';

export const RedistributionScreen: React.FC = () => {
  const { facilities, medicines, engine, approveTransfer, rejectTransfer } = useSupply();

  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800 bg-navy-900 p-4">
        <h2 className="text-base font-semibold text-slate-100">
          Constraint-Verified Redistribution Queue
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Every candidate transfer is verified against donor safety stock, transit arrival before
          stockout, usability before expiry, and cold-chain capability.
        </p>
      </div>

      {engine.redistributions.length === 0 ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center text-emerald-200">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" aria-hidden="true" />
          <p className="mt-2 font-semibold">No pending redistribution transfers</p>
          <p className="mt-1 text-xs text-emerald-300/80">
            All feasible stockout-preventing transfers have been processed or dismissed.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {engine.redistributions.map((rec) => {
            const fromFac = facilityMap.get(rec.fromFacilityId);
            const toFac = facilityMap.get(rec.toFacilityId);
            const med = medicineMap.get(rec.medicineId);

            return (
              <article key={rec.id} className="rounded-xl border border-slate-800 bg-navy-900 p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-100">
                        {med?.name ?? rec.medicineId}
                      </h3>
                      <StatusBadge
                        variant={rec.unitsSavedFromExpiry > 0 ? 'expiry' : 'surplus'}
                        label={
                          rec.unitsSavedFromExpiry > 0
                            ? `Saves ${rec.unitsSavedFromExpiry}u from expiry`
                            : 'Surplus rebalance'
                        }
                      />
                    </div>

                    <p className="flex flex-wrap items-center gap-2 text-sm text-slate-200">
                      <span className="font-semibold text-emerald-300">{fromFac?.code}</span>
                      <ArrowRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      <span className="font-semibold text-rose-300">{toFac?.code}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold">
                        {rec.quantity} {med?.unit ?? 'units'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-xs text-slate-400">
                        Lot {rec.lotNumber} (expires in {rec.batchDaysUntilExpiry}d) ·{' '}
                        {rec.transitDays}d transit
                      </span>
                    </p>

                    <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                      <div className="rounded-lg border border-slate-800 bg-navy-950/60 px-3 py-2 text-xs">
                        <span className="text-slate-400">
                          {toFac?.code} Cover (Before → After):{' '}
                        </span>
                        <span className="font-semibold text-rose-300">
                          {rec.recipientBeforeDaysOfCover}d
                        </span>
                        {' → '}
                        <span className="font-semibold text-emerald-300">
                          {rec.recipientAfterDaysOfCover}d
                        </span>
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-navy-950/60 px-3 py-2 text-xs">
                        <span className="text-slate-400">
                          {fromFac?.code} Cover (Before → After):{' '}
                        </span>
                        <span className="font-semibold text-slate-200">
                          {rec.donorBeforeDaysOfCover}d
                        </span>
                        {' → '}
                        <span className="font-semibold text-sky-300">
                          {rec.donorAfterDaysOfCover}d
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => approveTransfer(rec.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => rejectTransfer(rec.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-navy-950 px-4 py-2 text-sm font-medium text-slate-300 hover:border-rose-500/50 hover:text-rose-200"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>

                {/* Constraint checklist */}
                <ul className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-800 pt-3 sm:grid-cols-2 lg:grid-cols-4">
                  {rec.constraints.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-start gap-2 rounded-lg border border-slate-800/80 bg-navy-950/40 p-2.5 text-xs"
                    >
                      {c.passed ? (
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                          aria-hidden="true"
                        />
                      ) : (
                        <ShieldAlert
                          className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                          aria-hidden="true"
                        />
                      )}
                      <div>
                        <p className="font-semibold text-slate-200">{c.label}</p>
                        <p className="text-slate-400">{c.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
