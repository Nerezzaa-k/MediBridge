import { describe, expect, it } from 'vitest';
import {
  createSeedData,
  DEFAULT_SETTINGS,
  FACILITIES,
  MEDICINES,
  TRANSPORT_ROUTES,
} from '../../data/seed';
import { runSupplyEngine } from '../engine';
import { buildTodayQueue } from '../todayQueue';

describe('Today Queue Merging & Sorting', () => {
  it('merges Facility B Medicine X expiry into Facility A Medicine X shortage row', () => {
    const { batches, consumption } = createSeedData();
    const engine = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    const { items, stats } = buildTodayQueue(FACILITIES, MEDICINES, engine);

    // First item must be Facility A / Medicine X (~4 days left)
    expect(items[0]?.facilityId).toBe('fac-a');
    expect(items[0]?.medicineId).toBe('med-x');
    expect(items[0]?.daysLeft).toBe(4);
    expect(items[0]?.suggestedFix).toContain('Prevents stockout at Facility A');
    expect(items[0]?.suggestedFix).toContain('saves');

    // Facility B / Medicine X expiry must NOT appear as a separate duplicate row
    const duplicateExpiry = items.find(
      (i) => i.facilityId === 'fac-b' && i.medicineId === 'med-x' && i.focus === 'expiry',
    );
    expect(duplicateExpiry).toBeUndefined();

    expect(stats.shortagesCount).toBeGreaterThan(0);
    expect(stats.fixableByTransferCount).toBeGreaterThan(0);
    expect(stats.unitsAtRiskOfExpiring).toBeGreaterThan(0);
  });

  it('sorts all shortages first by daysLeft ascending, then expiry-only items by daysUntilExpiry ascending', () => {
    const { batches, consumption } = createSeedData();
    const engine = runSupplyEngine({
      facilities: FACILITIES,
      medicines: MEDICINES,
      batches,
      consumption,
      routes: TRANSPORT_ROUTES,
      settings: DEFAULT_SETTINGS,
      approvedTransfers: [],
      rejectedRecommendationIds: new Set(),
    });

    const { items } = buildTodayQueue(FACILITIES, MEDICINES, engine);
    const firstExpiryIdx = items.findIndex((i) => i.focus === 'expiry');

    if (firstExpiryIdx !== -1) {
      const shortages = items.slice(0, firstExpiryIdx);
      const expiries = items.slice(firstExpiryIdx);

      expect(shortages.every((s) => s.focus === 'stockout')).toBe(true);
      expect(expiries.every((e) => e.focus === 'expiry')).toBe(true);

      for (let i = 1; i < shortages.length; i++) {
        const curr = shortages[i];
        const prev = shortages[i - 1];
        if (curr && prev) {
          expect(curr.sortDays).toBeGreaterThanOrEqual(prev.sortDays);
        }
      }
      for (let i = 1; i < expiries.length; i++) {
        const curr = expiries[i];
        const prev = expiries[i - 1];
        if (curr && prev) {
          expect(curr.sortDays).toBeGreaterThanOrEqual(prev.sortDays);
        }
      }
    }
  });
});
