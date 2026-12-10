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
import { forecastDemandAndStockout } from '../forecast';
import { buildRouteLookup } from '../redistribution';
import type { Batch, ConsumptionSeries, TransportRoute } from '../types';

describe('Performance, Directionality & Boundary Regression Tests', () => {
  it('buildRouteLookup preserves asymmetric routes, missing reverse routes, duplicate first-match, and missing routes', () => {
    const routes: TransportRoute[] = [
      { fromFacilityId: 'fac-a', toFacilityId: 'fac-b', transitDays: 2, distanceKm: 20 },
      { fromFacilityId: 'fac-b', toFacilityId: 'fac-a', transitDays: 5, distanceKm: 50 },
      { fromFacilityId: 'fac-a', toFacilityId: 'fac-b', transitDays: 9, distanceKm: 90 }, // duplicate
      { fromFacilityId: 'fac-a', toFacilityId: 'fac-c', transitDays: 1, distanceKm: 10 }, // no reverse
    ];

    const lookup = buildRouteLookup(routes);

    // Asymmetric + duplicate keeps first match
    expect(lookup.get('fac-a::fac-b')).toBe(2);
    expect(lookup.get('fac-b::fac-a')).toBe(5);

    // Missing reverse route is NOT invented
    expect(lookup.get('fac-a::fac-c')).toBe(1);
    expect(lookup.get('fac-c::fac-a')).toBeUndefined();

    // Missing route in both directions
    expect(lookup.get('fac-b::fac-c')).toBeUndefined();
    expect(lookup.get('fac-c::fac-b')).toBeUndefined();
  });

  it('computeRedistributionRecommendations does not invent a reverse route when only one direction exists', () => {
    const med = MEDICINES[1]; // Amoxicillin (no cold chain)
    const facA = FACILITIES[0];
    const facB = FACILITIES[1];
    if (!med || !facA || !facB) throw new Error('Missing fixtures');

    // Route only exists A -> B, NOT B -> A
    const oneWayRoutes: TransportRoute[] = [
      { fromFacilityId: facA.id, toFacilityId: facB.id, transitDays: 1, distanceKm: 15 },
    ];

    const batches: Batch[] = [
      {
        id: 'b-a-low',
        facilityId: facA.id,
        medicineId: med.id,
        lotNumber: 'L-A',
        quantity: 3,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 40),
      },
      {
        id: 'b-b-high',
        facilityId: facB.id,
        medicineId: med.id,
        lotNumber: 'L-B',
        quantity: 80,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 20),
      },
    ];
    const consumption: ConsumptionSeries[] = [
      { facilityId: facA.id, medicineId: med.id, dailyHistory: Array(30).fill(1) },
      { facilityId: facB.id, medicineId: med.id, dailyHistory: Array(30).fill(1) },
    ];

    const snap = runSupplyEngine({
      facilities: [facA, facB],
      medicines: [med],
      batches,
      consumption,
      routes: oneWayRoutes,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    // B -> A must not be recommended because only A -> B exists
    expect(snap.redistributions).toHaveLength(0);
  });

  it('runSupplyEngine ignores zero and negative-quantity batches identically to baseline', () => {
    const { batches, consumption } = createSeedData();
    const withEdgeBatches: Batch[] = [
      ...batches,
      {
        id: 'b-zero-1',
        facilityId: 'fac-a',
        medicineId: 'med-x',
        lotNumber: 'LOT-EMPTY',
        quantity: 0,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 2),
      },
      {
        id: 'b-neg-1',
        facilityId: 'fac-b',
        medicineId: 'med-x',
        lotNumber: 'LOT-NEG',
        quantity: -5,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 5),
      },
    ];

    const baseline = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    const withEdge = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches: withEdgeBatches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    expect(withEdge.kpis).toEqual(baseline.kpis);
    expect(withEdge.redistributions).toEqual(baseline.redistributions);
    expect(withEdge.procurements).toEqual(baseline.procurements);
  });

  it('forecastDemandAndStockout handles month, year, and leap-day boundaries without mutating settings', () => {
    const { batches, consumption } = createSeedData();
    const series = consumption.find((c) => c.facilityId === 'fac-a' && c.medicineId === 'med-x');

    const cases = [
      { asOfDate: '2026-01-30', expectedDay1: '2026-01-31', expectedDay2: '2026-02-01' },
      { asOfDate: '2026-12-30', expectedDay1: '2026-12-31', expectedDay2: '2027-01-01' },
      { asOfDate: '2024-02-28', expectedDay1: '2024-02-29', expectedDay2: '2024-03-01' },
      { asOfDate: '2025-02-28', expectedDay1: '2025-03-01', expectedDay2: '2025-03-02' },
    ];

    for (const c of cases) {
      const settings = { ...DEFAULT_SETTINGS, asOfDate: c.asOfDate, forecastWindowDays: 3 };
      const fc = forecastDemandAndStockout('fac-a', 'med-x', batches, series, settings);
      expect(settings.asOfDate).toBe(c.asOfDate);
      expect(fc.projectionSeries[0]?.date).toBe(c.asOfDate);
      expect(fc.projectionSeries[1]?.date).toBe(c.expectedDay1);
      expect(fc.projectionSeries[2]?.date).toBe(c.expectedDay2);
    }
  });
});
