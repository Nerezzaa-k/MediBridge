import type { EngineSnapshot } from './engine';
import type { Facility, Medicine } from './types';

export interface TodayQueueItem {
  id: string;
  facilityId: string;
  medicineId: string;
  focus: 'stockout' | 'expiry';
  sortDays: number;
  daysLeft: number;
  daysUntilExpiry: number | null;
  medicineName: string;
  medicineCode: string;
  facilityName: string;
  facilityCode: string;
  unit: string;
  suggestedFix: string;
  badgeLabel: 'Urgent' | 'Watch' | 'Expiry';
  badgeVariant: 'urgent' | 'watch' | 'expiry';
  hasTransferProposal: boolean;
}

export interface TodaySummaryStats {
  shortagesCount: number;
  fixableByTransferCount: number;
  unitsAtRiskOfExpiring: number;
}

export function buildTodayQueue(
  facilities: Facility[],
  medicines: Medicine[],
  engine: EngineSnapshot,
): {
  items: TodayQueueItem[];
  stats: TodaySummaryStats;
} {
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));

  const shortageItems: TodayQueueItem[] = [];
  const coveredExpiryKeys = new Set<string>();
  const fixableShortageKeys = new Set<string>();

  for (const fc of engine.forecasts.values()) {
    if (fc.daysOfCover <= 7) {
      const fac = facilityMap.get(fc.facilityId);
      const med = medicineMap.get(fc.medicineId);
      if (!fac || !med) continue;

      const matchingTransfer = engine.redistributions.find(
        (r) => r.toFacilityId === fac.id && r.medicineId === med.id,
      );
      const donor = matchingTransfer ? facilityMap.get(matchingTransfer.fromFacilityId) : undefined;
      const matchingOrder = engine.procurements.find(
        (p) => p.facilityId === fac.id && p.medicineId === med.id,
      );

      if (matchingTransfer && donor) {
        fixableShortageKeys.add(`${fac.id}::${med.id}`);
        if (matchingTransfer.unitsSavedFromExpiry > 0) {
          coveredExpiryKeys.add(`${donor.id}::${med.id}`);
        }
      }

      const daysRounded = Math.max(1, Math.round(fc.daysOfCover));
      let suggestedFix = 'Review stock and supplier lead time';
      if (matchingTransfer && donor) {
        suggestedFix =
          matchingTransfer.unitsSavedFromExpiry > 0
            ? `Move ${matchingTransfer.quantity} ${med.unit} from ${donor.name} (${donor.code}). Prevents stockout at ${fac.code} and saves ${matchingTransfer.unitsSavedFromExpiry} ${med.unit} from expiring at ${donor.code}.`
            : `Move ${matchingTransfer.quantity} ${med.unit} from ${donor.name} (${donor.code}) (${matchingTransfer.transitDays} days travel).`;
      } else if (matchingOrder) {
        suggestedFix = `Order ${matchingOrder.recommendedOrderQty} ${med.unit} from supplier by ${matchingOrder.orderByDate}.`;
      }

      shortageItems.push({
        id: `shortage-${fac.id}-${med.id}`,
        facilityId: fac.id,
        medicineId: med.id,
        focus: 'stockout',
        sortDays: fc.daysOfCover,
        daysLeft: daysRounded,
        daysUntilExpiry: null,
        medicineName: med.name,
        medicineCode: med.code,
        facilityName: fac.name,
        facilityCode: fac.code,
        unit: med.unit,
        suggestedFix,
        badgeLabel: fc.daysOfCover <= 5 ? 'Urgent' : 'Watch',
        badgeVariant: fc.daysOfCover <= 5 ? 'urgent' : 'watch',
        hasTransferProposal: Boolean(matchingTransfer),
      });
    }
  }

  shortageItems.sort((a, b) => a.sortDays - b.sortDays);

  const expiryItems: TodayQueueItem[] = [];
  let unitsAtRiskOfExpiring = 0;

  for (const exp of engine.expiries.values()) {
    unitsAtRiskOfExpiring += exp.totalUnitsAtRisk;
    if (exp.totalUnitsAtRisk <= 0) continue;

    const key = `${exp.facilityId}::${exp.medicineId}`;
    if (coveredExpiryKeys.has(key)) continue;

    const fac = facilityMap.get(exp.facilityId);
    const med = medicineMap.get(exp.medicineId);
    if (!fac || !med) continue;

    const earliest = exp.batches.find((b) => b.unitsAtRiskOfExpiry > 0);
    if (!earliest) continue;

    const outbound = engine.redistributions.find(
      (r) => r.fromFacilityId === fac.id && r.medicineId === med.id,
    );
    const target = outbound ? facilityMap.get(outbound.toFacilityId) : undefined;

    expiryItems.push({
      id: `expiry-${fac.id}-${med.id}`,
      facilityId: fac.id,
      medicineId: med.id,
      focus: 'expiry',
      sortDays: earliest.daysUntilExpiry,
      daysLeft: earliest.daysUntilExpiry,
      daysUntilExpiry: earliest.daysUntilExpiry,
      medicineName: med.name,
      medicineCode: med.code,
      facilityName: fac.name,
      facilityCode: fac.code,
      unit: med.unit,
      suggestedFix:
        outbound && target
          ? `Move ${outbound.quantity} ${med.unit} to ${target.name} (${target.code}) to prevent ${exp.totalUnitsAtRisk} ${med.unit} expiring unused.`
          : `${exp.totalUnitsAtRisk} ${med.unit} at risk of expiring unused (${earliest.lotNumber}). Use first or redistribute.`,
      badgeLabel: 'Expiry',
      badgeVariant: 'expiry',
      hasTransferProposal: Boolean(outbound),
    });
  }

  expiryItems.sort((a, b) => a.sortDays - b.sortDays);

  return {
    items: [...shortageItems, ...expiryItems],
    stats: {
      shortagesCount: shortageItems.length,
      fixableByTransferCount: fixableShortageKeys.size,
      unitsAtRiskOfExpiring,
    },
  };
}
