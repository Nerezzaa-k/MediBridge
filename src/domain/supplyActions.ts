import { STOCKOUT_RISK_DAYS } from './constants';
import type {
  ApprovedTransfer,
  AuditEntry,
  Batch,
  Facility,
  Medicine,
  RedistributionRecommendation,
} from './types';

export interface ApprovalOutcomeSummary {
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
}

export interface ApprovalBannerSnapshot {
  approvalId: string;
  medicineName: string;
  quantity: number;
  unit: string;
  fromCode: string;
  fromName: string;
  toCode: string;
  toName: string;
  beforeDays: number;
  afterDays: number;
  previousBatches: Batch[];
}

export function applyTransferApproval(params: {
  batches: Batch[];
  recommendation: RedistributionRecommendation;
  facilities: Facility[];
  medicines: Medicine[];
  nowIso: string;
  uniqueSuffix?: string;
}): {
  updatedBatches: Batch[];
  approvedTransfer: ApprovedTransfer;
  auditEntry: AuditEntry;
  banner: ApprovalBannerSnapshot;
  outcome: ApprovalOutcomeSummary;
} | null {
  const { batches, recommendation: rec, facilities, medicines, nowIso, uniqueSuffix } = params;
  const sourceBatch = batches.find((b) => b.id === rec.batchId);
  if (!sourceBatch || sourceBatch.quantity < rec.quantity) {
    return null;
  }

  const fromFac = facilities.find((f) => f.id === rec.fromFacilityId);
  const toFac = facilities.find((f) => f.id === rec.toFacilityId);
  const med = medicines.find((m) => m.id === rec.medicineId);

  const previousBatches = batches.map((b) => ({ ...b }));
  const suffix = uniqueSuffix ?? `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const approvalId = `app-${suffix}`;

  const updatedBatches = batches
    .map((b) =>
      b.id === rec.batchId ? { ...b, quantity: Math.max(0, b.quantity - rec.quantity) } : b,
    )
    .filter((b) => b.quantity > 0);

  updatedBatches.push({
    id: `batch-tx-${suffix}`,
    facilityId: rec.toFacilityId,
    medicineId: rec.medicineId,
    lotNumber: `${rec.lotNumber}-TX`,
    quantity: rec.quantity,
    expiryDate: sourceBatch.expiryDate,
  });

  const fromCode = fromFac?.code ?? rec.fromFacilityId;
  const fromName = fromFac?.name ?? rec.fromFacilityId;
  const toCode = toFac?.code ?? rec.toFacilityId;
  const toName = toFac?.name ?? rec.toFacilityId;
  const medName = med?.name ?? rec.medicineId;
  const unit = med?.unit ?? 'units';

  const approvedTransfer: ApprovedTransfer = {
    id: approvalId,
    recommendationId: rec.id,
    medicineId: rec.medicineId,
    fromFacilityId: rec.fromFacilityId,
    toFacilityId: rec.toFacilityId,
    batchId: rec.batchId,
    quantity: rec.quantity,
    transitDays: rec.transitDays,
    approvedAt: nowIso,
    unitsSavedFromExpiry: rec.unitsSavedFromExpiry,
    preventedStockout: rec.recipientBeforeDaysOfCover <= STOCKOUT_RISK_DAYS,
  };

  const auditEntry: AuditEntry = {
    id: `audit-${suffix}`,
    timestamp: nowIso,
    type: 'TRANSFER_APPROVED',
    title: `APPROVED: ${rec.quantity} ${unit} of ${medName} (${med?.code ?? ''})`,
    detail: `${fromName} (${fromCode}) -> ${toName} (${toCode}), ${rec.transitDays} days travel. Stock left: ${rec.recipientBeforeDaysOfCover} -> ${rec.recipientAfterDaysOfCover} days.`,
  };

  const banner: ApprovalBannerSnapshot = {
    approvalId,
    medicineName: medName,
    quantity: rec.quantity,
    unit,
    fromCode,
    fromName,
    toCode,
    toName,
    beforeDays: rec.recipientBeforeDaysOfCover,
    afterDays: rec.recipientAfterDaysOfCover,
    previousBatches,
  };

  const outcome: ApprovalOutcomeSummary = {
    fromCode,
    fromName,
    toCode,
    toName,
    quantity: rec.quantity,
    unit,
    transitDays: rec.transitDays,
    beforeDays: rec.recipientBeforeDaysOfCover,
    afterDays: rec.recipientAfterDaysOfCover,
    unitsSaved: rec.unitsSavedFromExpiry,
  };

  return { updatedBatches, approvedTransfer, auditEntry, banner, outcome };
}

export function applyTransferRejection(params: {
  recommendation: RedistributionRecommendation;
  facilities: Facility[];
  medicines: Medicine[];
  rejectedIds: Set<string>;
  nowIso: string;
  uniqueSuffix?: string;
}): {
  nextRejectedIds: Set<string>;
  auditEntry: AuditEntry;
} {
  const { recommendation: rec, facilities, medicines, rejectedIds, nowIso, uniqueSuffix } = params;
  const nextRejectedIds = new Set(rejectedIds);
  nextRejectedIds.add(rec.id);

  const med = medicines.find((m) => m.id === rec.medicineId);
  const fromFac = facilities.find((f) => f.id === rec.fromFacilityId);
  const toFac = facilities.find((f) => f.id === rec.toFacilityId);
  const suffix = uniqueSuffix ?? `${Date.now()}`;

  const auditEntry: AuditEntry = {
    id: `audit-rej-${suffix}`,
    timestamp: nowIso,
    type: 'TRANSFER_REJECTED',
    title: `REJECTED: ${rec.quantity} ${med?.unit ?? 'units'} of ${med?.name ?? rec.medicineId}`,
    detail: `Declined proposal ${fromFac?.code ?? rec.fromFacilityId} -> ${toFac?.code ?? rec.toFacilityId}.`,
  };

  return { nextRejectedIds, auditEntry };
}

export function applyUndoApproval(params: {
  banner: ApprovalBannerSnapshot;
  approvedTransfers: ApprovedTransfer[];
  nowIso: string;
  uniqueSuffix?: string;
}): {
  restoredBatches: Batch[];
  remainingApprovedTransfers: ApprovedTransfer[];
  auditEntry: AuditEntry;
} {
  const { banner, approvedTransfers, nowIso, uniqueSuffix } = params;
  const suffix = uniqueSuffix ?? `${Date.now()}`;

  return {
    restoredBatches: banner.previousBatches.map((b) => ({ ...b })),
    remainingApprovedTransfers: approvedTransfers.filter((t) => t.id !== banner.approvalId),
    auditEntry: {
      id: `audit-undo-${suffix}`,
      timestamp: nowIso,
      type: 'DATA_RESET',
      title: `UNDONE: ${banner.quantity} ${banner.unit} of ${banner.medicineName}`,
      detail: `Reverted transfer from ${banner.fromName} to ${banner.toName}.`,
    },
  };
}
