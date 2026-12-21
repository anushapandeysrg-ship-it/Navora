// =============================================================================
// pages/LoginPage.tsx — Authentication login page
// =============================================================================

import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Navigation, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { AxiosError } from 'axios';
import { validateLogin, FieldErrors } from '../services/validation';
import { FieldError } from '../components/ui/FieldError';

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const invalid = validateLogin({ email, password });
    setFieldErrors(invalid);
    if (Object.keys(invalid).length > 0) return;
    setIsLoading(true);

    try {
      await login(email, password);
      toast.success('Welcome back!');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const axiosError = err as AxiosError<{ error: string }>;
      const message = axiosError.response?.data?.error ?? 'Login failed. Please try again.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg-base flex">
      {/* Left panel: branding */}
      <div className="hidden lg:flex lg:w-1/2 bg-noir flex-col justify-between p-12">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cherry flex items-center justify-center">
            <Navigation className="w-5 h-5 text-white" />
          </div>
          <span className="font-heading font-bold text-white text-xl">NAVORA</span>
        </div>

        <div>
          <h2 className="font-heading text-4xl font-bold text-white leading-tight mb-4">
            Intelligence in<br />Every Move.
          </h2>
          <p className="text-white/60 text-lg leading-relaxed">
            AI-powered fleet dispatch and real-time operations management
            for logistics businesses that never stop.
          </p>

          <ul className="mt-10 space-y-3">
            {[
              'Ranked driver recommendations for every order',
              'Live fleet map with simulated GPS',
              'Calendar and alerts from real operational events',
            ].map((line) => (
              <li key={line} className="flex items-center gap-3 rounded-lg bg-white/5 border border-white/10 px-4 py-3 text-sm text-white/80">
                <span className="w-2 h-2 rounded-full bg-gold flex-shrink-0" />
                {line}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-white/50 text-sm">
          © 2026 NAVORA Fleet Operations Platform
        </p>
      </div>

      {/* Right panel: login form */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="flex lg:hidden items-center gap-2 mb-8">
            <div className="w-8 h-8 rounded-lg bg-cherry flex items-center justify-center">
              <Navigation className="w-4 h-4 text-white" />
            </div>
            <span className="font-heading font-bold text-ink text-xl">NAVORA</span>
          </div>

          <div className="bg-bg-surface rounded-xl border border-navora-border shadow-md p-8">
            <h1 className="font-heading text-2xl font-bold text-ink mb-1">Welcome back</h1>
            <p className="text-navora-muted text-sm mb-6">Sign in to your operations dashboard</p>

            {/* Demo credentials hint */}
            <div className="bg-cherry/10 border border-cherry/30 rounded-lg p-3 mb-6">
              <p className="text-xs text-cherry font-medium mb-1">Demo credentials:</p>
              <p className="text-xs text-ink">admin@navorademo.com / Password123</p>
            </div>

            {error && (
              <div className="flex items-center gap-2 bg-status-error/10 border border-status-error/30 rounded-lg p-3 mb-5">
                <AlertCircle className="w-4 h-4 text-status-error flex-shrink-0" />
                <p className="text-sm text-status-error">{error}</p>
              </div>
            )}

            <form noValidate onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5" htmlFor="email">Email</label>
                <input
                  type="email"
                  id="email" aria-invalid={!!fieldErrors.email} aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@company.com"
                  className="navora-input !py-2.5"
                />
                <FieldError id="email-error" message={fieldErrors.email} />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink mb-1.5" htmlFor="password">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="password" aria-invalid={!!fieldErrors.password} aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                  value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="••••••••"
                    className="navora-input !py-2.5 !pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-navora-muted hover:text-ink"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <FieldError id="password-error" message={fieldErrors.password} />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full bg-cherry hover:bg-cherry/90 disabled:bg-cherry/50 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors text-sm"
              >
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    Signing in...
                  </span>
                ) : 'Sign in'}
              </button>
            </form>

            <p className="text-center text-sm text-navora-muted mt-5">
              Don't have an account?{' '}
              <Link to="/register" className="text-cherry hover:underline font-medium">
                Create one
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
