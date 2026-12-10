import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Sparkles, Terminal } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ForecastChart } from '../components/ForecastChart';
import { StatusBadge } from '../components/StatusBadge';
import { keyFor } from '../domain/redistribution';
import type { ExplainFacts, ExplainResponse } from '../domain/types';
import { fetchSupplyExplanation } from '../services/explainClient';
import { useSupply } from '../state/SupplyContext';

export const PredictionsScreen: React.FC = () => {
  const {
    facilities,
    medicines,
    consumption,
    engine,
    settings,
    selectedFacilityId,
    setSelectedFacilityId,
    selectedMedicineId,
    setSelectedMedicineId,
  } = useSupply();

  const facility = facilities.find((f) => f.id === selectedFacilityId) ?? facilities[0];
  const medicine = medicines.find((m) => m.id === selectedMedicineId) ?? medicines[0];
  const forecast =
    facility && medicine ? engine.forecasts.get(keyFor(facility.id, medicine.id)) : undefined;

  const historySeries = useMemo(() => {
    const rec = consumption.find(
      (c) => c.facilityId === facility?.id && c.medicineId === medicine?.id,
    );
    if (!rec) return [];
    return rec.dailyHistory.slice(-30).map((val, idx) => ({
      day: `-${30 - idx}d`,
      consumption: val,
    }));
  }, [consumption, facility?.id, medicine?.id]);

  const [explanation, setExplanation] = useState<ExplainResponse | null>(null);
  const [loadingExplain, setLoadingExplain] = useState(false);

  const facts: ExplainFacts | null = useMemo(() => {
    if (!facility || !medicine || !forecast) return null;
    const matchingTransfer = engine.redistributions.find(
      (r) => r.medicineId === medicine.id && r.toFacilityId === facility.id,
    );
    const fromFac = matchingTransfer
      ? facilities.find((f) => f.id === matchingTransfer.fromFacilityId)
      : undefined;

    let expiringUnitsAtNetwork = 0;
    for (const f of facilities) {
      const exp = engine.expiries.get(keyFor(f.id, medicine.id));
      expiringUnitsAtNetwork += exp?.totalUnitsAtRisk ?? 0;
    }

    return {
      facilityName: facility.code,
      medicineName: medicine.name,
      currentStock: forecast.currentStock,
      projectedDailyDemand: forecast.projectedDailyDemand,
      daysOfCover: forecast.daysOfCover,
      stockoutDate: forecast.stockoutDate,
      expiringUnitsAtNetwork,
      suggestedTransfer:
        matchingTransfer && fromFac
          ? {
              fromFacilityName: fromFac.code,
              toFacilityName: facility.code,
              quantity: matchingTransfer.quantity,
              transitDays: matchingTransfer.transitDays,
              recipientAfterDaysOfCover: matchingTransfer.recipientAfterDaysOfCover,
            }
          : undefined,
    };
  }, [facility, medicine, forecast, engine.redistributions, engine.expiries, facilities]);

  const loadExplanation = async () => {
    if (!facts) return;
    setLoadingExplain(true);
    const res = await fetchSupplyExplanation(facts);
    setExplanation(res);
    setLoadingExplain(false);
  };

  useEffect(() => {
    void loadExplanation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFacilityId, selectedMedicineId, forecast?.currentStock]);

  return (
    <div className="space-y-6">
      {/* Selector bar */}
      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-800 bg-navy-900 p-4">
        <label className="min-w-[200px] flex-1 text-xs text-slate-300">
          <span className="mb-1 block text-slate-400">Facility</span>
          <select
            value={selectedFacilityId}
            onChange={(e) => setSelectedFacilityId(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
          >
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-[220px] flex-1 text-xs text-slate-300">
          <span className="mb-1 block text-slate-400">Medicine</span>
          <select
            value={selectedMedicineId}
            onChange={(e) => setSelectedMedicineId(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
          >
            {medicines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        {forecast && (
          <div className="flex items-center gap-3">
            <StatusBadge
              variant={
                forecast.status === 'stockout'
                  ? 'stockout'
                  : forecast.status === 'low'
                    ? 'low'
                    : 'surplus'
              }
              label={`${forecast.daysOfCover}d cover · ${forecast.confidence} confidence`}
            />
          </div>
        )}
      </div>

      {/* History + Projection charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800 bg-navy-900 p-5">
          <h2 className="text-base font-semibold text-slate-100">30-Day Consumption History</h2>
          <p className="mb-3 text-xs text-slate-400">
            WMA: {forecast?.weightedDailyDemand ?? 0}/day · Trend:{' '}
            {(forecast?.dailyTrend ?? 0) >= 0 ? '+' : ''}
            {forecast?.dailyTrend ?? 0}/day · σ = {forecast?.demandStdDev ?? 0}
          </p>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historySeries} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} width={36} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1324',
                    borderColor: '#334155',
                    borderRadius: '0.5rem',
                    color: '#f1f5f9',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="consumption"
                  stroke="#a855f7"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-navy-900 p-5">
          <h2 className="text-base font-semibold text-slate-100">
            {settings.forecastWindowDays}-Day Stock Projection
          </h2>
          <p className="mb-3 text-xs text-slate-400">
            Current stock: {forecast?.currentStock ?? 0} {medicine?.unit ?? 'units'} · Projected
            demand: {forecast?.projectedDailyDemand ?? 0}/day
          </p>
          <ForecastChart
            forecast={forecast}
            facilityName={facility?.code ?? ''}
            medicineName={medicine?.name ?? ''}
            safetyStockDays={settings.safetyStockDays}
          />
        </section>
      </div>

      {/* AI Explanation Card */}
      <section className="rounded-xl border border-slate-800 bg-navy-900 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-sky-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-100">
              Supply Intelligence Explanation
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {explanation && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-navy-950 px-2.5 py-0.5 text-xs text-slate-300">
                <Terminal className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                {explanation.source === 'gemini'
                  ? 'Gemini AI (grounded in computed facts)'
                  : 'Rule-based explanation (fallback)'}
              </span>
            )}
            <button
              type="button"
              onClick={() => void loadExplanation()}
              disabled={loadingExplain}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-navy-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingExplain ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {explanation ? (
          <dl className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-navy-950/60 p-3.5">
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Root Cause
              </dt>
              <dd className="mt-1 text-sm text-slate-100">{explanation.cause}</dd>
            </div>
            <div className="rounded-lg border border-slate-800 bg-navy-950/60 p-3.5">
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Recommended Action
              </dt>
              <dd className="mt-1 text-sm text-emerald-200">{explanation.action}</dd>
            </div>
            <div className="rounded-lg border border-slate-800 bg-navy-950/60 p-3.5">
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Affected Facilities
              </dt>
              <dd className="mt-1 text-sm text-slate-200">
                {explanation.affectedFacilities.join(', ')}
              </dd>
            </div>
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3.5">
              <dt className="text-xs font-semibold uppercase tracking-wider text-rose-300">
                Risk If Ignored
              </dt>
              <dd className="mt-1 text-sm text-rose-200">{explanation.riskIfIgnored}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-slate-400">Generating explanation from computed metrics...</p>
        )}
      </section>
    </div>
  );
};
