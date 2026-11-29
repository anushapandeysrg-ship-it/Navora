// =============================================================================
// context/AuthContext.tsx — Global authentication state
// =============================================================================

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { authApi } from '../services/api';

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  organizationId: string;
  organization: { id: string; name: string; slug: string };
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
}

interface RegisterData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  organizationName: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_KEY = 'navora_access_token';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    token: null,
    isAuthenticated: false,
    isLoading: true,
  });

  // On mount: check for stored token and fetch current user
  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (storedToken) {
      fetchCurrentUser(storedToken);
    } else {
      setState((s) => ({ ...s, isLoading: false }));
    }
  }, []);

  const fetchCurrentUser = async (token: string) => {
    try {
      const user = await authApi.me(token);
      setState({ user, token, isAuthenticated: true, isLoading: false });
    } catch {
      // Token invalid or expired
      localStorage.removeItem(TOKEN_KEY);
      setState({ user: null, token: null, isAuthenticated: false, isLoading: false });
    }
  };

  const login = useCallback(async (email: string, password: string) => {
    const { user, accessToken } = await authApi.login({ email, password });
    localStorage.setItem(TOKEN_KEY, accessToken);
    setState({ user, token: accessToken, isAuthenticated: true, isLoading: false });
  }, []);

  const register = useCallback(async (data: RegisterData) => {
    const { user, accessToken } = await authApi.register(data);
    localStorage.setItem(TOKEN_KEY, accessToken);
    setState({ user, token: accessToken, isAuthenticated: true, isLoading: false });
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setState({ user: null, token: null, isAuthenticated: false, isLoading: false });
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
