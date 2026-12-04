import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDt } from '@/lib/device/useDt';
import { saveChoice } from '@/lib/language/choice';
import { LanguagePicker } from '@/screens/LanguagePicker';
import { PICKER as picker, PROFILE_TYPES as types, type ProfileType } from '@/lib/profiles/config';
import {
  activeProfile,
  addProfile,
  chooseProfile,
  nameProblem,
  removeProfile,
  updateProfile,
  useProfiles,
  AGE_GROUPS,
  GENDERS,
  type AgeGroup,
  type Gender,
  type LocalProfile,
} from '@/lib/profiles/profiles';

/**
 * "Who's watching?": one tile per profile made on this browser, then a "+" that adds one (while the
 * browser holds fewer than `maxProfiles`). Everything written or measured here is the client's own
 * (`lib/profiles/config.ts`): the title and colours, the kinds a profile can be, the "+" label,
 * limit and questions.
 *
 * Choosing a profile, or adding one, reloads the app on its home screen: every page, rail and count
 * is then asked for as that kind of profile (`profileType`, added by `lib/api/client.ts`).
 *
 * "Manage profiles" turns the tiles into edit buttons: a profile's name and kind can be changed, or
 * the profile deleted (after a confirmation). Changing or deleting the profile that is watching
 * reloads the screen, so nothing keeps being asked for as the old kind.
 */

const CSS = `
.pp { min-height: 100vh; box-sizing: border-box; display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 40px; padding: 48px 24px; }
.pp-list { display: flex; flex-wrap: wrap; justify-content: center; margin: 0; padding: 0; list-style: none; }
.pp-tile { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 0; border: 0;
  background: none; color: #ccccd9; font: inherit; font-size: 15px; cursor: pointer; }
.pp-face { position: relative; display: flex; align-items: center; justify-content: center; overflow: visible;
  color: #fff; font-weight: 700; border: 3px solid transparent; box-sizing: border-box;
  transition: transform 0.15s ease, border-color 0.15s ease; }
.pp-tile:hover .pp-face, .pp-tile:focus-visible .pp-face { transform: scale(1.06); border-color: #fff; }
.pp-tile:hover, .pp-tile:focus-visible { color: #fff; outline: none; }
.pp-add .pp-face { border: 2px dashed #6b6b7a; background: transparent; color: #ccccd9; }
.pp-edit-badge { position: absolute; right: 6px; bottom: 6px; width: 30px; height: 30px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.72); color: #fff; font-size: 15px; }
.pp-managing .pp-face { border-color: #8a8a99; }
.pp-badge { position: absolute; top: -6px; right: -6px; padding: 2px 8px; border-radius: 6px;
  background: #f5b300; color: #111; font-size: 11px; font-weight: 800; letter-spacing: 0.04em; }
.pp-overlay { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: center; justify-content: center;
  padding: 16px; background: rgba(0,0,0,0.7); }
.pp-dialog { width: min(600px, 100%); max-height: 100%; overflow-y: auto; box-sizing: border-box; padding: 28px;
  border-radius: 14px; background: #16181f; color: #fff; display: flex; flex-direction: column; gap: 20px; }
.pp-dialog h2 { margin: 0; font-size: 24px; }
.pp-field { display: flex; flex-direction: column; gap: 8px; border: 0; padding: 0; margin: 0; }
.pp-field > label, .pp-field > legend { font-size: 14px; color: #ccccd9; padding: 0; }
.pp-input { height: 44px; padding: 0 14px; border-radius: 8px; border: 1px solid #3a3d4a; background: #0b0d12;
  color: #fff; font: inherit; font-size: 16px; }
.pp-input:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.pp-types { display: flex; flex-wrap: wrap; gap: 16px; }
.pp-type { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 10px; border-radius: 12px;
  border: 2px solid transparent; background: none; color: #ccccd9; font: inherit; cursor: pointer; }
.pp-type[aria-checked="true"] { border-color: #fff; color: #fff; }
.pp-type:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.pp-choices { display: flex; flex-wrap: wrap; gap: 10px; }
.pp-choice { flex: 1 1 0; min-width: 96px; height: 44px; padding: 0 14px; border-radius: 8px; border: 1px solid #3a3d4a;
  background: #0b0d12; color: #ccccd9; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.pp-choice[aria-checked="true"] { background: #fff; color: #111; border-color: #fff; }
.pp-choice:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.pp-hint { margin: -4px 0 0; font-size: 12px; color: #8a8a99; }
.pp-error { margin: 0; color: #ff8a8a; font-size: 13px; }
.pp-actions { display: flex; justify-content: flex-end; gap: 12px; }
.pp-btn { height: 44px; padding: 0 22px; border-radius: 8px; border: 0; font: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
.pp-btn-primary { background: #fff; color: #111; }
.pp-btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
.pp-btn-ghost { background: #2a2d38; color: #fff; }
.pp-btn-danger { background: #3a1f24; color: #ff8a8a; margin-right: auto; }
.pp-confirm { margin: 0; font-size: 15px; color: #ccccd9; line-height: 1.4; }
.pp-buttons { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; }
.pp-btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
@media (max-width: 600px) {
  .pp-overlay { padding: 0; align-items: flex-end; }
  .pp-dialog { width: 100%; border-radius: 16px 16px 0 0; }
}
`;

