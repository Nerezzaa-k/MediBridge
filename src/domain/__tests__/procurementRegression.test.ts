import { describe, expect, it } from 'vitest';
import {
  createSeedData,
  DEFAULT_SETTINGS,
  FACILITIES,
  MEDICINES,
  SIMULATED_AS_OF_DATE,
  TRANSPORT_ROUTES,
} from '../../data/seed';
import { addDays } from '../dateUtils';
import { runSupplyEngine } from '../engine';
import { applyTransferApproval, applyUndoApproval } from '../supplyActions';
import type { Batch, ConsumptionSeries } from '../types';

describe('Approved-Transfer Procurement Regression Suite', () => {
  it('counts a single approved transfer exactly once in procurement after approval', () => {
    const { batches, consumption } = createSeedData();

    const beforeEngine = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    const rec = beforeEngine.redistributions.find(
      (r) => r.medicineId === 'med-x' && r.fromFacilityId === 'fac-b' && r.toFacilityId === 'fac-a',
    );
    expect(rec).toBeDefined();
    if (!rec) return;

    const beforeOrder = beforeEngine.procurements.find(
      (p) => p.facilityId === 'fac-a' && p.medicineId === 'med-x',
    );
    expect(beforeOrder).toBeDefined();
    if (!beforeOrder) return;

    const approval = applyTransferApproval({
      batches,
      recommendation: rec,
      facilities: FACILITIES,
      medicines: MEDICINES,
      nowIso: '2026-12-10T12:00:00Z',
      uniqueSuffix: 'reg-1',
    });
    expect(approval).not.toBeNull();
    if (!approval) return;

    const afterEngine = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches: approval.updatedBatches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [approval.approvedTransfer],
      rejectedRecommendationIds: new Set(),
    });

    const afterOrder = afterEngine.procurements.find(
      (p) => p.facilityId === 'fac-a' && p.medicineId === 'med-x',
    );
    expect(afterOrder).toBeDefined();
    if (!afterOrder) return;

    expect(afterOrder.currentStock).toBe(beforeOrder.currentStock + rec.quantity);
    expect(beforeOrder.recommendedOrderQty - afterOrder.recommendedOrderQty).toBe(rec.quantity);
    expect(afterOrder.inboundApprovedUnits).toBe(rec.quantity);
  });

  it('restores exact stock quantities and procurement order qty on transfer undo', () => {
    const { batches, consumption } = createSeedData();

    const initialEngine = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    const rec = initialEngine.redistributions.find(
      (r) => r.medicineId === 'med-x' && r.fromFacilityId === 'fac-b' && r.toFacilityId === 'fac-a',
    );
    if (!rec) throw new Error('Expected Facility B -> A recommendation');

    const initialOrder = initialEngine.procurements.find(
      (p) => p.facilityId === 'fac-a' && p.medicineId === 'med-x',
    );

    const approval = applyTransferApproval({
      batches,
      recommendation: rec,
      facilities: FACILITIES,
      medicines: MEDICINES,
      nowIso: '2026-12-10T12:00:00Z',
      uniqueSuffix: 'reg-undo',
    });
    if (!approval) throw new Error('Expected approval');

    const undone = applyUndoApproval({
      banner: approval.banner,
      approvedTransfers: [approval.approvedTransfer],
      nowIso: '2026-12-10T12:05:00Z',
      uniqueSuffix: 'reg-undo-2',
    });

    const restoredEngine = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches: undone.restoredBatches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: undone.remainingApprovedTransfers,
      rejectedRecommendationIds: new Set(),
    });

    const restoredOrder = restoredEngine.procurements.find(
      (p) => p.facilityId === 'fac-a' && p.medicineId === 'med-x',
    );

    expect(restoredOrder?.currentStock).toBe(initialOrder?.currentStock);
    expect(restoredOrder?.recommendedOrderQty).toBe(initialOrder?.recommendedOrderQty);
    expect(restoredOrder?.inboundApprovedUnits).toBe(0);
    expect(undone.remainingApprovedTransfers).toHaveLength(0);
  });

  it('counts multiple approved transfers into the same facility exactly once', () => {
    const med = MEDICINES[1];
    const facA = FACILITIES[0];
    const facB = FACILITIES[1];
    const facC = FACILITIES[2];
    if (!med || !facA || !facB || !facC) throw new Error('Missing fixtures');

    const batches: Batch[] = [
      {
        id: 'b-a',
        facilityId: facA.id,
        medicineId: med.id,
        lotNumber: 'L-A',
        quantity: 2,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 45),
      },
      {
        id: 'b-b',
        facilityId: facB.id,
        medicineId: med.id,
        lotNumber: 'L-B',
        quantity: 40,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 20),
      },
      {
        id: 'b-c',
        facilityId: facC.id,
        medicineId: med.id,
        lotNumber: 'L-C',
        quantity: 40,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 25),
      },
    ];

    const consumption: ConsumptionSeries[] = [
      { facilityId: facA.id, medicineId: med.id, dailyHistory: Array(30).fill(3) },
      { facilityId: facB.id, medicineId: med.id, dailyHistory: Array(30).fill(1) },
      { facilityId: facC.id, medicineId: med.id, dailyHistory: Array(30).fill(1) },
    ];

    const baseEngine = runSupplyEngine({
      facilities: [facA, facB, facC],
      medicines: [med],
      batches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    const baseOrderQty =
      baseEngine.procurements.find((p) => p.facilityId === facA.id)?.recommendedOrderQty ?? 0;

    // First transfer: B -> A (8 units)
    const rec1 = {
      id: 'tx-1',
      medicineId: med.id,
      fromFacilityId: facB.id,
      toFacilityId: facA.id,
      batchId: 'b-b',
      lotNumber: 'L-B',
      quantity: 8,
      transitDays: 1,
      batchDaysUntilExpiry: 20,
      recipientBeforeDaysOfCover: 0.7,
      recipientAfterDaysOfCover: 3.3,
      donorBeforeDaysOfCover: 40,
      donorAfterDaysOfCover: 32,
      unitsSavedFromExpiry: 8,
      score: 100,
      constraints: [],
      allConstraintsPassed: true,
      reason: 'First transfer',
    };
    const app1 = applyTransferApproval({
      batches,
      recommendation: rec1,
      facilities: [facA, facB, facC],
      medicines: [med],
      nowIso: '2026-12-10T12:00:00Z',
      uniqueSuffix: 'm1',
    });
    if (!app1) throw new Error('Expected app1');

    // Second transfer: C -> A (7 units)
    const rec2 = {
      ...rec1,
      id: 'tx-2',
      fromFacilityId: facC.id,
      batchId: 'b-c',
      lotNumber: 'L-C',
      quantity: 7,
      reason: 'Second transfer',
    };
    const app2 = applyTransferApproval({
      batches: app1.updatedBatches,
      recommendation: rec2,
      facilities: [facA, facB, facC],
      medicines: [med],
      nowIso: '2026-12-10T12:01:00Z',
      uniqueSuffix: 'm2',
    });
    if (!app2) throw new Error('Expected app2');

    const finalEngine = runSupplyEngine({
      facilities: [facA, facB, facC],
      medicines: [med],
      batches: app2.updatedBatches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [app1.approvedTransfer, app2.approvedTransfer],
      rejectedRecommendationIds: new Set(),
    });

    const finalOrder = finalEngine.procurements.find((p) => p.facilityId === facA.id);
    expect(finalOrder).toBeDefined();
    expect(finalOrder?.currentStock).toBe(2 + 8 + 7);
    expect(finalOrder?.inboundApprovedUnits).toBe(15);
    expect(baseOrderQty - (finalOrder?.recommendedOrderQty ?? 0)).toBe(15);
  });

  it('handles zero-stock scenarios without double-counting or negative quantities', () => {
    const med = MEDICINES[0];
    const facA = FACILITIES[0];
    const facB = FACILITIES[1];
    if (!med || !facA || !facB) throw new Error('Missing fixtures');

    const batches: Batch[] = [
      {
        id: 'b-b-zero',
        facilityId: facB.id,
        medicineId: med.id,
        lotNumber: 'L-B0',
        quantity: 50,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 30),
      },
    ];
    const consumption: ConsumptionSeries[] = [
      { facilityId: facA.id, medicineId: med.id, dailyHistory: Array(30).fill(2) },
      { facilityId: facB.id, medicineId: med.id, dailyHistory: Array(30).fill(1) },
    ];

    const zeroEngine = runSupplyEngine({
      facilities: [facA, facB],
      medicines: [med],
      batches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    const zeroOrder = zeroEngine.procurements.find((p) => p.facilityId === facA.id);
    expect(zeroOrder).toBeDefined();
    expect(zeroOrder?.currentStock).toBe(0);
    expect(zeroOrder?.recommendedOrderQty).toBeGreaterThan(0);

    const rec = {
      id: 'tx-zero',
      medicineId: med.id,
      fromFacilityId: facB.id,
      toFacilityId: facA.id,
      batchId: 'b-b-zero',
      lotNumber: 'L-B0',
      quantity: 10,
      transitDays: 1,
      batchDaysUntilExpiry: 30,
      recipientBeforeDaysOfCover: 0,
      recipientAfterDaysOfCover: 5,
      donorBeforeDaysOfCover: 50,
      donorAfterDaysOfCover: 40,
      unitsSavedFromExpiry: 10,
      score: 100,
      constraints: [],
      allConstraintsPassed: true,
      reason: 'Zero-stock rescue',
    };

    const app = applyTransferApproval({
      batches,
      recommendation: rec,
      facilities: [facA, facB],
      medicines: [med],
      nowIso: '2026-12-10T12:00:00Z',
      uniqueSuffix: 'zero-1',
    });
    if (!app) throw new Error('Expected approval');

    const afterZeroEngine = runSupplyEngine({
      facilities: [facA, facB],
      medicines: [med],
      batches: app.updatedBatches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [app.approvedTransfer],
      rejectedRecommendationIds: new Set(),
    });

    const afterZeroOrder = afterZeroEngine.procurements.find((p) => p.facilityId === facA.id);
    expect(afterZeroOrder?.currentStock).toBe(10);
    expect((zeroOrder?.recommendedOrderQty ?? 0) - (afterZeroOrder?.recommendedOrderQty ?? 0)).toBe(
      10,
    );
  });

  it('isolates approved transfers strictly to the matching (facility, medicine) pair', () => {
    const { batches, consumption } = createSeedData();

    const baseEngine = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    const facBMedYBefore = baseEngine.procurements.find(
      (p) => p.facilityId === 'fac-b' && p.medicineId === 'med-y',
    );
    const facCMedYBefore = baseEngine.procurements.find(
      (p) => p.facilityId === 'fac-c' && p.medicineId === 'med-y',
    );

    const recMedX = baseEngine.redistributions.find(
      (r) => r.medicineId === 'med-x' && r.fromFacilityId === 'fac-b' && r.toFacilityId === 'fac-a',
    );
    if (!recMedX) throw new Error('Expected Med X recommendation');

    const app = applyTransferApproval({
      batches,
      recommendation: recMedX,
      facilities: FACILITIES,
      medicines: MEDICINES,
      nowIso: '2026-12-10T12:00:00Z',
      uniqueSuffix: 'iso-1',
    });
    if (!app) throw new Error('Expected approval');

    const afterEngine = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches: app.updatedBatches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [app.approvedTransfer],
      rejectedRecommendationIds: new Set(),
    });

    const facBMedYAfter = afterEngine.procurements.find(
      (p) => p.facilityId === 'fac-b' && p.medicineId === 'med-y',
    );
    const facCMedYAfter = afterEngine.procurements.find(
      (p) => p.facilityId === 'fac-c' && p.medicineId === 'med-y',
    );

    expect(facBMedYAfter).toEqual(facBMedYBefore);
    expect(facCMedYAfter).toEqual(facCMedYBefore);
  });
});
