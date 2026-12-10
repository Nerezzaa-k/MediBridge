import React, { Suspense, lazy } from 'react';
import { Play, ShieldPlus } from 'lucide-react';
import { SupplyProvider, useSupply, type NavTab } from './state/SupplyContext';

const TodayScreen = lazy(() =>
  import('./screens/TodayScreen').then((m) => ({ default: m.TodayScreen })),
);
const DecisionView = lazy(() =>
  import('./screens/DecisionView').then((m) => ({ default: m.DecisionView })),
);
const AllStockScreen = lazy(() =>
  import('./screens/AllStockScreen').then((m) => ({ default: m.AllStockScreen })),
);
const OrderListScreen = lazy(() =>
  import('./screens/OrderListScreen').then((m) => ({ default: m.OrderListScreen })),
);

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'stock', label: 'All Stock' },
  { id: 'orders', label: 'Order List' },
];

const AppShell: React.FC = () => {
  const { activeTab, setActiveTab, decisionTarget, runDemoFlow, liveAnnouncement } = useSupply();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only-focusable fixed left-3 top-3 z-50 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white"
      >
        Skip to main content
      </a>

      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <ShieldPlus className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">MediBridge</span>
              <span className="ml-2 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                Simulated data
              </span>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id && !decisionTarget;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-teal-50 text-teal-800 ring-1 ring-teal-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={runDemoFlow}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>Run demo</span>
          </button>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-base text-slate-500">
              Loading...
            </div>
          }
        >
          {decisionTarget ? (
            <DecisionView />
          ) : activeTab === 'today' ? (
            <TodayScreen />
          ) : activeTab === 'stock' ? (
            <AllStockScreen />
          ) : (
            <OrderListScreen />
          )}
        </Suspense>
      </main>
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
