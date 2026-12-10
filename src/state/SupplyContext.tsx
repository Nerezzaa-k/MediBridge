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

export type NavTab = 'today' | 'stock' | 'orders' | 'history';

export interface DecisionTarget {
  facilityId: string;
  medicineId: string;
  focus: 'stockout' | 'expiry';
  approvedOutcome?: {
    fromCode: string;
    fromName: string;
    toCode: string;
    toName: string;
    quantity: number;
    unit: string;
    transitDays: number;
    beforeDays: number;
    afterDays: number;
    unitsSaved: number;
    isDemo?: boolean;
  };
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
  decisionTarget: DecisionTarget | null;
  openDecision: (facilityId: string, medicineId: string, focus?: 'stockout' | 'expiry') => void;
  closeDecision: () => void;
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
      title: 'Simulated ledger initialized',
      detail: '3 facilities (A, B, C), 3 medicines (X, Y, Z), 90 days of daily usage.',
    },
  ]);

  const [activeTab, setActiveTabState] = useState<NavTab>('today');
  const [decisionTarget, setDecisionTarget] = useState<DecisionTarget | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState(tab);
    setDecisionTarget(null);
  }, []);

  const openDecision = useCallback(
    (facilityId: string, medicineId: string, focus: 'stockout' | 'expiry' = 'stockout') => {
      setDecisionTarget({ facilityId, medicineId, focus });
    },
    [],
  );

  const closeDecision = useCallback(() => {
    setDecisionTarget(null);
  }, []);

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
          title: `APPROVED: ${rec.quantity} ${med?.unit ?? 'units'} of ${med?.name ?? rec.medicineId} (${med?.code ?? ''})`,
          detail: `${fromFac?.code ?? rec.fromFacilityId} (${fromFac?.name ?? ''}) -> ${toFac?.code ?? rec.toFacilityId} (${toFac?.name ?? ''}), ${rec.transitDays}d transit. Days left: ${rec.recipientBeforeDaysOfCover}d -> ${rec.recipientAfterDaysOfCover}d.`,
        },
        ...prev,
      ]);

      setDecisionTarget((prev) =>
        prev
          ? {
              ...prev,
              approvedOutcome: {
                fromCode: fromFac?.code ?? rec.fromFacilityId,
                fromName: fromFac?.name ?? rec.fromFacilityId,
                toCode: toFac?.code ?? rec.toFacilityId,
                toName: toFac?.name ?? rec.toFacilityId,
                quantity: rec.quantity,
                unit: med?.unit ?? 'units',
                transitDays: rec.transitDays,
                beforeDays: rec.recipientBeforeDaysOfCover,
                afterDays: rec.recipientAfterDaysOfCover,
                unitsSaved: rec.unitsSavedFromExpiry,
              },
            }
          : null,
      );

      setLiveAnnouncement(
        `Transfer approved: ${rec.quantity} ${med?.unit ?? 'units'} moved from ${fromFac?.name ?? rec.fromFacilityId} to ${toFac?.name ?? rec.toFacilityId}.`,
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
        const fromFac = FACILITIES.find((f) => f.id === rec.fromFacilityId);
        const toFac = FACILITIES.find((f) => f.id === rec.toFacilityId);
        setAuditLog((prev) => [
          {
            id: `audit-${Date.now()}`,
            timestamp: new Date().toISOString(),
            type: 'TRANSFER_REJECTED',
            title: `REJECTED: ${rec.quantity} ${med?.unit ?? 'units'} of ${med?.name ?? rec.medicineId}`,
            detail: `Declined proposal ${fromFac?.code ?? rec.fromFacilityId} -> ${toFac?.code ?? rec.toFacilityId}.`,
          },
          ...prev,
        ]);
        setLiveAnnouncement('Transfer proposal rejected.');
      }
      setDecisionTarget(null);
    },
    [engine.redistributions],
  );

  const updateSettings = useCallback((partial: Partial<EngineSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const resetDemo = useCallback(() => {
    const fresh = createSeedData();
    setBatches(fresh.batches);
    setConsumption(fresh.consumption);
    setSettings(DEFAULT_SETTINGS);
    setApprovedTransfers([]);
    setRejectedIds(new Set());
    setDecisionTarget(null);
    setActiveTabState('today');
    setAuditLog((prev) => [
      {
        id: `audit-${Date.now()}`,
        timestamp: new Date().toISOString(),
        type: 'DATA_RESET',
        title: 'Simulated ledger reset',
        detail: 'Restored baseline stock: X = 5/100/20, Y = 80/10/15, Z = 20/15/120.',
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
    const fromFac = FACILITIES.find((f) => f.id === 'fac-b');
    const toFac = FACILITIES.find((f) => f.id === 'fac-a');
    const med = MEDICINES.find((m) => m.id === 'med-x');

    setBatches(fresh.batches);
    setConsumption(fresh.consumption);
    setSettings(DEFAULT_SETTINGS);
    setRejectedIds(new Set());
    setActiveTabState('today');

    if (!demoRec) {
      setDecisionTarget({ facilityId: 'fac-a', medicineId: 'med-x', focus: 'stockout' });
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
        id: 'batch-demo-tx',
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
          title: `APPROVED (Demo): ${demoRec.quantity} ${med?.unit ?? 'vials'} of ${med?.name ?? 'Insulin Glargine'} (${med?.code ?? 'Medicine X'})`,
          detail: `${fromFac?.code ?? 'Facility B'} -> ${toFac?.code ?? 'Facility A'} (${demoRec.transitDays}d transit). Days left: ${demoRec.recipientBeforeDaysOfCover}d -> ${demoRec.recipientAfterDaysOfCover}d.`,
        },
        ...prev,
      ]);
      setDecisionTarget({
        facilityId: 'fac-a',
        medicineId: 'med-x',
        focus: 'stockout',
        approvedOutcome: {
          fromCode: fromFac?.code ?? 'Facility B',
          fromName: fromFac?.name ?? 'Harborview Health Hub',
          toCode: toFac?.code ?? 'Facility A',
          toName: toFac?.name ?? 'Cedar Grove Clinic',
          quantity: demoRec.quantity,
          unit: med?.unit ?? 'vials',
          transitDays: demoRec.transitDays,
          beforeDays: demoRec.recipientBeforeDaysOfCover,
          afterDays: demoRec.recipientAfterDaysOfCover,
          unitsSaved: demoRec.unitsSavedFromExpiry,
          isDemo: true,
        },
      });
      setLiveAnnouncement(
        `Demo complete. ${toFac?.name ?? 'Cedar Grove Clinic'} now has ${demoRec.recipientAfterDaysOfCover} days of stock left.`,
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
    decisionTarget,
    openDecision,
    closeDecision,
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
