import React from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { keyFor } from '../domain/redistribution';
import { useSupply } from '../state/SupplyContext';

export const StockScreen: React.FC = () => {
  const { facilities, medicines, engine, openDecision } = useSupply();
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));

  const rows: Array<{
    batchId: string;
    facilityId: string;
    facilityCode: string;
    facilityName: string;
    medicineId: string;
    medicineCode: string;
    medicineName: string;
    lotNumber: string;
    quantity: number;
    unit: string;
    expiryDate: string;
    daysUntilExpiry: number;
    unitsAtRisk: number;
    daysLeft: number;
    action: string;
  }> = [];

  for (const exp of engine.expiries.values()) {
    const fac = facilityMap.get(exp.facilityId);
    const med = medicineMap.get(exp.medicineId);
    const fc = engine.forecasts.get(keyFor(exp.facilityId, exp.medicineId));
    if (!fac || !med) continue;

    for (const b of exp.batches) {
      rows.push({
        batchId: b.batchId,
        facilityId: fac.id,
        facilityCode: fac.code,
        facilityName: fac.name,
        medicineId: med.id,
        medicineCode: med.code,
        medicineName: med.name,
        lotNumber: b.lotNumber,
        quantity: b.quantity,
        unit: med.unit,
        expiryDate: b.expiryDate,
        daysUntilExpiry: b.daysUntilExpiry,
        unitsAtRisk: b.unitsAtRiskOfExpiry,
        daysLeft: Math.round(fc?.daysOfCover ?? 0),
        action: b.recommendedAction,
      });
    }
  }

  rows.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#DDD8CC] pb-4">
        <h1 className="font-serif text-3xl font-semibold text-[#1C211E]">
          Full Stock &amp; Batch Ledger
        </h1>
        <p className="mt-1 text-sm text-[#57605B]">
          Ordered by earliest expiry first (FEFO). Click Review on any row to inspect transfers or
          orders.
        </p>
      </div>

      <div className="overflow-x-auto rounded-[6px] border border-[#DDD8CC] bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#DDD8CC] bg-[#F6F4EE] text-xs font-semibold uppercase tracking-wider text-[#57605B]">
              <th className="px-4 py-3">Facility</th>
              <th className="px-4 py-3">Medicine</th>
              <th className="px-4 py-3">Lot</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Days Left</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-4 py-3 text-right">Expiring Unused</th>
              <th className="px-4 py-3">Expiry Action</th>
              <th className="px-4 py-3 text-right">Slip</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DDD8CC]">
            {rows.map((r) => (
              <tr key={r.batchId} className="hover:bg-[#F6F4EE]/50">
                <td className="px-4 py-3">
                  <span className="block font-semibold text-[#1C211E]">{r.facilityName}</span>
                  <span className="text-xs text-[#57605B]">{r.facilityCode}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="block font-semibold text-[#1C211E]">{r.medicineName}</span>
                  <span className="text-xs text-[#57605B]">{r.medicineCode}</span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[#57605B]">{r.lotNumber}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">
                  {r.quantity} {r.unit}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {r.daysLeft <= 5 ? (
                    <StatusBadge variant="urgent" label={`${r.daysLeft}d`} />
                  ) : (
                    <span>{r.daysLeft}d</span>
                  )}
                </td>
                <td className="px-4 py-3 tabular-nums text-[#57605B]">
                  {r.expiryDate} ({r.daysUntilExpiry}d)
                </td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">
                  {r.unitsAtRisk > 0 ? (
                    <span className="text-[#8A5300]">
                      {r.unitsAtRisk} {r.unit}
                    </span>
                  ) : (
                    <span className="text-[#57605B]">0</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge
                    variant={
                      r.action === 'EXPIRED' ? 'urgent' : r.unitsAtRisk > 0 ? 'expiry' : 'ok'
                    }
                    label={r.action.replace('_', ' ')}
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() =>
                      openDecision(
                        r.facilityId,
                        r.medicineId,
                        r.unitsAtRisk > 0 ? 'expiry' : 'stockout',
                      )
                    }
                    className="inline-flex min-h-[36px] items-center rounded-[6px] border border-[#DDD8CC] bg-white px-3 py-1 text-xs font-semibold text-[#0F5C4D] hover:border-[#0F5C4D]"
                  >
                    Review
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
