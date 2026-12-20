import { ReactNode, useCallback, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useEscapeKey } from '../../hooks/useEscapeKey';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  // With stacked dialogs, only the top one answers Escape
  const closeIfTop = useCallback(() => {
    const open = document.querySelectorAll('[aria-modal="true"]');
    if (open[open.length - 1] === panel.current) onClose();
  }, [onClose]);
  useEscapeKey(true, closeIfTop);

  // Focus the first field, then give focus back to whatever opened the dialog
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>('input, select')?.focus();
    return () => opener?.focus();
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/40">
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} className="navora-card w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-heading text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-navora-muted hover:text-espresso">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
