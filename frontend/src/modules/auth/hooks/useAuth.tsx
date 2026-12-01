import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';
import { api } from '../../../shared/api/api';
import { setToken } from '../../../shared/api/client';
import { demoMode, setDemoMode } from '../demoSession';
import type { User } from '../types';

const AuthContext = createContext<{
  user: User | null;
  loading: boolean;
  authenticate: (
    email: string,
    password: string,
    name?: string,
  ) => Promise<void>;
  tryDemo: () => Promise<void>;
  logout: () => void;
}>(null!);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const logout = () => {
    setDemoMode(false);
    setToken(null);
    sessionStorage.removeItem('taskflow-token');
    setUser(null);
  };
  useEffect(() => {
    const saved = sessionStorage.getItem('taskflow-token');
    if (demoMode || saved) {
      setToken(demoMode ? null : saved);
      api
        .me()
        .then(setUser)
        .catch(logout)
        .finally(() => setLoading(false));
    } else setLoading(false);
    window.addEventListener('auth-expired', logout);
    return () => window.removeEventListener('auth-expired', logout);
  }, []);
  const authenticate = async (
    email: string,
    password: string,
    name?: string,
  ) => {
    setDemoMode(false);
    const result = name
      ? await api.register(name, email, password)
      : await api.login(email, password);
    setToken(result.accessToken);
    sessionStorage.setItem('taskflow-token', result.accessToken);
    setUser(result.user);
  };
  const tryDemo = async () => {
    if (!import.meta.env.DEV)
      throw new Error('Demo login is available only in development.');
    setDemoMode(true);
    setToken(null);
    sessionStorage.removeItem('taskflow-token');
    try {
      setUser(await api.me());
    } catch (error) {
      logout();
      throw error;
    }
  };
  return (
    <AuthContext.Provider
      value={{ user, loading, authenticate, tryDemo, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export const useAuth = () => useContext(AuthContext);
