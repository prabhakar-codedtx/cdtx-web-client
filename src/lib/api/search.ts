import { http } from '@/lib/api/client';
import { PRODUCT } from '@/lib/config';
import type { DeliveryContext, Envelope, Title } from '@/lib/api/types';

/**
 * App search (`/v1/search/{product}`). A title comes in the same shape as a rail's titles, so it is
 * a `Title`; how anything looks is decided here in the client. Every answer is the same for all
 * viewers of a product, region, language and device type (the server caches it).
 */

export interface SearchPerson {
  kind: 'person';
  id: string;
  name: string;
  photoUrl: string | null;
}

export type SearchTitle = { kind: 'title' } & Title;

/** While the viewer types: a trending text to search for, a title to open, or a person. */
export type Suggestion = { kind: 'query'; text: string } | SearchTitle | SearchPerson;

export type SearchItem = SearchTitle | SearchPerson;

export interface SearchTab {
  /** `all`, `person` or a content type key (`movie`, `series`, `episode`...). */
  type: string;
  count: number;
}

export interface SearchResults {
  query: string;
  type: string;
  tabs: SearchTab[];
  items: SearchItem[];
  /** The titles of each Top pick part of the search page, by the part's key (first page of All only); the server leaves them out of `items`. */
  topPicks?: { key: string; items: Title[] }[];
  /** "You may also like": titles like the best match of this search, by the row that holds the rail. */
  similar?: { key: string; items: Title[] }[];
  page: number;
  hasMore: boolean;
  didYouMean: string | null;
  fallback: { page: string } | null;
}

/** A tab the CMS's result tabs row holds, with how many results the typed text has under it. */
export interface RailTab {
  type: string;
  label: string;
  count: number | null;
}

/** The tabs for a result tabs row (its `fillsUrl` names the CMS's picks), for the text typed. */
export async function getRailTabs(fillsUrl: string, q: string, signal?: AbortSignal): Promise<RailTab[]> {
  const { data } = await http.get<Envelope<RailTab>>(fillsUrl, { params: { q }, signal });
  return data.data;
}

export interface TrendingSearch {
  text: string;
  position: number;
}

/** Fewer letters than this get no suggestions (the server answers an empty list). */
export const SUGGEST_MIN_LENGTH = 2;

const base = `/v1/search/${encodeURIComponent(PRODUCT)}`;

/** The editor's trending searches, in order. */
export async function getTrending(ctx: DeliveryContext): Promise<TrendingSearch[]> {
  const { data } = await http.get<Envelope<TrendingSearch>>(`${base}/trending`, { params: ctx });
  return data.data;
}

/** Titles for the search screen before typing and when nothing is found (Top 10 first, then newest). */
export async function getRecommended(ctx: DeliveryContext): Promise<Title[]> {
  const { data } = await http.get<Envelope<Title>>(`${base}/recommended`, { params: ctx });
  return data.data;
}

/** Up to 8 suggestions for what has been typed so far. */
export async function getSuggestions(
  q: string,
  ctx: DeliveryContext,
  signal?: AbortSignal,
): Promise<Suggestion[]> {
  if (!q.trim()) return [];
  const { data } = await http.get<Envelope<Suggestion>>(`${base}/suggest`, { params: { ...ctx, q }, signal });
  return data.data;
}

/** One page (20) of results for a tab (`all`, `person` or a content type). */
export async function getSearchResults(
  q: string,
  type: string,
  page: number,
  ctx: DeliveryContext,
  signal?: AbortSignal,
): Promise<SearchResults> {
  const { data } = await http.get<Envelope<SearchResults>>(base, {
    params: { ...ctx, q, type, page },
    signal,
  });
  const first = data.data[0];
  if (!first) throw new Error('The search answer was empty.');
  return first;
}

const VIEWER_KEY = 'search.viewer';

/** A random id for this browser, made once: the server hashes it, so it only counts different viewers. */
function viewerId(): string {
  try {
    const kept = localStorage.getItem(VIEWER_KEY);
    if (kept) return kept;
    const made = crypto.randomUUID();
    localStorage.setItem(VIEWER_KEY, made);
    return made;
  } catch {
    return 'anonymous';
  }
}

/**
 * Tells the CMS about a search, so it can count the trending list: the words, how many titles and people were
 * found, and the title opened from them when one was. Best effort: a failure never reaches the viewer.
 */
export function sendSearchEvent(
  query: string,
  resultCount: number,
  ctx: DeliveryContext,
  contentId?: string | null,
): void {
  http
    .post(
      `${base}/events`,
      { query, resultCount, viewerId: viewerId(), ...(contentId ? { contentId } : {}) },
      { params: ctx },
    )
    .catch(() => undefined);
}
