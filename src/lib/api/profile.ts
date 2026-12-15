import { isLogtoOn } from '@/lib/auth/config';
import { hasSession, tokenClaims } from '@/lib/auth/identity';
import { activeProfile } from '@/lib/profiles/profiles';

/**
 * The viewer, for the API, sent as `X-Profile-Id` on every call (`client.ts`). It is what the server
 * keeps Continue Watching and the watchlist by. Never put in a URL.
 *
 * With sign-in on (`VITE_AUTH_PROVIDER=logto`) the viewer is always the signed-in person:
 *  1. The profile watching, one of THIS person's own (profiles are kept per user, `lib/profiles`).
 *  2. Otherwise the person's id, from the identity access token (`userId`).
 *  Not signed in: null. The header is left off and the server keeps nothing for a guest.
 *
 * With sign-in off: the profile watching, else null.
 *
 * Nothing is made up or kept as an id in this browser: the old random per-browser id
 * (`cdtx.profileId` in localStorage) is gone, and is removed from browsers that still have it.
 */

/** What the server accepts as a viewer id (`service/progress.py`); anything else would be ignored. */
const VALID = /^[A-Za-z0-9-]{8,64}$/;

// The old random id: clear it once so no stale copy stays behind.
try {
  localStorage.removeItem('cdtx.profileId');
} catch {
  // Storage blocked: nothing to clear.
}

/** The viewer's id, or null (a guest). */
export function profileId(): string | null {
  if (isLogtoOn && !hasSession()) return null;
  const chosen = activeProfile();
  if (chosen) return chosen.id;
  const userId = tokenClaims()?.userId;
  return userId && VALID.test(userId) ? userId : null;
}