/** A tile's size on this device: the Content Block's, scaled down a little on a phone. */
function sizeOf(type: ProfileType | undefined, phone: boolean): { w: number; h: number; radius: string } {
  const t = type?.tile;
  const w0 = t?.width ?? 120;
  const h0 = t?.height ?? 120;
  const k = Math.min(1, (phone ? 110 : 220) / w0);
  const r = t?.radii ?? [16, 16, 16, 16];
  return {
    w: Math.round(w0 * k),
    h: Math.round(h0 * k),
    radius: r.map((x) => `${Math.round(x * k)}px`).join(' '),
  };
}

function Face({
  type,
  name,
  phone,
  editable = false,
}: {
  type: ProfileType | undefined;
  name: string;
  phone: boolean;
  /** Drawn with a pencil: the tile edits the profile rather than opening it. */
  editable?: boolean;
}) {
  const { w, h, radius } = sizeOf(type, phone);
  const style: CSSProperties = {
    width: w,
    height: h,
    borderRadius: radius,
    background: type?.tile?.background ?? type?.colour ?? '#26262e',
    fontSize: Math.round(h / 3),
  };
  return (
    <span className="pp-face" style={style} aria-hidden>
      {name.trim().charAt(0).toUpperCase()}
      {type?.kids && (
        <span className="pp-badge" style={type.colour ? { background: type.colour } : undefined}>
          {type.badge ?? 'KIDS'}
        </span>
      )}
      {editable && <span className="pp-edit-badge">✎</span>}
    </span>
  );
}

