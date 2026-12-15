import type { ReactNode } from 'react';

export const AUTH_CSS = `
.au { box-sizing: border-box; min-height: 100vh; padding: 24px; background: #0b0d12; color: #fff;
  font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  display: flex; align-items: center; justify-content: center; }
.au-card { width: 100%; max-width: 420px; display: flex; flex-direction: column; gap: 16px; padding: 28px 24px;
  border-radius: 16px; background: #16181f; }
.au-card h1 { margin: 0; font-size: 24px; }
.au-card p { margin: 0; color: #8a8a99; font-size: 14px; }
.au-note { padding: 10px 12px; border-radius: 8px; font-size: 13px; background: #20232c; color: #ccccd9; }
.au-note.error { background: #3a1f24; color: #ffb4bd; }
.au-btn { height: 44px; padding: 0 24px; border-radius: 8px; border: 0; background: #fff; color: #111;
  font: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
.au-btn.secondary { background: #26262e; color: #fff; display: flex; justify-content: space-between; align-items: center; }
.au-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.au-btn:focus-visible { outline: 2px solid #9fb7ff; outline-offset: 2px; }
.au-sub { font-size: 11.5px; color: #8a8a99; }
`;

/** The frame of the sign-in screens: a title, a line under it, and what goes inside. */
export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <main className="au">
      <style>{AUTH_CSS}</style>
      <section className="au-card">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        {children}
      </section>
    </main>
  );
}
