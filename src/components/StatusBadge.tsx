import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, ShoppingCart } from 'lucide-react';

export type BadgeVariant = 'stockout' | 'expiry' | 'surplus' | 'procurement' | 'low';

interface StatusBadgeProps {
  variant: BadgeVariant;
  label: string;
}

const STYLES: Record<BadgeVariant, string> = {
  stockout: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  expiry: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  surplus: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  procurement: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
  low: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
};

const ICONS: Record<BadgeVariant, React.ReactNode> = {
  stockout: <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  expiry: <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  surplus: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  procurement: <ShoppingCart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  low: <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ variant, label }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STYLES[variant]}`}
  >
    {ICONS[variant]}
    <span>{label}</span>
  </span>
);
