import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { isLogtoOn, missingLogtoSettings, safeNext, saveNext } from '@/lib/auth/config';
import { clearSession, hasSession, startSignIn } from '@/lib/auth/identity';
import { AuthCard } from '@/screens/AuthCard';

/** Why the sign-in screen is showing, from its address. */
type Reason = 'expired' | 'no_access' | 'callback_failed' | null;

function reasonOf(params: URLSearchParams): Reason {
  const error = params.get('error');
  if (error === 'no_access' || error === 'callback_failed') return error;
  return params.get('expired') === '1' ? 'expired' : null;
}

/**
 * `/login`: flow steps 1-2. One button: `startSignIn` makes the `state` and the PKCE verifier,
 * keeps them in this tab, and sends the browser to Logto's own sign-in page. Passwords, one-time
 * codes and MFA are typed there, never here. `?next=` is where the viewer goes afterwards.
 */
export function LoginScreen() {
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const reason = reasonOf(params);
  const [busy, setBusy] = useState(false);
  const missing = missingLogtoSettings();

  // Sign-in is off in this build: nothing to do here.
  if (!isLogtoOn) return <Navigate to={next} replace />;
  // Already signed in and nothing went wrong: straight on.
  if (hasSession() && !reason) return <Navigate to={next} replace />;

  const goToLogto = async () => {
    setBusy(true);
    clearSession(); // whatever this tab held was refused or is not wanted any more
    saveNext(next); // the redirect URI can't carry `next`; it waits in this tab
    // Signed in to Logto as someone with no access here: make Logto ask again (another account).
    await startSignIn();
  };

  return (
    <AuthCard title="Sign in" subtitle="Use your CodeDTX account.">
      {missing.length > 0 ? (
        <div className="au-note error">Sign-in isn't set up here. Missing: {missing.join(', ')}.</div>
      ) : reason === 'expired' ? (
        <div className="au-note">Your session ended. Sign in again to continue.</div>
      ) : reason === 'no_access' ? (
        <div className="au-note error">You're signed in, but this account can't use the app.</div>
      ) : reason === 'callback_failed' ? (
        <div className="au-note error">Sign-in didn't finish. Try again.</div>
      ) : null}
      <button
        type="button"
        className="au-btn"
        disabled={busy || missing.length > 0}
        onClick={() => void goToLogto()}
      >
        {reason === 'no_access' ? 'Sign in with another account' : 'Sign in with CodeDTX'}
      </button>
      <span className="au-sub">You'll sign in on the CodeDTX sign-in page, then come back here.</span>
    </AuthCard>
  );
}
