import { useRef, type CSSProperties, type KeyboardEvent } from 'react';
import type { Block, RailChip, RailChipStyle } from '@/lib/api/types';
import { DEFAULT_CHIP_STYLE, tileTitle } from '@/lib/render/chips';
import { CardView } from '@/render/CardView';

/**
 * A chip rail (`CMS docs/client-contract/FILTERED-RAILS.md`): the row of chips above the cards. The
 * server already left out chips the viewer is not shown, and gives them in the editor's order, in
 * the viewer's language; the client only draws them and switches which one's titles are shown.
 */

export function ChipRow({
  chips,
  selected,
  onSelect,
  fontFamily,
  paddingLeft,
  paddingRight,
  marginBottom,
  design,
  style,
}: {
  /** How the plain chips look (`chips.style`); null: the built-in look. */
  style?: RailChipStyle | null;
  /** The Content Block each chip is drawn with (`chips.blockKey`); null: the plain chip. */
  design?: Block | null;
  chips: RailChip[];
  selected: string | null;
  onSelect: (key: string) => void;
  fontFamily?: string;
  paddingLeft: number;
  paddingRight: number;
  marginBottom: number;
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const look: RailChipStyle = { ...DEFAULT_CHIP_STYLE, ...style };
  if (chips.length === 0) return null;

  // Left / right move between chips (a tablist): the remote's D-pad on a TV browser, arrows on a keyboard.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const at = chips.findIndex((c) => c.key === selected);
    const next = Math.min(chips.length - 1, Math.max(0, at + (e.key === 'ArrowRight' ? 1 : -1)));
    if (next === at) return;
    e.preventDefault();
    onSelect(chips[next]!.key);
    buttons.current[next]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Filter"
      onKeyDown={onKeyDown}
      style={{
        display: 'flex',
        gap: design ? 8 : look.chipsGap,
        overflowX: 'auto',
        scrollbarWidth: 'none',
        paddingLeft,
        paddingRight,
        marginBottom,
      }}
    >
      {chips.map((c, i) => {
        const on = c.key === selected;
        if (design) {
          // A chip designed in the builder: the design at its own size, the picked one ringed. It is only
          // drawn (no tap of its own): the button picks it.
          const w = design.card.width ?? 120;
          const h = design.card.height ?? 40;
          return (
            <button
              key={c.key}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={c.label}
              tabIndex={on ? 0 : -1}
              onClick={() => onSelect(c.key)}
              style={{
                flex: '0 0 auto',
                width: w,
                height: h,
                padding: 0,
                border: 0,
                background: 'none',
                cursor: 'pointer',
                borderRadius: 8,
                outline: on ? '2px solid #ffffff' : 'none',
                outlineOffset: 2,
                opacity: on ? 1 : 0.78,
              }}
            >
              <span style={{ display: 'block', pointerEvents: 'none' }}>
                <CardView block={design} title={tileTitle(c)} width={w} height={h} rank={i + 1} priority="eager" />
              </span>
            </button>
          );
        }
        const box: CSSProperties = {
          display: 'inline-flex',
          flexDirection: look.picturePosition === 'top' ? 'column' : look.picturePosition === 'right' ? 'row-reverse' : 'row',
          alignItems: 'center',
          gap: look.gap,
          flex: '0 0 auto',
          padding: `${look.paddingY}px ${look.paddingX}px`,
          borderRadius: look.radius,
          border: `${look.borderWidth}px solid ${on ? look.selectedBorder : look.border}`,
          background: on ? look.selectedFill : look.fill,
          color: on ? look.selectedText : look.text,
          fontFamily,
          fontSize: look.fontSize,
          fontWeight: on ? look.selectedFontWeight : look.fontWeight,
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
          cursor: 'pointer',
        };
        return (
          <button
            key={c.key}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onSelect(c.key)}
            style={box}
          >
            {look.picture && c.icon && (
              <img
                src={c.icon}
                alt=""
                style={{
                  width: look.pictureSize,
                  height: look.pictureSize,
                  borderRadius:
                    look.pictureShape === 'circle' ? '50%' : look.pictureShape === 'rounded' ? Math.round(look.pictureSize * 0.2) : 0,
                  objectFit: 'cover',
                }}
              />
            )}
            {c.label}
          </button>
        );
      })}
    </div>
  );
}
