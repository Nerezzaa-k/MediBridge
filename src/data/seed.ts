import { addDays } from '../domain/dateUtils';
import type {
  Batch,
  ConsumptionSeries,
  EngineSettings,
  Facility,
  Medicine,
  TransportRoute,
} from '../domain/types';

export const SIMULATED_AS_OF_DATE = '2026-12-10';

export const DEFAULT_SETTINGS: EngineSettings = {
  forecastWindowDays: 14,
  safetyStockDays: 7,
  demandSurgeMultiplier: 1.0,
  asOfDate: SIMULATED_AS_OF_DATE,
};

/** Deterministic Mulberry32 PRNG */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const FACILITIES: Facility[] = [
  {
    id: 'fac-a',
    code: 'Facility A',
    name: 'Cedar Grove Clinic',
    type: 'Hospital',
    coordinates: { x: 105, y: 95 },
    hasColdChain: true,
    region: 'North Valley',
  },
  {
    id: 'fac-b',
    code: 'Facility B',
    name: 'Harborview Health Hub',
    type: 'Regional Center',
    coordinates: { x: 455, y: 80 },
    hasColdChain: true,
    region: 'East Harbor',
  },
  {
    id: 'fac-c',
    code: 'Facility C',
    name: 'Oakridge Community Hospital',
    type: 'Community Clinic',
    coordinates: { x: 280, y: 190 },
    hasColdChain: true,
    region: 'Central',
  },
];

export const MEDICINES: Medicine[] = [
  {
    id: 'med-x',
    code: 'Medicine X',
    name: 'Insulin Glargine',
    category: 'Endocrine',
    unit: 'vials',
    requiresColdChain: true,
    unitCostUsd: 38,
    supplierLeadTimeDays: 7,
  },
  {
    id: 'med-y',
    code: 'Medicine Y',
    name: 'Amoxicillin 500mg',
    category: 'Antibiotic',
    unit: 'packs',
    requiresColdChain: false,
    unitCostUsd: 12,
    supplierLeadTimeDays: 5,
  },
  {
    id: 'med-z',
    code: 'Medicine Z',
    name: 'Paracetamol 500mg',
    category: 'Analgesic',
    unit: 'bottles',
    requiresColdChain: false,
    unitCostUsd: 8,
    supplierLeadTimeDays: 4,
  },
];

export const TRANSPORT_ROUTES: TransportRoute[] = [
  { fromFacilityId: 'fac-a', toFacilityId: 'fac-b', transitDays: 2, distanceKm: 58 },
  { fromFacilityId: 'fac-b', toFacilityId: 'fac-a', transitDays: 2, distanceKm: 58 },
  { fromFacilityId: 'fac-a', toFacilityId: 'fac-c', transitDays: 1, distanceKm: 32 },
  { fromFacilityId: 'fac-c', toFacilityId: 'fac-a', transitDays: 1, distanceKm: 32 },
  { fromFacilityId: 'fac-b', toFacilityId: 'fac-c', transitDays: 1, distanceKm: 34 },
  { fromFacilityId: 'fac-c', toFacilityId: 'fac-b', transitDays: 1, distanceKm: 34 },
];

export function createSeedData(): {
  batches: Batch[];
  consumption: ConsumptionSeries[];
} {
  const rng = createRng(20261210);
  const batches: Batch[] = [];
  const consumption: ConsumptionSeries[] = [];
  let batchCounter = 1;

  const makeHistory = (base: number, recentBoost = 0) =>
    Array.from({ length: 90 }, (_, idx) => {
      const b = idx >= 70 ? base + recentBoost : base;
      const jitter = (rng() - 0.5) * 0.3;
      return Math.max(0.2, Math.round((b + jitter) * 10) / 10);
    });

  // Medicine X (Insulin Glargine): A = 5 (4d cover), B = 100 (some expires unused), C = 20
  consumption.push({
    facilityId: 'fac-a',
    medicineId: 'med-x',
    dailyHistory: makeHistory(1.15, 0.1),
  });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-a',
    medicineId: 'med-x',
    lotNumber: 'LOT-X-A1',
    quantity: 5,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 45),
  });

  consumption.push({ facilityId: 'fac-b', medicineId: 'med-x', dailyHistory: makeHistory(1.5) });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-b',
    medicineId: 'med-x',
    lotNumber: 'LOT-X-B1',
    quantity: 45,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 18),
  });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-b',
    medicineId: 'med-x',
    lotNumber: 'LOT-X-B2',
    quantity: 55,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 95),
  });

  consumption.push({ facilityId: 'fac-c', medicineId: 'med-x', dailyHistory: makeHistory(1.6) });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-c',
    medicineId: 'med-x',
    lotNumber: 'LOT-X-C1',
    quantity: 20,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 60),
  });

  // Medicine Y (Amoxicillin 500mg): A = 80, B = 10 (5d cover), C = 15 (7.5d cover)
  consumption.push({ facilityId: 'fac-a', medicineId: 'med-y', dailyHistory: makeHistory(1.6) });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-a',
    medicineId: 'med-y',
    lotNumber: 'LOT-Y-A1',
    quantity: 35,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 20),
  });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-a',
    medicineId: 'med-y',
    lotNumber: 'LOT-Y-A2',
    quantity: 45,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 90),
  });

  consumption.push({ facilityId: 'fac-b', medicineId: 'med-y', dailyHistory: makeHistory(2.0) });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-b',
    medicineId: 'med-y',
    lotNumber: 'LOT-Y-B1',
    quantity: 10,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 50),
  });

  consumption.push({ facilityId: 'fac-c', medicineId: 'med-y', dailyHistory: makeHistory(1.4) });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-c',
    medicineId: 'med-y',
    lotNumber: 'LOT-Y-C1',
    quantity: 15,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 70),
  });

  // Medicine Z (Paracetamol 500mg): A = 20, B = 15 (6d cover), C = 120 (surplus near expiry)
  consumption.push({ facilityId: 'fac-a', medicineId: 'med-z', dailyHistory: makeHistory(1.7) });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-a',
    medicineId: 'med-z',
    lotNumber: 'LOT-Z-A1',
    quantity: 20,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 65),
  });

  consumption.push({ facilityId: 'fac-b', medicineId: 'med-z', dailyHistory: makeHistory(2.5) });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-b',
    medicineId: 'med-z',
    lotNumber: 'LOT-Z-B1',
    quantity: 15,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 55),
  });

  consumption.push({ facilityId: 'fac-c', medicineId: 'med-z', dailyHistory: makeHistory(2.0) });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-c',
    medicineId: 'med-z',
    lotNumber: 'LOT-Z-C1',
    quantity: 55,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 21),
  });
  batches.push({
    id: `batch-${batchCounter++}`,
    facilityId: 'fac-c',
    medicineId: 'med-z',
    lotNumber: 'LOT-Z-C2',
    quantity: 65,
    expiryDate: addDays(SIMULATED_AS_OF_DATE, 110),
  });

  return { batches, consumption };
}
