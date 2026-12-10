import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  createSeedData,
  DEFAULT_SETTINGS,
  FACILITIES,
  MEDICINES,
  SIMULATED_AS_OF_DATE,
  TRANSPORT_ROUTES,
} from '../data/seed';
import { runSupplyEngine, type EngineSnapshot } from '../domain/engine';
import type {
  ApprovedTransfer,
  AuditEntry,
  Batch,
  ConsumptionSeries,
  EngineSettings,
  Facility,
  Medicine,
  TransportRoute,
} from '../domain/types';

export type NavTab =
  | 'dashboard'
  | 'inventory'
  | 'predictions'
  | 'redistribution'
  | 'procurement'
  | 'reports'
  | 'settings';

export interface DemoBannerState {
  active: boolean;
  step: number;
  message: string;
}

interface SupplyContextValue {
  facilities: Facility[];
  medicines: Medicine[];
  routes: TransportRoute[];
  batches: Batch[];
  consumption: ConsumptionSeries[];
  settings: EngineSettings;
  approvedTransfers: ApprovedTransfer[];
  rejectedIds: Set<string>;
  auditLog: AuditEntry[];
  engine: EngineSnapshot;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedFacilityId: string;
  setSelectedFacilityId: (id: string) => void;
  selectedMedicineId: string;
  setSelectedMedicineId: (id: string) => void;
  demoBanner: DemoBannerState;
  approveTransfer: (recommendationId: string) => boolean;
  rejectTransfer: (recommendationId: string) => void;
  updateSettings: (partial: Partial<EngineSettings>) => void;
  resetDemo: () => void;
  runDemoFlow: () => void;
  liveAnnouncement: string;
}

const SupplyContext = createContext<SupplyContextValue | null>(null);

