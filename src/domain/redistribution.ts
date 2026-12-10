import { round1, round2 } from './dateUtils';
import type {
  Batch,
  EngineSettings,
  ExpirySummary,
  Facility,
  ForecastResult,
  Medicine,
  RedistributionRecommendation,
  TransferConstraintCheck,
  TransportRoute,
} from './types';

export interface RedistributionInput {
  facilities: Facility[];
  medicines: Medicine[];
  batches: Batch[];
  routes: TransportRoute[];
  forecasts: Map<string, ForecastResult>;
  expiries: Map<string, ExpirySummary>;
  settings: EngineSettings;
  rejectedIds?: Set<string>;
}

export function keyFor(facilityId: string, medicineId: string): string {
  return `${facilityId}::${medicineId}`;
}

export function findTransitDays(
  routes: TransportRoute[],
  fromFacilityId: string,
  toFacilityId: string,
): number | null {
  if (fromFacilityId === toFacilityId) return 0;
  const direct = routes.find(
    (r) => r.fromFacilityId === fromFacilityId && r.toFacilityId === toFacilityId,
  );
  if (direct) return direct.transitDays;
  const reverse = routes.find(
    (r) => r.fromFacilityId === toFacilityId && r.toFacilityId === fromFacilityId,
  );
  return reverse ? reverse.transitDays : null;
}

export function buildRouteLookup(routes: TransportRoute[]): Map<string, number> {
  const lookup = new Map<string, number>();
  for (const r of routes) {
    const k = keyFor(r.fromFacilityId, r.toFacilityId);
    // Preserve first matching directional route (matches Array.prototype.find)
    if (!lookup.has(k)) {
      lookup.set(k, r.transitDays);
    }
  }
  return lookup;
}

