import { describe, expect, it } from 'vitest';
import {
  createSeedData,
  DEFAULT_SETTINGS,
  FACILITIES,
  MEDICINES,
  TRANSPORT_ROUTES,
} from '../../data/seed';
import { runSupplyEngine } from '../engine';
import { applyTransferApproval, applyTransferRejection, applyUndoApproval } from '../supplyActions';

describe('Pure Supply Actions (Approve, Reject, Undo)', () => {
  function getBaseline() {
    const { batches, consumption } = createSeedData();
    const engine = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });
    const rec = engine.redistributions.find(
      (r) => r.medicineId === 'med-x' && r.fromFacilityId === 'fac-b' && r.toFacilityId === 'fac-a',
    );
    if (!rec) throw new Error('Expected Medicine X recommendation');
    return { batches, rec };
  }

  it('applyTransferApproval deducts donor stock, adds recipient batch, and creates audit + banner', () => {
    const { batches, rec } = getBaseline();
    const res = applyTransferApproval({
      batches,
      recommendation: rec,
      facilities: FACILITIES,
      medicines: MEDICINES,
      nowIso: '2026-12-10T12:00:00Z',
      uniqueSuffix: 'test1',
    });

    expect(res).not.toBeNull();
    if (!res) return;

    const recStockAfter = res.updatedBatches
      .filter((b) => b.facilityId === 'fac-a' && b.medicineId === 'med-x')
      .reduce((s, b) => s + b.quantity, 0);
    expect(recStockAfter).toBe(5 + rec.quantity);
    expect(res.approvedTransfer.preventedStockout).toBe(true);
    expect(res.auditEntry.title).toContain('APPROVED:');
    expect(res.banner.beforeDays).toBe(rec.recipientBeforeDaysOfCover);
  });

  it('applyUndoApproval restores original batches and removes approved transfer', () => {
    const { batches, rec } = getBaseline();
    const approved = applyTransferApproval({
      batches,
      recommendation: rec,
      facilities: FACILITIES,
      medicines: MEDICINES,
      nowIso: '2026-12-10T12:00:00Z',
      uniqueSuffix: 'test2',
    });
    if (!approved) throw new Error('Expected approval result');

    const undone = applyUndoApproval({
      banner: approved.banner,
      approvedTransfers: [approved.approvedTransfer],
      nowIso: '2026-12-10T12:01:00Z',
      uniqueSuffix: 'undo1',
    });

    expect(undone.remainingApprovedTransfers).toHaveLength(0);
    expect(undone.auditEntry.title).toContain('UNDONE:');
    const restoredFacA = undone.restoredBatches
      .filter((b) => b.facilityId === 'fac-a' && b.medicineId === 'med-x')
      .reduce((s, b) => s + b.quantity, 0);
    expect(restoredFacA).toBe(5);
  });

  it('applyTransferRejection adds recommendation ID and logs rejection', () => {
    const { rec } = getBaseline();
    const rejected = applyTransferRejection({
      recommendation: rec,
      facilities: FACILITIES,
      medicines: MEDICINES,
      rejectedIds: new Set(),
      nowIso: '2026-12-10T12:02:00Z',
      uniqueSuffix: 'rej1',
    });

    expect(rejected.nextRejectedIds.has(rec.id)).toBe(true);
    expect(rejected.auditEntry.type).toBe('TRANSFER_REJECTED');
  });
});
