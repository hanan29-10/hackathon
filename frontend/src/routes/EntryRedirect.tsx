import { Navigate } from 'react-router-dom';
import { useAuth } from '../modules/auth/hooks/useAuth';
import { hasOnboarded } from '../modules/auth/utils/onboarding';
import { LoadingSpinner } from '../shared/components/LoadingSpinner';

export function EntryRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner />;
  return (
    <Navigate
      to={user ? '/dashboard' : hasOnboarded() ? '/login' : '/welcome'}
      replace
    />
  );
}