export function computeRedistributionRecommendations(
  input: RedistributionInput,
): RedistributionRecommendation[] {
  const { facilities, medicines, routes, forecasts, expiries, settings, rejectedIds } = input;
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const routeLookup = buildRouteLookup(routes);
  const recommendations: RedistributionRecommendation[] = [];

  for (const medicine of medicines) {
    const atRiskRecipients = facilities.filter((f) => {
      const fc = forecasts.get(keyFor(f.id, medicine.id));
      return fc !== undefined && fc.daysOfCover <= settings.safetyStockDays;
    });

    const potentialDonors = facilities.filter((f) => {
      const fc = forecasts.get(keyFor(f.id, medicine.id));
      if (!fc) return false;
      const donorSafetyUnits = Math.ceil(fc.projectedDailyDemand * settings.safetyStockDays);
      return fc.currentStock > donorSafetyUnits + 2;
    });

    for (const recipient of atRiskRecipients) {
      const recFc = forecasts.get(keyFor(recipient.id, medicine.id));
      if (!recFc) continue;

      const targetRecipientUnits = Math.max(
        1,
        Math.ceil(recFc.projectedDailyDemand * (settings.safetyStockDays + 7) - recFc.currentStock),
      );

      for (const donor of potentialDonors) {
        if (donor.id === recipient.id) continue;
        const donorFc = forecasts.get(keyFor(donor.id, medicine.id));
        const donorExpiry = expiries.get(keyFor(donor.id, medicine.id));
        if (!donorFc || !donorExpiry) continue;

        const transitDays =
          donor.id === recipient.id ? 0 : (routeLookup.get(keyFor(donor.id, recipient.id)) ?? null);
        if (transitDays === null) continue;

        const donorSafetyUnits = Math.ceil(donorFc.projectedDailyDemand * settings.safetyStockDays);
        const donorSurplus = Math.max(0, donorFc.currentStock - donorSafetyUnits);
        if (donorSurplus < 1) continue;

        // Prefer near-expiry batches that are still usable after transit
        const candidateBatches = donorExpiry.batches
          .filter((b) => b.quantity > 0 && b.daysUntilExpiry > transitDays + 2)
          .slice()
          .sort((a, b) => {
            if (b.unitsAtRiskOfExpiry !== a.unitsAtRiskOfExpiry) {
              return b.unitsAtRiskOfExpiry - a.unitsAtRiskOfExpiry;
            }
            return a.daysUntilExpiry - b.daysUntilExpiry;
          });

        const chosenBatch = candidateBatches[0];
        if (!chosenBatch) continue;

        const maxUsableAtRecipient = Math.max(
          1,
          Math.floor((chosenBatch.daysUntilExpiry - transitDays) * recFc.projectedDailyDemand),
        );
        const transferQty = Math.min(
          targetRecipientUnits,
          donorSurplus,
          chosenBatch.quantity,
          maxUsableAtRecipient,
        );
        if (transferQty < 1) continue;

        const recId = `tx-${medicine.id}-${donor.id}-to-${recipient.id}-${chosenBatch.batchId}`;
        if (rejectedIds?.has(recId)) continue;

        const coldChainOk =
          !medicine.requiresColdChain || (donor.hasColdChain && recipient.hasColdChain);
        const arrivesBeforeStockout = transitDays < recFc.daysOfCover;
        const usableBeforeExpiry = chosenBatch.daysUntilExpiry > transitDays + 2;
        const donorKeepsSafetyStock = donorFc.currentStock - transferQty >= donorSafetyUnits;

        const constraints: TransferConstraintCheck[] = [
          {
            id: 'safety-stock',
            label: 'Donor retains safety stock',
            passed: donorKeepsSafetyStock,
            detail: `${donor.code} keeps ${donorFc.currentStock - transferQty} units (min ${donorSafetyUnits})`,
          },
          {
            id: 'before-stockout',
            label: 'Arrives before stockout',
            passed: arrivesBeforeStockout,
            detail: `Transit ${transitDays}d vs ${recFc.daysOfCover}d cover at ${recipient.code}`,
          },
          {
            id: 'before-expiry',
            label: 'Usable before expiry',
            passed: usableBeforeExpiry,
            detail: `Lot ${chosenBatch.lotNumber} expires in ${chosenBatch.daysUntilExpiry}d (transit ${transitDays}d)`,
          },
          {
            id: 'cold-chain',
            label: 'Cold-chain compatible',
            passed: coldChainOk,
            detail: medicine.requiresColdChain
              ? `Requires 2-8°C: ${donor.code} (${donor.hasColdChain ? 'Yes' : 'No'}) -> ${recipient.code} (${recipient.hasColdChain ? 'Yes' : 'No'})`
              : 'Ambient storage compatible',
          },
        ];

        const allConstraintsPassed = constraints.every((c) => c.passed);
        if (!allConstraintsPassed) continue;

        const unitsSavedFromExpiry = Math.min(transferQty, chosenBatch.unitsAtRiskOfExpiry);
        const recipientAfterDaysOfCover = round1(
          (recFc.currentStock + transferQty) / Math.max(0.1, recFc.projectedDailyDemand),
        );
        const donorAfterDaysOfCover = round1(
          (donorFc.currentStock - transferQty) / Math.max(0.1, donorFc.projectedDailyDemand),
        );

        // Score prioritizes expiry rescue, urgency of recipient, and shorter transit
        const expiryBonus = unitsSavedFromExpiry * 4 + (chosenBatch.daysUntilExpiry <= 30 ? 25 : 0);
        const urgencyBonus = Math.max(0, 10 - recFc.daysOfCover) * 6;
        const transitPenalty = transitDays * 8;
        const score = round2(expiryBonus + urgencyBonus + transferQty * 0.5 - transitPenalty);

        const donorName = facilityMap.get(donor.id)?.code ?? donor.id;
        const recName = facilityMap.get(recipient.id)?.code ?? recipient.id;

        recommendations.push({
          id: recId,
          medicineId: medicine.id,
          fromFacilityId: donor.id,
          toFacilityId: recipient.id,
          batchId: chosenBatch.batchId,
          lotNumber: chosenBatch.lotNumber,
          quantity: transferQty,
          transitDays,
          batchDaysUntilExpiry: chosenBatch.daysUntilExpiry,
          recipientBeforeDaysOfCover: recFc.daysOfCover,
          recipientAfterDaysOfCover,
          donorBeforeDaysOfCover: donorFc.daysOfCover,
          donorAfterDaysOfCover,
          unitsSavedFromExpiry,
          score,
          constraints,
          allConstraintsPassed,
          reason:
            unitsSavedFromExpiry > 0
              ? `Prevents stockout at ${recName} (${recFc.daysOfCover}d cover) and saves ${unitsSavedFromExpiry} units from expiring at ${donorName}.`
              : `Rebalances surplus from ${donorName} to cover ${recName} (${recFc.daysOfCover}d cover).`,
        });
      }
    }
  }

  // Deduplicate so each (medicine, recipient) picks the highest-scoring donor first, while keeping alternatives
  return recommendations.sort((a, b) => b.score - a.score);
}
