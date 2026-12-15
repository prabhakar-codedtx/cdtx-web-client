/**
 * How the viewer signs in (`VITE_AUTH_PROVIDER`). Same flow as the CMS console:
 *
 * The browser goes to Logto's own sign-in page and comes back to `/callback` with a one-time code.
 * The client does NOT swap that code at Logto: it hands the code and its PKCE verifier to our
 * identity service (`POST /v1/auth/login`), which answers with identity's own tokens (and, for a
 * person with several roles, the roles to choose from).
 *
 * Everything here is public (it ships in the bundle): addresses, an app id and a client key. The
 * Logto app is public (PKCE, no secret).
 */

const env = import.meta.env;

/** Fixed for the whole run (it comes from the build), so components may branch on it. */
export const isLogtoOn = env.VITE_AUTH_PROVIDER === 'logto';

/** The Logto tenant, e.g. `https://35zs02.logto.app` (the issuer is this plus `/oidc`). */
export const LOGTO_ENDPOINT: string = (env.VITE_LOGTO_ENDPOINT ?? '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/oidc$/, '');

/** The Logto app id (OAuth `client_id`). */
export const LOGTO_APP_ID: string = (env.VITE_LOGTO_APP_ID ?? '').trim();

/** What the client asks Logto for. Identity reads the person from these. */
export const LOGTO_SCOPE: string = env.VITE_LOGTO_SCOPE || 'openid profile email';

/**
 * Where identity answers. Default `/identity`: this origin, forwarded by the Vite dev proxy (or a
 * Vercel rewrite) to the identity service, because identity has no CORS yet.
 */
export const IDENTITY_URL: string = (env.VITE_IDENTITY_URL || '/identity').replace(/\/+$/, '');

/** Our name for this app at identity (`clientKey`); not the Logto app id. */
export const IDENTITY_CLIENT_KEY: string = (env.VITE_IDENTITY_CLIENT_KEY ?? '').trim();

/** Where Logto sends the browser back after sign-in (must be registered in the Logto app). */
export const CALLBACK_PATH = '/callback';

/** Where Logto sends the browser after sign-out (must be registered in the Logto app). */
export const SIGNED_OUT_PATH = '/login';

export function callbackUrl(): string {
  return `${window.location.origin}${CALLBACK_PATH}`;
}

export function signedOutUrl(): string {
  return `${window.location.origin}${SIGNED_OUT_PATH}`;
}

/** The settings missing for sign-in to work, by env name (empty when all are set). */
export function missingLogtoSettings(): string[] {
  const missing: string[] = [];
  if (!LOGTO_ENDPOINT) missing.push('VITE_LOGTO_ENDPOINT');
  if (!LOGTO_APP_ID) missing.push('VITE_LOGTO_APP_ID');
  if (!IDENTITY_CLIENT_KEY) missing.push('VITE_IDENTITY_CLIENT_KEY');
  return missing;
}

/** Only a path on this site: never `//host` or `https://...`, so sign-in can't send anyone elsewhere. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  // Back to the sign-in screens would loop.
  if (next.startsWith('/login') || next.startsWith('/callback')) return '/';
  return next;
}

// The page the viewer wanted before signing in. The redirect URI must match the registered one
// exactly, so it can't carry `next`; it waits here (this tab only) and goes through `safeNext` again
// when read back.
const NEXT_KEY = 'cdtx.signIn.next';

export function saveNext(next: string): void {
  try {
    sessionStorage.setItem(NEXT_KEY, next);
  } catch {
    // Storage blocked (private window): the client opens on its home screen instead.
  }
}

export function takeNext(): string | null {
  try {
    const next = sessionStorage.getItem(NEXT_KEY);
    sessionStorage.removeItem(NEXT_KEY);
    return next;
  } catch {
    return null;
  }
}
