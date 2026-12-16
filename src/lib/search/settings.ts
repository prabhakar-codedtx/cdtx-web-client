import { useEffect, useState } from 'react';
import { http } from '@/lib/api/client';
import { PRODUCT } from '@/lib/config';
import type { DeliveryContext, Envelope, Page } from '@/lib/api/types';
import { RECENT_MAX } from '@/lib/search/recent';

/**
 * What the CMS decides about the search screen (Page Builder → Search screen): the words, the limits
 * and which controls show, for this device. It comes with the page `search`; each part is a rail whose
 * `search.settings` holds this device's options. Anything the CMS does not send (an older server, no
 * search page yet, a failed call) keeps the values this screen always had, so search never depends on it.
 */
export interface SearchSettings {
  placeholder: string;
  minChars: number;
  debounceMs: number;
  voice: boolean;
  showBack: boolean;
  showClear: boolean;
  showTabs: boolean;
  trendingTitle: string;
  trendingStyle: 'chips' | 'posters';
  trendingMax: number;
  recentTitle: string;
  recentMax: number;
  clearAllLabel: string;
  noResultsMessage: string;
  didYouMeanLabel: string;
  moreLabel: string;
}

export const DEFAULT_SEARCH_SETTINGS: SearchSettings = {
  placeholder: 'Search for Movies, Shows, Channels etc.',
  minChars: 2,
  debounceMs: 250,
  voice: true,
  showBack: true,
  showClear: true,
  showTabs: true,
  trendingTitle: 'Trending Searches',
  trendingStyle: 'chips',
  trendingMax: 20,
  recentTitle: 'Recent searches',
  recentMax: RECENT_MAX,
  clearAllLabel: 'Clear all',
  noResultsMessage: 'No results found',
  didYouMeanLabel: 'Did you mean',
  moreLabel: 'Show more',
};

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, fallback: string): string => (typeof v === 'string' && v.trim() ? v : fallback);
const flag = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const whole = (v: unknown, fallback: number, min: number, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fallback;

/** The settings in a search page, read safely. */
export function searchSettingsOf(page: Pick<Page, 'rails'> | null | undefined): SearchSettings {
  const d = DEFAULT_SEARCH_SETTINGS;
  const by: Record<string, Bag> = {};
  for (const rail of page?.rails ?? []) {
    const search = (rail as { search?: unknown }).search;
    if (isBag(search) && isBag(search.settings) && rail.key) by[rail.key] = search.settings;
  }
  const bar = by['search-bar'] ?? {};
  const trending = by['search-trending'] ?? {};
  const recent = by['search-recent'] ?? {};
  const results = by['search-results'] ?? {};
  return {
    placeholder: text(bar.placeholder, d.placeholder),
    minChars: whole(bar.minChars, d.minChars, 1, 5),
    debounceMs: whole(bar.debounceMs, d.debounceMs, 0, 2000),
    voice: flag(bar.voice, d.voice),
    showBack: flag(bar.showBack, d.showBack),
    showClear: flag(bar.showClear, d.showClear),
    showTabs: flag(results.showTabs, d.showTabs),
    trendingTitle: text(trending.title, d.trendingTitle),
    trendingStyle: trending.trendingStyle === 'posters' ? 'posters' : 'chips',
    trendingMax: whole(trending.maxItems, d.trendingMax, 1, 24),
    recentTitle: text(recent.title, d.recentTitle),
    recentMax: whole(recent.recentMax, d.recentMax, 1, 30),
    clearAllLabel: text(recent.clearAllLabel, d.clearAllLabel),
    noResultsMessage: text(results.noResultsMessage, d.noResultsMessage),
    didYouMeanLabel: text(results.didYouMeanLabel, d.didYouMeanLabel),
    moreLabel: text(results.moreLabel, d.moreLabel),
  };
}

/** The search page for this device, or null when there is none (the defaults then apply). */
export async function getSearchSettings(ctx: DeliveryContext): Promise<SearchSettings> {
  try {
    const { data } = await http.get<Envelope<Page>>(`/v1/storefront/${encodeURIComponent(PRODUCT)}/search`, {
      params: ctx,
    });
    return searchSettingsOf(data.data[0]);
  } catch {
    return DEFAULT_SEARCH_SETTINGS;
  }
}

let current: SearchSettings = DEFAULT_SEARCH_SETTINGS;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

/**
 * The CMS's settings for the search screen, read once per visit of the app. The defaults draw first;
 * the settings replace them as soon as the page arrives, for every part of the screen that asks.
 */
export function useSearchSettings(ctx: DeliveryContext): SearchSettings {
  const [value, setValue] = useState(current);
  useEffect(() => {
    const on = () => setValue(current);
    listeners.add(on);
    loading ??= getSearchSettings(ctx).then((s) => {
      current = s;
      listeners.forEach((fn) => fn());
    });
    on();
    return () => void listeners.delete(on);
    // The delivery context does not change while the app is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return value;
}
