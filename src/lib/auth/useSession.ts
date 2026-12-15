import { useSyncExternalStore } from 'react';
import { hasSession, subscribeSession, tokenClaims } from '@/lib/auth/identity';

/** Whether this tab is signed in (re-draws when the tokens change) and who, as the token says. */
export function useSession(): { signedIn: boolean; role: string | undefined } {
  const signedIn = useSyncExternalStore(subscribeSession, hasSession, () => false);
  return { signedIn, role: signedIn ? tokenClaims()?.role : undefined };
}
