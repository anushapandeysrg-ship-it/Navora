import { useAuth } from '../context/AuthContext';

export function ProfilePage() {
  const { user } = useAuth();
  if (!user) return null;

  const rows = [
    ['Name', `${user.firstName} ${user.lastName}`],
    ['Email', user.email],
    ['Role', user.role.replace(/_/g, ' ')],
    ['Organization', user.organization.name],
  ];

  return (
    <div className="max-w-xl animate-fade-in">
      <div className="navora-card p-6">
        <h2 className="font-heading text-lg font-bold mb-4">Your profile</h2>
        <dl className="divide-y divide-navora-border">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-3 text-sm">
              <dt className="text-navora-muted">{label}</dt>
              <dd className="text-espresso font-medium text-right break-all">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-navora-muted mt-4">Profile editing is not available yet.</p>
      </div>
    </div>
  );
}
