import { useMemo } from 'react';
import { keyFor } from '../domain/redistribution';
import type { ExplainFacts } from '../domain/types';
import { useSupply } from '../state/SupplyContext';

export function useReviewSlip() {
  const { facilities, medicines, batches, engine, decisionTarget } = useSupply();

  const facility = facilities.find((f) => f.id === decisionTarget?.facilityId);
  const medicine = medicines.find((m) => m.id === decisionTarget?.medicineId);
  const forecast =
    facility && medicine ? engine.forecasts.get(keyFor(facility.id, medicine.id)) : undefined;

  const transferRec = useMemo(() => {
    if (!facility || !medicine) return undefined;
    if (decisionTarget?.focus === 'expiry') {
      return (
        engine.redistributions.find(
          (r) => r.fromFacilityId === facility.id && r.medicineId === medicine.id,
        ) ??
        engine.redistributions.find(
          (r) => r.toFacilityId === facility.id && r.medicineId === medicine.id,
        )
      );
    }
    return engine.redistributions.find(
      (r) => r.toFacilityId === facility.id && r.medicineId === medicine.id,
    );
  }, [decisionTarget?.focus, engine.redistributions, facility, medicine]);

  const procurementRec = useMemo(() => {
    if (!facility || !medicine) return undefined;
    return engine.procurements.find(
      (p) => p.facilityId === facility.id && p.medicineId === medicine.id,
    );
  }, [engine.procurements, facility, medicine]);

  const sourceBatch = transferRec ? batches.find((b) => b.id === transferRec.batchId) : undefined;
  const fromFac = transferRec
    ? facilities.find((f) => f.id === transferRec.fromFacilityId)
    : undefined;
  const toFac = transferRec ? facilities.find((f) => f.id === transferRec.toFacilityId) : undefined;

  const facts: ExplainFacts | null = useMemo(() => {
    if (!facility || !medicine || !forecast) return null;

    let expiringUnitsAtNetwork = 0;
    for (const f of facilities) {
      expiringUnitsAtNetwork +=
        engine.expiries.get(keyFor(f.id, medicine.id))?.totalUnitsAtRisk ?? 0;
    }

    return {
      facilityName: `${facility.code} (${facility.name})`,
      medicineName: `${medicine.name} (${medicine.code})`,
      currentStock: forecast.currentStock,
      projectedDailyDemand: forecast.projectedDailyDemand,
      daysOfCover: forecast.daysOfCover,
      stockoutDate: forecast.stockoutDate,
      expiringUnitsAtNetwork,
      suggestedTransfer:
        transferRec && fromFac && toFac
          ? {
              fromFacilityName: `${fromFac.code} (${fromFac.name})`,
              toFacilityName: `${toFac.code} (${toFac.name})`,
              quantity: transferRec.quantity,
              transitDays: transferRec.transitDays,
              recipientAfterDaysOfCover: transferRec.recipientAfterDaysOfCover,
            }
          : undefined,
    };
  }, [facility, medicine, forecast, transferRec, fromFac, toFac, facilities, engine.expiries]);

  return {
    facility,
    medicine,
    forecast,
    transferRec,
    procurementRec,
    sourceBatch,
    fromFac,
    toFac,
    facts,
  };
}
