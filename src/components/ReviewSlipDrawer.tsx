import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, ShoppingCart, X } from 'lucide-react';
import { keyFor } from '../domain/redistribution';
import type { ExplainFacts, ExplainResponse } from '../domain/types';
import { fetchSupplyExplanation } from '../services/explainClient';
import { useSupply } from '../state/SupplyContext';
import { FourteenDayTimeline } from './FourteenDayTimeline';

export const ReviewSlipDrawer: React.FC = () => {
  const {
    facilities,
    medicines,
    batches,
    engine,
    decisionTarget,
    closeDecision,
    approveTransfer,
    rejectTransfer,
  } = useSupply();

  const [explanation, setExplanation] = useState<ExplainResponse | null>(null);
  const [loadingExplain, setLoadingExplain] = useState(false);

  const facility = facilities.find((f) => f.id === decisionTarget?.facilityId);
  const medicine = medicines.find((m) => m.id === decisionTarget?.medicineId);
  const forecast =
    facility && medicine ? engine.forecasts.get(keyFor(facility.id, medicine.id)) : undefined;

  const transferRec = useMemo(() => {
    if (!facility || !medicine) return undefined;
    if (decisionTarget?.focus === 'expiry') {
      return (
        engine.redistributions.find(
          (r) => r.fromFacilityId === facility.id && r.medicineId === medicine.id,
        ) ??
        engine.redistributions.find(
          (r) => r.toFacilityId === facility.id && r.medicineId === medicine.id,
        )
      );
    }
    return engine.redistributions.find(
      (r) => r.toFacilityId === facility.id && r.medicineId === medicine.id,
    );
  }, [decisionTarget?.focus, engine.redistributions, facility, medicine]);

  const procurementRec = useMemo(() => {
    if (!facility || !medicine) return undefined;
    return engine.procurements.find(
      (p) => p.facilityId === facility.id && p.medicineId === medicine.id,
    );
  }, [engine.procurements, facility, medicine]);

  const sourceBatch = transferRec ? batches.find((b) => b.id === transferRec.batchId) : undefined;

  const facts: ExplainFacts | null = useMemo(() => {
    if (!facility || !medicine || !forecast) return null;
    const donor = transferRec
      ? facilities.find((f) => f.id === transferRec.fromFacilityId)
      : undefined;
    const recipient = transferRec
      ? facilities.find((f) => f.id === transferRec.toFacilityId)
      : undefined;

    let expiringUnitsAtNetwork = 0;
    for (const f of facilities) {
      expiringUnitsAtNetwork +=
        engine.expiries.get(keyFor(f.id, medicine.id))?.totalUnitsAtRisk ?? 0;
    }

    return {
      facilityName: `${facility.code} (${facility.name})`,
      medicineName: `${medicine.name} (${medicine.code})`,
      currentStock: forecast.currentStock,
      projectedDailyDemand: forecast.projectedDailyDemand,
      daysOfCover: forecast.daysOfCover,
      stockoutDate: forecast.stockoutDate,
      expiringUnitsAtNetwork,
      suggestedTransfer:
        transferRec && donor && recipient
          ? {
              fromFacilityName: `${donor.code} (${donor.name})`,
              toFacilityName: `${recipient.code} (${recipient.name})`,
              quantity: transferRec.quantity,
              transitDays: transferRec.transitDays,
              recipientAfterDaysOfCover: transferRec.recipientAfterDaysOfCover,
            }
          : undefined,
    };
  }, [facility, medicine, forecast, transferRec, facilities, engine.expiries]);

  useEffect(() => {
    if (!facts) return;
    let cancelled = false;
    setLoadingExplain(true);
    void fetchSupplyExplanation(facts).then((res) => {
      if (!cancelled) {
        setExplanation(res);
        setLoadingExplain(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [facts]);

  useEffect(() => {
    if (!decisionTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDecision();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [decisionTarget, closeDecision]);

  if (!decisionTarget || !facility || !medicine || !forecast) {
    return null;
  }

  const outcome = decisionTarget.approvedOutcome;
  const fromFac = transferRec
    ? facilities.find((f) => f.id === transferRec.fromFacilityId)
    : undefined;
  const toFac = transferRec ? facilities.find((f) => f.id === transferRec.toFacilityId) : undefined;
  const daysRounded = Math.max(0, Math.round(forecast.daysOfCover));

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-[#1C211E]/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-slip-title"
    >
      <div className="flex h-full w-full flex-col overflow-y-auto border-l border-[#DDD8CC] bg-white md:max-w-xl">
        {/* Slip Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#DDD8CC] bg-[#F6F4EE] px-6 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#57605B]">
                Transfer Slip · {facility.code} / {medicine.code}
              </span>
              {outcome ? (
                <span className="inline-block rotate-[-2deg] rounded-[4px] border-2 border-[#0F5C4D] px-2.5 py-0.5 text-xs font-bold uppercase tracking-widest text-[#0F5C4D]">
                  APPROVED
                </span>
              ) : (
                <span className="rounded-[4px] border border-[#8A5300]/40 bg-[#8A5300]/5 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#8A5300]">
                  PROPOSAL
                </span>
              )}
            </div>
            <h2
              id="transfer-slip-title"
              className="mt-1 font-serif text-2xl font-semibold text-[#1C211E]"
            >
              {medicine.name} — {facility.name}
            </h2>
            <p className="mt-1 text-xs text-[#57605B]">
              A transfer is only a PROPOSAL until authorised staff approve it.
            </p>
          </div>

          <button
            type="button"
            onClick={closeDecision}
            aria-label="Close review slip"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] border border-[#DDD8CC] bg-white text-[#1C211E] hover:bg-[#F6F4EE]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Slip Body */}
        <div className="flex-1 space-y-6 p-6">
          {decisionTarget.isDemoGuidance && !outcome && (
            <div
              role="note"
              className="rounded-[6px] border border-[#0F5C4D]/40 bg-[#0F5C4D]/5 p-3.5 text-sm text-[#1C211E]"
            >
              <strong>Demo step:</strong> Review the stock timeline, explanation, and safety checks
              below, then click <strong>Approve transfer</strong> to resolve the stockout.
            </div>
          )}

          {/* Approved Stamp Summary */}
          {outcome && (
            <div
              role="status"
              className="rounded-[6px] border-2 border-[#0F5C4D] bg-[#0F5C4D]/5 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold uppercase tracking-wider text-[#0F5C4D]">
                  APPROVED
                </p>
                <span className="text-xs font-semibold text-[#0F5C4D] tabular-nums">
                  {outcome.beforeDays}d → {outcome.afterDays}d left
                </span>
              </div>
              <p className="mt-1.5 text-sm text-[#1C211E]">
                Authorized transfer of{' '}
                <strong>
                  {outcome.quantity} {outcome.unit}
                </strong>{' '}
                from <strong>{outcome.fromCode}</strong> ({outcome.fromName}) to{' '}
                <strong>{outcome.toCode}</strong> ({outcome.toName}), arriving in{' '}
                {outcome.transitDays}d.
                {outcome.unitsSaved > 0
                  ? ` Saves ${outcome.unitsSaved} ${outcome.unit} from expiring unused.`
                  : ''}
              </p>
            </div>
          )}

          {/* Current Position + 14-Day Timeline */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between border-b border-[#DDD8CC] pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#57605B]">
                  Current Stock Position
                </p>
                <p className="mt-0.5 text-sm text-[#1C211E] tabular-nums">
                  <strong>
                    {forecast.currentStock} {medicine.unit}
                  </strong>{' '}
                  on hand · {forecast.projectedDailyDemand} {medicine.unit}/day usage
                </p>
              </div>
              <div className="text-right">
                <span
                  className={`font-serif text-3xl font-bold tabular-nums ${
                    forecast.daysOfCover <= 5
                      ? 'text-[#B3261E]'
                      : forecast.daysOfCover <= 10
                        ? 'text-[#8A5300]'
                        : 'text-[#0F5C4D]'
                  }`}
                >
                  {daysRounded}d
                </span>
                <span className="block text-xs text-[#57605B]">days left</span>
              </div>
            </div>

            <FourteenDayTimeline
              forecast={forecast}
              transitDays={outcome ? outcome.transitDays : (transferRec?.transitDays ?? null)}
              approved={Boolean(outcome)}
            />
          </section>

          {/* Why / Affected / Risk if ignored */}
          <section className="space-y-2 border-b border-[#DDD8CC] pb-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57605B]">
              Why &amp; Risk Assessment
            </h3>
            {loadingExplain && !explanation ? (
              <p className="text-sm text-[#57605B]">Preparing explanation...</p>
            ) : explanation ? (
              <div className="space-y-2 text-sm text-[#1C211E]">
                <p>
                  {explanation.cause} {explanation.action}
                </p>
                <p className="text-[#57605B]">
                  <strong className="text-[#1C211E]">Affected facilities:</strong>{' '}
                  {explanation.affectedFacilities.join(', ')}
                </p>
                <p className="text-[#B3261E]">
                  <strong>Risk if ignored:</strong> {explanation.riskIfIgnored}
                </p>
              </div>
            ) : null}
          </section>

          {/* From -> To + Checklist (or Purchase Recommendation) */}
          {!outcome && transferRec && fromFac && toFac ? (
            <section className="space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57605B]">
                Proposed Transfer Details
              </h3>

              <div className="flex flex-col gap-3 rounded-[6px] border border-[#DDD8CC] bg-[#F6F4EE] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57605B]">
                    From ({fromFac.code})
                  </p>
                  <p className="text-base font-semibold text-[#1C211E]">{fromFac.name}</p>
                  <p className="text-xs text-[#57605B] tabular-nums">
                    {transferRec.donorBeforeDaysOfCover}d → {transferRec.donorAfterDaysOfCover}d
                    left
                  </p>
                </div>

                <div className="flex flex-col items-start sm:items-center">
                  <span className="rounded-[6px] bg-[#0F5C4D] px-3 py-1 text-sm font-bold text-white tabular-nums">
                    {transferRec.quantity} {medicine.unit}
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#1C211E]">
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {transferRec.transitDays}d travel · Exp{' '}
                      {sourceBatch?.expiryDate ?? `${transferRec.batchDaysUntilExpiry}d`}
                    </span>
                  </span>
                </div>

                <div className="sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57605B]">
                    To ({toFac.code})
                  </p>
                  <p className="text-base font-semibold text-[#1C211E]">{toFac.name}</p>
                  <p className="text-xs font-semibold text-[#0F5C4D] tabular-nums">
                    {transferRec.recipientBeforeDaysOfCover}d →{' '}
                    {transferRec.recipientAfterDaysOfCover}d left
                  </p>
                </div>
              </div>

              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {transferRec.constraints.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-start gap-2 rounded-[6px] border border-[#DDD8CC] bg-white p-3 text-xs"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5C4D]" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-[#1C211E]">{c.label}</p>
                      <p className="text-[#57605B]">{c.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : !outcome && procurementRec ? (
            <section className="rounded-[6px] border border-[#8A5300]/40 bg-[#8A5300]/5 p-4">
              <div className="flex items-start gap-2.5">
                <ShoppingCart
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#8A5300]"
                  aria-hidden="true"
                />
                <div className="space-y-1 text-sm">
                  <p className="font-semibold text-[#1C211E]">
                    No clinic transfer available — supplier order recommended
                  </p>
                  <p className="text-[#1C211E] tabular-nums">
                    Order{' '}
                    <strong>
                      {procurementRec.recommendedOrderQty} {medicine.unit}
                    </strong>{' '}
                    by <strong>{procurementRec.orderByDate}</strong> (lead time:{' '}
                    {procurementRec.leadTimeDays} days).
                  </p>
                </div>
              </div>
            </section>
          ) : null}
        </div>

        {/* Slip Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DDD8CC] bg-[#F6F4EE] px-6 py-4">
          {!outcome && transferRec ? (
            <>
              <button
                type="button"
                onClick={() => approveTransfer(transferRec.id)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[6px] bg-[#0F5C4D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0b473b]"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Approve transfer</span>
              </button>
              <button
                type="button"
                onClick={() => rejectTransfer(transferRec.id)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-[#DDD8CC] bg-white px-5 py-2.5 text-sm font-semibold text-[#1C211E] hover:bg-[#F6F4EE]"
              >
                Reject
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={closeDecision}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[6px] bg-[#0F5C4D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0b473b]"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
