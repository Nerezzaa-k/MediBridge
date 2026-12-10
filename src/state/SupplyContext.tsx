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
import {
  applyTransferApproval,
  applyTransferRejection,
  applyUndoApproval,
  type ApprovalBannerSnapshot,
  type ApprovalOutcomeSummary,
} from '../domain/supplyActions';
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
  isDemoGuidance?: boolean;
  approvedOutcome?: ApprovalOutcomeSummary;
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
  approvalBanner: ApprovalBannerSnapshot | null;
  undoLastApproval: () => void;
  dismissApprovalBanner: () => void;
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
  const [approvalBanner, setApprovalBanner] = useState<ApprovalBannerSnapshot | null>(null);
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

      const result = applyTransferApproval({
        batches,
        recommendation: rec,
        facilities: FACILITIES,
        medicines: MEDICINES,
        nowIso: new Date().toISOString(),
      });
      if (!result) return false;

      setBatches(result.updatedBatches);
      setApprovedTransfers((prev) => [result.approvedTransfer, ...prev]);
      setAuditLog((prev) => [result.auditEntry, ...prev]);
      setApprovalBanner(result.banner);

      setDecisionTarget((prev) =>
        prev
          ? {
              ...prev,
              isDemoGuidance: false,
              approvedOutcome: result.outcome,
            }
          : null,
      );

      setLiveAnnouncement(
        `Transfer approved: ${result.outcome.quantity} ${result.outcome.unit} moved from ${result.outcome.fromName} to ${result.outcome.toName}.`,
      );
      return true;
    },
    [batches, engine.redistributions],
  );

  const undoLastApproval = useCallback(() => {
    if (!approvalBanner) return;
    const result = applyUndoApproval({
      banner: approvalBanner,
      approvedTransfers,
      nowIso: new Date().toISOString(),
    });
    setBatches(result.restoredBatches);
    setApprovedTransfers(result.remainingApprovedTransfers);
    setDecisionTarget(null);
    setAuditLog((prev) => [result.auditEntry, ...prev]);
    setLiveAnnouncement(
      `Undid transfer of ${approvalBanner.quantity} ${approvalBanner.unit} of ${approvalBanner.medicineName}.`,
    );
    setApprovalBanner(null);
  }, [approvalBanner, approvedTransfers]);

  const dismissApprovalBanner = useCallback(() => {
    setApprovalBanner(null);
  }, []);

  const rejectTransfer = useCallback(
    (recommendationId: string) => {
      const rec = engine.redistributions.find((r) => r.id === recommendationId);
      if (!rec) {
        setDecisionTarget(null);
        return;
      }
      const result = applyTransferRejection({
        recommendation: rec,
        facilities: FACILITIES,
        medicines: MEDICINES,
        rejectedIds,
        nowIso: new Date().toISOString(),
      });
      setRejectedIds(result.nextRejectedIds);
      setAuditLog((prev) => [result.auditEntry, ...prev]);
      setLiveAnnouncement('Transfer proposal rejected.');
      setDecisionTarget(null);
    },
    [engine.redistributions, rejectedIds],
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
    setApprovalBanner(null);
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
    setBatches(fresh.batches);
    setConsumption(fresh.consumption);
    setSettings(DEFAULT_SETTINGS);
    setApprovedTransfers([]);
    setRejectedIds(new Set());
    setApprovalBanner(null);
    setActiveTabState('today');
    setDecisionTarget({
      facilityId: 'fac-a',
      medicineId: 'med-x',
      focus: 'stockout',
      isDemoGuidance: true,
    });
    setLiveAnnouncement(
      'Demo opened review slip for Cedar Grove Clinic Insulin Glargine. Review the explanation and click Approve transfer.',
    );
  }, []);

  const value = useMemo<SupplyContextValue>(
    () => ({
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
      approvalBanner,
      undoLastApproval,
      dismissApprovalBanner,
      approveTransfer,
      rejectTransfer,
      updateSettings,
      resetDemo,
      runDemoFlow,
      liveAnnouncement,
    }),
    [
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
      approvalBanner,
      undoLastApproval,
      dismissApprovalBanner,
      approveTransfer,
      rejectTransfer,
      updateSettings,
      resetDemo,
      runDemoFlow,
      liveAnnouncement,
    ],
  );

  return <SupplyContext.Provider value={value}>{children}</SupplyContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export function useSupply(): SupplyContextValue {
  const ctx = useContext(SupplyContext);
  if (!ctx) throw new Error('useSupply must be used within SupplyProvider');
  return ctx;
}
