/**
 * Viewer sign-in through Logto + our identity service (`VITE_AUTH_PROVIDER=logto`), following
 * "Identity API v1: login for front ends" (the same flow as the CMS console).
 *
 *  1. `startSignIn`: make a PKCE verifier, its S256 challenge and a `state`; keep verifier + state in
 *     this tab; send the browser to Logto's sign-in page with the challenge and the state.
 *  2. Logto sends the browser back to `/callback?code&state`.
 *  3. `finishSignIn`: check that `state` is the one we kept, then hand the code and the verifier to
 *     identity (`POST /v1/auth/login`). We never call Logto's token address; identity swaps the code.
 *  4. One role: identity's tokens come straight back. Several roles: a 5-minute token that only
 *     `POST /v1/auth/access` accepts, and the roles; `chooseRole` swaps it for the real tokens.
 *  5. `accessToken` goes on every API call; `refresh` renews it (`POST /v1/auth/refresh`) before it
 *     expires, or once after a 401.
 *
 * Where the tokens live: sessionStorage (this tab only, gone when it closes). Identity hands the
 * refresh token to the page, so it can't be an HttpOnly cookie until identity sets one itself.
 */

import {
  IDENTITY_CLIENT_KEY,
  IDENTITY_URL,
  LOGTO_APP_ID,
  LOGTO_ENDPOINT,
  LOGTO_SCOPE,
  callbackUrl,
  signedOutUrl,
} from '@/lib/auth/config';

/** One of the roles a person may sign in as (identity's `roles` entries). */
export interface IdentityRole {
  tenantId: string | null;
  tenantName?: string | null;
  roleId: number;
  role: string;
  roleName?: string;
}

/** A refused identity call; `status` says why (401 start again, 403 no access, 503 try later). */
export class IdentityError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type SignInResult =
  { kind: 'signedIn' } | { kind: 'chooseRole'; choiceToken: string; roles: IdentityRole[] };

interface Tokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch milliseconds. */
  expiresAt: number;
}

interface TokenReply {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

const PKCE_KEY = 'cdtx.signIn.pkce';
const TOKENS_KEY = 'cdtx.identity.tokens';
/** Renew this long before the access token runs out, so a call never leaves with a dying one. */
const RENEW_EARLY_MS = 60_000;

// --- storage (each access guarded: private windows and blocked storage throw) --------------------

function read<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: the session lasts as long as this page (the memory copy below).
  }
}

let tokens: Tokens | null = read<Tokens>(TOKENS_KEY);

// Components that show "signed in / signed out" re-draw when the tokens change.
const listeners = new Set<() => void>();
export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function changed(): void {
  for (const listener of listeners) listener();
}

function keep(reply: TokenReply): void {
  tokens = {
    accessToken: reply.accessToken,
    refreshToken: reply.refreshToken,
    expiresAt: Date.now() + reply.expiresIn * 1000,
  };
  write(TOKENS_KEY, tokens);
  changed();
}

/** Forget this tab's session (identity has no logout yet: deleting the tokens is the logout). */
export function clearSession(): void {
  tokens = null;
  write(TOKENS_KEY, null);
  changed();
}

/** True while this tab holds identity tokens (they may still be refused by the server). */
export function hasSession(): boolean {
  return tokens !== null;
}

// --- PKCE ------------------------------------------------------------------------------------------

