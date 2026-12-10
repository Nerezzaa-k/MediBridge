import { round1, round2 } from './dateUtils';
import type {
  Batch,
  BatchExpiryAnalysis,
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

function selectBestDonorBatch(
  batches: BatchExpiryAnalysis[],
  transitDays: number,
): BatchExpiryAnalysis | undefined {
  let best: BatchExpiryAnalysis | undefined;
  for (const b of batches) {
    if (b.quantity <= 0 || b.daysUntilExpiry <= transitDays + 2) continue;
    if (!best) {
      best = b;
      continue;
    }
    if (
      b.unitsAtRiskOfExpiry > best.unitsAtRiskOfExpiry ||
      (b.unitsAtRiskOfExpiry === best.unitsAtRiskOfExpiry &&
        b.daysUntilExpiry < best.daysUntilExpiry)
    ) {
      best = b;
    }
  }
  return best;
}

function buildTransferConstraints(params: {
  donor: Facility;
  recipient: Facility;
  medicine: Medicine;
  donorStock: number;
  donorSafetyUnits: number;
  transferQty: number;
  transitDays: number;
  recDaysOfCover: number;
  chosenBatch: BatchExpiryAnalysis;
}): TransferConstraintCheck[] {
  const {
    donor,
    recipient,
    medicine,
    donorStock,
    donorSafetyUnits,
    transferQty,
    transitDays,
    recDaysOfCover,
    chosenBatch,
  } = params;

  return [
    {
      id: 'safety-stock',
      label: 'Donor retains safety stock',
      passed: true,
      detail: `${donor.code} keeps ${donorStock - transferQty} units (min ${donorSafetyUnits})`,
    },
    {
      id: 'before-stockout',
      label: 'Arrives before stockout',
      passed: true,
      detail: `Transit ${transitDays}d vs ${recDaysOfCover}d cover at ${recipient.code}`,
    },
    {
      id: 'before-expiry',
      label: 'Usable before expiry',
      passed: true,
      detail: `Lot ${chosenBatch.lotNumber} expires in ${chosenBatch.daysUntilExpiry}d (transit ${transitDays}d)`,
    },
    {
      id: 'cold-chain',
      label: 'Cold-chain compatible',
      passed: true,
      detail: medicine.requiresColdChain
        ? `Requires 2-8°C: ${donor.code} (${donor.hasColdChain ? 'Yes' : 'No'}) -> ${recipient.code} (${recipient.hasColdChain ? 'Yes' : 'No'})`
        : 'Ambient storage compatible',
    },
  ];
}

function evaluateTransferCandidate(params: {
  medicine: Medicine;
  donor: Facility;
  recipient: Facility;
  donorFc: ForecastResult;
  donorExpiry: ExpirySummary;
  recFc: ForecastResult;
  transitDays: number;
  targetRecipientUnits: number;
  safetyStockDays: number;
  rejectedIds?: Set<string>;
}): RedistributionRecommendation | null {
  const {
    medicine,
    donor,
    recipient,
    donorFc,
    donorExpiry,
    recFc,
    transitDays,
    targetRecipientUnits,
    safetyStockDays,
    rejectedIds,
  } = params;

  // Inexpensive boolean checks first before scanning batches or building constraint objects
  if (medicine.requiresColdChain && (!donor.hasColdChain || !recipient.hasColdChain)) {
    return null;
  }
  if (!(transitDays < recFc.daysOfCover)) {
    return null;
  }

  const donorSafetyUnits = Math.ceil(donorFc.projectedDailyDemand * safetyStockDays);
  const donorSurplus = Math.max(0, donorFc.currentStock - donorSafetyUnits);
  if (donorSurplus < 1) return null;

  const chosenBatch = selectBestDonorBatch(donorExpiry.batches, transitDays);
  if (!chosenBatch) return null;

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
  if (transferQty < 1) return null;

  if (donorFc.currentStock - transferQty < donorSafetyUnits) return null;

  const recId = `tx-${medicine.id}-${donor.id}-to-${recipient.id}-${chosenBatch.batchId}`;
  if (rejectedIds?.has(recId)) return null;

  const unitsSavedFromExpiry = Math.min(transferQty, chosenBatch.unitsAtRiskOfExpiry);
  const recipientAfterDaysOfCover = round1(
    (recFc.currentStock + transferQty) / Math.max(0.1, recFc.projectedDailyDemand),
  );
  const donorAfterDaysOfCover = round1(
    (donorFc.currentStock - transferQty) / Math.max(0.1, donorFc.projectedDailyDemand),
  );

  const expiryBonus = unitsSavedFromExpiry * 4 + (chosenBatch.daysUntilExpiry <= 30 ? 25 : 0);
  const urgencyBonus = Math.max(0, 10 - recFc.daysOfCover) * 6;
  const transitPenalty = transitDays * 8;
  const score = round2(expiryBonus + urgencyBonus + transferQty * 0.5 - transitPenalty);

  const constraints = buildTransferConstraints({
    donor,
    recipient,
    medicine,
    donorStock: donorFc.currentStock,
    donorSafetyUnits,
    transferQty,
    transitDays,
    recDaysOfCover: recFc.daysOfCover,
    chosenBatch,
  });

  return {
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
    allConstraintsPassed: true,
    reason:
      unitsSavedFromExpiry > 0
        ? `Prevents stockout at ${recipient.code} (${recFc.daysOfCover}d cover) and saves ${unitsSavedFromExpiry} units from expiring at ${donor.code}.`
        : `Rebalances surplus from ${donor.code} to cover ${recipient.code} (${recFc.daysOfCover}d cover).`,
  };
}

export function computeRedistributionRecommendations(
  input: RedistributionInput,
): RedistributionRecommendation[] {
  const { facilities, medicines, routes, forecasts, expiries, settings, rejectedIds } = input;
  const routeLookup = buildRouteLookup(routes);
  const recommendations: RedistributionRecommendation[] = [];

  for (const medicine of medicines) {
    if (medicine.requiresColdChain) {
      // Quick skip if fewer than 2 cold-chain facilities exist
      let coldCount = 0;
      for (const f of facilities) {
        if (f.hasColdChain) coldCount += 1;
      }
      if (coldCount < 2) continue;
    }

    const atRiskRecipients: Facility[] = [];
    const potentialDonors: Facility[] = [];

    for (const f of facilities) {
      const fc = forecasts.get(keyFor(f.id, medicine.id));
      if (!fc) continue;
      if (fc.daysOfCover <= settings.safetyStockDays) {
        atRiskRecipients.push(f);
      }
      const donorSafetyUnits = Math.ceil(fc.projectedDailyDemand * settings.safetyStockDays);
      if (fc.currentStock > donorSafetyUnits + 2) {
        potentialDonors.push(f);
      }
    }

    if (atRiskRecipients.length === 0 || potentialDonors.length === 0) continue;

    for (const recipient of atRiskRecipients) {
      const recFc = forecasts.get(keyFor(recipient.id, medicine.id));
      if (!recFc) continue;

      const targetRecipientUnits = Math.max(
        1,
        Math.ceil(recFc.projectedDailyDemand * (settings.safetyStockDays + 7) - recFc.currentStock),
      );

      for (const donor of potentialDonors) {
        if (donor.id === recipient.id) continue;
        const transitDays = routeLookup.get(keyFor(donor.id, recipient.id)) ?? null;
        if (transitDays === null) continue;

        const donorFc = forecasts.get(keyFor(donor.id, medicine.id));
        const donorExpiry = expiries.get(keyFor(donor.id, medicine.id));
        if (!donorFc || !donorExpiry) continue;

        const candidate = evaluateTransferCandidate({
          medicine,
          donor,
          recipient,
          donorFc,
          donorExpiry,
          recFc,
          transitDays,
          targetRecipientUnits,
          safetyStockDays: settings.safetyStockDays,
          rejectedIds,
        });
        if (candidate) {
          recommendations.push(candidate);
        }
      }
    }
  }

  return recommendations.sort((a, b) => b.score - a.score);
}
