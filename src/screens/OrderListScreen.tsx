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

export const OrderListScreen: React.FC = () => {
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
        ? `${daysLeft} days of stock left (+${p.inboundApprovedUnits} inbound subtracted)`
        : `${daysLeft} days of stock left (below ${p.reorderPointUnits} reorder point)`;

    return {
      ...p,
      facilityName: fac?.name ?? p.facilityId,
      medicineName: med?.name ?? p.medicineId,
      unit: med?.unit ?? 'units',
      reason,
    };
  });

  const handleExportCsv = () => {
    const headers = ['Medicine', 'Facility', 'How Much', 'Unit', 'Order By When', 'Reason'];
    const csvRows = rows.map((r) => [
      r.medicineName,
      r.facilityName,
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
    a.download = 'medibridge-order-list.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Order List</h2>
          <p className="mt-1 text-base text-slate-600">
            Supplier orders needed after accounting for approved clinic transfers.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-teal-700 bg-white px-4 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-left text-base">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700">
              <th className="px-5 py-4">Medicine</th>
              <th className="px-4 py-4">Facility</th>
              <th className="px-4 py-4 text-right">How much</th>
              <th className="px-4 py-4">Order by when</th>
              <th className="px-5 py-4">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50/70">
                <td className="px-5 py-4 font-semibold text-slate-900">{r.medicineName}</td>
                <td className="px-4 py-4 text-slate-700">{r.facilityName}</td>
                <td className="px-4 py-4 text-right font-bold text-teal-800">
                  {r.recommendedOrderQty} {r.unit}
                </td>
                <td className="px-4 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-900">{r.orderByDate}</span>
                    {r.urgency === 'immediate' && <StatusBadge variant="urgent" label="Urgent" />}
                  </div>
                </td>
                <td className="px-5 py-4 text-sm text-slate-600">{r.reason}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-8 text-center text-base text-slate-500">
                  No supplier orders needed right now.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