function base64url(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(byteCount: number): string {
  return base64url(crypto.getRandomValues(new Uint8Array(byteCount)));
}

async function s256(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

// --- identity calls -------------------------------------------------------------------------------

async function identityPost<T>(path: string, body: unknown, bearer?: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${IDENTITY_URL}${path}`, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new IdentityError(503, "Sign-in can't be reached right now.");
  }
  const data = (await response.json().catch(() => null)) as (T & { message?: string }) | null;
  if (!response.ok || data === null) {
    // A proxy with no identity behind it answers 502/504: the same as unreachable.
    const status = response.status >= 500 ? 503 : response.status || 503;
    throw new IdentityError(status, data?.message || `Identity answered ${response.status}.`);
  }
  return data;
}

// --- the flow -------------------------------------------------------------------------------------

/** Step 1: off to Logto's sign-in page. `prompt=login` makes Logto ask for the credentials every time. */
export async function startSignIn(): Promise<void> {
  const verifier = randomString(48); // 64 characters (43-128 allowed)
  const state = randomString(16);
  write(PKCE_KEY, { verifier, state });
  const url = new URL(`${LOGTO_ENDPOINT}/oidc/auth`);
  url.searchParams.set('client_id', LOGTO_APP_ID);
  url.searchParams.set('redirect_uri', callbackUrl());
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', LOGTO_SCOPE);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', await s256(verifier));
  url.searchParams.set('code_challenge_method', 'S256');
  // Always ask for the username, password and OTP again: never sign in silently from the Logto
  // session cookie left by an earlier sign-in. (Remove this line to allow single sign-on.)
  url.searchParams.set('prompt', 'login');
  window.location.assign(url.toString());
}

/** Steps 3-4: the code from `/callback`, swapped by identity. */
export async function finishSignIn(params: URLSearchParams): Promise<SignInResult> {
  const kept = read<{ verifier: string; state: string }>(PKCE_KEY);
  write(PKCE_KEY, null); // one use, whatever happens
  const code = params.get('code');
  if (!kept || !code || params.get('state') !== kept.state) {
    // Not the sign-in this tab started (or a reload after it finished).
    throw new IdentityError(401, 'This sign-in was not started here.');
  }
  const reply = await identityPost<
    | ({ roleSelectionRequired: false } & TokenReply)
    | { roleSelectionRequired: true; accessToken: string; roles: IdentityRole[]; expiresIn: number }
  >('/v1/auth/login', {
    code,
    codeVerifier: kept.verifier,
    redirectUri: callbackUrl(),
    clientKey: IDENTITY_CLIENT_KEY,
  });
  if (reply.roleSelectionRequired) {
    // Only `/v1/auth/access` accepts this token: never stored, never sent to the API.
    return { kind: 'chooseRole', choiceToken: reply.accessToken, roles: reply.roles };
  }
  keep(reply);
  return { kind: 'signedIn' };
}

/** Step 4b: the role the person picked. The choice token works for 5 minutes. */
export async function chooseRole(choiceToken: string, role: IdentityRole): Promise<void> {
  keep(
    await identityPost<TokenReply>(
      '/v1/auth/access',
      { tenantId: role.tenantId, roleId: role.roleId },
      choiceToken,
    ),
  );
}

let renewing: Promise<boolean> | null = null;

/**
 * Step 5: new tokens for the refresh token (the same role). Shared by every caller waiting at this
 * moment. False (and the session forgotten) when identity refuses: 401/403 mean sign in again.
 */
export function refresh(): Promise<boolean> {
  const current = tokens;
  if (!current) return Promise.resolve(false);
  renewing ??= identityPost<TokenReply>('/v1/auth/refresh', { refreshToken: current.refreshToken })
    .then((reply) => {
      keep(reply);
      return true;
    })
    .catch((error: unknown) => {
      // Unreachable (503): keep the tokens; the next call tries again. Refused: start over.
      if (!(error instanceof IdentityError) || error.status !== 503) clearSession();
      return false;
    })
    .finally(() => {
      renewing = null;
    });
  return renewing;
}

/** The access token for an API call, renewed first when it is about to run out. */
export async function accessToken(): Promise<string | undefined> {
  if (tokens && tokens.expiresAt - Date.now() < RENEW_EARLY_MS) await refresh();
  return tokens?.accessToken;
}

/** What the access token says about the person (for showing only: the server checks it). */
export function tokenClaims(): { userId?: string; role?: string; tenantId?: string | null } | null {
  const payload = tokens?.accessToken.split('.')[1];
  if (!payload) return null;
  try {
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      userId?: string;
      role?: string;
      tenantId?: string | null;
    };
  } catch {
    return null;
  }
}

/**
 * Sign out: forget the tokens, then end the Logto session too (so the next person at this computer
 * must sign in), and Logto sends the browser back to `/login`.
 */
export function signOutEverywhere(): void {
  clearSession();
  const url = new URL(`${LOGTO_ENDPOINT}/oidc/session/end`);
  url.searchParams.set('client_id', LOGTO_APP_ID);
  url.searchParams.set('post_logout_redirect_uri', signedOutUrl());
  window.location.assign(url.toString());
}
