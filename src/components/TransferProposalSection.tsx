import React from 'react';
import { ArrowRight, Check, ShoppingCart } from 'lucide-react';
import type {
  Facility,
  Medicine,
  ProcurementRecommendation,
  RedistributionRecommendation,
} from '../domain/types';

interface TransferProposalSectionProps {
  transferRec: RedistributionRecommendation | undefined;
  procurementRec: ProcurementRecommendation | undefined;
  fromFac: Facility | undefined;
  toFac: Facility | undefined;
  medicine: Medicine;
  expiryDateLabel: string | undefined;
}

export const TransferProposalSection: React.FC<TransferProposalSectionProps> = ({
  transferRec,
  procurementRec,
  fromFac,
  toFac,
  medicine,
  expiryDateLabel,
}) => {
  if (transferRec && fromFac && toFac) {
    return (
      <section className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
          Proposed Transfer Details
        </h3>

        <div className="flex flex-col gap-3 rounded-[6px] border border-rule bg-sheet p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              From ({fromFac.code})
            </p>
            <p className="text-base font-semibold text-ink">{fromFac.name}</p>
            <p className="text-xs text-muted tabular-nums">
              {transferRec.donorBeforeDaysOfCover}d → {transferRec.donorAfterDaysOfCover}d left
            </p>
          </div>

          <div className="flex flex-col items-start sm:items-center">
            <span className="rounded-[6px] bg-primary px-3 py-1 text-sm font-bold text-white tabular-nums">
              {transferRec.quantity} {medicine.unit}
            </span>
            <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-ink">
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {transferRec.transitDays}d travel · Exp{' '}
                {expiryDateLabel ?? `${transferRec.batchDaysUntilExpiry}d`}
              </span>
            </span>
          </div>

          <div className="sm:text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              To ({toFac.code})
            </p>
            <p className="text-base font-semibold text-ink">{toFac.name}</p>
            <p className="text-xs font-semibold text-primary tabular-nums">
              {transferRec.recipientBeforeDaysOfCover}d → {transferRec.recipientAfterDaysOfCover}d
              left
            </p>
          </div>
        </div>

        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {transferRec.constraints.map((c) => (
            <li
              key={c.id}
              className="flex items-start gap-2 rounded-[6px] border border-rule bg-white p-3 text-xs"
            >
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-semibold text-ink">{c.label}</p>
                <p className="text-muted">{c.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (procurementRec) {
    return (
      <section className="rounded-[6px] border border-warning/40 bg-warning/5 p-4">
        <div className="flex items-start gap-2.5">
          <ShoppingCart className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-ink">
              No clinic transfer available — supplier order recommended
            </p>
            <p className="text-ink tabular-nums">
              Order{' '}
              <strong>
                {procurementRec.recommendedOrderQty} {medicine.unit}
              </strong>{' '}
              by <strong>{procurementRec.orderByDate}</strong> (lead time:{' '}
              {procurementRec.leadTimeDays} days · est. $
              {procurementRec.estimatedCostUsd.toLocaleString()}).
            </p>
          </div>
        </div>
      </section>
    );
  }

  return null;
};
