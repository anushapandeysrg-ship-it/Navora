// =============================================================================
// components/ui/ComingSoonBadge.tsx — Phase indicator badge
// =============================================================================

interface ComingSoonBadgeProps {
  phase: string;
  label: string;
}

export function ComingSoonBadge({ phase, label }: ComingSoonBadgeProps) {
  return (
    <div className="inline-flex items-center gap-2 bg-blush/10 border border-blush/30 rounded-lg px-3 py-1.5">
      <span className="text-xs font-semibold text-wine">{phase}</span>
      <span className="w-1 h-1 rounded-full bg-blush" />
      <span className="text-xs text-navora-muted">{label}</span>
    </div>
  );
}
