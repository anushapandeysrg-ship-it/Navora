import { Inbox } from 'lucide-react';

export function EmptyState({ title, message }: { title: string; message?: string }) {
  return (
    <div className="flex flex-col items-center text-center px-6 py-8">
      <Inbox className="w-8 h-8 text-blush mb-3" aria-hidden="true" />
      <p className="font-heading font-semibold text-espresso text-sm">{title}</p>
      {message && <p className="text-xs text-navora-muted mt-1">{message}</p>}
    </div>
  );
}
