import { STOCKOUT_CRITICAL_DAYS, STOCKOUT_RISK_DAYS } from './constants';
import type { EngineSnapshot } from './engine';
import { keyFor } from './redistribution';
import type { Facility, Medicine, ProcurementRecommendation, RedistributionRecommendation } from './types';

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

  const transferByRecipient = new Map<string, RedistributionRecommendation>();
  const transferByDonor = new Map<string, RedistributionRecommendation>();
  for (const r of engine.redistributions) {
    const recKey = keyFor(r.toFacilityId, r.medicineId);
    if (!transferByRecipient.has(recKey)) transferByRecipient.set(recKey, r);
    const donorKey = keyFor(r.fromFacilityId, r.medicineId);
    if (!transferByDonor.has(donorKey)) transferByDonor.set(donorKey, r);
  }

  const orderByPair = new Map<string, ProcurementRecommendation>();
  for (const p of engine.procurements) {
    orderByPair.set(keyFor(p.facilityId, p.medicineId), p);
  }

  const shortageItems: TodayQueueItem[] = [];
  const coveredExpiryKeys = new Set<string>();
  const fixableShortageKeys = new Set<string>();

  for (const fc of engine.forecasts.values()) {
    if (fc.daysOfCover <= STOCKOUT_RISK_DAYS) {
      const fac = facilityMap.get(fc.facilityId);
      const med = medicineMap.get(fc.medicineId);
      if (!fac || !med) continue;

      const pairKey = keyFor(fac.id, med.id);
      const matchingTransfer = transferByRecipient.get(pairKey);
      const donor = matchingTransfer ? facilityMap.get(matchingTransfer.fromFacilityId) : undefined;
      const matchingOrder = orderByPair.get(pairKey);

      if (matchingTransfer && donor) {
        fixableShortageKeys.add(pairKey);
        if (matchingTransfer.unitsSavedFromExpiry > 0) {
          coveredExpiryKeys.add(keyFor(donor.id, med.id));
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
        badgeLabel: fc.daysOfCover <= STOCKOUT_CRITICAL_DAYS ? 'Urgent' : 'Watch',
        badgeVariant: fc.daysOfCover <= STOCKOUT_CRITICAL_DAYS ? 'urgent' : 'watch',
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

    const key = keyFor(exp.facilityId, exp.medicineId);
    if (coveredExpiryKeys.has(key)) continue;

    const fac = facilityMap.get(exp.facilityId);
    const med = medicineMap.get(exp.medicineId);
    if (!fac || !med) continue;

    const earliest = exp.batches.find((b) => b.unitsAtRiskOfExpiry > 0);
    if (!earliest) continue;

    const outbound = transferByDonor.get(key);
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
