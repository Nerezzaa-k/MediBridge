import React, { useMemo, useState } from 'react';
import { Search, Snowflake } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { keyFor } from '../domain/redistribution';
import { useSupply } from '../state/SupplyContext';

export const InventoryScreen: React.FC = () => {
  const { facilities, medicines, engine } = useSupply();
  const [query, setQuery] = useState('');
  const [facilityFilter, setFacilityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const facilityMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);
  const medicineMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);

  const rows = useMemo(() => {
    const items: Array<{
      batchId: string;
      lotNumber: string;
      facilityId: string;
      facilityCode: string;
      medicineId: string;
      medicineName: string;
      requiresColdChain: boolean;
      quantity: number;
      unit: string;
      expiryDate: string;
      daysUntilExpiry: number;
      unitsAtRiskOfExpiry: number;
      daysOfCover: number;
      recommendedAction: string;
    }> = [];

    for (const exp of engine.expiries.values()) {
      const fac = facilityMap.get(exp.facilityId);
      const med = medicineMap.get(exp.medicineId);
      const fc = engine.forecasts.get(keyFor(exp.facilityId, exp.medicineId));
      if (!fac || !med) continue;

      for (const b of exp.batches) {
        items.push({
          batchId: b.batchId,
          lotNumber: b.lotNumber,
          facilityId: fac.id,
          facilityCode: fac.code,
          medicineId: med.id,
          medicineName: med.name,
          requiresColdChain: med.requiresColdChain,
          quantity: b.quantity,
          unit: med.unit,
          expiryDate: b.expiryDate,
          daysUntilExpiry: b.daysUntilExpiry,
          unitsAtRiskOfExpiry: b.unitsAtRiskOfExpiry,
          daysOfCover: fc?.daysOfCover ?? 0,
          recommendedAction: b.recommendedAction,
        });
      }
    }

    const q = query.trim().toLowerCase();
    return items
      .filter((row) => {
        if (facilityFilter !== 'all' && row.facilityId !== facilityFilter) return false;
        if (statusFilter === 'stockout' && row.daysOfCover > 7) return false;
        if (statusFilter === 'expiry' && row.unitsAtRiskOfExpiry === 0) return false;
        if (statusFilter === 'healthy' && (row.daysOfCover <= 7 || row.unitsAtRiskOfExpiry > 0)) {
          return false;
        }
        if (!q) return true;
        return (
          row.medicineName.toLowerCase().includes(q) ||
          row.lotNumber.toLowerCase().includes(q) ||
          row.facilityCode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);
  }, [
    engine.expiries,
    engine.forecasts,
    facilityMap,
    medicineMap,
    query,
    facilityFilter,
    statusFilter,
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-navy-900 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search medicine, lot number, or facility..."
            aria-label="Search inventory batches"
            className="w-full rounded-lg border border-slate-700 bg-navy-950 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={facilityFilter}
            onChange={(e) => setFacilityFilter(e.target.value)}
            aria-label="Filter by facility"
            className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
          >
            <option value="all">All Facilities</option>
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.code}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by risk status"
            className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-2 text-sm text-slate-100"
          >
            <option value="all">All Statuses</option>
            <option value="stockout">Stockout Risk (&le; 7d)</option>
            <option value="expiry">Expiry Risk (&gt; 0u unused)</option>
            <option value="healthy">Healthy</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-navy-900">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 bg-navy-950/60 text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">Facility</th>
              <th className="px-4 py-3">Medicine</th>
              <th className="px-4 py-3">Lot</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Cover</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-4 py-3 text-right">At Risk</th>
              <th className="px-4 py-3">FEFO Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {rows.map((row) => (
              <tr key={row.batchId} className="hover:bg-navy-850/60">
                <td className="px-4 py-3 font-medium text-slate-200">{row.facilityCode}</td>
                <td className="px-4 py-3 text-slate-100">
                  <span className="inline-flex items-center gap-1.5">
                    <span>{row.medicineName}</span>
                    {row.requiresColdChain && (
                      <Snowflake
                        className="h-3.5 w-3.5 text-sky-400"
                        aria-label="Cold-chain required"
                      />
                    )}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-400">{row.lotNumber}</td>
                <td className="px-4 py-3 text-right font-semibold text-slate-100">
                  {row.quantity} {row.unit}
                </td>
                <td className="px-4 py-3 text-right">
                  {row.daysOfCover <= 7 ? (
                    <StatusBadge variant="stockout" label={`${row.daysOfCover}d`} />
                  ) : (
                    <span className="text-slate-300">{row.daysOfCover}d</span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-300">
                  {row.expiryDate} ({row.daysUntilExpiry}d)
                </td>
                <td className="px-4 py-3 text-right">
                  {row.unitsAtRiskOfExpiry > 0 ? (
                    <span className="font-semibold text-amber-300">{row.unitsAtRiskOfExpiry}u</span>
                  ) : (
                    <span className="text-slate-500">0u</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {row.recommendedAction === 'REDISTRIBUTE' ||
                  row.recommendedAction === 'URGENT_DISPATCH' ? (
                    <StatusBadge variant="expiry" label={row.recommendedAction} />
                  ) : row.recommendedAction === 'EXPIRED' ? (
                    <StatusBadge variant="stockout" label="EXPIRED" />
                  ) : (
                    <StatusBadge variant="surplus" label={row.recommendedAction} />
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                  No batches match your current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
