import React from 'react';
import { AlertTriangle, Check, Clock } from 'lucide-react';

export type BadgeVariant = 'urgent' | 'watch' | 'ok' | 'surplus' | 'expiry';

interface StatusBadgeProps {
  variant: BadgeVariant;
  label: string;
}

const STYLES: Record<BadgeVariant, string> = {
  urgent: 'border-[#B3261E]/30 bg-[#B3261E]/5 text-[#B3261E]',
  watch: 'border-[#8A5300]/30 bg-[#8A5300]/5 text-[#8A5300]',
  expiry: 'border-[#8A5300]/30 bg-[#8A5300]/5 text-[#8A5300]',
  ok: 'border-[#0F5C4D]/30 bg-[#0F5C4D]/5 text-[#0F5C4D]',
  surplus: 'border-[#0F5C4D]/30 bg-[#0F5C4D]/5 text-[#0F5C4D]',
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
