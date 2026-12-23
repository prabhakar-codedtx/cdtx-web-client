import { useEffect, useState } from 'react';
import { http } from '@/lib/api/client';
import { PRODUCT } from '@/lib/config';
import type { Atom, Block, DeliveryContext, Envelope, Page, Rail } from '@/lib/api/types';
import { SAMPLE_SEARCH_PAGE } from '@/lib/search/sample';

/**
 * The Search screen as the CMS builds it (Page Builder -> Search screen): the product's published
 * page `search`, a flat list of rows. Each row holds ONE item (an atom, a component, a content block
 * or a rail), says which of the four states it shows in, and how its item flows. The app decides
 * which state it is in and draws the rows of that state, in order; it decides no look.
 *
 * The page is optional: a product with none (404), an older server, or a failed call gives `null`,
 * and the screen keeps its built-in design, so search never depends on it.
 */

/** `empty`: nothing typed. `typing`: typing, no search run yet. `results`: found something. `none`: found nothing. */
export type SearchState = 'empty' | 'typing' | 'results' | 'none';

export const SEARCH_STATES: readonly SearchState[] = ['empty', 'typing', 'results', 'none'];

/** Which state the screen is in. `searched`: a search is in the address; `found`: how many results it has. */
export function searchStateOf(typed: string, searched: boolean, found: number): SearchState {
  if (searched) return found > 0 ? 'results' : 'none';
  return typed.trim() === '' ? 'empty' : 'typing';
}

/** What a row draws. `block` covers a component too: both arrive as a card design. */
export type RowItem =
  { level: 'atom'; atom: Atom } | { level: 'rail'; rail: Rail } | { level: 'block'; block: Block };

export type SearchFills =
  'typed' | 'suggestions' | 'recent' | 'trending' | 'results' | 'tabs' | 'top' | 'none';
const FILLS: readonly string[] = [
  'typed',
  'suggestions',
  'recent',
  'trending',
  'results',
  'tabs',
  'top',
  'none',
];

export interface SearchRow {
  /** The placement's key (`search-part-...`): the React key. */
  key: string;
  /** The states it shows in. Null: every state. */
  showIn: SearchState[] | null;
  /** Show as. Only atoms and blocks use it; a rail keeps its own layout. */
  direction: 'horizontal' | 'vertical';
  /** Where the item's text comes from, when the editor chose (typed, suggestions, recent, trending, none); undefined: by the state. */
  fills?: SearchFills;
  /** The call that fills the row (the result tabs row: the CMS's rail tabs for this device); the app adds `q`. */
  fillsUrl?: string;
  /** A title drawn above the row ("Trending searches"); it hides with the row when the row's list is empty. */
  heading?: string;
  item: RowItem;
}

export interface SearchPage {
  page: Page;
  rows: SearchRow[];
  /** The designs the rows' rails draw their cards with (the page's own plus the search's). */
  blocks: Record<string, Block>;
}

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => typeof v === 'object' && v !== null && !Array.isArray(v);

/** One thing out of a collection the server may send as a list (items with `id`) or as an object by id. */
function lookup(collection: unknown, id: unknown): Bag | null {
  if (typeof id !== 'string') return null;
  if (Array.isArray(collection)) return collection.find((c): c is Bag => isBag(c) && c.id === id) ?? null;
  if (isBag(collection) && isBag(collection[id])) return collection[id];
  return null;
}

/** A card design: it has a `card` and its parts. */
const isBlock = (v: unknown): v is Block => isBag(v) && isBag(v.card) && Array.isArray(v.atoms);

function statesOf(v: unknown): SearchState[] | null {
  if (!Array.isArray(v)) return null;
  const list = v.filter((s): s is SearchState => SEARCH_STATES.includes(s as SearchState));
  // Missing, or nothing known in it: every state (a row must never be lost to a typo).
  return list.length > 0 && list.length < SEARCH_STATES.length ? list : null;
}

/** One delivered rail entry as a row; null when it carries no item the app can draw. */
function rowOf(entry: unknown, blocks: Record<string, Block>): SearchRow | null {
  if (!isBag(entry) || typeof entry.key !== 'string') return null;
  const search = isBag(entry.search) ? entry.search : {};
  const contents = Array.isArray(search.contents) ? search.contents : [];
  const first = contents.find(isBag);
  if (!first) return null;

  const direction =
    isBag(search.layout) && search.layout.direction === 'vertical' ? 'vertical' : 'horizontal';
  const showIn = statesOf(entry.show_in ?? entry.showIn);
  const id = first.id;

  let item: RowItem | null = null;
  switch (first.level) {
    case 'atom': {
      const atom = isBag(first.atom) ? first.atom : lookup(search.atoms, id);
      if (atom && typeof atom.type === 'string') item = { level: 'atom', atom: atom as unknown as Atom };
      // An atom the server sends as a design of the page (a strip holding it), by its key.
      else {
        const design: unknown = typeof first.blockKey === 'string' ? blocks[first.blockKey] : undefined;
        if (isBlock(design)) item = { level: 'block', block: design };
      }
      break;
    }
    case 'rail': {
      const rail = isBag(first.rail) ? first.rail : lookup(search.rails, id);
      if (rail && typeof rail.key === 'string') item = { level: 'rail', rail: rail as unknown as Rail };
      break;
    }
    case 'component':
    case 'block': {
      const candidates: unknown[] = [
        first.block,
        first.component,
        first.design,
        lookup(search.blocks, id),
        lookup(search.components, id),
        // A design the page carries once, by its key: the way a storefront's blocks arrive.
        typeof first.blockKey === 'string' ? blocks[first.blockKey] : undefined,
      ];
      const design = candidates.find(isBlock);
      if (design) item = { level: 'block', block: design };
      break;
    }
  }
  const said: unknown = entry.fills ?? first.fills;
  const fills = typeof said === 'string' && FILLS.includes(said) ? (said as SearchFills) : undefined;
  const url: unknown = entry.fillsUrl ?? first.fillsUrl;
  const fillsUrl = typeof url === 'string' && url.startsWith('/') ? url : undefined;
  const heading =
    typeof search.heading === 'string' && search.heading.trim() !== '' ? search.heading.trim() : undefined;
  return item
    ? {
        key: entry.key,
        showIn,
        direction,
        ...(fills ? { fills } : {}),
        ...(fillsUrl ? { fillsUrl } : {}),
        ...(heading ? { heading } : {}),
        item,
      }
    : null;
}

