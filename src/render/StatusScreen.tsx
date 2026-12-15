import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * A whole-window message (a screen that failed, the service under maintenance, nothing to show): the same
 * black page the loading skeleton and the player use, with the text centred. Never a bare line of text
 * in the top-left corner of a white page.
 */
export function StatusScreen({
  title,
  detail,
  role = 'status',
  action,
  inDialog = false,
}: {
  title: string;
  detail?: string | null;
  role?: 'status' | 'alert';
  /** Inside the details dialog, which has its own frame: no full-window height. */
  inDialog?: boolean;
  action?: { label: string; onClick: () => void } | { label: string; to: string };
}) {
  return (
    <main
      role={role}
      style={{
        boxSizing: 'border-box',
        minHeight: inDialog ? 240 : '100vh',
        padding: '24px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        textAlign: 'center',
        background: '#000000',
        color: '#ffffff',
        // The Design System's font may not have arrived (this is also the "could not load" screen).
        fontFamily: "'DM Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <strong style={{ fontSize: 20 }}>{title}</strong>
      {detail && <span style={{ maxWidth: 480, fontSize: 14, color: '#a8a8b3' }}>{detail}</span>}
      {action && <Action action={action} />}
    </main>
  );
}

const buttonStyle = {
  marginTop: 8,
  height: 44,
  padding: '0 24px',
  borderRadius: 8,
  border: 0,
  background: '#ffffff',
  color: '#111111',
  font: 'inherit',
  fontSize: 15,
  fontWeight: 700,
  textDecoration: 'none',
  display: 'inline-flex',
  alignItems: 'center',
} as const;

function Action({
  action,
}: {
  action: { label: string; onClick: () => void } | { label: string; to: string };
}): ReactNode {
  return 'to' in action ? (
    <Link to={action.to} style={buttonStyle}>
      {action.label}
    </Link>
  ) : (
    <button type="button" onClick={action.onClick} style={buttonStyle}>
      {action.label}
    </button>
  );
}
