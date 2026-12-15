/**
 * "Sign in to continue": raised when the API refuses a call with a 401 that renewing the token could not
 * fix (no token, or one the server does not accept). The shell listens and sends the viewer to `/login`.
 * It only happens when the server asks for sign-in: a server that serves guests never answers 401.
 */

type Listener = (hadSession: boolean) => void;
const listeners = new Set<Listener>();

export function onSignInRequired(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `hadSession`: the viewer was signed in (the session ended or was refused), not a first visit. */
export function signInRequired(hadSession: boolean): void {
  for (const listener of listeners) listener(hadSession);
}
