import { tokenClaims } from '@/lib/auth/identity';
import { activeProfile } from '@/lib/profiles/profiles';

/**
 * The viewer, for the API, sent as `X-Profile-Id` on every call (`client.ts`). It is what the server
 * keeps Continue Watching and the watchlist by. Never put in a URL.
 *
 *  1. The profile watching (one made with "+", `lib/profiles`): each keeps its own Continue Watching.
 *  2. Otherwise the signed-in person's id, from the Logto + identity access token (`userId`).
 *  3. Otherwise null: a guest. The header is left off and the server keeps nothing for them.
 *
 * Nothing is made up or kept in this browser any more: the old random per-browser id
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

/** The id of the profile watching, else the signed-in person's id, else null (a guest). */
export function profileId(): string | null {
  const chosen = activeProfile();
  if (chosen) return chosen.id;
  const userId = tokenClaims()?.userId;
  return userId && VALID.test(userId) ? userId : null;
}
