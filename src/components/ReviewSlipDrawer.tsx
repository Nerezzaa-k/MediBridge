import React, { useMemo, useRef } from 'react';
import { Check, X } from 'lucide-react';
import { LOW_STOCK_DAYS, STOCKOUT_CRITICAL_DAYS } from '../domain/constants';
import { keyFor } from '../domain/redistribution';
import type { ExplainFacts } from '../domain/types';
import { useExplainFacts } from '../hooks/useExplainFacts';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useSupply } from '../state/SupplyContext';
import { FourteenDayTimeline } from './FourteenDayTimeline';
import { TransferProposalSection } from './TransferProposalSection';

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

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(Boolean(decisionTarget), dialogRef, closeDecision);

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

  const { explanation, loading: loadingExplain } = useExplainFacts(facts);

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
      className="fixed inset-0 z-40 flex justify-end bg-ink/35"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-slip-title"
    >
      <div
        ref={dialogRef}
        className="flex h-full w-full flex-col overflow-y-auto border-l border-rule bg-white md:max-w-xl"
      >
        {/* Slip Header */}
        <div className="flex items-start justify-between gap-4 border-b border-rule bg-sheet px-6 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-widest text-muted">
                Transfer Slip · {facility.code} / {medicine.code}
              </span>
              {outcome ? (
                <span className="inline-block rotate-[-2deg] rounded-[4px] border-2 border-primary px-2.5 py-0.5 text-xs font-bold uppercase tracking-widest text-primary">
                  APPROVED
                </span>
              ) : (
                <span className="rounded-[4px] border border-warning/40 bg-warning/5 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-warning">
                  PROPOSAL
                </span>
              )}
            </div>
            <h2
              id="transfer-slip-title"
              className="mt-1 font-serif text-2xl font-semibold text-ink"
            >
              {medicine.name} — {facility.name}
            </h2>
            <p className="mt-1 text-xs text-muted">
              A transfer is only a PROPOSAL until authorised staff approve it.
            </p>
          </div>

          <button
            type="button"
            onClick={closeDecision}
            aria-label="Close review slip"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] border border-rule bg-white text-ink hover:bg-sheet"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Slip Body */}
        <div className="flex-1 space-y-6 p-6">
          {decisionTarget.isDemoGuidance && !outcome && (
            <div
              role="note"
              className="rounded-[6px] border border-primary/40 bg-primary/5 p-3.5 text-sm text-ink"
            >
              <strong>Demo step:</strong> Review the stock timeline, explanation, and safety checks
              below, then click <strong>Approve transfer</strong> to resolve the stockout.
            </div>
          )}

          {outcome && (
            <div role="status" className="rounded-[6px] border-2 border-primary bg-primary/5 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold uppercase tracking-wider text-primary">APPROVED</p>
                <span className="text-xs font-semibold text-primary tabular-nums">
                  {outcome.beforeDays}d → {outcome.afterDays}d left
                </span>
              </div>
              <p className="mt-1.5 text-sm text-ink">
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
            <div className="flex items-baseline justify-between border-b border-rule pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Current Stock Position
                </p>
                <p className="mt-0.5 text-sm text-ink tabular-nums">
                  <strong>
                    {forecast.currentStock} {medicine.unit}
                  </strong>{' '}
                  on hand · {forecast.projectedDailyDemand} {medicine.unit}/day usage
                </p>
              </div>
              <div className="text-right">
                <span
                  className={`font-serif text-3xl font-bold tabular-nums ${
                    forecast.daysOfCover <= STOCKOUT_CRITICAL_DAYS
                      ? 'text-urgent'
                      : forecast.daysOfCover <= LOW_STOCK_DAYS
                        ? 'text-warning'
                        : 'text-primary'
                  }`}
                >
                  {daysRounded}d
                </span>
                <span className="block text-xs text-muted">days left</span>
              </div>
            </div>

            <FourteenDayTimeline
              forecast={forecast}
              transitDays={outcome ? outcome.transitDays : (transferRec?.transitDays ?? null)}
              approved={Boolean(outcome)}
            />
          </section>

          {/* Why / Affected / Risk if ignored */}
          <section className="space-y-2 border-b border-rule pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Why &amp; Risk Assessment
              </h3>
              {explanation && (
                <span className="text-xs font-medium text-muted">
                  {explanation.source === 'gemini'
                    ? 'Explained by Gemini AI'
                    : 'Rule-based explanation'}
                </span>
              )}
            </div>
            {loadingExplain && !explanation ? (
              <p className="text-sm text-muted">Preparing explanation...</p>
            ) : explanation ? (
              <div className="space-y-2 text-sm text-ink">
                <p>
                  {explanation.cause} {explanation.action}
                </p>
                <p className="text-muted">
                  <strong className="text-ink">Affected facilities:</strong>{' '}
                  {explanation.affectedFacilities.join(', ')}
                </p>
                <p className="text-urgent">
                  <strong>Risk if ignored:</strong> {explanation.riskIfIgnored}
                </p>
              </div>
            ) : null}
          </section>

          {!outcome && (
            <TransferProposalSection
              transferRec={transferRec}
              procurementRec={procurementRec}
              fromFac={fromFac}
              toFac={toFac}
              medicine={medicine}
              expiryDateLabel={sourceBatch?.expiryDate}
            />
          )}
        </div>

        {/* Slip Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule bg-sheet px-6 py-4">
          {!outcome && transferRec ? (
            <>
              <button
                type="button"
                onClick={() => approveTransfer(transferRec.id)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[6px] bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0b473b]"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Approve transfer</span>
              </button>
              <button
                type="button"
                onClick={() => rejectTransfer(transferRec.id)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-rule bg-white px-5 py-2.5 text-sm font-semibold text-ink hover:bg-sheet"
              >
                Reject
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={closeDecision}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[6px] bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0b473b]"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
