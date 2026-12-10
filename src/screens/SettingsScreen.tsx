import React from 'react';
import { RotateCcw, Sliders } from 'lucide-react';
import { useSupply } from '../state/SupplyContext';

export const SettingsScreen: React.FC = () => {
  const { settings, updateSettings, resetDemo } = useSupply();

  return (
    <div className="max-w-2xl space-y-6">
      <section className="rounded-xl border border-slate-800 bg-navy-900 p-6">
        <div className="mb-5 flex items-center gap-2">
          <Sliders className="h-5 w-5 text-sky-400" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-100">
            Forecast &amp; Policy Parameters
          </h2>
        </div>

        <div className="space-y-6">
          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="forecast-window" className="font-medium text-slate-200">
                Forecast Window
              </label>
              <span className="font-mono text-sky-300">{settings.forecastWindowDays} days</span>
            </div>
            <input
              id="forecast-window"
              type="range"
              min={7}
              max={30}
              step={1}
              value={settings.forecastWindowDays}
              onChange={(e) => updateSettings({ forecastWindowDays: Number(e.target.value) })}
              className="mt-2 w-full accent-sky-500"
            />
            <p className="mt-1 text-xs text-slate-400">
              Horizon used for stockout projection charts (default: 14 days).
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="safety-stock" className="font-medium text-slate-200">
                Safety Stock Policy
              </label>
              <span className="font-mono text-sky-300">{settings.safetyStockDays} days</span>
            </div>
            <input
              id="safety-stock"
              type="range"
              min={3}
              max={14}
              step={1}
              value={settings.safetyStockDays}
              onChange={(e) => updateSettings({ safetyStockDays: Number(e.target.value) })}
              className="mt-2 w-full accent-sky-500"
            />
            <p className="mt-1 text-xs text-slate-400">
              Minimum days of cover a donor must retain and recipients target (default: 7 days).
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="demand-surge" className="font-medium text-slate-200">
                Demand Surge Multiplier
              </label>
              <span className="font-mono text-sky-300">
                {settings.demandSurgeMultiplier.toFixed(2)}x
              </span>
            </div>
            <input
              id="demand-surge"
              type="range"
              min={0.7}
              max={2.0}
              step={0.05}
              value={settings.demandSurgeMultiplier}
              onChange={(e) => updateSettings({ demandSurgeMultiplier: Number(e.target.value) })}
              className="mt-2 w-full accent-sky-500"
            />
            <p className="mt-1 text-xs text-slate-400">
              Stress-test seasonal outbreaks or sudden demand spikes across all facilities.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-navy-900 p-6">
        <h2 className="text-base font-semibold text-slate-100">Reset Simulation</h2>
        <p className="mt-1 text-xs text-slate-400">
          Restore all 5 facilities, 24 medicines, batches, and policy sliders to the initial
          simulated baseline (Facility A: 5u, Facility B: 100u, Facility C: 20u).
        </p>
        <button
          type="button"
          onClick={resetDemo}
          className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-sm font-semibold text-rose-200 hover:bg-rose-500/25"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Reset demo</span>
        </button>
      </section>
    </div>
  );
};
