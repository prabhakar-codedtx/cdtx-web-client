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
  page: number;
  hasMore: boolean;
  didYouMean: string | null;
  fallback: { page: string } | null;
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
  minChars: number = SUGGEST_MIN_LENGTH,
): Promise<Suggestion[]> {
  if (q.trim().length < minChars) return [];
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
