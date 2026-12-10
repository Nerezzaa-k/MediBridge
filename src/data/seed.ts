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
    code: 'Cedar Grove',
    name: 'Cedar Grove Clinic',
    type: 'Hospital',
    coordinates: { x: 105, y: 95 },
    hasColdChain: true,
    region: 'North Valley',
  },
  {
    id: 'fac-b',
    code: 'Harborview',
    name: 'Harborview Health Hub',
    type: 'Regional Center',
    coordinates: { x: 455, y: 80 },
    hasColdChain: true,
    region: 'East Harbor',
  },
  {
    id: 'fac-c',
    code: 'Oakridge',
    name: 'Oakridge Community Hospital',
    type: 'Community Clinic',
    coordinates: { x: 280, y: 190 },
    hasColdChain: true,
    region: 'Central',
  },
  {
    id: 'fac-d',
    code: 'Pinewood',
    name: 'Pinewood Rural Post',
    type: 'Rural Post',
    coordinates: { x: 495, y: 260 },
    hasColdChain: false,
    region: 'South Ridge',
  },
];

export const MEDICINES: Medicine[] = [
  {
    id: 'med-x',
    name: 'Insulin Glargine',
    category: 'Endocrine',
    unit: 'vials',
    requiresColdChain: true,
    unitCostUsd: 38,
    supplierLeadTimeDays: 7,
  },
  {
    id: 'med-02',
    name: 'Amoxicillin 500mg',
    category: 'Antibiotic',
    unit: 'packs',
    requiresColdChain: false,
    unitCostUsd: 12,
    supplierLeadTimeDays: 5,
  },
  {
    id: 'med-03',
    name: 'Paracetamol 500mg',
    category: 'Analgesic',
    unit: 'bottles',
    requiresColdChain: false,
    unitCostUsd: 8,
    supplierLeadTimeDays: 4,
  },
  {
    id: 'med-04',
    name: 'Oral Rehydration Salts (ORS)',
    category: 'Emergency',
    unit: 'sachets',
    requiresColdChain: false,
    unitCostUsd: 4,
    supplierLeadTimeDays: 5,
  },
  {
    id: 'med-05',
    name: 'Oxytocin 10 IU',
    category: 'Emergency',
    unit: 'ampoules',
    requiresColdChain: true,
    unitCostUsd: 9,
    supplierLeadTimeDays: 8,
  },
  {
    id: 'med-06',
    name: 'Salbutamol Inhaler',
    category: 'Respiratory',
    unit: 'inhalers',
    requiresColdChain: false,
    unitCostUsd: 18,
    supplierLeadTimeDays: 6,
  },
  {
    id: 'med-07',
    name: 'Metformin 500mg',
    category: 'Endocrine',
    unit: 'bottles',
    requiresColdChain: false,
    unitCostUsd: 11,
    supplierLeadTimeDays: 5,
  },
  {
    id: 'med-08',
    name: 'Epinephrine Auto-Injector',
    category: 'Emergency',
    unit: 'pens',
    requiresColdChain: false,
    unitCostUsd: 64,
    supplierLeadTimeDays: 6,
  },
];

export const TRANSPORT_ROUTES: TransportRoute[] = [
  { fromFacilityId: 'fac-a', toFacilityId: 'fac-b', transitDays: 2, distanceKm: 58 },
  { fromFacilityId: 'fac-a', toFacilityId: 'fac-c', transitDays: 1, distanceKm: 32 },
  { fromFacilityId: 'fac-a', toFacilityId: 'fac-d', transitDays: 3, distanceKm: 84 },
  { fromFacilityId: 'fac-b', toFacilityId: 'fac-c', transitDays: 1, distanceKm: 34 },
  { fromFacilityId: 'fac-b', toFacilityId: 'fac-d', transitDays: 2, distanceKm: 41 },
  { fromFacilityId: 'fac-c', toFacilityId: 'fac-d', transitDays: 2, distanceKm: 45 },
];

