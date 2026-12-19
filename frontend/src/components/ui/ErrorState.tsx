import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';

export function ErrorState({ title = 'Something went wrong', message, onRetry }: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col items-center text-center px-6 py-8">
      <AlertTriangle className="w-8 h-8 text-status-error mb-3" aria-hidden="true" />
      <p className="font-heading font-semibold text-espresso text-sm">{title}</p>
      {message && <p className="text-xs text-navora-muted mt-1">{message}</p>}
      {onRetry && (
        <Button variant="secondary" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
