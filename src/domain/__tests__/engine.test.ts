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
import { analyzeExpiryFefo } from '../expiry';
import { buildRuleBasedExplanation } from '../explainFallback';
import {
  computeDailyTrend,
  computeWeightedMovingAverage,
  forecastDemandAndStockout,
} from '../forecast';
import { computeProcurementRecommendations } from '../procurement';
import { keyFor } from '../redistribution';
import type {
  Batch,
  ConsumptionSeries,
  Facility,
  ForecastResult,
  Medicine,
  TransportRoute,
} from '../types';

describe('Forecast Engine', () => {
  it('computes weighted moving average and upward trend accurately', () => {
    const history = [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5];
    const wma = computeWeightedMovingAverage(history, 14);
    const trend = computeDailyTrend(history, 14);
    expect(wma).toBeGreaterThan(3);
    expect(trend).toBeGreaterThan(0.25);
  });

  it('predicts ~4 days of cover and stockout date for Demo Facility A / Medicine X', () => {
    const { batches, consumption } = createSeedData();
    const series = consumption.find((c) => c.facilityId === 'fac-a' && c.medicineId === 'med-x');
    const result = forecastDemandAndStockout('fac-a', 'med-x', batches, series, DEFAULT_SETTINGS);

    expect(result.currentStock).toBe(5);
    expect(result.daysOfCover).toBeGreaterThanOrEqual(3);
    expect(result.daysOfCover).toBeLessThanOrEqual(5);
    expect(result.status).toBe('stockout');
    expect(result.stockoutDate).not.toBeNull();
    expect(result.projectionSeries.some((p) => p.isStockoutDay)).toBe(true);
  });
});

describe('Expiry Engine (FEFO)', () => {
  it('consumes earliest-expiring batch first and flags unused expiring units', () => {
    const batches: Batch[] = [
      {
        id: 'b1',
        facilityId: 'fac-b',
        medicineId: 'med-x',
        lotNumber: 'LOT-EARLY',
        quantity: 45,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 18),
      },
      {
        id: 'b2',
        facilityId: 'fac-b',
        medicineId: 'med-x',
        lotNumber: 'LOT-LATE',
        quantity: 55,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 95),
      },
    ];

    const summary = analyzeExpiryFefo('fac-b', 'med-x', batches, 1.5, SIMULATED_AS_OF_DATE);
    expect(summary.batches[0]?.lotNumber).toBe('LOT-EARLY');
    expect(summary.batches[0]?.unitsConsumedBeforeExpiry).toBe(27);
    expect(summary.batches[0]?.unitsAtRiskOfExpiry).toBe(18);
    expect(summary.batches[0]?.recommendedAction).toBe('REDISTRIBUTE');
    expect(summary.totalUnitsAtRisk).toBe(18);
  });

  it('marks past-due batches as EXPIRED and imminent risk as URGENT_DISPATCH', () => {
    const batches: Batch[] = [
      {
        id: 'b-exp',
        facilityId: 'fac-1',
        medicineId: 'med-1',
        lotNumber: 'LOT-PAST',
        quantity: 10,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, -2),
      },
      {
        id: 'b-urg',
        facilityId: 'fac-1',
        medicineId: 'med-1',
        lotNumber: 'LOT-SOON',
        quantity: 30,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 10),
      },
    ];
    const summary = analyzeExpiryFefo('fac-1', 'med-1', batches, 1, SIMULATED_AS_OF_DATE);
    expect(summary.batches[0]?.recommendedAction).toBe('EXPIRED');
    expect(summary.batches[1]?.recommendedAction).toBe('URGENT_DISPATCH');
  });
});

