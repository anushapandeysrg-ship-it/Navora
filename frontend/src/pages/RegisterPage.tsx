// =============================================================================
// pages/RegisterPage.tsx — Account registration
// =============================================================================

import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Navigation, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { AxiosError } from 'axios';
import { validateRegister, FieldErrors } from '../services/validation';
import { FieldError } from '../components/ui/FieldError';

export function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [form, setForm] = useState({
    firstName: '', lastName: '', email: '',
    organizationName: '', password: '',
  });

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const invalid = validateRegister(form);
    setFieldErrors(invalid);
    if (Object.keys(invalid).length > 0) return;
    setIsLoading(true);
    try {
      await register(form);
      toast.success('Account created! Welcome to NAVORA.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const axiosError = err as AxiosError<{ error: string }>;
      setError(axiosError.response?.data?.error ?? 'Registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg-base flex items-center justify-center p-6">
      <div className="w-full max-w-lg">
        <div className="flex items-center gap-2 mb-8 justify-center">
          <div className="w-9 h-9 rounded-xl bg-rose flex items-center justify-center">
            <Navigation className="w-5 h-5 text-white" />
          </div>
          <span className="font-heading font-bold text-espresso text-2xl">NAVORA</span>
        </div>

        <div className="bg-bg-surface rounded-xl border border-navora-border shadow-md p-8">
          <h1 className="font-heading text-2xl font-bold text-espresso mb-1">Create your account</h1>
          <p className="text-navora-muted text-sm mb-6">Set up NAVORA for your organization</p>

          {error && (
            <div className="flex items-center gap-2 bg-red-50 border border-status-error/30 rounded-lg p-3 mb-5">
              <AlertCircle className="w-4 h-4 text-status-error flex-shrink-0" />
              <p className="text-sm text-status-error">{error}</p>
            </div>
          )}

          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-espresso mb-1.5" htmlFor="firstName">First name</label>
                <input type="text" required id="firstName" aria-invalid={!!fieldErrors.firstName} aria-describedby={fieldErrors.firstName ? 'firstName-error' : undefined}
                  value={form.firstName} onChange={set('firstName')}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-navora-border bg-bg-base text-espresso text-sm focus:outline-none focus:ring-2 focus:ring-rose/40 focus:border-rose" />
                <FieldError id="firstName-error" message={fieldErrors.firstName} />
              </div>
              <div>
                <label className="block text-sm font-medium text-espresso mb-1.5" htmlFor="lastName">Last name</label>
                <input type="text" required id="lastName" aria-invalid={!!fieldErrors.lastName} aria-describedby={fieldErrors.lastName ? 'lastName-error' : undefined}
                  value={form.lastName} onChange={set('lastName')}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-navora-border bg-bg-base text-espresso text-sm focus:outline-none focus:ring-2 focus:ring-rose/40 focus:border-rose" />
                <FieldError id="lastName-error" message={fieldErrors.lastName} />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-espresso mb-1.5" htmlFor="organizationName">Organization name</label>
              <input type="text" required id="organizationName" aria-invalid={!!fieldErrors.organizationName} aria-describedby={fieldErrors.organizationName ? 'organizationName-error' : undefined}
                  value={form.organizationName} onChange={set('organizationName')}
                placeholder="Your logistics company"
                className="w-full px-3.5 py-2.5 rounded-lg border border-navora-border bg-bg-base text-espresso text-sm focus:outline-none focus:ring-2 focus:ring-rose/40 focus:border-rose" />
              <FieldError id="organizationName-error" message={fieldErrors.organizationName} />
            </div>

            <div>
              <label className="block text-sm font-medium text-espresso mb-1.5" htmlFor="email">Work email</label>
              <input type="email" required id="email" aria-invalid={!!fieldErrors.email} aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                  value={form.email} onChange={set('email')}
                placeholder="you@company.com"
                className="w-full px-3.5 py-2.5 rounded-lg border border-navora-border bg-bg-base text-espresso text-sm focus:outline-none focus:ring-2 focus:ring-rose/40 focus:border-rose" />
              <FieldError id="email-error" message={fieldErrors.email} />
            </div>

            <div>
              <label className="block text-sm font-medium text-espresso mb-1.5" htmlFor="password">Password</label>
              <input type="password" required id="password" aria-invalid={!!fieldErrors.password} aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                  value={form.password} onChange={set('password')}
                placeholder="Min 8 chars, 1 uppercase, 1 number"
                className="w-full px-3.5 py-2.5 rounded-lg border border-navora-border bg-bg-base text-espresso text-sm focus:outline-none focus:ring-2 focus:ring-rose/40 focus:border-rose" />
              <FieldError id="password-error" message={fieldErrors.password} />
            </div>

            <button type="submit" disabled={isLoading}
              className="w-full bg-rose hover:bg-rose/90 disabled:bg-rose/50 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors text-sm mt-2">
              {isLoading ? 'Creating account...' : 'Create account'}
            </button>
          </form>

          <p className="text-center text-sm text-navora-muted mt-5">
            Already have an account?{' '}
            <Link to="/login" className="text-rose hover:underline font-medium">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