export function createSeedData(): {
  batches: Batch[];
  consumption: ConsumptionSeries[];
} {
  const rng = createRng(20261210);
  const batches: Batch[] = [];
  const consumption: ConsumptionSeries[] = [];
  let batchCounter = 1;

  for (const fac of FACILITIES) {
    for (const med of MEDICINES) {
      // Demo case: Insulin Glargine (Medicine X)
      if (med.id === 'med-x') {
        if (fac.id === 'fac-a') {
          // Cedar Grove Clinic: 5 units, ~1.25/day => ~4 days of stock left
          const history = Array.from({ length: 90 }, (_, idx) => {
            const base = idx >= 70 ? 1.25 : 1.1;
            const jitter = rng() > 0.72 ? 1 : 0;
            return Math.max(0, Math.round((base + (jitter - 0.25) * 0.4) * 10) / 10);
          });
          consumption.push({ facilityId: fac.id, medicineId: med.id, dailyHistory: history });
          batches.push({
            id: `batch-${batchCounter++}`,
            facilityId: fac.id,
            medicineId: med.id,
            lotNumber: 'LOT-INS-A1',
            quantity: 5,
            expiryDate: addDays(SIMULATED_AS_OF_DATE, 45),
          });
          continue;
        }

        if (fac.id === 'fac-b') {
          // Harborview Health Hub: 100 units total, 45 expiring in 18 days
          const history = Array.from(
            { length: 90 },
            () => Math.round((1.4 + rng() * 0.4) * 10) / 10,
          );
          consumption.push({ facilityId: fac.id, medicineId: med.id, dailyHistory: history });
          batches.push({
            id: `batch-${batchCounter++}`,
            facilityId: fac.id,
            medicineId: med.id,
            lotNumber: 'LOT-INS-B1',
            quantity: 45,
            expiryDate: addDays(SIMULATED_AS_OF_DATE, 18),
          });
          batches.push({
            id: `batch-${batchCounter++}`,
            facilityId: fac.id,
            medicineId: med.id,
            lotNumber: 'LOT-INS-B2',
            quantity: 55,
            expiryDate: addDays(SIMULATED_AS_OF_DATE, 95),
          });
          continue;
        }

        if (fac.id === 'fac-c') {
          // Oakridge Community Hospital: 20 units
          const history = Array.from(
            { length: 90 },
            () => Math.round((1.8 + rng() * 0.4) * 10) / 10,
          );
          consumption.push({ facilityId: fac.id, medicineId: med.id, dailyHistory: history });
          batches.push({
            id: `batch-${batchCounter++}`,
            facilityId: fac.id,
            medicineId: med.id,
            lotNumber: 'LOT-INS-C1',
            quantity: 20,
            expiryDate: addDays(SIMULATED_AS_OF_DATE, 60),
          });
          continue;
        }
      }

      const baseDemand = 1.6 + rng() * 3.2;
      const trendSlope = (rng() - 0.45) * 0.012;
      const history = Array.from({ length: 90 }, (_, dayIdx) => {
        const seasonal = Math.sin(dayIdx / 7) * 0.3;
        const noise = (rng() - 0.5) * 0.9;
        return Math.max(
          0.2,
          Math.round((baseDemand + trendSlope * dayIdx + seasonal + noise) * 10) / 10,
        );
      });
      consumption.push({ facilityId: fac.id, medicineId: med.id, dailyHistory: history });

      const isSecondaryStockout = fac.id === 'fac-d' && med.id === 'med-02';
      const isSecondarySurplus = fac.id === 'fac-b' && med.id === 'med-02';
      const isExpiryOnly = fac.id === 'fac-c' && med.id === 'med-04';

      if (isSecondaryStockout) {
        const qty = Math.max(5, Math.round(baseDemand * 5));
        batches.push({
          id: `batch-${batchCounter++}`,
          facilityId: fac.id,
          medicineId: med.id,
          lotNumber: `LOT-AMX-D1`,
          quantity: qty,
          expiryDate: addDays(SIMULATED_AS_OF_DATE, 55),
        });
      } else if (isSecondarySurplus) {
        const nearExpQty = Math.round(baseDemand * 28);
        const longExpQty = Math.round(baseDemand * 18);
        batches.push({
          id: `batch-${batchCounter++}`,
          facilityId: fac.id,
          medicineId: med.id,
          lotNumber: `LOT-AMX-B1`,
          quantity: nearExpQty,
          expiryDate: addDays(SIMULATED_AS_OF_DATE, 20),
        });
        batches.push({
          id: `batch-${batchCounter++}`,
          facilityId: fac.id,
          medicineId: med.id,
          lotNumber: `LOT-AMX-B2`,
          quantity: longExpQty,
          expiryDate: addDays(SIMULATED_AS_OF_DATE, 110),
        });
      } else if (isExpiryOnly) {
        const nearExpQty = Math.round(baseDemand * 35);
        batches.push({
          id: `batch-${batchCounter++}`,
          facilityId: fac.id,
          medicineId: med.id,
          lotNumber: `LOT-ORS-C1`,
          quantity: nearExpQty,
          expiryDate: addDays(SIMULATED_AS_OF_DATE, 16),
        });
      } else {
        const coverDays = 14 + Math.floor(rng() * 14);
        const totalQty = Math.max(12, Math.round(baseDemand * coverDays));
        const firstQty = Math.ceil(totalQty * 0.5);
        const secondQty = totalQty - firstQty;
        batches.push({
          id: `batch-${batchCounter++}`,
          facilityId: fac.id,
          medicineId: med.id,
          lotNumber: `LOT-${med.id.toUpperCase()}-${fac.id.slice(-1).toUpperCase()}1`,
          quantity: firstQty,
          expiryDate: addDays(SIMULATED_AS_OF_DATE, 45 + Math.floor(rng() * 35)),
        });
        if (secondQty > 0) {
          batches.push({
            id: `batch-${batchCounter++}`,
            facilityId: fac.id,
            medicineId: med.id,
            lotNumber: `LOT-${med.id.toUpperCase()}-${fac.id.slice(-1).toUpperCase()}2`,
            quantity: secondQty,
            expiryDate: addDays(SIMULATED_AS_OF_DATE, 95 + Math.floor(rng() * 75)),
          });
        }
      }
    }
  }

  return { batches, consumption };
}
