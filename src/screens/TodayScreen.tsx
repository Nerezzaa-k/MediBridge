import React, { useMemo } from 'react';
import { StatusBadge, type BadgeVariant } from '../components/StatusBadge';
import { keyFor } from '../domain/redistribution';
import { useSupply } from '../state/SupplyContext';

interface ProblemRow {
  id: string;
  facilityId: string;
  medicineId: string;
  focus: 'stockout' | 'expiry';
  urgencyScore: number;
  bigNumber: string;
  bigUnit: string;
  bigTone: 'urgent' | 'warning';
  medicineName: string;
  facilityName: string;
  codeLabel: string;
  suggestedFix: string;
  badgeLabel: string;
  badgeVariant: BadgeVariant;
}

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
  const { facilities, medicines, engine, openDecision } = useSupply();

  const facilityMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);
  const medicineMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);

  const { headline, problemRows } = useMemo(() => {
    const rows: ProblemRow[] = [];

    for (const fc of engine.forecasts.values()) {
      if (fc.daysOfCover <= 7) {
        const fac = facilityMap.get(fc.facilityId);
        const med = medicineMap.get(fc.medicineId);
        if (!fac || !med) continue;

        const matchingTransfer = engine.redistributions.find(
          (r) => r.toFacilityId === fac.id && r.medicineId === med.id,
        );
        const donor = matchingTransfer
          ? facilityMap.get(matchingTransfer.fromFacilityId)
          : undefined;
        const matchingOrder = engine.procurements.find(
          (p) => p.facilityId === fac.id && p.medicineId === med.id,
        );

        const daysRounded = Math.max(1, Math.round(fc.daysOfCover));
        const suggestedFix =
          matchingTransfer && donor
            ? `Proposal: Move ${matchingTransfer.quantity} ${med.unit} from ${donor.code} (${matchingTransfer.transitDays}d travel)`
            : matchingOrder
              ? `Order ${matchingOrder.recommendedOrderQty} ${med.unit} from supplier by ${matchingOrder.orderByDate}`
              : 'Review stock and supplier lead time';

        rows.push({
          id: `stockout-${fac.id}-${med.id}`,
          facilityId: fac.id,
          medicineId: med.id,
          focus: 'stockout',
          urgencyScore: 100 - fc.daysOfCover,
          bigNumber: `${daysRounded}d`,
          bigUnit: 'left',
          bigTone: fc.daysOfCover <= 5 ? 'urgent' : 'warning',
          medicineName: med.name,
          facilityName: fac.name,
          codeLabel: `${fac.code} / ${med.code}`,
          suggestedFix,
          badgeLabel: fc.daysOfCover <= 5 ? 'Urgent' : 'Watch',
          badgeVariant: fc.daysOfCover <= 5 ? 'urgent' : 'watch',
        });
      }
    }

    for (const exp of engine.expiries.values()) {
      if (exp.totalUnitsAtRisk > 0) {
        const fac = facilityMap.get(exp.facilityId);
        const med = medicineMap.get(exp.medicineId);
        if (!fac || !med) continue;

        const earliest = exp.batches.find((b) => b.unitsAtRiskOfExpiry > 0);
        if (!earliest) continue;

        const outbound = engine.redistributions.find(
          (r) => r.fromFacilityId === fac.id && r.medicineId === med.id,
        );
        const target = outbound ? facilityMap.get(outbound.toFacilityId) : undefined;

        rows.push({
          id: `expiry-${fac.id}-${med.id}`,
          facilityId: fac.id,
          medicineId: med.id,
          focus: 'expiry',
          urgencyScore: 45 - earliest.daysUntilExpiry * 0.5 + exp.totalUnitsAtRisk * 0.1,
          bigNumber: `${earliest.daysUntilExpiry}d`,
          bigUnit: 'to expiry',
          bigTone: 'warning',
          medicineName: med.name,
          facilityName: fac.name,
          codeLabel: `${fac.code} / ${med.code}`,
          suggestedFix:
            outbound && target
              ? `Proposal: Move ${outbound.quantity} ${med.unit} to ${target.code} (${exp.totalUnitsAtRisk} ${med.unit} at risk)`
              : `${exp.totalUnitsAtRisk} ${med.unit} expiring unused (${earliest.lotNumber}) — use first`,
          badgeLabel: 'Expiry',
          badgeVariant: 'expiry',
        });
      }
    }

    rows.sort((a, b) => b.urgencyScore - a.urgencyScore);

    const topStockout = rows.find((r) => r.focus === 'stockout');
    const headlineText = topStockout
      ? `${topStockout.codeLabel.split(' / ')[0]} runs out of ${topStockout.medicineName} in ${topStockout.bigNumber.replace('d', '')} days.`
      : rows.length > 0
        ? `${rows.length} expiry ${rows.length === 1 ? 'risk' : 'risks'} flagged across the network.`
        : 'All facilities are stocked above 7 days.';

    return { headline: headlineText, problemRows: rows };
  }, [engine, facilityMap, medicineMap]);

  return (
    <div className="space-y-8">
      {/* Headline Sentence */}
      <section aria-label="Daily summary" className="border-b border-[#DDD8CC] pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#57605B]">
          Daily Supply Ledger
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-[#1C211E] sm:text-4xl">
          {headline}
        </h1>
      </section>

      {/* Split Layout: Left 65% Ranked Problem Rows | Right 35% 3x3 Stock Table */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left (65% -> 8 cols) */}
        <section aria-label="Prioritized supply actions" className="lg:col-span-8">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#57605B]">
              Action Queue ({problemRows.length})
            </h2>
            <span className="text-xs text-[#57605B]">Ranked by urgency</span>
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
                      <div className="w-16 shrink-0">
                        <span
                          className={`block font-serif text-3xl font-bold leading-none tabular-nums ${
                            row.bigTone === 'urgent' ? 'text-[#B3261E]' : 'text-[#8A5300]'
                          }`}
                        >
                          {row.bigNumber}
                        </span>
                        <span className="mt-1 block text-[11px] font-medium uppercase tracking-wider text-[#57605B]">
                          {row.bigUnit}
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-[#1C211E]">
                            {row.medicineName}
                          </span>
                          <span className="text-sm text-[#57605B]">· {row.facilityName}</span>
                          <StatusBadge variant={row.badgeVariant} label={row.badgeLabel} />
                        </div>
                        <p className="text-xs font-medium uppercase tracking-wider text-[#57605B]">
                          {row.codeLabel}
                        </p>
                        <p className="text-sm text-[#1C211E]">{row.suggestedFix}</p>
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

        {/* Right (35% -> 4 cols): 3 x 3 Stock Table */}
        <section aria-label="3 by 3 stock matrix" className="lg:col-span-4">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#57605B]">
              Network Stock (3 × 3)
            </h2>
            <span className="text-xs text-[#57605B]">Units &amp; days left</span>
          </div>

          <div className="overflow-x-auto rounded-[6px] border border-[#DDD8CC] bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DDD8CC] bg-[#F6F4EE] text-xs font-semibold uppercase tracking-wider text-[#57605B]">
                  <th className="px-3 py-2.5">Med</th>
                  {facilities.map((fac) => (
                    <th key={fac.id} className="px-2 py-2.5 text-right">
                      <span className="block text-[#1C211E]">
                        {fac.code.replace('Facility ', 'Fac ')}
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
                        <td key={fac.id} className="px-2 py-2 text-right align-top">
                          <button
                            type="button"
                            onClick={() =>
                              openDecision(
                                fac.id,
                                med.id,
                                (exp?.totalUnitsAtRisk ?? 0) > 0 ? 'expiry' : 'stockout',
                              )
                            }
                            aria-label={`${fac.code} ${med.code}: ${units} units, ${days} days left, ${status.word}`}
                            className="w-full rounded-[6px] p-1.5 text-right hover:bg-[#F6F4EE]"
                          >
                            <span className="block font-serif text-base font-bold text-[#1C211E] tabular-nums">
                              {units}u
                            </span>
                            <span className="block text-xs text-[#57605B] tabular-nums">
                              {days}d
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
