import { statusConfig } from '../../styles/tokens';

export function StatusBadge({ status }: { status: keyof typeof statusConfig }) {
  const { label, color, bg } = statusConfig[status];
  return (
    <span className="status-badge" style={{ color, backgroundColor: bg }}>
      {label}
    </span>
  );
}
