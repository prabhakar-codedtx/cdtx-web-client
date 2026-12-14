import { Link, useLocation } from 'react-router-dom';

/** The magnifier in the tab bar: opens `/search`. Drawn in the bar's own text colour. */
export function SearchButton({ ink }: { ink?: string }) {
  const { pathname } = useLocation();
  const here = pathname === '/search';
  return (
    <Link
      to="/search"
      aria-label="Search"
      aria-current={here ? 'page' : undefined}
      className="nav-search"
      style={{
        display: 'grid',
        placeItems: 'center',
        width: 36,
        height: 36,
        flex: '0 0 auto',
        borderRadius: '50%',
        color: ink ?? 'var(--nav-text, #ffffff)',
        background: here ? '#ffffff26' : 'transparent',
      }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
    </Link>
  );
}
