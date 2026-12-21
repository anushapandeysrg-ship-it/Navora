import { clsx } from 'clsx';
import { AlertTriangle, CheckCircle2, CircleDot, Clock, MinusCircle, Truck } from 'lucide-react';
import { statusConfig } from '../../styles/tokens';

// Meaning is carried by icon and label, not color alone
const tones = {
  good: { icon: CheckCircle2, style: 'bg-eggshell text-noir' },
  warn: { icon: Clock, style: 'bg-gold text-noir' },
  bad: { icon: AlertTriangle, style: 'bg-cherry text-white' },
  active: { icon: Truck, style: 'border border-cherry text-cherry' },
  info: { icon: CircleDot, style: 'bg-iron text-white' },
  muted: { icon: MinusCircle, style: 'border border-navora-border text-navora-muted' },
};

export function StatusBadge({ status }: { status: keyof typeof statusConfig }) {
  const { label, tone } = statusConfig[status];
  const { icon: Icon, style } = tones[tone];
  return (
    <span className={clsx('status-badge', style)}>
      <Icon className="w-3 h-3" aria-hidden="true" />
      {label}
    </span>
  );
}
