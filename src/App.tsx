import React, { Suspense, lazy } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { ReviewSlipDrawer } from './components/ReviewSlipDrawer';
import { SupplyProvider, useSupply, type NavTab } from './state/SupplyContext';

const TodayScreen = lazy(() =>
  import('./screens/TodayScreen').then((m) => ({ default: m.TodayScreen })),
);
const StockScreen = lazy(() =>
  import('./screens/StockScreen').then((m) => ({ default: m.StockScreen })),
);
const OrdersScreen = lazy(() =>
  import('./screens/OrdersScreen').then((m) => ({ default: m.OrdersScreen })),
);
const HistoryScreen = lazy(() =>
  import('./screens/HistoryScreen').then((m) => ({ default: m.HistoryScreen })),
);

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'stock', label: 'Stock' },
  { id: 'orders', label: 'Orders' },
  { id: 'history', label: 'History' },
];

const AppShell: React.FC = () => {
  const { activeTab, setActiveTab, runDemoFlow, resetDemo, liveAnnouncement } = useSupply();

  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#1C211E]">
      <a
        href="#main-content"
        className="sr-only-focusable fixed left-3 top-3 z-50 rounded-[6px] bg-[#0F5C4D] px-3 py-2 text-sm font-semibold text-white"
      >
        Skip to main content
      </a>

      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      <header className="border-b border-[#DDD8CC] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-serif text-xl font-bold tracking-tight text-[#1C211E]">
              MediBridge
            </span>
            <span className="rounded-[6px] border border-[#DDD8CC] bg-[#F6F4EE] px-2.5 py-0.5 text-xs font-medium text-[#57605B]">
              Simulated data
            </span>
          </div>

          <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[44px] rounded-[6px] px-3.5 py-2 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-[#0F5C4D]/10 text-[#0F5C4D]'
                      : 'text-[#57605B] hover:bg-[#F6F4EE] hover:text-[#1C211E]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetDemo}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#DDD8CC] bg-white px-3.5 py-2 text-sm font-semibold text-[#1C211E] hover:bg-[#F6F4EE]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset demo</span>
            </button>
            <button
              type="button"
              onClick={runDemoFlow}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#0F5C4D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0b473b]"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Run demo</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Suspense
          fallback={
            <div className="rounded-[6px] border border-[#DDD8CC] bg-white p-8 text-center text-sm text-[#57605B]">
              Loading ledger...
            </div>
          }
        >
          {activeTab === 'today' && <TodayScreen />}
          {activeTab === 'stock' && <StockScreen />}
          {activeTab === 'orders' && <OrdersScreen />}
          {activeTab === 'history' && <HistoryScreen />}
        </Suspense>
      </main>

      <ReviewSlipDrawer />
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
