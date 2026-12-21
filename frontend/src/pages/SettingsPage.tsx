import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSidebarCollapsed } from '../hooks/useSidebarCollapsed';
import { humanize } from '../services/format';

export function SettingsPage() {
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  if (!user) return null;

  return (
    <div className="max-w-2xl space-y-4">
      <section className="navora-card p-5">
        <h2 className="font-heading font-semibold text-noir mb-3">Appearance</h2>
        <label className="flex items-center justify-between gap-4 text-sm">
          <span>
            Compact sidebar
            <span className="block text-xs text-navora-muted">Shows icons only on large screens. Saved in this browser.</span>
          </span>
          <input type="checkbox" className="w-5 h-5 accent-cherry" checked={collapsed} onChange={(e) => setCollapsed(e.target.checked)} />
        </label>
      </section>
      <section className="navora-card p-5">
        <h2 className="font-heading font-semibold text-noir mb-3">Organization and account</h2>
        <dl className="divide-y divide-navora-border text-sm">
          {[
            ['Organization', user.organization.name],
            ['Signed in as', user.email],
            ['Role', humanize(user.role)],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2">
              <dt className="text-navora-muted">{label}</dt>
              <dd className="font-medium break-all text-right">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-navora-muted mt-3">
          Editing these is not available yet. See your <Link to="/profile" className="text-cherry font-semibold hover:underline">profile</Link>.
        </p>
      </section>
    </div>
  );
}
