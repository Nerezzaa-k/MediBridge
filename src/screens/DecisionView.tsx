import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  ShoppingCart,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { ForecastChart } from '../components/ForecastChart';
import { StatusBadge } from '../components/StatusBadge';
import { keyFor } from '../domain/redistribution';
import type { ExplainFacts, ExplainResponse } from '../domain/types';
import { fetchSupplyExplanation } from '../services/explainClient';
import { useSupply } from '../state/SupplyContext';

export const DecisionView: React.FC = () => {
  const {
    facilities,
    medicines,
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
  const expiry =
    facility && medicine ? engine.expiries.get(keyFor(facility.id, medicine.id)) : undefined;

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
      facilityName: facility.name,
      medicineName: medicine.name,
      currentStock: forecast.currentStock,
      projectedDailyDemand: forecast.projectedDailyDemand,
      daysOfCover: forecast.daysOfCover,
      stockoutDate: forecast.stockoutDate,
      expiringUnitsAtNetwork,
      suggestedTransfer:
        transferRec && donor && recipient
          ? {
              fromFacilityName: donor.name,
              toFacilityName: recipient.name,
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
    <div className="mx-auto max-w-3xl space-y-6">
      <button
        type="button"
        onClick={closeDecision}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Today</span>
      </button>

      {/* Success state after approval */}
      {outcome && (
        <section
          role="status"
          className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-700" aria-hidden="true" />
            <div className="space-y-2">
              <h2 className="text-xl font-semibold text-emerald-950">
                {outcome.isDemo ? 'Demo complete: Transfer approved' : 'Transfer approved'}
              </h2>
              <p className="text-base text-emerald-900">
                Moving{' '}
                <strong>
                  {outcome.quantity} {outcome.unit}
                </strong>{' '}
                of <strong>{medicine.name}</strong> from <strong>{outcome.fromName}</strong> to{' '}
                <strong>{outcome.toName}</strong>.
              </p>
              <p className="text-base font-medium text-emerald-800">
                What changed: Days of stock left at {outcome.toName} increased from{' '}
                <span className="line-through">{outcome.beforeDays} days</span> to{' '}
                <span className="font-bold">{outcome.afterDays} days</span>
                {outcome.unitsSaved > 0
                  ? `, and ${outcome.unitsSaved} ${outcome.unit} were saved from expiring unused.`
                  : '.'}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={closeDecision}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-base font-semibold text-white hover:bg-teal-800"
                >
                  <span>Done — Return to Today</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* STEP 1: PROBLEM */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wider text-slate-500">1. Problem</p>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              {medicine.name} at {facility.name}
            </h2>
            <p className="mt-1 text-base text-slate-600">
              Current stock:{' '}
              <strong>
                {forecast.currentStock} {medicine.unit}
              </strong>
              {expiry && expiry.totalUnitsAtRisk > 0
                ? ` · ${expiry.totalUnitsAtRisk} ${medicine.unit} at risk of expiring unused`
                : ''}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p
              className={`text-4xl font-bold ${
                forecast.daysOfCover <= 5
                  ? 'text-rose-700'
                  : forecast.daysOfCover <= 10
                    ? 'text-amber-700'
                    : 'text-teal-700'
              }`}
            >
              {daysRounded} {daysRounded === 1 ? 'day' : 'days'}
            </p>
            <p className="text-sm font-medium text-slate-600">of stock left</p>
          </div>
        </div>
      </section>

      {/* STEP 2: WHY */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold uppercase tracking-wider text-slate-500">2. Why</p>
          {explanation && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              {explanation.source === 'gemini' ? 'AI summary (Gemini)' : 'Rule-based summary'}
            </span>
          )}
        </div>

        <ForecastChart
          forecast={forecast}
          facilityName={facility.name}
          medicineName={medicine.name}
        />

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          {loadingExplain && !explanation ? (
            <p className="text-base text-slate-600">Summarizing computed forecast...</p>
          ) : explanation ? (
            <p className="text-base text-slate-800">
              {explanation.cause} {explanation.riskIfIgnored}
            </p>
          ) : null}
        </div>

        <details className="mt-3 text-sm text-slate-600">
          <summary className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-teal-800">
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            <span>How is this calculated?</span>
          </summary>
          <p className="mt-2 rounded-lg bg-slate-50 p-3 text-slate-700">
            Daily demand ({forecast.projectedDailyDemand} {medicine.unit}/day) combines a 14-day
            weighted moving average ({forecast.weightedDailyDemand}/day) with the 21-day trend. Days
            of stock left equals current stock divided by daily demand.
          </p>
        </details>
      </section>

      {/* STEP 3: FIX */}
      {!outcome && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-wider text-slate-500">3. Fix</p>

          {transferRec && fromFac && toFac ? (
            <div className="mt-4 space-y-5">
              {/* From -> To Graphic */}
              <div className="flex flex-col items-center justify-between gap-4 rounded-xl border border-teal-200 bg-teal-50/60 p-5 sm:flex-row">
                <div className="text-center sm:text-left">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    From
                  </p>
                  <p className="text-lg font-bold text-slate-900">{fromFac.name}</p>
                  <p className="text-sm text-slate-600">
                    {transferRec.donorBeforeDaysOfCover}d → {transferRec.donorAfterDaysOfCover}d
                    stock left
                  </p>
                </div>

                <div className="flex flex-col items-center gap-1">
                  <span className="rounded-full bg-teal-700 px-3.5 py-1 text-sm font-bold text-white">
                    {transferRec.quantity} {medicine.unit}
                  </span>
                  <div className="flex items-center gap-1 text-sm font-medium text-teal-900">
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                    <span>{transferRec.transitDays}d travel</span>
                  </div>
                </div>

                <div className="text-center sm:text-right">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    To
                  </p>
                  <p className="text-lg font-bold text-slate-900">{toFac.name}</p>
                  <p className="text-sm font-semibold text-teal-800">
                    {transferRec.recipientBeforeDaysOfCover}d →{' '}
                    {transferRec.recipientAfterDaysOfCover}d stock left
                  </p>
                </div>
              </div>

              {/* Safety checks as ticks */}
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Safety checks</h3>
                <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {transferRec.constraints.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-semibold text-slate-900">{c.label}</p>
                        <p className="text-xs text-slate-600">{c.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : procurementRec ? (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-5">
              <div className="flex items-start gap-3">
                <ShoppingCart
                  className="mt-0.5 h-6 w-6 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-lg font-semibold text-slate-900">
                    No clinic transfer available — place a supplier order
                  </p>
                  <p className="text-base text-slate-700">
                    Order{' '}
                    <strong>
                      {procurementRec.recommendedOrderQty} {medicine.unit}
                    </strong>{' '}
                    by <strong>{procurementRec.orderByDate}</strong> (supplier lead time:{' '}
                    {procurementRec.leadTimeDays} days).
                  </p>
                  <p className="text-sm text-slate-600">
                    Estimated cost: ${procurementRec.estimatedCostUsd.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
              <StatusBadge variant="ok" label="No transfer needed right now" />
              <p className="mt-2 text-base text-slate-700">
                Use earliest-expiring batches first during regular dispensing.
              </p>
            </div>
          )}
        </section>
      )}

      {/* STEP 4: DECIDE */}
      {!outcome && transferRec && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-wider text-slate-500">4. Decide</p>
          <p className="mt-1 text-base text-slate-700">
            Approving immediately updates stock levels at both clinics and your Order List.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => approveTransfer(transferRec.id)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <span>Approve transfer</span>
            </button>
            <button
              type="button"
              onClick={() => rejectTransfer(transferRec.id)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-base font-semibold text-slate-700 hover:bg-slate-50"
            >
              <XCircle className="h-5 w-5 text-slate-500" aria-hidden="true" />
              <span>Reject</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
