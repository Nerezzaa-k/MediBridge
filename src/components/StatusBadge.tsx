import React from 'react';
import { AlertTriangle, Check, Clock } from 'lucide-react';

export type BadgeVariant = 'urgent' | 'watch' | 'ok' | 'surplus' | 'expiry';

interface StatusBadgeProps {
  variant: BadgeVariant;
  label: string;
}

const STYLES: Record<BadgeVariant, string> = {
  urgent: 'border-urgent/30 bg-urgent/5 text-urgent',
  watch: 'border-warning/30 bg-warning/5 text-warning',
  expiry: 'border-warning/30 bg-warning/5 text-warning',
  ok: 'border-primary/30 bg-primary/5 text-primary',
  surplus: 'border-primary/30 bg-primary/5 text-primary',
};

const ICONS: Record<BadgeVariant, React.ReactNode> = {
  urgent: <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  watch: <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  expiry: <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  ok: <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  surplus: <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ variant, label }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-xs font-semibold ${STYLES[variant]}`}
  >
    {ICONS[variant]}
    <span>{label}</span>
  </span>
);
