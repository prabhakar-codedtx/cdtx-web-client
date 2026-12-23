import type { Page } from '@/lib/api/types';

/**
 * A search page as the CMS will send it (see the CMS repo's `search-screen-implementation.md`, B.2 and
 * B.6), for development only: `VITE_SEARCH_SAMPLE=on` in a development build uses it while the product
 * has no published `search` page. Three rows: trending chips (Empty), suggestions down a column
 * (Typing) and a hint (No results). Every look below is data, as it would arrive.
 */

const text = (color: string, size: number, weight: number) => ({
  fontFamily: null,
  fontSize: size,
  fontWeight: weight,
  lineHeight: 1.3,
  letterSpacing: 0,
  color,
  align: null,
  textCase: 'none',
  maxLines: null,
  expandable: null,
  moreLabel: null,
  lessLabel: null,
  expandIn: null,
  collapseAfterWords: null,
  toggle: null,
  shadows: [],
});

const solid = (color: string) => ({
  type: 'color',
  color,
  gradient: null,
  image: null,
  scrim: null,
  fallbackColor: null,
});

/** A box (a chip or a row) whose one text layer shows the bound search text. */
const boundBox = (id: string, bind: string, radius: number, background: string, padX: number) => ({
  id,
  type: 'box',
  atomId: id,
  builtIn: null,
  slot: 'flow',
  zIndex: null,
  frame: null,
  scale: 1,
  action: null,
  bind: null,
  staticText: null,
  showWhen: null,
  showOn: null,
  relative: null,
  focus: null,
  role: null,
  showLogoWhenAvailable: false,
  titleSlot: null,
  video: null,
  whilePlaying: null,
  style: {
    layout: {
      direction: 'row',
      justify: 'start',
      align: 'middle',
      gap: 8,
      padding: { top: 8, right: padX, bottom: 8, left: padX },
      width: null,
      height: null,
      minWidth: null,
      minHeight: null,
    },
    box: { background: solid(background), border: null, cornerRadius: radius, opacity: 1 },
    text: null,
    meta: null,
    image: null,
    layers: [
      {
        type: 'text',
        side: null,
        bind,
        staticText: null,
        color: '#ffffff',
        size: null,
        emoji: null,
        icon: null,
        text: text('#ffffff', 15, 500),
        slider: null,
        focusColor: null,
        focusIcon: null,
      },
    ],
  },
});

const hint = {
  ...boundBox('sample-hint', 'search_text', 0, '#00000000', 0),
  type: 'text',
  bind: null,
  staticText: 'Check the spelling, or try another title, actor or year.',
  style: {
    layout: {
      direction: 'row',
      justify: 'start',
      align: 'middle',
      gap: 0,
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      width: null,
      height: null,
      minWidth: null,
      minHeight: null,
    },
    box: { background: solid('#00000000'), border: null, cornerRadius: 0, opacity: 1 },
    text: text('#ffffffb3', 15, 400),
    meta: null,
    image: null,
    layers: [],
  },
};

const row = (
  key: string,
  showIn: string[] | undefined,
  direction: 'horizontal' | 'vertical',
  atom: unknown,
) => ({
  key,
  railId: `${key}-rail`,
  ...(showIn ? { show_in: showIn } : {}),
  search: {
    contents: [{ level: 'atom', id: (atom as { id: string }).id, atom }],
    layout: { mode: 'list', direction },
  },
});

export const SAMPLE_SEARCH_PAGE = {
  schemaVersion: 3,
  id: 'sample-search',
  product: 'sample',
  slug: 'search',
  title: 'Search',
  version: 1,
  versionLabel: 'sample',
  publishedAt: null,
  device: { dt: 'web', deviceClass: 'web', unit: 'px', unitScale: 1 },
  background: solid('#000000'),
  spacing: { railGap: 24, railPadding: { top: 0, right: 0, bottom: 0, left: 0 } },
  blocks: {},
  rails: [
    row(
      'search-part-trending',
      ['empty'],
      'horizontal',
      boundBox('sample-chip', 'search_trending', 20, '#ffffff1f', 16),
    ),
    row(
      'search-part-suggest',
      ['typing'],
      'vertical',
      boundBox('sample-suggest', 'search_suggestion', 8, '#ffffff0f', 14),
    ),
    row('search-part-hint', ['none'], 'vertical', hint),
  ],
  paging: { start: null, rows: null, total: null, nextStart: null },
} as unknown as Page;