describe('Redistribution Engine Constraints', () => {
  const baseFacilities: Facility[] = [
    {
      id: 'donor',
      code: 'Donor',
      name: 'Donor Hub',
      type: 'Regional Center',
      coordinates: { x: 100, y: 100 },
      hasColdChain: true,
      region: 'North',
    },
    {
      id: 'rec',
      code: 'Recipient',
      name: 'Recipient Clinic',
      type: 'Clinic' as Facility['type'],
      coordinates: { x: 200, y: 100 },
      hasColdChain: true,
      region: 'South',
    },
  ];
  const coldMed: Medicine = {
    id: 'm1',
    code: 'Med 1',
    name: 'Cold Med',
    category: 'Endocrine',
    unit: 'vials',
    requiresColdChain: true,
    unitCostUsd: 20,
    supplierLeadTimeDays: 7,
  };

  function runSingleTransferCheck(opts: {
    donorHasColdChain?: boolean;
    recHasColdChain?: boolean;
    transitDays?: number;
    batchExpiryDays?: number;
    donorStock?: number;
    recStock?: number;
  }) {
    const donorBase = baseFacilities[0];
    const recBase = baseFacilities[1];
    if (!donorBase || !recBase) throw new Error('Missing base facilities');
    const facilities: Facility[] = [
      { ...donorBase, hasColdChain: opts.donorHasColdChain ?? true },
      { ...recBase, hasColdChain: opts.recHasColdChain ?? true },
    ];
    const routes: TransportRoute[] = [
      {
        fromFacilityId: 'donor',
        toFacilityId: 'rec',
        transitDays: opts.transitDays ?? 2,
        distanceKm: 30,
      },
    ];
    const batches: Batch[] = [
      {
        id: 'b-d',
        facilityId: 'donor',
        medicineId: 'm1',
        lotNumber: 'L1',
        quantity: opts.donorStock ?? 80,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, opts.batchExpiryDays ?? 25),
      },
      {
        id: 'b-r',
        facilityId: 'rec',
        medicineId: 'm1',
        lotNumber: 'L2',
        quantity: opts.recStock ?? 4,
        expiryDate: addDays(SIMULATED_AS_OF_DATE, 40),
      },
    ];
    const series: ConsumptionSeries[] = [
      { facilityId: 'donor', medicineId: 'm1', dailyHistory: Array(30).fill(2) },
      { facilityId: 'rec', medicineId: 'm1', dailyHistory: Array(30).fill(1) },
    ];
    return runSupplyEngine({
      facilities,
      medicines: [coldMed],
      batches,
      consumption: series,
      routes,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });
  }

  it('approves valid transfer when all constraints pass', () => {
    const snap = runSingleTransferCheck({});
    expect(snap.redistributions.length).toBe(1);
    expect(snap.redistributions[0]?.allConstraintsPassed).toBe(true);
  });

  it('blocks transfer if recipient lacks cold-chain capability', () => {
    const snap = runSingleTransferCheck({ recHasColdChain: false });
    expect(snap.redistributions.length).toBe(0);
  });

  it('blocks transfer if transit time >= recipient days of cover (arrives after stockout)', () => {
    // recStock = 4, demand = 1/day => 4 days of cover; transitDays = 5 fails
    const snap = runSingleTransferCheck({ transitDays: 5, recStock: 4 });
    expect(snap.redistributions.length).toBe(0);
  });

  it('blocks transfer if batch expires before or too soon after arrival', () => {
    // batch expires in 3 days, transit is 2 days => fails usableBeforeExpiry (> transitDays + 2)
    const snap = runSingleTransferCheck({ batchExpiryDays: 3, transitDays: 2 });
    expect(snap.redistributions.length).toBe(0);
  });

  it('blocks transfer if donor would fall below safety stock', () => {
    // donor demand = 2/day, safetyStockDays = 7 => min 14 units; donorStock = 15 has < 3 surplus
    const snap = runSingleTransferCheck({ donorStock: 15 });
    expect(snap.redistributions.length).toBe(0);
  });

  it('recommends Facility B -> Facility A transfer for Medicine X in seed data', () => {
    const { batches, consumption } = createSeedData();
    const snap = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });
    const medXRec = snap.redistributions.find(
      (r) => r.medicineId === 'med-x' && r.fromFacilityId === 'fac-b' && r.toFacilityId === 'fac-a',
    );
    expect(medXRec).toBeDefined();
    expect(medXRec?.unitsSavedFromExpiry).toBeGreaterThan(0);
    expect(medXRec?.recipientAfterDaysOfCover).toBeGreaterThan(
      medXRec?.recipientBeforeDaysOfCover ?? 0,
    );
  });
});

describe('Procurement Engine', () => {
  it('counts approved inbound transfer stock once (via updated currentStock, without double-counting)', () => {
    const med = MEDICINES[0];
    const fac = FACILITIES[0];
    if (!med || !fac) throw new Error('Missing seed data');

    const baseForecast: ForecastResult = {
      facilityId: fac.id,
      medicineId: med.id,
      currentStock: 5,
      weightedDailyDemand: 2,
      dailyTrend: 0,
      projectedDailyDemand: 2,
      demandStdDev: 0.5,
      daysOfCover: 2.5,
      stockoutDate: addDays(SIMULATED_AS_OF_DATE, 3),
      confidence: 'high',
      status: 'stockout',
      projectionSeries: [],
    };

    const forecastsBefore = new Map<string, ForecastResult>([
      [keyFor(fac.id, med.id), baseForecast],
    ]);
    const forecastsAfter = new Map<string, ForecastResult>([
      [keyFor(fac.id, med.id), { ...baseForecast, currentStock: 20, daysOfCover: 10 }],
    ]);

    const withoutTransfer = computeProcurementRecommendations(
      [fac],
      [med],
      forecastsBefore,
      [],
      DEFAULT_SETTINGS,
    );
    const withTransfer = computeProcurementRecommendations(
      [fac],
      [med],
      forecastsAfter,
      [
        {
          id: 'app-1',
          recommendationId: 'tx-1',
          medicineId: med.id,
          fromFacilityId: 'fac-b',
          toFacilityId: fac.id,
          batchId: 'b1',
          quantity: 15,
          transitDays: 2,
          approvedAt: SIMULATED_AS_OF_DATE,
          unitsSavedFromExpiry: 10,
          preventedStockout: true,
        },
      ],
      DEFAULT_SETTINGS,
    );

    const beforeQty = withoutTransfer[0]?.recommendedOrderQty ?? 0;
    const afterQty = withTransfer[0]?.recommendedOrderQty ?? 0;
    expect(beforeQty - afterQty).toBe(15);
    expect(withTransfer[0]?.inboundApprovedUnits).toBe(15);
  });
});

describe('AI Explanation Rule-Based Fallback', () => {
  it('produces structured explanation using only provided computed facts', () => {
    const res = buildRuleBasedExplanation({
      facilityName: 'Facility A',
      medicineName: 'Medicine X',
      currentStock: 5,
      projectedDailyDemand: 1.3,
      daysOfCover: 3.8,
      stockoutDate: '2026-12-14',
      expiringUnitsAtNetwork: 18,
      suggestedTransfer: {
        fromFacilityName: 'Facility B',
        toFacilityName: 'Facility A',
        quantity: 13,
        transitDays: 2,
        recipientAfterDaysOfCover: 13.8,
      },
    });
    expect(res.source).toBe('rule-based');
    expect(res.cause).toContain('5 units');
    expect(res.action).toContain('13 units');
    expect(res.riskIfIgnored).toContain('2026-12-14');
    expect(res.affectedFacilities).toEqual(['Facility A', 'Facility B']);
  });
});
