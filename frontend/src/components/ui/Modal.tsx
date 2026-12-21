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
    <div className="fixed inset-0 !m-0 z-40 flex items-center justify-center p-4 bg-noir/60 animate-fade-in">
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} className="navora-card shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 animate-slide-up">
        <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-navora-border">
          <h2 className="font-heading text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-navora-muted hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
