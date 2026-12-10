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
    name: 'Facility A — Metro General Hospital',
    type: 'Hospital',
    coordinates: { x: 105, y: 95 },
    hasColdChain: true,
    region: 'Metro North',
  },
  {
    id: 'fac-b',
    code: 'Facility B',
    name: 'Facility B — Northside Regional Hub',
    type: 'Regional Center',
    coordinates: { x: 455, y: 80 },
    hasColdChain: true,
    region: 'Metro East',
  },
  {
    id: 'fac-c',
    code: 'Facility C',
    name: 'Facility C — Valley Community Clinic',
    type: 'Community Clinic',
    coordinates: { x: 280, y: 190 },
    hasColdChain: true,
    region: 'Central Valley',
  },
  {
    id: 'fac-d',
    code: 'Facility D',
    name: 'Facility D — Eastport Rural Post',
    type: 'Rural Post',
    coordinates: { x: 495, y: 260 },
    hasColdChain: false,
    region: 'Eastport',
  },
  {
    id: 'fac-e',
    code: 'Facility E',
    name: 'Facility E — Southgate Urgent Care',
    type: 'Urgent Care',
    coordinates: { x: 120, y: 265 },
    hasColdChain: true,
    region: 'Southgate',
  },
];

export const MEDICINES: Medicine[] = [
  {
    id: 'med-x',
    name: 'Medicine X (Insulin Glargine 100U/mL)',
    category: 'Endocrine',
    unit: 'vials',
    requiresColdChain: true,
    unitCostUsd: 38,
    supplierLeadTimeDays: 7,
  },
  {
    id: 'med-02',
    name: 'Ceftriaxone 1g IV',
    category: 'Antibiotic',
    unit: 'vials',
    requiresColdChain: false,
    unitCostUsd: 12,
    supplierLeadTimeDays: 5,
  },
  {
    id: 'med-03',
    name: 'Epinephrine 1mg/mL Auto-Injector',
    category: 'Emergency',
    unit: 'pens',
    requiresColdChain: false,
    unitCostUsd: 64,
    supplierLeadTimeDays: 6,
  },
  {
    id: 'med-04',
    name: 'Amoxicillin-Clavulanate 875mg',
    category: 'Antibiotic',
    unit: 'packs',
    requiresColdChain: false,
    unitCostUsd: 14,
    supplierLeadTimeDays: 5,
  },
  {
    id: 'med-05',
    name: 'Oxytocin 10 IU/mL',
    category: 'Emergency',
    unit: 'ampoules',
    requiresColdChain: true,
    unitCostUsd: 9,
    supplierLeadTimeDays: 8,
  },
  {
    id: 'med-06',
    name: 'Albuterol Sulfate Inhaler',
    category: 'Respiratory',
    unit: 'inhalers',
    requiresColdChain: false,
    unitCostUsd: 24,
    supplierLeadTimeDays: 6,
  },
  {
    id: 'med-07',
    name: 'Metoprolol Tartrate 50mg',
    category: 'Cardiovascular',
    unit: 'bottles',
    requiresColdChain: false,
    unitCostUsd: 18,
    supplierLeadTimeDays: 7,
  },
  {
    id: 'med-08',
    name: 'Azithromycin 500mg',
    category: 'Antibiotic',
    unit: 'packs',
    requiresColdChain: false,
    unitCostUsd: 16,
    supplierLeadTimeDays: 5,
  },
  {
    id: 'med-09',
    name: 'Heparin Sodium 5000U/mL',
    category: 'Cardiovascular',
    unit: 'vials',
    requiresColdChain: false,
    unitCostUsd: 22,
    supplierLeadTimeDays: 7,
  },
  {
    id: 'med-10',
    name: 'Tetanus Toxoid Vaccine',
    category: 'Emergency',
    unit: 'doses',
    requiresColdChain: true,
    unitCostUsd: 19,
    supplierLeadTimeDays: 10,
  },
  {
    id: 'med-11',
    name: 'Budesonide Nebulizer Suspension',
    category: 'Respiratory',
    unit: 'ampoules',
    requiresColdChain: false,
    unitCostUsd: 29,
    supplierLeadTimeDays: 6,
  },
  {
    id: 'med-12',
    name: 'Atorvastatin 20mg',
    category: 'Cardiovascular',
    unit: 'bottles',
    requiresColdChain: false,
    unitCostUsd: 15,
    supplierLeadTimeDays: 5,
  },
  {
    id: 'med-13',
    name: 'Vancomycin 1g IV',
    category: 'Antibiotic',
    unit: 'vials',
    requiresColdChain: false,
    unitCostUsd: 31,
    supplierLeadTimeDays: 8,
  },
  {
    id: 'med-14',
    name: 'Morphine Sulfate 10mg/mL',
    category: 'Analgesic',
    unit: 'ampoules',
    requiresColdChain: false,
    unitCostUsd: 27,
    supplierLeadTimeDays: 9,
  },
  {
    id: 'med-15',
    name: 'Metformin HCl 500mg',
    category: 'Endocrine',
    unit: 'bottles',
    requiresColdChain: false,
    unitCostUsd: 11,
    supplierLeadTimeDays: 5,
  },
  {
    id: 'med-16',
    name: 'Lisinopril 10mg',
    category: 'Cardiovascular',
    unit: 'bottles',
    requiresColdChain: false,
    unitCostUsd: 10,
    supplierLeadTimeDays: 5,
  },
  {
    id: 'med-17',
    name: 'Naloxone 4mg Nasal Spray',
    category: 'Emergency',
    unit: 'kits',
    requiresColdChain: false,
    unitCostUsd: 45,
    supplierLeadTimeDays: 7,
  },
  {
    id: 'med-18',
    name: 'Paracetamol 1g IV',
    category: 'Analgesic',
    unit: 'vials',
    requiresColdChain: false,
    unitCostUsd: 8,
    supplierLeadTimeDays: 4,
  },
  {
    id: 'med-19',
    name: 'Furosemide 40mg/4mL',
    category: 'Cardiovascular',
    unit: 'ampoules',
    requiresColdChain: false,
    unitCostUsd: 13,
    supplierLeadTimeDays: 6,
  },
  {
    id: 'med-20',
    name: 'Piperacillin-Tazobactam 4.5g',
    category: 'Antibiotic',
    unit: 'vials',
    requiresColdChain: false,
    unitCostUsd: 35,
    supplierLeadTimeDays: 7,
  },
  {
    id: 'med-21',
    name: 'Insulin Lispro 100U/mL',
    category: 'Endocrine',
    unit: 'vials',
    requiresColdChain: true,
    unitCostUsd: 42,
    supplierLeadTimeDays: 8,
  },
  {
    id: 'med-22',
    name: 'Hydrocortisone 100mg',
    category: 'Emergency',
    unit: 'vials',
    requiresColdChain: false,
    unitCostUsd: 17,
    supplierLeadTimeDays: 6,
  },
  {
    id: 'med-23',
    name: 'Ipratropium Bromide 0.5mg',
    category: 'Respiratory',
    unit: 'vials',
    requiresColdChain: false,
    unitCostUsd: 21,
    supplierLeadTimeDays: 6,
  },
  {
    id: 'med-24',
    name: 'Ketorolac 30mg/mL',
    category: 'Analgesic',
    unit: 'ampoules',
    requiresColdChain: false,
    unitCostUsd: 14,
    supplierLeadTimeDays: 5,
  },
];

