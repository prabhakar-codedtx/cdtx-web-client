import type { CSSProperties } from 'react';
import { gradientCss, rgba } from '@/lib/render/paint';
import type { Block } from '@/lib/api/types';

/**
 * The rank numeral of a Top 10 card, drawn the way the CMS draws it (the builder, its rails and its
 * device preview use the same numbers; `frontend/.../component-builder/index-number.ts`).
 *
 * The JSON (`block.rank`) says the paint (`style`, `color`, `gradient`), the `layer` (`back`: under the
 * card, so only the part past its left edge shows; `front`: over everything on the card) and
 * `insidePct`, how much of the numeral's width sits on the card (the rest is past its left edge). It
 * sends no size or place: they follow from the card, as below.
 *
 * The numeral sits at the card's bottom-left corner and straddles its left edge. Its size is half the
 * card's height (28 at least), in a bold sans-serif.
 */

type Rank = NonNullable<Block['rank']>;

/** Half in, half out: how every card drew it before `insidePct` existed, and when it is missing. */
const INSIDE_DEFAULT = 50;
/** One bold digit's width as a share of the font size, rounded up so the room reserved never falls short. */
const NUMERAL_WIDTH_EM = 0.7;
/** A bold digit stops short of its line box's bottom (room for descenders): pull the box down by this share
 *  of the font size, so the digit looks level with the card's bottom edge. */
const BASELINE_DROP_EM = 0.08;
/** What sits on a card stacks from 10 up (`card.stack`); the numeral in front goes one above the topmost. */
const ATOM_BASE_Z = 10;

export function rankFontSize(cardHeight: number): number {
  return Math.max(28, cardHeight * 0.5);
}

/** How much of the numeral's width sits on the card, 0-100 (missing or not a number: 50). */
export function rankInside(rank: Pick<Rank, 'insidePct'>): number {
  const pct = Number(rank.insidePct);
  if (rank.insidePct === undefined || rank.insidePct === null || !Number.isFinite(pct)) return INSIDE_DEFAULT;
  return Math.min(100, Math.max(0, Math.round(pct)));
}

/** Room a rail's row needs at its left, past the first card's edge (px): the part of one digit outside the card. */
export function rankBleed(rank: Rank | null | undefined, cardHeight: number): number {
  if (!rank) return 0;
  return Math.ceil(rankFontSize(cardHeight) * NUMERAL_WIDTH_EM * (1 - rankInside(rank) / 100));
}

/** Room a rail's row needs below the cards: the numeral hangs a little under the card's bottom edge. */
export function rankDrop(rank: Rank | null | undefined, cardHeight: number): number {
  if (!rank) return 0;
  return Math.ceil(rankFontSize(cardHeight) * BASELINE_DROP_EM);
}

/** The four treatments the CMS offers: `fill` (white with a shadow), `solid`, `outline` and `gradient`. */
function rankPaint(rank: Rank): CSSProperties {
  const color = rgba(rank.color);
  switch (rank.style) {
    case 'outline':
      return { color: 'transparent', WebkitTextStroke: `2px ${color ?? '#ffffff'}` } as CSSProperties;
    case 'solid':
      return { color: color ?? '#ffffff' };
    case 'gradient': {
      const image = gradientCss(rank.gradient);
      // A gradient with no stops falls back to the plain colour.
      if (!image) return { color: color ?? '#ffffff' };
      return {
        backgroundImage: image,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
        WebkitTextFillColor: 'transparent',
      } as CSSProperties;
    }
    case 'fill':
    default:
      return {
        color: '#ffffff',
        textShadow: '0 2px 10px rgba(0,0,0,0.55), 0 0 2px rgba(0,0,0,0.6)',
        WebkitTextStroke: '1px rgba(0,0,0,0.2)',
      } as CSSProperties;
  }
}

/**
 * Where and how the numeral is drawn, inside the card's box (`position: relative`, `isolation: isolate`).
 * `topZ` is the highest `zIndex` of the card's own parts, for the numeral in front of them.
 */
export function rankBoxCss(rank: Rank, cardHeight: number, topZ: number): CSSProperties {
  const fontSize = rankFontSize(cardHeight);
  const outside = 100 - rankInside(rank);
  return {
    position: 'absolute',
    zIndex: rank.layer === 'back' ? -1 : Math.max(ATOM_BASE_Z, topZ) + 1,
    left: 0,
    bottom: -fontSize * BASELINE_DROP_EM,
    transform: `translateX(-${outside}%)`,
    fontSize,
    lineHeight: 'normal',
    fontWeight: 700,
    fontFamily: 'Arial, Helvetica, sans-serif',
    whiteSpace: 'nowrap',
    pointerEvents: 'none',
    userSelect: 'none',
    ...rankPaint(rank),
  };
}
