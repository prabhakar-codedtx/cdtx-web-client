import { useState } from 'react';
import { Link } from 'react-router-dom';
import { signOutEverywhere } from '@/lib/auth/identity';
import { useSession } from '@/lib/auth/useSession';
import { saveChoice, savedChoice } from '@/lib/language/choice';
import { languageNames } from '@/lib/language/languages';
import { PROFILE_TYPES } from '@/lib/profiles/config';
import { updateProfile, useProfiles } from '@/lib/profiles/profiles';
import { LanguagePicker } from '@/screens/LanguagePicker';
import { NAV_HEIGHT } from '@/screens/navMetrics';

const CSS = `
.ac { box-sizing: border-box; min-height: 100vh; padding: ${NAV_HEIGHT + 32}px 24px 64px; background: #0b0d12; color: #fff; }
.ac-in { max-width: 760px; margin: 0 auto; display: flex; flex-direction: column; gap: 32px; }
.ac h1 { margin: 0; font-size: 28px; }
.ac h2 { margin: 0; font-size: 17px; }
.ac-card { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 18px;
  border-radius: 12px; background: #16181f; color: inherit; text-decoration: none; }
.ac-card small { display: block; margin-top: 4px; color: #8a8a99; font-size: 13px; }
.ac-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.ac-link { color: #9fb7ff; font-size: 14px; text-decoration: none; }
.ac-link:hover, .ac-link:focus-visible { text-decoration: underline; outline: none; }
.ac-profiles { display: flex; flex-wrap: wrap; gap: 20px; margin: 0; padding: 0; list-style: none; }
.ac-face { width: 72px; height: 72px; border-radius: 14px; display: flex; align-items: center; justify-content: center;
  font-size: 28px; font-weight: 700; background: #26262e; }
.ac-face.kids { background: #f5a524; color: #111; }
.ac-name { display: block; margin-top: 8px; text-align: center; font-size: 13px; color: #ccccd9; max-width: 72px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ac-empty { margin: 0; color: #8a8a99; font-size: 14px; }
.ac-section { display: flex; flex-direction: column; gap: 14px; }
.ac-btn { align-self: flex-start; height: 44px; padding: 0 24px; border-radius: 8px; border: 0; background: #fff; color: #111;
  font: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
.ac-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.ac-btn:focus-visible { outline: 2px solid #9fb7ff; outline-offset: 2px; }
`;

/**
 * `/account`: the viewer's account in one place. "My Account" leads to sign-in (the sign-in only
 * hands back a code so far: no session, phone number or Logout is kept yet), then the profiles made on
 * this browser with a link to manage them, and the languages. Saving languages keeps them for the
 * profile watching (if any) and starts the app again, so every call is made in the first one picked.
 */
export function AccountScreen() {
  const { profiles, activeId } = useProfiles();
  const { signedIn, role } = useSession();
  const active = profiles.find((p) => p.id === activeId) ?? null;
  const saved = active?.languages ?? savedChoice()?.codes ?? [];
  const [codes, setCodes] = useState<string[]>(saved);
  const changed = codes.join() !== saved.join();

  const save = () => {
    saveChoice({ codes, skipped: false });
    if (active) updateProfile(active.id, { languages: codes });
    window.location.reload();
  };

  return (
    <main className="ac">
      <style>{CSS}</style>
      <div className="ac-in">
        <h1>Account</h1>

        {signedIn && (
          <div className="ac-card">
            <span>
              <strong>Signed in</strong>
              {role && <small>{role}</small>}
            </span>
            <button type="button" className="ac-btn" onClick={signOutEverywhere}>
              Sign out
            </button>
          </div>
        )}

        <Link
          className="ac-card"
          to="/login?next=/account"
          style={signedIn ? { display: 'none' } : undefined}
        >
          <span>
            <strong>My Account</strong>
            <small>Sign in to see your account</small>
          </span>
          <span aria-hidden>›</span>
        </Link>

        <section className="ac-section" aria-labelledby="ac-profiles">
          <div className="ac-head">
            <h2 id="ac-profiles">Profiles</h2>
            <Link className="ac-link" to="/profiles">
              Manage profiles
            </Link>
          </div>
          {profiles.length === 0 ? (
            <p className="ac-empty">No profiles yet. Add one to keep your own Continue Watching.</p>
          ) : (
            <ul className="ac-profiles">
              {profiles.map((p) => {
                const kids = PROFILE_TYPES.find((t) => t.key === p.type)?.kids === true;
                return (
                  <li key={p.id}>
                    <Link
                      to="/profiles"
                      aria-label={p.name}
                      style={{ textDecoration: 'none', color: 'inherit' }}
                    >
                      <span className={kids ? 'ac-face kids' : 'ac-face'} aria-hidden>
                        {p.name.charAt(0).toUpperCase()}
                      </span>
                      <span className="ac-name">{p.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="ac-section" aria-labelledby="ac-lang">
          <h2 id="ac-lang">Pick your language(s)</h2>
          {saved.length > 0 && <p className="ac-empty">Now: {languageNames(saved)}</p>}
          <LanguagePicker value={codes} onChange={setCodes} />
          <button type="button" className="ac-btn" disabled={!changed || codes.length === 0} onClick={save}>
            Save changes
          </button>
        </section>
      </div>
    </main>
  );
}