export function ProfilePicker() {
  const phone = useDt() === 'mobile';
  const { profiles } = useProfiles();
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState(false);
  const [editing, setEditing] = useState<LocalProfile | null>(null);
  const navigate = useNavigate();

  const typeOf = (p: LocalProfile) => types.find((t) => t.key === p.type);
  const open = (id: string) => {
    chooseProfile(id);
    // Reload on the home screen: every call is then made as this kind of profile.
    window.location.assign('/');
  };
  const add = picker.addProfile;
  const canAdd = add.enabled && profiles.length < add.maxProfiles;
  const first = typeOf(profiles[0] ?? ({ type: types[0]!.key } as LocalProfile));
  const firstW = sizeOf(first, phone).w;
  const rowMax = picker.columns > 0 ? picker.columns * firstW + (picker.columns - 1) * picker.gap : undefined;
  const f = picker.titleFont;

  return (
    <div
      className={managing ? 'pp pp-managing' : 'pp'}
      style={{
        background: picker.background,
        ...(picker.backgroundImage
          ? {
              backgroundImage: `url("${picker.backgroundImage}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : {}),
      }}
    >
      <style>{CSS}</style>
      <h1
        style={{
          margin: 0,
          color: picker.titleColor,
          textAlign: 'center',
          fontFamily: f?.fontFamily,
          fontSize: Math.min(f?.fontSize ?? 36, phone ? 28 : 72),
          fontWeight: f?.fontWeight ?? 700,
          letterSpacing: f?.letterSpacing,
        }}
      >
        {picker.title}
      </h1>
      <ul className="pp-list" aria-label="Profiles" style={{ gap: picker.gap, maxWidth: rowMax }}>
        {profiles.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className="pp-tile"
              onClick={() => (managing ? setEditing(p) : open(p.id))}
              aria-label={managing ? `Edit ${p.name}` : p.name}
            >
              <Face type={typeOf(p)} name={p.name} phone={phone} editable={managing} />
              <span>{p.name}</span>
            </button>
          </li>
        ))}
        {canAdd && !managing && (
          <li>
            <button
              type="button"
              className="pp-tile pp-add"
              onClick={() => setAdding(true)}
              aria-label={add.label}
            >
              <span
                className="pp-face"
                style={{
                  width: sizeOf(first, phone).w,
                  height: sizeOf(first, phone).h,
                  borderRadius: sizeOf(first, phone).radius,
                  fontSize: 48,
                }}
                aria-hidden
              >
                +
              </span>
              <span>{add.label}</span>
            </button>
          </li>
        )}
      </ul>
      {profiles.length > 0 && (
        <div className="pp-buttons">
          <button
            type="button"
            className="pp-btn pp-btn-ghost"
            aria-pressed={managing}
            onClick={() => setManaging((m) => !m)}
          >
            {managing ? 'Done' : 'Manage profiles'}
          </button>
          {!managing && (
            <button type="button" className="pp-btn pp-btn-ghost" onClick={() => navigate(-1)}>
              Back
            </button>
          )}
        </div>
      )}
      {adding && (
        <ProfileDialog
          title={add.formTitle}
          question={add.typeQuestion}
          types={types}
          existing={profiles}
          onCancel={() => setAdding(false)}
          onSaved={(p) => open(p.id)}
        />
      )}
      {editing && (
        <ProfileDialog
          title="Edit profile"
          question={add.typeQuestion}
          types={types}
          existing={profiles}
          profile={editing}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            // The kind (or the profile) watching has changed: start again so nothing is asked for as the old one.
            const watching = editing.id === activeProfile()?.id;
            setEditing(null);
            if (watching) window.location.reload();
          }}
          onDeleted={() => {
            const watching = editing.id === activeProfile()?.id;
            removeProfile(editing.id);
            setEditing(null);
            if (watching) window.location.reload();
          }}
        />
      )}
    </div>
  );
}

/**
 * The screen the "+" opens, and (with `profile`) the one that edits a profile: a name, then which
 * kind of profile it is (one choice per profile type; with only one the question is skipped). Adding
 * starts on the default kind; Save adds the profile and opens it. Editing starts on the profile's own
 * name and kind; Save keeps the change, and Delete (after a confirmation) takes the profile off this
 * device. Escape or Cancel changes nothing.
 */
function ProfileDialog({
  title,
  question,
  types,
  existing,
  profile,
  onCancel,
  onSaved,
  onDeleted,
}: {
  title: string;
  question: string;
  types: ProfileType[];
  existing: readonly LocalProfile[];
  /** Given: the profile being edited. */
  profile?: LocalProfile;
  onCancel: () => void;
  onSaved: (p: LocalProfile) => void;
  onDeleted?: () => void;
}) {
  const [name, setName] = useState(profile?.name ?? '');
  const [type, setType] = useState(profile?.type ?? (types.find((t) => t.isDefault) ?? types[0]!).key);
  const [gender, setGender] = useState<Gender | undefined>(profile?.gender);
  const [ageGroup, setAgeGroup] = useState<AgeGroup | undefined>(profile?.ageGroup);
  const [languages, setLanguages] = useState<string[]>(profile?.languages ?? []);
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const problem = nameProblem(name, existing, profile?.id);

  useEffect(() => {
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const save = () => {
    setTouched(true);
    if (problem) return;
    const adult = !types.find((t) => t.key === type)?.kids;
    const extras = { gender: adult ? gender : undefined, ageGroup: adult ? ageGroup : undefined, languages };
    const made = profile ? updateProfile(profile.id, { name, type, ...extras }) : addProfile(name, type, extras);
    if (!made) return;
    // The first language picked is the one every call is made in, for the profile that is watching.
    if (languages.length > 0 && (!profile || profile.id === activeProfile()?.id))
      saveChoice({ codes: languages, skipped: false });
    onSaved(made);
  };

  return (
    <div className="pp-overlay" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <form
        className="pp-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pp-add-title"
        onSubmit={(e) => {
          e.preventDefault();
          if (!confirming) save();
        }}
      >
        <h2 id="pp-add-title">{title}</h2>
        <div className="pp-field">
          <label htmlFor="pp-name">Name</label>
          <input
            id="pp-name"
            ref={input}
            className="pp-input"
            value={name}
            maxLength={20}
            autoComplete="off"
            aria-invalid={touched && !!problem}
            aria-describedby={touched && problem ? 'pp-name-error' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {touched && problem && (
            <p id="pp-name-error" role="alert" className="pp-error">
              {problem}
            </p>
          )}
        </div>
        {types.length > 1 && (
          <fieldset className="pp-field">
            <legend>{question}</legend>
            <div className="pp-types" role="radiogroup" aria-label={question}>
              {types.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="radio"
                  aria-checked={type === t.key}
                  className="pp-type"
                  onClick={() => setType(t.key)}
                >
                  <Face type={t} name={t.name} phone />
                  <span>{t.name}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {!types.find((t) => t.key === type)?.kids && (
          <>
            <fieldset className="pp-field">
              <legend>How do you identify?</legend>
              <div className="pp-choices" role="radiogroup" aria-label="How do you identify?">
                {GENDERS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    role="radio"
                    aria-checked={gender === g}
                    className="pp-choice"
                    onClick={() => setGender(g)}
                  >
                    {g === 'male' ? 'Male' : g === 'female' ? 'Female' : 'Non-Binary'}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="pp-field">
              <legend>What is your age?</legend>
              <div className="pp-choices" role="radiogroup" aria-label="What is your age?">
                {AGE_GROUPS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={ageGroup === a}
                    className="pp-choice"
                    onClick={() => setAgeGroup(a)}
                  >
                    {a === '44+' ? '44+ years' : `${a} years`}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}
        <fieldset className="pp-field">
          <legend>Pick your language(s)</legend>
          <p className="pp-hint">Get a personalised experience on the app. The first one you pick is the main language.</p>
          <LanguagePicker value={languages} onChange={setLanguages} />
        </fieldset>
        {confirming && profile ? (
          <>
            <p className="pp-confirm" role="alert">
              Delete “{profile.name}”? It is taken off this device. This cannot be undone.
            </p>
            <div className="pp-actions">
              <button type="button" className="pp-btn pp-btn-ghost" onClick={() => setConfirming(false)}>
                Keep it
              </button>
              <button type="button" className="pp-btn pp-btn-primary" onClick={() => onDeleted?.()}>
                Delete
              </button>
            </div>
          </>
        ) : (
          <div className="pp-actions">
            {profile && onDeleted && (
              <button type="button" className="pp-btn pp-btn-danger" onClick={() => setConfirming(true)}>
                Delete profile
              </button>
            )}
            <button type="button" className="pp-btn pp-btn-ghost" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="pp-btn pp-btn-primary" disabled={!name.trim()}>
              Save
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