export const TRANSPORT_ROUTES: TransportRoute[] = [
  { fromFacilityId: 'fac-a', toFacilityId: 'fac-b', transitDays: 2, distanceKm: 58 },
  { fromFacilityId: 'fac-a', toFacilityId: 'fac-c', transitDays: 1, distanceKm: 32 },
  { fromFacilityId: 'fac-a', toFacilityId: 'fac-d', transitDays: 3, distanceKm: 84 },
  { fromFacilityId: 'fac-a', toFacilityId: 'fac-e', transitDays: 1, distanceKm: 26 },
  { fromFacilityId: 'fac-b', toFacilityId: 'fac-c', transitDays: 1, distanceKm: 34 },
  { fromFacilityId: 'fac-b', toFacilityId: 'fac-d', transitDays: 2, distanceKm: 41 },
  { fromFacilityId: 'fac-b', toFacilityId: 'fac-e', transitDays: 2, distanceKm: 66 },
  { fromFacilityId: 'fac-c', toFacilityId: 'fac-d', transitDays: 2, distanceKm: 45 },
  { fromFacilityId: 'fac-c', toFacilityId: 'fac-e', transitDays: 1, distanceKm: 29 },
  { fromFacilityId: 'fac-d', toFacilityId: 'fac-e', transitDays: 3, distanceKm: 79 },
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
      // Demo case: Medicine X
      if (med.id === 'med-x') {
        if (fac.id === 'fac-a') {
          // Facility A: 5 units, ~1.25/day => ~4 days of cover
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
            lotNumber: 'LOT-MX-A1',
            quantity: 5,
            expiryDate: addDays(SIMULATED_AS_OF_DATE, 45),
          });
          continue;
        }

        if (fac.id === 'fac-b') {
          // Facility B: 100 units total, with near-expiry batch likely to expire unused
          const history = Array.from(
            { length: 90 },
            () => Math.round((1.4 + rng() * 0.4) * 10) / 10,
          );
          consumption.push({ facilityId: fac.id, medicineId: med.id, dailyHistory: history });
          batches.push({
            id: `batch-${batchCounter++}`,
            facilityId: fac.id,
            medicineId: med.id,
            lotNumber: 'LOT-MX-B1',
            quantity: 45,
            expiryDate: addDays(SIMULATED_AS_OF_DATE, 18),
          });
          batches.push({
            id: `batch-${batchCounter++}`,
            facilityId: fac.id,
            medicineId: med.id,
            lotNumber: 'LOT-MX-B2',
            quantity: 55,
            expiryDate: addDays(SIMULATED_AS_OF_DATE, 95),
          });
          continue;
        }

        if (fac.id === 'fac-c') {
          // Facility C: 20 units
          const history = Array.from(
            { length: 90 },
            () => Math.round((1.8 + rng() * 0.4) * 10) / 10,
          );
          consumption.push({ facilityId: fac.id, medicineId: med.id, dailyHistory: history });
          batches.push({
            id: `batch-${batchCounter++}`,
            facilityId: fac.id,
            medicineId: med.id,
            lotNumber: 'LOT-MX-C1',
            quantity: 20,
            expiryDate: addDays(SIMULATED_AS_OF_DATE, 60),
          });
          continue;
        }
      }

      // General deterministic generation for remaining facility-medicine pairs
      const baseDemand = 1.5 + rng() * 4.5;
      const trendSlope = (rng() - 0.45) * 0.015;
      const history = Array.from({ length: 90 }, (_, dayIdx) => {
        const seasonal = Math.sin(dayIdx / 7) * 0.35;
        const noise = (rng() - 0.5) * 1.1;
        return Math.max(
          0.2,
          Math.round((baseDemand + trendSlope * dayIdx + seasonal + noise) * 10) / 10,
        );
      });
      consumption.push({ facilityId: fac.id, medicineId: med.id, dailyHistory: history });

      // Create 1-2 realistic batches, with a few controlled stockout & expiry scenarios
      const isSecondaryStockout =
        (fac.id === 'fac-e' && med.id === 'med-03') ||
        (fac.id === 'fac-d' && med.id === 'med-02') ||
        (fac.id === 'fac-c' && med.id === 'med-10');

      const isSecondarySurplus =
        (fac.id === 'fac-b' &&
          (med.id === 'med-03' || med.id === 'med-02' || med.id === 'med-10')) ||
        (fac.id === 'fac-a' && med.id === 'med-06');

      if (isSecondaryStockout) {
        const qty = Math.max(4, Math.round(baseDemand * 4.5));
        batches.push({
          id: `batch-${batchCounter++}`,
          facilityId: fac.id,
          medicineId: med.id,
          lotNumber: `LOT-${med.id.toUpperCase()}-${fac.id.slice(-1).toUpperCase()}1`,
          quantity: qty,
          expiryDate: addDays(SIMULATED_AS_OF_DATE, 50),
        });
      } else if (isSecondarySurplus) {
        const nearExpQty = Math.round(baseDemand * 26);
        const longExpQty = Math.round(baseDemand * 20);
        batches.push({
          id: `batch-${batchCounter++}`,
          facilityId: fac.id,
          medicineId: med.id,
          lotNumber: `LOT-${med.id.toUpperCase()}-${fac.id.slice(-1).toUpperCase()}1`,
          quantity: nearExpQty,
          expiryDate: addDays(SIMULATED_AS_OF_DATE, 21),
        });
        batches.push({
          id: `batch-${batchCounter++}`,
          facilityId: fac.id,
          medicineId: med.id,
          lotNumber: `LOT-${med.id.toUpperCase()}-${fac.id.slice(-1).toUpperCase()}2`,
          quantity: longExpQty,
          expiryDate: addDays(SIMULATED_AS_OF_DATE, 110),
        });
      } else {
        const coverDays = 14 + Math.floor(rng() * 20);
        const totalQty = Math.max(10, Math.round(baseDemand * coverDays));
        const firstQty = Math.ceil(totalQty * 0.45);
        const secondQty = totalQty - firstQty;
        batches.push({
          id: `batch-${batchCounter++}`,
          facilityId: fac.id,
          medicineId: med.id,
          lotNumber: `LOT-${med.id.toUpperCase()}-${fac.id.slice(-1).toUpperCase()}1`,
          quantity: firstQty,
          expiryDate: addDays(SIMULATED_AS_OF_DATE, 38 + Math.floor(rng() * 40)),
        });
        if (secondQty > 0) {
          batches.push({
            id: `batch-${batchCounter++}`,
            facilityId: fac.id,
            medicineId: med.id,
            lotNumber: `LOT-${med.id.toUpperCase()}-${fac.id.slice(-1).toUpperCase()}2`,
            quantity: secondQty,
            expiryDate: addDays(SIMULATED_AS_OF_DATE, 90 + Math.floor(rng() * 90)),
          });
        }
      }
    }
  }

  return { batches, consumption };
}