/** The rows of a delivered search page, in screen order. */
export function searchRowsOf(page: Page): SearchRow[] {
  const rows: SearchRow[] = [];
  for (const entry of page.rails ?? []) {
    const row = rowOf(entry, page.blocks ?? {});
    if (row) rows.push(row);
  }
  return rows;
}

/** The designs rails in the rows draw their cards with: the page's blocks plus any the search sends. */
function blocksOf(page: Page): Record<string, Block> {
  const out: Record<string, Block> = { ...page.blocks };
  for (const entry of page.rails ?? []) {
    const search = isBag((entry as unknown as Bag).search) ? ((entry as unknown as Bag).search as Bag) : {};
    const extra = search.blocks;
    if (isBag(extra) && !Array.isArray(extra)) {
      for (const [k, v] of Object.entries(extra)) if (isBlock(v)) out[k] = v;
    }
  }
  return out;
}

/** The rows to draw in this state. */
export function rowsFor(rows: readonly SearchRow[], state: SearchState): SearchRow[] {
  return rows.filter((r) => !r.showIn || r.showIn.includes(state));
}

/**
 * The published search page for this device, or null when the product has none (the built-in screen
 * then draws). In a development build `VITE_SEARCH_SAMPLE=on` stands a sample page in for a missing one.
 */
async function fetchSearchPage(ctx: DeliveryContext): Promise<Page | null> {
  try {
    const { data } = await http.get<Envelope<Page>>(`/v1/storefront/${encodeURIComponent(PRODUCT)}/search`, {
      params: ctx,
    });
    return data.data[0] ?? null;
  } catch {
    return null;
  }
}

/** What the CMS sets for the search box: its hint, and whether and when suggestions appear as the viewer types. */
export interface SearchSettings {
  /** The text in the empty box; null when the CMS leaves it blank (the app uses its own). */
  placeholder: string | null;
  /** Suggestions while typing: on or off, after this many letters, once typing has paused this many ms. */
  asYouType: { enabled: boolean; minLetters: number; delayMs: number; liveResults: boolean };
  /** When a search counts as a recent search: 'search' when it runs, 'open' only after the viewer opens a result. */
  countsOn: 'search' | 'open';
}

const whole = (v: unknown, min: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.round(v)) : fallback;

/** The page's search box settings; anything missing keeps the app's own default. */
export function searchSettingsOf(
  page: Page | undefined,
  fallback: { minLetters: number; delayMs: number },
): SearchSettings {
  const own: unknown = page;
  const bag = isBag(own) ? own : {};
  const typing = isBag(bag.searchAsYouType) ? bag.searchAsYouType : {};
  const hint = typeof bag.searchPlaceholder === 'string' ? bag.searchPlaceholder.trim() : '';
  return {
    placeholder: hint || null,
    countsOn: bag.searchCountsOn === 'open' ? 'open' : 'search',
    asYouType: {
      enabled: typing.enabled !== false,
      minLetters: whole(typing.minLetters, 1, fallback.minLetters),
      delayMs: whole(typing.delayMs, 0, fallback.delayMs),
      liveResults: typing.liveResults === true,
    },
  };
}

export async function getSearchPage(ctx: DeliveryContext): Promise<SearchPage | null> {
  const sample = import.meta.env.DEV && import.meta.env.VITE_SEARCH_SAMPLE === 'on';
  const page = (await fetchSearchPage(ctx)) ?? (sample ? SAMPLE_SEARCH_PAGE : null);
  if (!page) return null;
  const rows = searchRowsOf(page);
  return rows.length > 0 ? { page, rows, blocks: blocksOf(page) } : null;
}

// One ask per device type for the whole visit: the page is the same for every viewer.
const asked = new Map<string, Promise<SearchPage | null>>();

/** The CMS's search page: `undefined` while it is on its way, then the page or `null` (none: built-in screen). */
export function useSearchPage(ctx: DeliveryContext): SearchPage | null | undefined {
  const [value, setValue] = useState<SearchPage | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    let p = asked.get(ctx.dt);
    if (!p) {
      p = getSearchPage(ctx);
      asked.set(ctx.dt, p);
    }
    void p.then((v) => live && setValue(v));
    return () => {
      live = false;
    };
    // The delivery context does not change while the app is open (the device type is what keys the ask).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.dt, ctx.reg, ctx.locale]);
  return value;
}

/** A strip with a Back or Voice button is the search bar itself (its text is the box the viewer types in). */
export const isBarBlock = (block: Block): boolean =>
  block.card.display === 'strip' && block.atoms.some((a) => a.action === 'back' || a.action === 'voice');

/** The row that is the search bar, whatever states it is set to show in: the box must not come and go. */
export function barRowOf(
  rows: readonly SearchRow[],
): (SearchRow & { item: { level: 'block'; block: Block } }) | null {
  const row = rows.find((r) => r.item.level === 'block' && isBarBlock(r.item.block));
  return row ? (row as SearchRow & { item: { level: 'block'; block: Block } }) : null;
}
