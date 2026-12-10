import React, { useMemo } from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { StatusBadge, type BadgeVariant } from '../components/StatusBadge';
import { keyFor } from '../domain/redistribution';
import { buildTodayQueue } from '../domain/todayQueue';
import { useSupply } from '../state/SupplyContext';

function getMatrixStatus(
  daysOfCover: number,
  unitsAtRiskOfExpiry: number,
): { word: string; variant: BadgeVariant } {
  if (daysOfCover <= 5) return { word: 'Urgent', variant: 'urgent' };
  if (daysOfCover <= 10 || unitsAtRiskOfExpiry > 0) {
    return {
      word: unitsAtRiskOfExpiry > 0 ? 'Surplus' : 'Watch',
      variant: unitsAtRiskOfExpiry > 0 ? 'surplus' : 'watch',
    };
  }
  if (daysOfCover >= 25) return { word: 'Surplus', variant: 'surplus' };
  return { word: 'OK', variant: 'ok' };
}

export const TodayScreen: React.FC = () => {
  const {
    facilities,
    medicines,
    engine,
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
          className="flex flex-col gap-3 rounded-[6px] border border-[#0F5C4D] bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <Check className="mt-0.5 h-5 w-5 shrink-0 text-[#0F5C4D]" aria-hidden="true" />
            <div className="text-sm text-[#1C211E]">
              <p className="font-semibold">
                Approved: {approvalBanner.quantity} {approvalBanner.unit} of{' '}
                {approvalBanner.medicineName} moved from {approvalBanner.fromName} (
                {approvalBanner.fromCode}) to {approvalBanner.toName} ({approvalBanner.toCode}).
              </p>
              <p className="mt-0.5 text-[#57605B] tabular-nums">
                Days of stock left at {approvalBanner.toName}: {approvalBanner.beforeDays} days →{' '}
                <strong className="text-[#0F5C4D]">{approvalBanner.afterDays} days</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={undoLastApproval}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border border-[#0F5C4D] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#0F5C4D] hover:bg-[#0F5C4D] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={dismissApprovalBanner}
              aria-label="Dismiss approval notice"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[6px] border border-[#DDD8CC] text-[#57605B] hover:bg-[#F6F4EE]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Headline Sentence + Summary Line */}
      <section aria-label="Daily summary" className="border-b border-[#DDD8CC] pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#57605B]">
          Daily Supply Ledger
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-[#1C211E] sm:text-4xl">
          {headline}
        </h1>
        <p className="mt-2 text-sm font-medium text-[#57605B] tabular-nums">
          {stats.shortagesCount} {stats.shortagesCount === 1 ? 'shortage' : 'shortages'} predicted,{' '}
          {stats.fixableByTransferCount} can be fixed by transfer, {stats.unitsAtRiskOfExpiring}{' '}
          units at risk of expiring
        </p>
      </section>

      {/* Split Layout: Left ~55% Ranked Problem Rows | Right ~45% Stock Table (stacked under 1100px) */}
      <div className="grid grid-cols-1 gap-8 min-[1100px]:grid-cols-11">
        {/* Left (~55% -> 6 cols) */}
        <section aria-label="Prioritized supply actions" className="min-[1100px]:col-span-6">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#57605B]">
              Action Queue ({problemRows.length})
            </h2>
            <span className="text-xs text-[#57605B]">
              Shortages by days left, then expiry risks
            </span>
          </div>

          <div className="rounded-[6px] border border-[#DDD8CC] bg-white">
            {problemRows.length === 0 ? (
              <div className="p-6 text-base text-[#0F5C4D]">
                No urgent stockouts or expiry risks remain today.
              </div>
            ) : (
              <ul className="divide-y divide-[#DDD8CC]">
                {problemRows.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-5">
                      <div className="w-24 shrink-0">
                        <span
                          className={`block font-serif text-3xl font-bold leading-none tabular-nums ${
                            row.badgeVariant === 'urgent' ? 'text-[#B3261E]' : 'text-[#8A5300]'
                          }`}
                        >
                          {row.daysLeft}
                        </span>
                        <span className="mt-1 block text-xs font-medium text-[#57605B]">
                          {row.focus === 'stockout' ? 'days left' : 'days to expiry'}
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-[#1C211E]">
                            {row.medicineName}
                          </span>
                          <span className="text-xs font-medium text-[#57605B]">
                            ({row.medicineCode})
                          </span>
                          <StatusBadge variant={row.badgeVariant} label={row.badgeLabel} />
                        </div>
                        <p className="text-sm font-medium text-[#1C211E]">
                          {row.facilityName}{' '}
                          <span className="text-xs font-normal text-[#57605B]">
                            ({row.facilityCode})
                          </span>
                        </p>
                        <p className="text-sm text-[#57605B]">{row.suggestedFix}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openDecision(row.facilityId, row.medicineId, row.focus)}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[6px] border border-[#0F5C4D] bg-white px-4 py-2 text-sm font-semibold text-[#0F5C4D] hover:bg-[#0F5C4D] hover:text-white"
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
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#57605B]">
              Stock across facilities
            </h2>
            <span className="text-xs text-[#57605B]">Units and days left</span>
          </div>

          <div className="overflow-x-auto rounded-[6px] border border-[#DDD8CC] bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DDD8CC] bg-[#F6F4EE] text-xs font-semibold text-[#57605B]">
                  <th className="px-3 py-2.5">Medicine</th>
                  {facilities.map((fac) => (
                    <th key={fac.id} className="px-2 py-2.5 text-right">
                      <span className="block text-[#1C211E]">{fac.name.split(' ')[0]}</span>
                      <span className="block text-[10px] font-normal text-[#57605B]">
                        {fac.code}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD8CC]">
                {medicines.map((med) => (
                  <tr key={med.id}>
                    <th scope="row" className="px-3 py-3 font-medium text-[#1C211E]">
                      <span className="block text-sm font-semibold">{med.name}</span>
                      <span className="block text-[11px] font-normal text-[#57605B]">
                        {med.code}
                      </span>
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
                            className="w-full rounded-[6px] p-1.5 text-right hover:bg-[#F6F4EE]"
                          >
                            <span className="block whitespace-nowrap text-xs font-bold text-[#1C211E] tabular-nums">
                              {units} units
                            </span>
                            <span className="block whitespace-nowrap text-[11px] text-[#57605B] tabular-nums">
                              {days} days
                            </span>
                            <span
                              className={`mt-0.5 inline-block text-[11px] font-semibold ${
                                status.variant === 'urgent'
                                  ? 'text-[#B3261E]'
                                  : status.variant === 'watch'
                                    ? 'text-[#8A5300]'
                                    : 'text-[#0F5C4D]'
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
