import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { isLogtoOn, safeNext, takeNext } from '@/lib/auth/config';
import { IdentityError, chooseRole, finishSignIn, type IdentityRole } from '@/lib/auth/identity';
import { AuthCard } from '@/screens/AuthCard';

/**
 * `/callback`: where Logto sends the browser back after sign-in, with a one-time `code` and the
 * `state` it was sent with. `finishSignIn` checks `state` and hands the code (with the PKCE
 * verifier) to identity, which answers with our tokens, or with the roles to choose from when the
 * person has several. Then the viewer goes on to the page they wanted.
 */
export function CallbackScreen() {
  // Sign-in is off, or the page was opened without a code (typed in, bookmarked, reloaded after use).
  if (!isLogtoOn || !new URLSearchParams(window.location.search).has('code')) {
    return <Navigate to="/login" replace />;
  }
  return <FinishSignIn />;
}

type Step =
  | { kind: 'working' }
  | { kind: 'choose'; choiceToken: string; roles: IdentityRole[] }
  | { kind: 'failed'; to: string };

/** Where a refused sign-in goes: "no access" (403) or "didn't finish" (anything else). */
function failedTo(error: unknown): string {
  return error instanceof IdentityError && error.status === 403
    ? '/login?error=no_access'
    : '/login?error=callback_failed';
}

function FinishSignIn() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>({ kind: 'working' });
  const started = useRef(false);

  const done = () => {
    // The home screen, Continue Watching and the rest were loaded for a guest: start the app again
    // so every call is made as the person now signed in.
    window.location.replace(safeNext(takeNext()));
  };

  useEffect(() => {
    // The code works once: StrictMode's second run must not send it again.
    if (started.current) return;
    started.current = true;
    finishSignIn(new URLSearchParams(window.location.search))
      .then((result) => {
        if (result.kind === 'chooseRole') {
          setStep({ kind: 'choose', choiceToken: result.choiceToken, roles: result.roles });
        } else done();
      })
      .catch((error: unknown) => {
        // The screen only says "didn't finish"; the reason (identity's status and message) goes to the console.
        console.error('[sign-in] callback failed', error instanceof IdentityError ? `${error.status}: ${error.message}` : error);
        setStep({ kind: 'failed', to: failedTo(error) });
      });
  }, []);

  if (step.kind === 'failed') return <Navigate to={step.to} replace />;
  if (step.kind === 'working') return <AuthCard title="Signing you in..." />;
  return (
    <ChooseRole
      choiceToken={step.choiceToken}
      roles={step.roles}
      onDone={done}
      onExpired={() => navigate('/login?expired=1', { replace: true })}
    />
  );
}

/** The person holds several roles: they pick the one to use now. */
function ChooseRole({
  choiceToken,
  roles,
  onDone,
  onExpired,
}: {
  choiceToken: string;
  roles: IdentityRole[];
  onDone: () => void;
  onExpired: () => void;
}) {
  const [busy, setBusy] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const pick = async (index: number) => {
    const role = roles[index];
    if (!role) return;
    setBusy(index);
    setProblem(null);
    try {
      await chooseRole(choiceToken, role);
      onDone();
    } catch (error) {
      setBusy(null);
      if (error instanceof IdentityError && error.status === 401)
        onExpired(); // the 5-minute token ran out
      else if (error instanceof IdentityError && error.status === 403)
        setProblem("That role can't be used here. Pick another one.");
      else setProblem("Couldn't reach the sign-in service. Try again.");
    }
  };

  return (
    <AuthCard title="Choose a role" subtitle="Your account has more than one. Pick the one to use now.">
      {problem && <div className="au-note error">{problem}</div>}
      {roles.map((role, index) => (
        <button
          key={`${role.tenantId ?? 'platform'}:${role.roleId}`}
          type="button"
          className="au-btn secondary"
          disabled={busy !== null}
          onClick={() => void pick(index)}
        >
          <span>{role.roleName || role.role}</span>
          <span className="au-sub">{role.tenantName || 'Whole platform'}</span>
        </button>
      ))}
    </AuthCard>
  );
}
