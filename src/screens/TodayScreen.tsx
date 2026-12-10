import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  HelpCircle,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { keyFor } from '../domain/redistribution';
import { useSupply } from '../state/SupplyContext';

interface ActionCardItem {
  id: string;
  facilityId: string;
  medicineId: string;
  focus: 'stockout' | 'expiry';
  urgencyScore: number;
  headline: string;
  subline: string;
  badgeLabel: string;
  badgeVariant: 'urgent' | 'watch' | 'expiry';
}

export const TodayScreen: React.FC = () => {
  const {
    facilities,
    medicines,
    engine,
    settings,
    approvedTransfers,
    auditLog,
    openDecision,
    updateSettings,
    resetDemo,
  } = useSupply();

  const facilityMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);
  const medicineMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);

  const { atRiskCount, fixableByTransferCount, actionCards } = useMemo(() => {
    const cards: ActionCardItem[] = [];
    let stockoutRiskCount = 0;
    const fixablePairs = new Set<string>();

    for (const fc of engine.forecasts.values()) {
      if (fc.daysOfCover <= 7) {
        stockoutRiskCount += 1;
        const fac = facilityMap.get(fc.facilityId);
        const med = medicineMap.get(fc.medicineId);
        if (!fac || !med) continue;

        const matchingTransfer = engine.redistributions.find(
          (r) => r.toFacilityId === fac.id && r.medicineId === med.id,
        );

        if (matchingTransfer) {
          fixablePairs.add(keyFor(fac.id, med.id));
        }

        const donor = matchingTransfer
          ? facilityMap.get(matchingTransfer.fromFacilityId)
          : undefined;
        const matchingOrder = engine.procurements.find(
          (p) => p.facilityId === fac.id && p.medicineId === med.id,
        );

        const daysRounded = Math.max(1, Math.round(fc.daysOfCover));
        const subline =
          matchingTransfer && donor
            ? `Move ${matchingTransfer.quantity} ${med.unit} from ${donor.name}`
            : matchingOrder
              ? `Order ${matchingOrder.recommendedOrderQty} ${med.unit} from supplier`
              : 'Review stock and supplier options';

        cards.push({
          id: `stockout-${fac.id}-${med.id}`,
          facilityId: fac.id,
          medicineId: med.id,
          focus: 'stockout',
          urgencyScore: 100 - fc.daysOfCover,
          headline: `${fac.name} runs out of ${med.name} in ${daysRounded} ${daysRounded === 1 ? 'day' : 'days'}`,
          subline,
          badgeLabel: `${daysRounded} days left`,
          badgeVariant: fc.daysOfCover <= 5 ? 'urgent' : 'watch',
        });
      }
    }

    // Add expiry risk cards (where units will expire unused and aren't already the primary stockout card)
    for (const exp of engine.expiries.values()) {
      if (exp.totalUnitsAtRisk > 0) {
        const fac = facilityMap.get(exp.facilityId);
        const med = medicineMap.get(exp.medicineId);
        if (!fac || !med) continue;

        const earliestRiskBatch = exp.batches.find((b) => b.unitsAtRiskOfExpiry > 0);
        if (!earliestRiskBatch) continue;

        const outboundTransfer = engine.redistributions.find(
          (r) => r.fromFacilityId === fac.id && r.medicineId === med.id,
        );
        const targetFac = outboundTransfer
          ? facilityMap.get(outboundTransfer.toFacilityId)
          : undefined;

        cards.push({
          id: `expiry-${fac.id}-${med.id}`,
          facilityId: fac.id,
          medicineId: med.id,
          focus: 'expiry',
          urgencyScore: 40 - earliestRiskBatch.daysUntilExpiry * 0.5 + exp.totalUnitsAtRisk * 0.2,
          headline: `${fac.name} has ${exp.totalUnitsAtRisk} ${med.unit} of ${med.name} expiring unused in ${earliestRiskBatch.daysUntilExpiry} days`,
          subline:
            outboundTransfer && targetFac
              ? `Move ${outboundTransfer.quantity} ${med.unit} to ${targetFac.name}`
              : `Prioritize ${earliestRiskBatch.lotNumber} first or redistribute`,
          badgeLabel: 'Expiry risk',
          badgeVariant: 'expiry',
        });
      }
    }

    cards.sort((a, b) => b.urgencyScore - a.urgencyScore);

    return {
      atRiskCount: stockoutRiskCount,
      fixableByTransferCount: fixablePairs.size,
      actionCards: cards.slice(0, 3),
    };
  }, [engine, facilityMap, medicineMap]);

  const stockoutsPrevented = approvedTransfers.filter((t) => t.preventedStockout).length;
  const unitsSavedFromExpiry = approvedTransfers.reduce(
    (sum, t) => sum + t.unitsSavedFromExpiry,
    0,
  );

  const headlineText =
    atRiskCount === 0
      ? 'No medicines are projected to run out this week.'
      : `${atRiskCount} ${atRiskCount === 1 ? 'medicine' : 'medicines'} will run out this week. ${fixableByTransferCount} can be fixed by a transfer today.`;

  return (
    <div className="space-y-12">
      {/* ABOVE THE FOLD: Plain Headline + At most 3 Action Cards */}
      <section aria-label="Today's priorities" className="space-y-6">
        <div className="max-w-3xl">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            {headlineText}
          </h2>
          <p className="mt-2 text-base text-slate-600">
            Most urgent actions first. Review each recommendation to approve or adjust.
          </p>
        </div>

        {actionCards.length === 0 ? (
          <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-teal-700" aria-hidden="true" />
              <div>
                <p className="text-lg font-semibold text-teal-950">All caught up for today</p>
                <p className="mt-1 text-base text-teal-800">
                  Every clinic has sufficient days of stock left and no urgent expiry risks.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {actionCards.map((card) => (
              <article
                key={card.id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-teal-300 sm:flex-row sm:items-center sm:justify-between sm:p-6"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <StatusBadge variant={card.badgeVariant} label={card.badgeLabel} />
                    <span className="text-sm font-medium text-slate-500">
                      {card.focus === 'stockout' ? 'Stockout alert' : 'Near-expiry surplus'}
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900">{card.headline}</h3>
                  <p className="flex items-center gap-2 text-base font-medium text-teal-800">
                    {card.focus === 'stockout' ? (
                      <AlertTriangle
                        className="h-4 w-4 shrink-0 text-rose-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <Clock className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                    )}
                    <span>{card.subline}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openDecision(card.facilityId, card.medicineId, card.focus)}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-base font-semibold text-white shadow-sm hover:bg-teal-800"
                >
                  <span>Review fix</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* BELOW THE FOLD: Demand Surge Control + How is this calculated? */}
      <section
        aria-label="Simulation controls"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Demand surge check</h2>
              <p className="text-sm text-slate-600">
                Test how a sudden increase in patient demand affects days of stock left.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetDemo}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset simulated data</span>
          </button>
        </div>

        <div className="mt-5 max-w-md">
          <div className="flex items-center justify-between text-base">
            <label htmlFor="demand-surge-slider" className="font-medium text-slate-800">
              Daily demand level
            </label>
            <span className="font-semibold text-teal-800">
              {settings.demandSurgeMultiplier.toFixed(2)}x normal
            </span>
          </div>
          <input
            id="demand-surge-slider"
            type="range"
            min={0.7}
            max={2.0}
            step={0.05}
            value={settings.demandSurgeMultiplier}
            onChange={(e) => updateSettings({ demandSurgeMultiplier: Number(e.target.value) })}
            className="mt-2 h-2 w-full cursor-pointer accent-teal-700"
          />
          <div className="mt-1 flex justify-between text-xs text-slate-500">
            <span>0.7x (Quiet)</span>
            <span>1.0x (Normal)</span>
            <span>2.0x (Outbreak surge)</span>
          </div>
        </div>

        <details className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
            <HelpCircle className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <span>How is this calculated?</span>
          </summary>
          <div className="mt-3 space-y-2 text-sm text-slate-700">
            <p>
              <strong>Days of stock left:</strong> Current stock divided by projected daily usage (a
              14-day weighted moving average plus recent 21-day trend, multiplied by the demand
              surge setting).
            </p>
            <p>
              <strong>Expiry risk:</strong> Batches are used earliest-expiry-first (FEFO). Any units
              still remaining after a batch&apos;s expiry date are flagged as expiring unused.
            </p>
            <p>
              <strong>Transfers:</strong> Only suggested when the sending clinic keeps 7 days of
              safety stock, travel time is shorter than days of stock left, the medicine arrives
              before expiry, and cold-chain storage is available at both clinics.
            </p>
          </div>
        </details>
      </section>

      {/* BELOW THE FOLD: Impact & Activity History */}
      <section aria-label="Impact and activity history" className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-600">Stockouts prevented</p>
            <p className="mt-1 text-3xl font-bold text-teal-800">{stockoutsPrevented}</p>
            <p className="mt-1 text-sm text-slate-500">Clinics stabilized via approved transfers</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-600">Units saved from expiry</p>
            <p className="mt-1 text-3xl font-bold text-teal-800">{unitsSavedFromExpiry}</p>
            <p className="mt-1 text-sm text-slate-500">
              Near-expiry units moved before going unused
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Activity history</h2>
          <ul className="mt-4 divide-y divide-slate-100">
            {auditLog.slice(0, 8).map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-base font-medium text-slate-900">{entry.title}</p>
                  <p className="text-sm text-slate-600">{entry.detail}</p>
                </div>
                <time className="shrink-0 text-xs text-slate-500">
                  {entry.timestamp.replace('T', ' ').slice(0, 16)}
                </time>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};
