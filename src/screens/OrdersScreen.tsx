import React from 'react';
import { Download } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { keyFor } from '../domain/redistribution';
import { useSupply } from '../state/SupplyContext';

function escapeCsv(value: string | number): string {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const OrdersScreen: React.FC = () => {
  const { facilities, medicines, engine } = useSupply();
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));

  const rows = engine.procurements.map((p) => {
    const fac = facilityMap.get(p.facilityId);
    const med = medicineMap.get(p.medicineId);
    const fc = engine.forecasts.get(keyFor(p.facilityId, p.medicineId));
    const daysLeft = Math.round(fc?.daysOfCover ?? 0);

    const reason =
      p.inboundApprovedUnits > 0
        ? `${daysLeft}d left (+${p.inboundApprovedUnits} approved inbound subtracted; lead ${p.leadTimeDays}d)`
        : `${daysLeft}d left (below ${p.reorderPointUnits} reorder point; lead ${p.leadTimeDays}d)`;

    return {
      ...p,
      facilityCode: fac?.code ?? p.facilityId,
      facilityName: fac?.name ?? p.facilityId,
      medicineCode: med?.code ?? p.medicineId,
      medicineName: med?.name ?? p.medicineId,
      unit: med?.unit ?? 'units',
      reason,
    };
  });

  const handleExportCsv = () => {
    const headers = ['Medicine', 'Code', 'Facility', 'How Much', 'Unit', 'Order By', 'Reason'];
    const csvRows = rows.map((r) => [
      r.medicineName,
      r.medicineCode,
      `${r.facilityCode} (${r.facilityName})`,
      r.recommendedOrderQty,
      r.unit,
      r.orderByDate,
      r.reason,
    ]);
    const csv = [headers, ...csvRows].map((r) => r.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'medibridge-orders.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#DDD8CC] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-[#1C211E]">
            Supplier Purchase Orders
          </h1>
          <p className="mt-1 text-sm text-[#57605B]">
            Calculated from demand variability, supplier lead time, and approved inbound transfers.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[#0F5C4D] bg-white px-4 py-2 text-sm font-semibold text-[#0F5C4D] hover:bg-[#0F5C4D] hover:text-white"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-[6px] border border-[#DDD8CC] bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#DDD8CC] bg-[#F6F4EE] text-xs font-semibold uppercase tracking-wider text-[#57605B]">
              <th className="px-4 py-3">What</th>
              <th className="px-4 py-3">Facility</th>
              <th className="px-4 py-3 text-right">How Much</th>
              <th className="px-4 py-3">Order By</th>
              <th className="px-4 py-3">Why</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DDD8CC]">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-[#F6F4EE]/50">
                <td className="px-4 py-3">
                  <span className="block font-semibold text-[#1C211E]">{r.medicineName}</span>
                  <span className="text-xs text-[#57605B]">{r.medicineCode}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="block font-medium text-[#1C211E]">{r.facilityName}</span>
                  <span className="text-xs text-[#57605B]">{r.facilityCode}</span>
                </td>
                <td className="px-4 py-3 text-right font-serif text-base font-bold text-[#0F5C4D] tabular-nums">
                  {r.recommendedOrderQty} {r.unit}
                </td>
                <td className="px-4 py-3 tabular-nums">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#1C211E]">{r.orderByDate}</span>
                    {r.urgency === 'immediate' && (
                      <StatusBadge variant="urgent" label="Immediate" />
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-[#57605B]">{r.reason}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#57605B]">
                  All facilities are above reorder points.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
