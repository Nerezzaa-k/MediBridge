import { diffDays } from './dateUtils';
import type { Batch, BatchExpiryAnalysis, ExpiryAction, ExpirySummary } from './types';

export function analyzeExpiryFefo(
  facilityId: string,
  medicineId: string,
  batches: Batch[],
  projectedDailyDemand: number,
  asOfDate: string,
): ExpirySummary {
  const facilityBatches = batches
    .filter((b) => b.facilityId === facilityId && b.medicineId === medicineId && b.quantity > 0)
    .slice()
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  let cumulativeDaysConsumed = 0;
  const analyses: BatchExpiryAnalysis[] = [];

  for (const batch of facilityBatches) {
    const daysUntilExpiry = diffDays(asOfDate, batch.expiryDate);

    if (daysUntilExpiry <= 0) {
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

    const availableDays = Math.max(0, daysUntilExpiry - cumulativeDaysConsumed);
    const maxConsumable = Math.floor(availableDays * projectedDailyDemand);
    const unitsConsumedBeforeExpiry = Math.min(batch.quantity, maxConsumable);
    const unitsAtRiskOfExpiry = Math.max(0, batch.quantity - unitsConsumedBeforeExpiry);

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

  const totalUnitsAtRisk = analyses.reduce((sum, a) => sum + a.unitsAtRiskOfExpiry, 0);
  const expiringWithin30Days = analyses
    .filter((a) => a.daysUntilExpiry > 0 && a.daysUntilExpiry <= 30)
    .reduce((sum, a) => sum + a.quantity, 0);

  return {
    facilityId,
    medicineId,
    totalUnitsAtRisk,
    expiringWithin30Days,
    batches: analyses,
  };
}
