import type { ExplainFacts, ExplainResponse } from './types';

export function buildRuleBasedExplanation(facts: ExplainFacts): ExplainResponse {
  const affectedFacilities = [facts.facilityName];
  if (facts.suggestedTransfer) {
    affectedFacilities.push(facts.suggestedTransfer.fromFacilityName);
  }

  const cause =
    facts.daysOfCover <= 7
      ? `${facts.facilityName} has only ${facts.currentStock} units of ${facts.medicineName}, providing ${facts.daysOfCover} days of cover at ${facts.projectedDailyDemand} units/day.`
      : `${facts.facilityName} holds ${facts.currentStock} units of ${facts.medicineName} (${facts.daysOfCover} days of cover).`;

  const action = facts.suggestedTransfer
    ? `Approve transfer of ${facts.suggestedTransfer.quantity} units from ${facts.suggestedTransfer.fromFacilityName} to ${facts.suggestedTransfer.toFacilityName} (${facts.suggestedTransfer.transitDays}d transit), raising cover to ${facts.suggestedTransfer.recipientAfterDaysOfCover} days.`
    : `Place an expedited supplier order for ${facts.medicineName} at ${facts.facilityName} to restore safety stock.`;

  const riskIfIgnored = facts.stockoutDate
    ? `Projected stockout at ${facts.facilityName} on ${facts.stockoutDate}${facts.expiringUnitsAtNetwork > 0 ? `, while ${facts.expiringUnitsAtNetwork} network units risk expiring unused` : ''}.`
    : `Continued depletion risks breaching safety stock thresholds across the network.`;

  return {
    cause,
    affectedFacilities: Array.from(new Set(affectedFacilities)),
    action,
    riskIfIgnored,
    source: 'rule-based',
  };
}
