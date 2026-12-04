import { LANGUAGES } from '@/lib/language/languages';

const CSS = `
.lp { display: flex; flex-wrap: wrap; gap: 10px; }
.lp-tile { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 4px;
  min-width: 96px; padding: 12px 14px; border-radius: 10px; border: 2px solid transparent; background: #2a2d38;
  color: #ccccd9; font: inherit; cursor: pointer; text-align: left; }
.lp-tile:hover { background: #343846; color: #fff; }
.lp-tile[aria-pressed="true"] { border-color: #fff; background: #3a3e4d; color: #fff; }
.lp-tile:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.lp-native { font-size: 18px; font-weight: 700; }
.lp-english { font-size: 12px; opacity: 0.8; }
.lp-tick { position: absolute; top: 6px; right: 8px; width: 16px; height: 16px; border-radius: 4px; background: #fff;
  color: #111; font-size: 12px; font-weight: 800; line-height: 16px; text-align: center; }
`;

/**
 * "Pick your language(s)": every language as a tile, any number can be ticked. The first one ticked
 * is the language the app asks for (`locale`); the order is the order they were ticked in.
 */
export function LanguagePicker({
  value,
  onChange,
  label = 'Pick your language(s)',
}: {
  value: readonly string[];
  onChange: (codes: string[]) => void;
  label?: string;
}) {
  const toggle = (code: string) =>
    onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);
  return (
    <div className="lp" role="group" aria-label={label}>
      <style>{CSS}</style>
      {LANGUAGES.map((l) => {
        const on = value.includes(l.code);
        return (
          <button key={l.code} type="button" className="lp-tile" aria-pressed={on} onClick={() => toggle(l.code)}>
            {on && (
              <span className="lp-tick" aria-hidden>
                ✓
              </span>
            )}
            <span className="lp-native">{l.native}</span>
            <span className="lp-english">{l.english}</span>
          </button>
        );
      })}
    </div>
  );
}
