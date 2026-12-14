import { PRODUCT } from '@/lib/config';

/**
 * The viewer's recent searches, kept on this device only (never sent to the server), newest first.
 * One list per product. A text searched again moves to the top instead of being listed twice, and a
 * longer search replaces the shorter ones it grew from ("oc", "octo", then "octopus" leave only
 * "octopus").
 */
export const RECENT_MAX = 10;

const key = `cdtx.recentSearches.${PRODUCT}`;

/** The way the server cleans a search: lower case, single spaces. */
export const cleanSearch = (text: string): string =>
  text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Newest first: an entry is dropped when a newer one repeats it or starts with it (the viewer kept
 * typing the same search). An older, longer entry is kept: "oc" searched after "octopus" is a new search.
 */
export function collapseRecent(list: readonly string[]): string[] {
  const kept: string[] = [];
  for (const text of list) {
    if (text && !kept.some((newer) => newer.startsWith(text))) kept.push(text);
  }
  return kept.slice(0, RECENT_MAX);
}

export function readRecent(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    return Array.isArray(raw) ? collapseRecent(raw.filter((x): x is string => typeof x === 'string')) : [];
  } catch {
    return [];
  }
}

function write(list: string[]): string[] {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Storage full or blocked (private mode): the list lives for this visit only.
  }
  return list;
}

export function addRecent(text: string): string[] {
  const clean = cleanSearch(text);
  if (!clean) return readRecent();
  return write(collapseRecent([clean, ...readRecent()]));
}

export function removeRecent(text: string): string[] {
  return write(readRecent().filter((x) => x !== text));
}

export function clearRecent(): string[] {
  return write([]);
}
