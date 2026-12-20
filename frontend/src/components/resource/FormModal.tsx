import { FormEvent, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { errorMessage } from '../../services/errors';
import type { Payload } from '../../services/resources';

export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'number' | 'date' | 'datetime-local';
  options?: { value: string; label: string }[];
  optional?: boolean;
}

export const inputClass =
  'w-full px-3 py-2 rounded-lg border border-navora-border bg-bg-base text-espresso text-sm focus:outline-none focus:ring-2 focus:ring-rose/40';

export function FormModal({ title, fields, initial, onSubmit, onClose }: {
  title: string;
  fields: Field[];
  initial: Record<string, string>;
  onSubmit: (values: Payload) => Promise<void>;
  onClose: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const payload: Payload = {};
    for (const f of fields) {
      const value = values[f.name] ?? '';
      payload[f.name] = f.type === 'datetime-local' && value ? new Date(value).toISOString() : value;
    }
    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {error && <p role="alert" className="text-sm text-status-error bg-red-50 rounded-lg p-3">{error}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {fields.map((f) => {
            const props = {
              id: f.name,
              required: !f.optional,
              className: inputClass,
              value: values[f.name] ?? '',
              onChange: (e: { target: { value: string } }) =>
                setValues((v) => ({ ...v, [f.name]: e.target.value })),
            };
            return (
              <div key={f.name}>
                <label htmlFor={f.name} className="block text-xs font-medium mb-1">{f.label}</label>
                {f.options ? (
                  <select {...props}>
                    {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : (
                  <input {...props} type={f.type ?? 'text'} step={f.type === 'number' ? 'any' : undefined} />
                )}
              </div>
            );
          })}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}
