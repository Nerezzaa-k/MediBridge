import { analyzeExpiryFefo } from './expiry';
import { forecastDemandAndStockout } from './forecast';
import { computeProcurementRecommendations } from './procurement';
import { computeRedistributionRecommendations, keyFor } from './redistribution';
import type {
  ApprovedTransfer,
  Batch,
  ConsumptionSeries,
  EngineSettings,
  ExpirySummary,
  Facility,
  ForecastResult,
  Medicine,
  ProcurementRecommendation,
  RedistributionRecommendation,
  TransportRoute,
} from './types';

export interface EngineSnapshot {
  forecasts: Map<string, ForecastResult>;
  expiries: Map<string, ExpirySummary>;
  redistributions: RedistributionRecommendation[];
  procurements: ProcurementRecommendation[];
  kpis: {
    medicinesTracked: number;
    atRiskWithin7Days: number;
    expiringWithin30DaysUnits: number;
    suggestedTransfersCount: number;
  };
}

export function runSupplyEngine(params: {
  facilities: Facility[];
  medicines: Medicine[];
  batches: Batch[];
  consumption: ConsumptionSeries[];
  routes: TransportRoute[];
  settings: EngineSettings;
  approvedTransfers: ApprovedTransfer[];
  rejectedRecommendationIds: Set<string>;
}): EngineSnapshot {
  const {
    facilities,
    medicines,
    batches,
    consumption,
    routes,
    settings,
    approvedTransfers,
    rejectedRecommendationIds,
  } = params;

  const seriesMap = new Map<string, ConsumptionSeries>();
  for (const s of consumption) {
    seriesMap.set(keyFor(s.facilityId, s.medicineId), s);
  }

  const forecasts = new Map<string, ForecastResult>();
  const expiries = new Map<string, ExpirySummary>();

  let atRiskWithin7Days = 0;
  let expiringWithin30DaysUnits = 0;

  for (const facility of facilities) {
    for (const medicine of medicines) {
      const k = keyFor(facility.id, medicine.id);
      const fc = forecastDemandAndStockout(
        facility.id,
        medicine.id,
        batches,
        seriesMap.get(k),
        settings,
      );
      forecasts.set(k, fc);

      if (fc.daysOfCover <= 7) {
        atRiskWithin7Days += 1;
      }

      const exp = analyzeExpiryFefo(
        facility.id,
        medicine.id,
        batches,
        fc.projectedDailyDemand,
        settings.asOfDate,
      );
      expiries.set(k, exp);
      expiringWithin30DaysUnits += exp.expiringWithin30Days;
    }
  }

  const redistributions = computeRedistributionRecommendations({
    facilities,
    medicines,
    batches,
    routes,
    forecasts,
    expiries,
    settings,
    rejectedIds: rejectedRecommendationIds,
  });

  const procurements = computeProcurementRecommendations(
    facilities,
    medicines,
    forecasts,
    approvedTransfers,
    settings,
  );

  return {
    forecasts,
    expiries,
    redistributions,
    procurements,
    kpis: {
      medicinesTracked: medicines.length,
      atRiskWithin7Days,
      expiringWithin30DaysUnits,
      suggestedTransfersCount: redistributions.length,
    },
  };
}
