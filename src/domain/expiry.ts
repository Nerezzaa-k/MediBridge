import { parseIsoDate } from './dateUtils';
import type { Batch, BatchExpiryAnalysis, ExpiryAction, ExpirySummary } from './types';

const MS_PER_DAY = 86_400_000;

export function analyzeExpiryFefo(
  facilityId: string,
  medicineId: string,
  batches: Batch[],
  projectedDailyDemand: number,
  asOfDate: string,
): ExpirySummary {
  const facilityBatches: Batch[] = [];
  for (const b of batches) {
    if (b.facilityId === facilityId && b.medicineId === medicineId && b.quantity > 0) {
      facilityBatches.push(b);
    }
  }
  facilityBatches.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const asOfMs = parseIsoDate(asOfDate).getTime();
  let cumulativeDaysConsumed = 0;
  let totalUnitsAtRisk = 0;
  let expiringWithin30Days = 0;
  const analyses: BatchExpiryAnalysis[] = [];

  for (const batch of facilityBatches) {
    const daysUntilExpiry = Math.round((parseIsoDate(batch.expiryDate).getTime() - asOfMs) / MS_PER_DAY);

    if (daysUntilExpiry <= 0) {
      totalUnitsAtRisk += batch.quantity;
      analyses.push({
        batchId: batch.id,
        lotNumber: batch.lotNumber,
        facilityId,
        medicineId,
        quantity: batch.quantity,
        expiryDate: batch.expiryDate,
        daysUntilExpiry,
        unitsConsumedBeforeExpiry: 0,
        unitsAtRiskOfExpiry: batch.quantity,
        recommendedAction: 'EXPIRED',
      });
      continue;
    }

    if (daysUntilExpiry <= 30) {
      expiringWithin30Days += batch.quantity;
    }

    const availableDays = Math.max(0, daysUntilExpiry - cumulativeDaysConsumed);
    const maxConsumable = Math.floor(availableDays * projectedDailyDemand);
    const unitsConsumedBeforeExpiry = Math.min(batch.quantity, maxConsumable);
    const unitsAtRiskOfExpiry = Math.max(0, batch.quantity - unitsConsumedBeforeExpiry);
    totalUnitsAtRisk += unitsAtRiskOfExpiry;

    if (projectedDailyDemand > 0) {
      cumulativeDaysConsumed += unitsConsumedBeforeExpiry / projectedDailyDemand;
    }

    let recommendedAction: ExpiryAction = 'MONITOR';
    if (unitsAtRiskOfExpiry > 0 && daysUntilExpiry <= 14) {
      recommendedAction = 'URGENT_DISPATCH';
    } else if (unitsAtRiskOfExpiry > 0) {
      recommendedAction = 'REDISTRIBUTE';
    } else if (daysUntilExpiry <= 30) {
      recommendedAction = 'USE_FIRST';
    }

    analyses.push({
      batchId: batch.id,
      lotNumber: batch.lotNumber,
      facilityId,
      medicineId,
      quantity: batch.quantity,
      expiryDate: batch.expiryDate,
      daysUntilExpiry,
      unitsConsumedBeforeExpiry,
      unitsAtRiskOfExpiry,
      recommendedAction,
    });
  }

  return {
    facilityId,
    medicineId,
    totalUnitsAtRisk,
    expiringWithin30Days,
    batches: analyses,
  };
}
