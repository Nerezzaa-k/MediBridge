import { addDays } from './dateUtils';
import { keyFor } from './redistribution';
import type {
  ApprovedTransfer,
  EngineSettings,
  Facility,
  ForecastResult,
  Medicine,
  ProcurementRecommendation,
} from './types';

export function computeProcurementRecommendations(
  facilities: Facility[],
  medicines: Medicine[],
  forecasts: Map<string, ForecastResult>,
  approvedTransfers: ApprovedTransfer[],
  settings: EngineSettings,
): ProcurementRecommendation[] {
  const results: ProcurementRecommendation[] = [];

  for (const facility of facilities) {
    for (const medicine of medicines) {
      const fc = forecasts.get(keyFor(facility.id, medicine.id));
      if (!fc) continue;

      const inboundApprovedUnits = approvedTransfers
        .filter((t) => t.toFacilityId === facility.id && t.medicineId === medicine.id)
        .reduce((sum, t) => sum + t.quantity, 0);

      const leadTimeDays = medicine.supplierLeadTimeDays;
      // 95% service level (z = 1.65) variability buffer + configured safety stock days floor
      const variabilitySafety = Math.ceil(
        1.65 * fc.demandStdDev * Math.sqrt(Math.max(1, leadTimeDays)),
      );
      const policySafety = Math.ceil(fc.projectedDailyDemand * settings.safetyStockDays);
      const safetyStockUnits = Math.max(policySafety, variabilitySafety);

      const leadTimeDemand = Math.ceil(fc.projectedDailyDemand * leadTimeDays);
      const reorderPointUnits = leadTimeDemand + safetyStockUnits;
      const effectiveStock = fc.currentStock + inboundApprovedUnits;

      if (effectiveStock <= reorderPointUnits) {
        const targetCycleStock = reorderPointUnits + Math.ceil(fc.projectedDailyDemand * 14);
        const recommendedOrderQty = Math.max(1, targetCycleStock - effectiveStock);

        const daysUntilReorderBufferExhausted = Math.floor(
          Math.max(0, effectiveStock - safetyStockUnits) / Math.max(0.1, fc.projectedDailyDemand),
        );
        const daysUntilOrderBy = Math.max(0, daysUntilReorderBufferExhausted - leadTimeDays);
        const orderByDate = addDays(settings.asOfDate, daysUntilOrderBy);

        const urgency: ProcurementRecommendation['urgency'] =
          daysUntilOrderBy <= 1 ? 'immediate' : daysUntilOrderBy <= 5 ? 'soon' : 'planned';

        results.push({
          id: `proc-${facility.id}-${medicine.id}`,
          facilityId: facility.id,
          medicineId: medicine.id,
          currentStock: fc.currentStock,
          inboundApprovedUnits,
          safetyStockUnits,
          reorderPointUnits,
          recommendedOrderQty,
          orderByDate,
          leadTimeDays,
          urgency,
          estimatedCostUsd: Math.round(recommendedOrderQty * medicine.unitCostUsd),
        });
      }
    }
  }

  const urgencyRank: Record<ProcurementRecommendation['urgency'], number> = {
    immediate: 0,
    soon: 1,
    planned: 2,
  };

  return results.sort((a, b) => {
    if (urgencyRank[a.urgency] !== urgencyRank[b.urgency]) {
      return urgencyRank[a.urgency] - urgencyRank[b.urgency];
    }
    return a.orderByDate.localeCompare(b.orderByDate);
  });
}
