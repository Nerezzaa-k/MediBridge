import React, { Suspense, lazy, useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  BarChart3,
  LayoutDashboard,
  Menu,
  Package,
  Play,
  Settings,
  ShieldPlus,
  ShoppingCart,
  X,
} from 'lucide-react';
import { SupplyProvider, useSupply, type NavTab } from './state/SupplyContext';

const DashboardScreen = lazy(() =>
  import('./screens/DashboardScreen').then((m) => ({ default: m.DashboardScreen })),
);
const InventoryScreen = lazy(() =>
  import('./screens/InventoryScreen').then((m) => ({ default: m.InventoryScreen })),
);
const PredictionsScreen = lazy(() =>
  import('./screens/PredictionsScreen').then((m) => ({ default: m.PredictionsScreen })),
);
const RedistributionScreen = lazy(() =>
  import('./screens/RedistributionScreen').then((m) => ({ default: m.RedistributionScreen })),
);
const ProcurementScreen = lazy(() =>
  import('./screens/ProcurementScreen').then((m) => ({ default: m.ProcurementScreen })),
);
const ReportsScreen = lazy(() =>
  import('./screens/ReportsScreen').then((m) => ({ default: m.ReportsScreen })),
);
const SettingsScreen = lazy(() =>
  import('./screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })),
);

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />,
  },
  { id: 'inventory', label: 'Inventory', icon: <Package className="h-4 w-4" aria-hidden="true" /> },
  {
    id: 'predictions',
    label: 'Predictions',
    icon: <Activity className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'redistribution',
    label: 'Redistribution',
    icon: <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: 'procurement',
    label: 'Procurement',
    icon: <ShoppingCart className="h-4 w-4" aria-hidden="true" />,
  },
  { id: 'reports', label: 'Reports', icon: <BarChart3 className="h-4 w-4" aria-hidden="true" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" aria-hidden="true" /> },
];

const AppShell: React.FC = () => {
  const { activeTab, setActiveTab, runDemoFlow, liveAnnouncement, engine } = useSupply();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleNavClick = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      <a
        href="#main-content"
        className="sr-only-focusable fixed left-3 top-3 z-50 rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white"
      >
        Skip to main content
      </a>

      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside
          aria-label="Primary navigation"
          className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-slate-800 bg-navy-900 transition-transform duration-200 lg:static lg:translate-x-0 ${
            mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
                <ShieldPlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <span className="text-base font-bold tracking-tight text-slate-50">MediBridge</span>
                <span className="block text-[10px] font-medium uppercase tracking-wider text-sky-400">
                  Supply Intelligence
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-navy-800 hover:text-slate-100 lg:hidden"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <nav className="space-y-1 p-3">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/40'
                      : 'text-slate-300 hover:bg-navy-800 hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'redistribution' && engine.kpis.suggestedTransfersCount > 0 && (
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                      {engine.kpis.suggestedTransfersCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto border-t border-slate-800 p-4">
            <p className="text-xs text-slate-400">
              Dataset: <span className="font-semibold text-slate-200">Simulated data</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              5 facilities · 24 medicines · 90d history
            </p>
          </div>
        </aside>

        {/* Mobile backdrop */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/60 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Main content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-navy-900/95 px-4 py-3 backdrop-blur sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-lg border border-slate-700 bg-navy-950 p-2 text-slate-300 hover:text-white lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <div>
                <h1 className="text-base font-semibold text-slate-50 sm:text-lg">
                  Preventing medicine stockouts before they happen
                </h1>
                <p className="text-xs text-slate-400">
                  Simulated data · Real-time FEFO expiry &amp; network redistribution engine
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="hidden rounded-full border border-slate-700 bg-navy-950 px-2.5 py-1 text-xs font-medium text-slate-300 sm:inline-block">
                Simulated data
              </span>
              <button
                type="button"
                onClick={runDemoFlow}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Run demo</span>
              </button>
            </div>
          </header>

          <main id="main-content" className="flex-1 p-4 sm:p-6">
            <Suspense
              fallback={
                <div className="rounded-xl border border-slate-800 bg-navy-900 p-8 text-center text-sm text-slate-400">
                  Loading view...
                </div>
              }
            >
              {activeTab === 'dashboard' && <DashboardScreen />}
              {activeTab === 'inventory' && <InventoryScreen />}
              {activeTab === 'predictions' && <PredictionsScreen />}
              {activeTab === 'redistribution' && <RedistributionScreen />}
              {activeTab === 'procurement' && <ProcurementScreen />}
              {activeTab === 'reports' && <ReportsScreen />}
              {activeTab === 'settings' && <SettingsScreen />}
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  );
};

export function App() {
  return (
    <SupplyProvider>
      <AppShell />
    </SupplyProvider>
  );
}

export default App;
