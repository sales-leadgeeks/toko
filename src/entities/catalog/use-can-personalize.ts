import { useAuth } from '@/components/providers/AuthProvider';
import { useConsent } from '@/shared/consent/store';

/** Whether recommendations may be based on this user: signed in, and personalisation allowed. */
export function useCanPersonalize(): boolean {
  const { isAuthenticated } = useAuth();
  const isAllowed = useConsent('personalization');
  return isAuthenticated && isAllowed;
}