export const SupplyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSeed = useMemo(() => createSeedData(), []);

  const [batches, setBatches] = useState<Batch[]>(initialSeed.batches);
  const [consumption, setConsumption] = useState<ConsumptionSeries[]>(initialSeed.consumption);
  const [settings, setSettings] = useState<EngineSettings>(DEFAULT_SETTINGS);
  const [approvedTransfers, setApprovedTransfers] = useState<ApprovedTransfer[]>([]);
  const [rejectedIds, setRejectedIds] = useState<Set<string>>(() => new Set());
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([
    {
      id: 'audit-init',
      timestamp: `${SIMULATED_AS_OF_DATE}T08:00:00Z`,
      type: 'DATA_RESET',
      title: 'Simulated supply network initialized',
      detail: 'Loaded 5 facilities, 24 medicines, and 90 days of deterministic consumption.',
    },
  ]);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>('fac-a');
  const [selectedMedicineId, setSelectedMedicineId] = useState<string>('med-x');
  const [demoBanner, setDemoBanner] = useState<DemoBannerState>({
    active: false,
    step: 0,
    message: '',
  });
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  const engine = useMemo(
    () =>
      runSupplyEngine({
        facilities: FACILITIES,
        medicines: MEDICINES,
        batches,
        consumption,
        routes: TRANSPORT_ROUTES,
        settings,
        approvedTransfers,
        rejectedRecommendationIds: rejectedIds,
      }),
    [batches, consumption, settings, approvedTransfers, rejectedIds],
  );

  const approveTransfer = useCallback(
    (recommendationId: string): boolean => {
      const rec = engine.redistributions.find((r) => r.id === recommendationId);
      if (!rec) return false;

      const sourceBatch = batches.find((b) => b.id === rec.batchId);
      if (!sourceBatch || sourceBatch.quantity < rec.quantity) return false;

      const fromFac = FACILITIES.find((f) => f.id === rec.fromFacilityId);
      const toFac = FACILITIES.find((f) => f.id === rec.toFacilityId);
      const med = MEDICINES.find((m) => m.id === rec.medicineId);

      setBatches((prev) => {
        const updated = prev
          .map((b) =>
            b.id === rec.batchId ? { ...b, quantity: Math.max(0, b.quantity - rec.quantity) } : b,
          )
          .filter((b) => b.quantity > 0);

        updated.push({
          id: `batch-tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          facilityId: rec.toFacilityId,
          medicineId: rec.medicineId,
          lotNumber: `${rec.lotNumber}-TX`,
          quantity: rec.quantity,
          expiryDate: sourceBatch.expiryDate,
        });
        return updated;
      });

      const approved: ApprovedTransfer = {
        id: `app-${Date.now()}`,
        recommendationId: rec.id,
        medicineId: rec.medicineId,
        fromFacilityId: rec.fromFacilityId,
        toFacilityId: rec.toFacilityId,
        batchId: rec.batchId,
        quantity: rec.quantity,
        transitDays: rec.transitDays,
        approvedAt: new Date().toISOString(),
        unitsSavedFromExpiry: rec.unitsSavedFromExpiry,
        preventedStockout: rec.recipientBeforeDaysOfCover <= 7,
      };

      setApprovedTransfers((prev) => [approved, ...prev]);
      setAuditLog((prev) => [
        {
          id: `audit-${Date.now()}`,
          timestamp: new Date().toISOString(),
          type: 'TRANSFER_APPROVED',
          title: `Approved transfer: ${rec.quantity} ${med?.unit ?? 'units'} of ${med?.name ?? rec.medicineId}`,
          detail: `${fromFac?.code ?? rec.fromFacilityId} -> ${toFac?.code ?? rec.toFacilityId} (${rec.transitDays}d transit). Cover raised from ${rec.recipientBeforeDaysOfCover}d to ${rec.recipientAfterDaysOfCover}d.`,
        },
        ...prev,
      ]);

      setLiveAnnouncement(
        `Transfer approved: ${rec.quantity} units moved from ${fromFac?.code ?? rec.fromFacilityId} to ${toFac?.code ?? rec.toFacilityId}.`,
      );
      return true;
    },
    [batches, engine.redistributions],
  );

  const rejectTransfer = useCallback(
    (recommendationId: string) => {
      const rec = engine.redistributions.find((r) => r.id === recommendationId);
      setRejectedIds((prev) => new Set(prev).add(recommendationId));
      if (rec) {
        const med = MEDICINES.find((m) => m.id === rec.medicineId);
        setAuditLog((prev) => [
          {
            id: `audit-${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'TRANSFER_REJECTED',
            title: `Dismissed transfer for ${med?.name ?? rec.medicineId}`,
            detail: `Rejected ${rec.quantity} units from ${rec.fromFacilityId} to ${rec.toFacilityId}.`,
          },
          ...prev,
        ]);
        setLiveAnnouncement(`Transfer recommendation dismissed.`);
      }
    },
    [engine.redistributions],
  );

  const updateSettings = useCallback((partial: Partial<EngineSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
    setAuditLog((prev) => [
      {
        id: `audit-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'SETTINGS_CHANGED',
        title: 'Engine parameters updated',
        detail: `Updated: ${Object.entries(partial)
          .map(([k, v]) => `${k}=${v}`)
          .join(', ')}`,
      },
      ...prev,
    ]);
  }, []);

  const resetDemo = useCallback(() => {
    const fresh = createSeedData();
    setBatches(fresh.batches);
    setConsumption(fresh.consumption);
    setSettings(DEFAULT_SETTINGS);
    setApprovedTransfers([]);
    setRejectedIds(new Set());
    setSelectedFacilityId('fac-a');
    setSelectedMedicineId('med-x');
    setDemoBanner({ active: false, step: 0, message: '' });
    setAuditLog((prev) => [
      {
        id: `audit-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'DATA_RESET',
        title: 'Demo dataset reset',
        detail:
          'Restored baseline simulated inventory (Facility A: 5u, Facility B: 100u, Facility C: 20u).',
      },
      ...prev,
    ]);
    setLiveAnnouncement('Demo data reset to baseline.');
  }, []);

  const runDemoFlow = useCallback(() => {
    const fresh = createSeedData();
    const freshEngine = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches: fresh.batches,
      consumption: fresh.consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    const demoRec = freshEngine.redistributions.find(
      (r) => r.medicineId === 'med-x' && r.fromFacilityId === 'fac-b' && r.toFacilityId === 'fac-a',
    );

    setBatches(fresh.batches);
    setConsumption(fresh.consumption);
    setSettings(DEFAULT_SETTINGS);
    setRejectedIds(new Set());
    setSelectedFacilityId('fac-a');
    setSelectedMedicineId('med-x');
    setActiveTab('dashboard');

    if (!demoRec) {
      setDemoBanner({
        active: true,
        step: 1,
        message: 'Demo inspected Facility A stockout risk for Medicine X.',
      });
      return;
    }

    const sourceBatch = fresh.batches.find((b) => b.id === demoRec.batchId);
    if (sourceBatch) {
      const updatedBatches = fresh.batches
        .map((b) =>
          b.id === demoRec.batchId
            ? { ...b, quantity: Math.max(0, b.quantity - demoRec.quantity) }
            : b,
        )
        .filter((b) => b.quantity > 0);
      updatedBatches.push({
        id: `batch-demo-tx`,
        facilityId: demoRec.toFacilityId,
        medicineId: demoRec.medicineId,
        lotNumber: `${demoRec.lotNumber}-TX`,
        quantity: demoRec.quantity,
        expiryDate: sourceBatch.expiryDate,
      });

      setBatches(updatedBatches);
      setApprovedTransfers([
        {
          id: `app-demo-${Date.now()}`,
          recommendationId: demoRec.id,
          medicineId: demoRec.medicineId,
          fromFacilityId: demoRec.fromFacilityId,
          toFacilityId: demoRec.toFacilityId,
          batchId: demoRec.batchId,
          quantity: demoRec.quantity,
          transitDays: demoRec.transitDays,
          approvedAt: new Date().toISOString(),
          unitsSavedFromExpiry: demoRec.unitsSavedFromExpiry,
          preventedStockout: true,
        },
      ]);
      setAuditLog((prev) => [
        {
          id: `audit-demo-${Date.now()}`,
          timestamp: new Date().toISOString(),
          type: 'DEMO_EXECUTED',
          title: 'Demo scenario executed: Facility A Medicine X stockout resolved',
          detail: `Detected 4d cover at Facility A -> Matched near-expiry surplus at Facility B -> Approved ${demoRec.quantity} units (${demoRec.transitDays}d transit) -> Cover raised to ${demoRec.recipientAfterDaysOfCover}d (Green).`,
        },
        ...prev,
      ]);
      setDemoBanner({
        active: true,
        step: 4,
        message: `Demo complete: Facility A Medicine X stockout (${demoRec.recipientBeforeDaysOfCover}d cover) resolved via ${demoRec.quantity}-unit transfer from Facility B (${demoRec.unitsSavedFromExpiry} units saved from expiry). Status is now Healthy (Green: ${demoRec.recipientAfterDaysOfCover}d cover).`,
      });
      setLiveAnnouncement(
        `Demo complete. Facility A Medicine X risk turned green at ${demoRec.recipientAfterDaysOfCover} days of cover.`,
      );
    }
  }, []);

  const value: SupplyContextValue = {
    facilities: FACILITIES,
    medicines: MEDICINES,
    routes: TRANSPORT_ROUTES,
    batches,
    consumption,
    settings,
    approvedTransfers,
    rejectedIds,
    auditLog,
    engine,
    activeTab,
    setActiveTab,
    selectedFacilityId,
    setSelectedFacilityId,
    selectedMedicineId,
    setSelectedMedicineId,
    demoBanner,
    approveTransfer,
    rejectTransfer,
    updateSettings,
    resetDemo,
    runDemoFlow,
    liveAnnouncement,
  };

  return <SupplyContext.Provider value={value}>{children}</SupplyContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export function useSupply(): SupplyContextValue {
  const ctx = useContext(SupplyContext);
  if (!ctx) throw new Error('useSupply must be used within SupplyProvider');
  return ctx;
}
