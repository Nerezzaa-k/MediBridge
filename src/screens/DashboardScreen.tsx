import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Eye,
  Package,
  Sparkles,
  Zap,
} from 'lucide-react';
import { ForecastChart } from '../components/ForecastChart';
import { NetworkMap } from '../components/NetworkMap';
import { StatusBadge } from '../components/StatusBadge';
import { keyFor } from '../domain/redistribution';
import { useSupply } from '../state/SupplyContext';

export const DashboardScreen: React.FC = () => {
  const {
    facilities,
    medicines,
    engine,
    settings,
    selectedFacilityId,
    setSelectedFacilityId,
    selectedMedicineId,
    setSelectedMedicineId,
    setActiveTab,
    approveTransfer,
    demoBanner,
  } = useSupply();

  const selectedFacility = facilities.find((f) => f.id === selectedFacilityId) ?? facilities[0];
  const selectedMedicine = medicines.find((m) => m.id === selectedMedicineId) ?? medicines[0];
  const currentForecast =
    selectedFacility && selectedMedicine
      ? engine.forecasts.get(keyFor(selectedFacility.id, selectedMedicine.id))
      : undefined;

  const topRecommendations = engine.redistributions.slice(0, 4);

  return (
    <div className="space-y-6">
      {demoBanner.active && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
            <div>
              <p className="font-semibold text-emerald-100">Guided Demo Executed</p>
              <p className="text-emerald-200/90">{demoBanner.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className="shrink-0 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/30"
          >
            View Impact Report
          </button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <section
        aria-label="Key supply chain indicators"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-800 bg-navy-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Medicines Tracked
            </span>
            <Package className="h-4 w-4 text-sky-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-50">{engine.kpis.medicinesTracked}</p>
          <p className="mt-1 text-xs text-slate-400">
            Across {facilities.length} regional facilities
          </p>
        </div>

        <div className="rounded-xl border border-rose-500/30 bg-navy-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-rose-300">
              At Risk Within 7 Days
            </span>
            <AlertTriangle className="h-4 w-4 text-rose-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-rose-300">{engine.kpis.atRiskWithin7Days}</p>
          <p className="mt-1 text-xs text-slate-400">Facility-medicine pairs below 7d cover</p>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-navy-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-amber-300">
              Expiring Within 30 Days
            </span>
            <Clock className="h-4 w-4 text-amber-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-amber-300">
            {engine.kpis.expiringWithin30DaysUnits}
          </p>
          <p className="mt-1 text-xs text-slate-400">Units in near-expiry FEFO batches</p>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-navy-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-emerald-300">
              Suggested Transfers
            </span>
            <ArrowRightLeft className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-3xl font-bold text-emerald-300">
            {engine.kpis.suggestedTransfersCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">Constraint-verified redistributions</p>
        </div>
      </section>

      {/* Middle Row: Chart | Network Map | AI Recommendations */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Stockout Forecast Line Chart */}
        <div className="flex flex-col rounded-xl border border-slate-800 bg-navy-900 p-5 xl:col-span-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                <Activity className="h-4 w-4 text-sky-400" aria-hidden="true" />
                <span>Stockout Forecast ({settings.forecastWindowDays}d)</span>
              </h2>
              <p className="text-xs text-slate-400">Weighted moving average + trend</p>
            </div>
            {currentForecast && (
              <StatusBadge
                variant={
                  currentForecast.status === 'stockout'
                    ? 'stockout'
                    : currentForecast.status === 'low'
                      ? 'low'
                      : 'surplus'
                }
                label={
                  currentForecast.status === 'stockout'
                    ? `Stockout risk (${currentForecast.daysOfCover}d)`
                    : currentForecast.status === 'low'
                      ? `Low (${currentForecast.daysOfCover}d)`
                      : `Healthy (${currentForecast.daysOfCover}d)`
                }
              />
            )}
          </div>

          <div className="mb-3 grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-300">
              <span className="mb-1 block text-slate-400">Facility</span>
              <select
                value={selectedFacilityId}
                onChange={(e) => setSelectedFacilityId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-navy-950 px-2.5 py-1.5 text-xs text-slate-100"
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.code}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-300">
              <span className="mb-1 block text-slate-400">Medicine</span>
              <select
                value={selectedMedicineId}
                onChange={(e) => setSelectedMedicineId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-navy-950 px-2.5 py-1.5 text-xs text-slate-100"
              >
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <ForecastChart
            forecast={currentForecast}
            facilityName={selectedFacility?.code ?? ''}
            medicineName={selectedMedicine?.name ?? ''}
            safetyStockDays={settings.safetyStockDays}
          />
        </div>

        {/* Facility Network Map */}
        <div className="flex flex-col rounded-xl border border-slate-800 bg-navy-900 p-5 xl:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Facility Network Map</h2>
              <p className="text-xs text-slate-400">
                {selectedMedicine?.name} · Click node to inspect
              </p>
            </div>
          </div>

          <NetworkMap
            facilities={facilities}
            selectedMedicineId={selectedMedicineId}
            selectedFacilityId={selectedFacilityId}
            onSelectFacility={setSelectedFacilityId}
            forecasts={engine.forecasts}
            expiries={engine.expiries}
            redistributions={engine.redistributions}
          />
        </div>

        {/* AI Recommendations */}
        <div className="flex flex-col rounded-xl border border-slate-800 bg-navy-900 p-5 xl:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
                <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
                <span>Actionable Recommendations</span>
              </h2>
              <p className="text-xs text-slate-400">
                Prioritized by stockout urgency &amp; expiry rescue
              </p>
            </div>
          </div>

          <div className="flex-1 space-y-3">
            {topRecommendations.length === 0 ? (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
                <p className="font-medium">All network transfer risks resolved.</p>
                <p className="mt-1 text-xs text-emerald-300/80">
                  Check Procurement for upcoming supplier restock orders.
                </p>
              </div>
            ) : (
              topRecommendations.map((rec) => {
                const med = medicines.find((m) => m.id === rec.medicineId);
                const fromFac = facilities.find((f) => f.id === rec.fromFacilityId);
                const toFac = facilities.find((f) => f.id === rec.toFacilityId);

                return (
                  <article
                    key={rec.id}
                    className="rounded-lg border border-slate-800 bg-navy-950/70 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-100">
                          {med?.name ?? rec.medicineId}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-300">
                          {fromFac?.code} → {toFac?.code} ·{' '}
                          <span className="font-semibold text-emerald-300">
                            {rec.quantity} {med?.unit ?? 'units'}
                          </span>{' '}
                          ({rec.transitDays}d transit)
                        </p>
                      </div>
                      <StatusBadge
                        variant={rec.unitsSavedFromExpiry > 0 ? 'expiry' : 'surplus'}
                        label={
                          rec.unitsSavedFromExpiry > 0
                            ? `Saves ${rec.unitsSavedFromExpiry}u`
                            : `+${rec.recipientAfterDaysOfCover}d`
                        }
                      />
                    </div>

                    <p className="mt-2 text-xs text-slate-400">{rec.reason}</p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => approveTransfer(rec.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-500"
                      >
                        <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Take Action</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMedicineId(rec.medicineId);
                          setSelectedFacilityId(rec.toFacilityId);
                          setActiveTab('redistribution');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-navy-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-slate-600"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Plan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMedicineId(rec.medicineId);
                          setSelectedFacilityId(rec.toFacilityId);
                          setActiveTab('predictions');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-navy-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-slate-600"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Review</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
