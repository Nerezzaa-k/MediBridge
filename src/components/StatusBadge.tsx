import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Sparkles } from 'lucide-react';

export type BadgeVariant = 'urgent' | 'watch' | 'ok' | 'surplus' | 'expiry';

interface StatusBadgeProps {
  variant: BadgeVariant;
  label: string;
}

const STYLES: Record<BadgeVariant, string> = {
  urgent: 'bg-rose-50 text-rose-800 border-rose-200',
  watch: 'bg-amber-50 text-amber-800 border-amber-200',
  expiry: 'bg-amber-50 text-amber-800 border-amber-200',
  ok: 'bg-teal-50 text-teal-800 border-teal-200',
  surplus: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const ICONS: Record<BadgeVariant, React.ReactNode> = {
  urgent: <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />,
  watch: <Clock className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />,
  expiry: <Clock className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />,
  ok: <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />,
  surplus: <Sparkles className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />,
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ variant, label }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium ${STYLES[variant]}`}
  >
    {ICONS[variant]}
    <span>{label}</span>
  </span>
);
