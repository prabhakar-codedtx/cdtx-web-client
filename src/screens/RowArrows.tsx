import { useEffect, useState, type RefObject } from 'react';

const CSS = `
.ra { position: absolute; z-index: 3; width: 52px; padding: 0; border: 0; display: flex; align-items: center;
  justify-content: center; cursor: pointer; opacity: 0; transition: opacity 0.15s ease, background 0.15s ease; color: #fff;
  background: rgba(0,0,0,0.1); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
.ra-l { left: 0; }
.ra-r { right: 0; }
.ra:hover { background: rgba(0,0,0,0.2); }
.ra-wrap:hover .ra, .ra:focus-visible { opacity: 1; }
.ra svg { width: 26px; height: 26px; filter: drop-shadow(0 1px 2px rgba(0,0,0,0.5)); }
@media (hover: none) { .ra { display: none; } }
`;

const Chevron = ({ dir }: { dir: 'l' | 'r' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={dir === 'r' ? 'M9 4l8 8-8 8' : 'M15 4l-8 8 8 8'} />
  </svg>
);


/**
 * Left and right buttons over the ends of a card row (a mouse's way to scroll; a touch screen swipes, so
 * they are not drawn there). Each is as tall as the cards, and only drawn when there is somewhere to go:
 * none on the left at the start, none on the right at the end (unless more titles are still to come).
 * `watch` changes when the cards do, so the ends are read again.
 */
export function RowArrows({
  rowRef,
  top,
  height,
  pitch,
  more,
  hidden,
  watch,
}: {
  rowRef: RefObject<HTMLDivElement | null>;
  /** Where the cards start inside the row, px. */
  top: number;
  /** The cards' height, px. */
  height: number;
  /** One card and its gap, px: a click moves a screenful less one of these. */
  pitch: number;
  /** More titles are still to be asked for: the right button stays. */
  more: boolean;
  /** An expanded card is open: its own buttons need the room. */
  hidden: boolean;
  watch: unknown;
}) {
  const [edge, setEdge] = useState({ left: false, right: false });

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const read = () => {
      const left = row.scrollLeft > 1;
      const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
      setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
    };
    const first = requestAnimationFrame(read);
    row.addEventListener('scroll', read, { passive: true });
    const observer = new ResizeObserver(read);
    observer.observe(row);
    return () => {
      cancelAnimationFrame(first);
      row.removeEventListener('scroll', read);
      observer.disconnect();
    };
  }, [rowRef, watch]);

  const go = (dir: 1 | -1) => {
    const row = rowRef.current;
    if (!row) return;
    row.scrollBy({ left: dir * Math.max(pitch, row.clientWidth - pitch), behavior: 'smooth' });
  };

  if (hidden) return null;
  const place = { top, height };
  return (
    <>
      <style>{CSS}</style>
      {edge.left && (
        <button
          type="button"
          className="ra ra-l"
          style={place}
          tabIndex={-1}
          aria-label="Scroll left"
          onClick={() => go(-1)}
        >
          <Chevron dir="l" />
        </button>
      )}
      {(edge.right || more) && (
        <button
          type="button"
          className="ra ra-r"
          style={place}
          tabIndex={-1}
          aria-label="Scroll right"
          onClick={() => go(1)}
        >
          <Chevron dir="r" />
        </button>
      )}
    </>
  );
}
