import React, { useMemo } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { StatusBadge, type BadgeVariant } from '../components/StatusBadge';
import {
  DEMAND_SURGE_MAX,
  DEMAND_SURGE_MIN,
  DEMAND_SURGE_STEP,
  LOW_STOCK_DAYS,
  STOCKOUT_CRITICAL_DAYS,
  SURPLUS_DAYS,
} from '../domain/constants';
import { keyFor } from '../domain/redistribution';
import { buildTodayQueue } from '../domain/todayQueue';
import { useSupply } from '../state/SupplyContext';

function getMatrixStatus(
  daysOfCover: number,
  unitsAtRiskOfExpiry: number,
): { word: string; variant: BadgeVariant } {
  if (daysOfCover <= STOCKOUT_CRITICAL_DAYS) return { word: 'Urgent', variant: 'urgent' };
  if (daysOfCover <= LOW_STOCK_DAYS || unitsAtRiskOfExpiry > 0) {
    return {
      word: unitsAtRiskOfExpiry > 0 ? 'Surplus' : 'Watch',
      variant: unitsAtRiskOfExpiry > 0 ? 'surplus' : 'watch',
    };
  }
  if (daysOfCover >= SURPLUS_DAYS) return { word: 'Surplus', variant: 'surplus' };
  return { word: 'OK', variant: 'ok' };
}

