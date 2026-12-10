import React from 'react';
import { Download, ShoppingCart } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useSupply } from '../state/SupplyContext';

function escapeCsv(value: string | number): string {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const ProcurementScreen: React.FC = () => {
  const { facilities, medicines, engine } = useSupply();
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(medicines.map((m) => [m.id, m]));

  const totalCost = engine.procurements.reduce((sum, p) => sum + p.estimatedCostUsd, 0);

  const handleExportCsv = () => {
    const headers = [
      'Facility',
      'Medicine',
      'Current Stock',
      'Inbound Approved',
      'Safety Stock',
      'Reorder Point',
      'Recommended Order Qty',
      'Order By Date',
      'Lead Time (Days)',
      'Urgency',
      'Estimated Cost (USD)',
    ];
    const rows = engine.procurements.map((p) => [
      facilityMap.get(p.facilityId)?.code ?? p.facilityId,
      medicineMap.get(p.medicineId)?.name ?? p.medicineId,
      p.currentStock,
      p.inboundApprovedUnits,
      p.safetyStockUnits,
      p.reorderPointUnits,
      p.recommendedOrderQty,
      p.orderByDate,
      p.leadTimeDays,
      p.urgency,
      p.estimatedCostUsd,
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'medibridge-procurement-plan.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-navy-900 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <ShoppingCart className="h-4 w-4 text-purple-400" aria-hidden="true" />
            <span>Supplier Procurement Schedule</span>
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {engine.procurements.length} order(s) recommended (inbound approved transfers
            subtracted) · Est. total: ${totalCost.toLocaleString()}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-lg border border-purple-500/40 bg-purple-500/15 px-3.5 py-2 text-xs font-semibold text-purple-200 hover:bg-purple-500/25"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-navy-900">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 bg-navy-950/60 text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">Facility</th>
              <th className="px-4 py-3">Medicine</th>
              <th className="px-4 py-3 text-right">On Hand</th>
              <th className="px-4 py-3 text-right">Inbound</th>
              <th className="px-4 py-3 text-right">Reorder Pt</th>
              <th className="px-4 py-3 text-right">Order Qty</th>
              <th className="px-4 py-3">Order By</th>
              <th className="px-4 py-3">Urgency</th>
              <th className="px-4 py-3 text-right">Est. Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {engine.procurements.map((p) => {
              const fac = facilityMap.get(p.facilityId);
              const med = medicineMap.get(p.medicineId);
              return (
                <tr key={p.id} className="hover:bg-navy-850/60">
                  <td className="px-4 py-3 font-medium text-slate-200">{fac?.code}</td>
                  <td className="px-4 py-3 text-slate-100">{med?.name}</td>
                  <td className="px-4 py-3 text-right text-slate-300">{p.currentStock}</td>
                  <td className="px-4 py-3 text-right text-emerald-300">
                    {p.inboundApprovedUnits > 0 ? `+${p.inboundApprovedUnits}` : '0'}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-400">{p.reorderPointUnits}</td>
                  <td className="px-4 py-3 text-right font-semibold text-purple-300">
                    {p.recommendedOrderQty} {med?.unit}
                  </td>
                  <td className="px-4 py-3 text-slate-300">{p.orderByDate}</td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      variant={p.urgency === 'immediate' ? 'stockout' : 'procurement'}
                      label={p.urgency.toUpperCase()}
                    />
                  </td>
                  <td className="px-4 py-3 text-right text-slate-200">
                    ${p.estimatedCostUsd.toLocaleString()}
                  </td>
                </tr>
              );
            })}
            {engine.procurements.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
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