export const TodayScreen: React.FC = () => {
  const {
    facilities,
    medicines,
    engine,
    settings,
    updateSettings,
    openDecision,
    approvalBanner,
    undoLastApproval,
    dismissApprovalBanner,
  } = useSupply();

  const { items: problemRows, stats } = useMemo(
    () => buildTodayQueue(facilities, medicines, engine),
    [facilities, medicines, engine],
  );

  const topShortage = problemRows.find((r) => r.focus === 'stockout');
  const headline = topShortage
    ? `${topShortage.facilityName} (${topShortage.facilityCode}) runs out of ${topShortage.medicineName} in ${topShortage.daysLeft} ${topShortage.daysLeft === 1 ? 'day' : 'days'}.`
    : problemRows.length > 0
      ? `${problemRows.length} expiry ${problemRows.length === 1 ? 'risk' : 'risks'} flagged across the network.`
      : 'All facilities are stocked above 7 days.';

  return (
    <div className="space-y-8">
      {/* Approval Banner with Undo */}
      {approvalBanner && (
        <section
          role="status"
          aria-label="Recent transfer approval"
          className="flex flex-col gap-3 rounded-[6px] border border-primary bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div className="text-sm text-ink">
              <p className="font-semibold">
                Approved: {approvalBanner.quantity} {approvalBanner.unit} of{' '}
                {approvalBanner.medicineName} moved from {approvalBanner.fromName} (
                {approvalBanner.fromCode}) to {approvalBanner.toName} ({approvalBanner.toCode}).
              </p>
              <p className="mt-0.5 text-muted tabular-nums">
                Days of stock left at {approvalBanner.toName}: {approvalBanner.beforeDays} days →{' '}
                <strong className="text-primary">{approvalBanner.afterDays} days</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={undoLastApproval}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border border-primary bg-white px-3.5 py-1.5 text-sm font-semibold text-primary hover:bg-primary hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={dismissApprovalBanner}
              aria-label="Dismiss approval notice"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[6px] border border-rule text-muted hover:bg-sheet"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Headline Sentence + Summary Line + Demand Surge Control */}
      <section
        aria-label="Daily summary"
        className="flex flex-col gap-4 border-b border-rule pb-6 lg:flex-row lg:items-end lg:justify-between"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted">
            Daily Supply Ledger
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            {headline}
          </h1>
          <p className="mt-2 text-sm font-medium text-muted tabular-nums">
            {stats.shortagesCount} {stats.shortagesCount === 1 ? 'shortage' : 'shortages'}{' '}
            predicted, {stats.fixableByTransferCount} can be fixed by transfer,{' '}
            {stats.unitsAtRiskOfExpiring} units at risk of expiring
          </p>
        </div>

        <div className="w-full max-w-xs rounded-[6px] border border-rule bg-white px-4 py-3">
          <div className="flex items-center justify-between text-xs font-semibold text-ink">
            <label htmlFor="demand-surge-input">Demand surge</label>
            <span className="text-primary tabular-nums">
              {settings.demandSurgeMultiplier.toFixed(2)}x
            </span>
          </div>
          <input
            id="demand-surge-input"
            type="range"
            min={DEMAND_SURGE_MIN}
            max={DEMAND_SURGE_MAX}
            step={DEMAND_SURGE_STEP}
            value={settings.demandSurgeMultiplier}
            aria-valuetext={`${settings.demandSurgeMultiplier.toFixed(2)} times normal`}
            onChange={(e) => updateSettings({ demandSurgeMultiplier: Number(e.target.value) })}
            className="mt-1.5 h-2 w-full cursor-pointer accent-primary"
          />
          <div className="mt-0.5 flex justify-between text-[11px] text-muted tabular-nums">
            <span>0.7x</span>
            <span>1.0x normal</span>
            <span>2.0x</span>
          </div>
        </div>
      </section>

      {/* Split Layout: Left ~55% Ranked Problem Rows | Right ~45% Stock Table (stacked under 1100px) */}
      <div className="grid grid-cols-1 gap-8 min-[1100px]:grid-cols-11">
        {/* Left (~55% -> 6 cols) */}
        <section aria-label="Prioritized supply actions" className="min-[1100px]:col-span-6">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              Action Queue ({problemRows.length})
            </h2>
            <span className="text-xs text-muted">Shortages by days left, then expiry risks</span>
          </div>

          <div className="rounded-[6px] border border-rule bg-white">
            {problemRows.length === 0 ? (
              <div className="p-6 text-base text-primary">
                No urgent stockouts or expiry risks remain today.
              </div>
            ) : (
              <ul className="divide-y divide-rule">
                {problemRows.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-5">
                      <div className="w-24 shrink-0">
                        <span
                          className={`block font-serif text-3xl font-bold leading-none tabular-nums ${
                            row.badgeVariant === 'urgent' ? 'text-urgent' : 'text-warning'
                          }`}
                        >
                          {row.daysLeft}
                        </span>
                        <span className="mt-1 block text-xs font-medium text-muted">
                          {row.focus === 'stockout' ? 'days left' : 'days to expiry'}
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-ink">
                            {row.medicineName}
                          </span>
                          <span className="text-xs font-medium text-muted">
                            ({row.medicineCode})
                          </span>
                          <StatusBadge variant={row.badgeVariant} label={row.badgeLabel} />
                        </div>
                        <p className="text-sm font-medium text-ink">
                          {row.facilityName}{' '}
                          <span className="text-xs font-normal text-muted">
                            ({row.facilityCode})
                          </span>
                        </p>
                        <p className="text-sm text-muted">{row.suggestedFix}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openDecision(row.facilityId, row.medicineId, row.focus)}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[6px] border border-primary bg-white px-4 py-2 text-sm font-semibold text-primary hover:bg-primary hover:text-white"
                    >
                      Review
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Right (~45% -> 5 cols): Stock Table */}
        <section aria-label="Stock across facilities" className="min-[1100px]:col-span-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              Stock across facilities
            </h2>
            <span className="text-xs text-muted">Units and days left</span>
          </div>

          <div className="overflow-x-auto rounded-[6px] border border-rule bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-rule bg-sheet text-xs font-semibold text-muted">
                  <th className="px-3 py-2.5">Medicine</th>
                  {facilities.map((fac) => (
                    <th key={fac.id} className="px-2 py-2.5 text-right">
                      <span className="block text-ink">{fac.name.split(' ')[0]}</span>
                      <span className="block text-[10px] font-normal text-muted">{fac.code}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {medicines.map((med) => (
                  <tr key={med.id}>
                    <th scope="row" className="px-3 py-3 font-medium text-ink">
                      <span className="block text-sm font-semibold">{med.name}</span>
                      <span className="block text-[11px] font-normal text-muted">{med.code}</span>
                    </th>
                    {facilities.map((fac) => {
                      const k = keyFor(fac.id, med.id);
                      const fc = engine.forecasts.get(k);
                      const exp = engine.expiries.get(k);
                      const units = fc?.currentStock ?? 0;
                      const days = Math.round(fc?.daysOfCover ?? 0);
                      const status = getMatrixStatus(
                        fc?.daysOfCover ?? 0,
                        exp?.totalUnitsAtRisk ?? 0,
                      );

                      return (
                        <td key={fac.id} className="px-1.5 py-2 text-right align-top">
                          <button
                            type="button"
                            onClick={() =>
                              openDecision(
                                fac.id,
                                med.id,
                                (exp?.totalUnitsAtRisk ?? 0) > 0 ? 'expiry' : 'stockout',
                              )
                            }
                            aria-label={`${fac.name} (${fac.code}) ${med.name}: ${units} units, ${days} days left, ${status.word}`}
                            className="w-full rounded-[6px] p-1.5 text-right hover:bg-sheet"
                          >
                            <span className="block whitespace-nowrap text-xs font-bold text-ink tabular-nums">
                              {units} units
                            </span>
                            <span className="block whitespace-nowrap text-[11px] text-muted tabular-nums">
                              {days} days
                            </span>
                            <span
                              className={`mt-0.5 inline-block text-[11px] font-semibold ${
                                status.variant === 'urgent'
                                  ? 'text-urgent'
                                  : status.variant === 'watch'
                                    ? 'text-warning'
                                    : 'text-primary'
                              }`}
                            >
                              {status.word}
                            </span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
