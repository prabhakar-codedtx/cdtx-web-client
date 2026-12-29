import { Component, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useAppDispatch } from '@/app/hooks';
import { itemsSeeded } from '@/app/pagesSlice';
import type { Atom, Block, Page, Rail as RailJson, Title } from '@/lib/api/types';
import type { SearchItem, Suggestion } from '@/lib/api/search';
import type { SearchFills, SearchRow, SearchState } from '@/lib/search/page';
import { AtomView, isDrawn, type PartCtx } from '@/render/Parts';
import { stripFrameCss, textCss } from '@/lib/render/paint';
import { CardView } from '@/render/CardView';
import { Rail } from '@/screens/Rail';
import { ChipRow } from '@/screens/ChipRow';
import { collectionBlock } from '@/screens/collectionBlock';
import { useTitleActions } from '@/screens/useTitleActions';

/**
 * The words the screen can put into a row's atoms, by state. Which list an atom shows is named by the
 * key its text is bound to (the CMS binds an atom's text layer to one of these):
 *
 * - `search_trending`   the editor's trending searches
 * - `search_recent`     this device's recent searches
 * - `search_suggestion` the suggestions for what is being typed (a title's or a person's name too)
 * - `search_text`       the list of the state the row is in: trending (Empty), suggestions (Typing),
 *                       the searched words (Results, No results)
 *
 * Every key holds the same text for one element, so a layer bound to any of them shows it. An atom with
 * none of these is drawn once, as designed.
 */
export interface SearchData {
  /** What is in the search box right now (a strip's `searchText`). */
  text: string;
  /** The words in the address (the search that was run). */
  query: string;
  trending: string[];
  recent: string[];
  suggestions: string[];
  /** The suggestions as the server sent them (a title with its poster and synopsis, a person, a text), same order as `suggestions`. */
  picks?: Suggestion[];
  /** The result types of the search that was run (All, Movies...), with the open one marked. */
  tabs?: { type: string; label: string; selected: boolean }[];
  /** How many results the search found under each result type (`movie`, `series`, `person`; `all` is the total). */
  counts?: Record<string, number>;
  /** The result type that is open (`all`, `movie`, `person`...). */
  activeType?: string;
  /** What the search found (a title or a person), as the server sent it. */
  results?: SearchItem[];
  /** What each Top pick row holds, by the row's key: the server picked them (one best match or the best few). */
  topPicks?: Record<string, SearchItem[]>;
  /** "You may also like" rows: titles like the best match, by the row's key. */
  similar?: Record<string, SearchItem[]>;
}

type ListName = 'trending' | 'recent' | 'suggestions' | 'tabs';

/** The words a list holds. */
const wordsOf = (data: SearchData, list: ListName): string[] =>
  list === 'tabs' ? (data.tabs ?? []).map((t) => t.label) : data[list];

const LIST_OF_BIND: Record<string, ListName> = {
  search_trending: 'trending',
  search_recent: 'recent',
  search_suggestion: 'suggestions',
};

/** Which list a row's atom is repeated over; null: it is not bound to search text and is drawn once. */
function listOf(atom: Atom, state: SearchState, fills?: SearchFills): ListName | 'query' | null {
  const binds = [atom.bind, ...(atom.style?.layers ?? []).map((l) => l.bind)];
  // The editor chose where the text comes from ("Fills from"): that, for an atom bound to a search text.
  if (fills && binds.some((b) => b && (LIST_OF_BIND[b] || b === 'search_text' || b === 'search_query'))) {
    // Results are drawn by a Content Block, not by one text; the tabs are one text each.
    return fills === 'none' || fills === 'results' || fills === 'top'
      ? null
      : fills === 'typed'
        ? 'query'
        : fills;
  }
  for (const b of binds) if (b && LIST_OF_BIND[b]) return LIST_OF_BIND[b];
  if (binds.includes('search_text')) {
    return state === 'empty' ? 'trending' : state === 'typing' ? 'suggestions' : 'query';
  }
  return null;
}

/** A title that carries one search text under every key the CMS can bind to, so the card parts read it as any field. */
function textTitle(text: string): Title {
  return {
    id: `search:${text}`,
    slug: null,
    type: null,
    title: text,
    images: [],
    badges: {},
    search_text: text,
    search_trending: text,
    search_recent: text,
    search_suggestion: text,
    searchText: text,
  } as unknown as Title;
}

/** What a suggestion gives a card design to fill: a title as it is, a person or a text as words under the name keys. */
function suggestionTitle(p: Suggestion): Title {
  if (p.kind === 'title') {
    // A suggestion has only a title's own pictures; when the design's picture shape is not among them, its main picture stands in (a card reads the one with no shape).
    const main = p.images.find((i) => i.url);
    return main && !p.images.some((i) => i.aspect === null)
      ? { ...p, images: [...p.images, { ...main, aspect: null }] }
      : p;
  }
  return textTitle(p.kind === 'person' ? p.name : p.text);
}

/** A row the CMS sent that cannot be drawn (a design missing a part) is left out; the rest of the screen stays. */
class RowGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The type a tab's name stands for, and whether it is the open one. */
const tabOf = (data: SearchData, label: string): string =>
  data.tabs?.find((t) => t.label === label)?.type ?? 'all';
const isOpenTab = (data: SearchData, label: string): boolean =>
  data.tabs?.find((t) => t.label === label)?.selected === true;

const reset: CSSProperties = {
  all: 'unset',
  cursor: 'pointer',
  display: 'block',
  boxSizing: 'border-box',
};

function AtomRow({
  atom,
  fills,
  direction,
  state,
  data,
  onSearch,
  onTab,
}: {
  atom: Atom;
  fills?: SearchFills;
  direction: SearchRow['direction'];
  state: SearchState;
  data: SearchData;
  onSearch: (text: string) => void;
  onTab?: (type: string) => void;
}) {
  const list = listOf(atom, state, fills);
  const typedNow = state === 'typing' ? data.text.trim() : data.query;
  const texts =
    list === null ? [null] : list === 'query' ? (typedNow ? [typedNow] : []) : wordsOf(data, list);
  const base: PartCtx = { title: null, fit: 1, cardW: 0, aspect: null };
  const drawn = texts.flatMap((t) => {
    const title = t === null ? null : textTitle(t);
    return isDrawn(atom, title) ? [{ t, title }] : [];
  });
  if (drawn.length === 0) return null;
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: direction === 'vertical' ? 'column' : 'row',
        flexWrap: direction === 'vertical' ? 'nowrap' : 'wrap',
        alignItems: direction === 'vertical' ? 'stretch' : 'center',
        gap: 12,
      }}
    >
      {drawn.map(({ t, title }) =>
        t === null ? (
          <AtomView key="static" atom={atom} ctx={{ ...base, title }} inFrame={false} />
        ) : (
          // A bound atom is a tap target: it runs the search for its words.
          <button
            key={t}
            type="button"
            role={list === 'tabs' ? 'tab' : undefined}
            aria-selected={list === 'tabs' ? isOpenTab(data, t) : undefined}
            style={list === 'tabs' && !isOpenTab(data, t) ? { ...reset, opacity: 0.6 } : reset}
            // Before the box loses focus, so the tap lands like a suggestion's.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => (list === 'tabs' ? onTab?.(tabOf(data, t)) : onSearch(t))}
          >
            <AtomView
              atom={atom}
              // A tab's own button (a search action it was designed with) still just opens the tab.
              ctx={{
                ...base,
                title,
                ...(list === 'tabs' ? { onAction: () => onTab?.(tabOf(data, t)) } : {}),
              }}
              inFrame={false}
            />
          </button>
        ),
      )}
    </div>
  );
}

/** What a strip's button does, by its `atom.action`; `text` is the strip's own words (a recent search's). */
export type StripAction = (action: string, text: string, from: StripFrom) => void;

/** Which strip a button belongs to: the bar, a recent search, a suggestion, the searched words, or a fixed one. */
export type StripFrom = 'bar' | 'recent' | 'suggestion' | 'query' | 'static' | 'tab';

const ALONG: Record<string, string> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
};

/**
 * A component drawn as a strip (`card.display: strip`): as wide as the screen's lane, as high as its parts,
 * laid out as `card.strip` says. What it repeats over follows its text and the state:
 * - a Back or Voice button: the search bar itself, drawn once with what is in the box;
 * - a text bound to `searchText`: once per recent search (Empty), per suggestion (Typing), or the
 *   searched words (Results, No results);
 * - no bound text (a fixed message such as "No result"): drawn once, as designed.
 * Its buttons act through `onAction`.
 */
function StripRow({
  block,
  fills,
  direction,
  data,
  state,
  onAction,
  onTab,
}: {
  block: Block;
  fills?: SearchFills;
  direction: SearchRow['direction'];
  data: SearchData;
  state: SearchState;
  onAction: StripAction;
  onTab?: (type: string) => void;
}) {
  const s = block.card.strip;
  const bar = block.atoms.some((a) => a.action === 'back' || a.action === 'voice');
  const bound = block.atoms.some((a) => a.style?.layers?.some((l) => l.bind === 'searchText'));
  let from: StripFrom;
  let texts: string[];
  if (bar) [from, texts] = ['bar', [data.text]];
  else if (!bound || fills === 'none') [from, texts] = ['static', ['']];
  else if (fills === 'tabs') [from, texts] = ['tab', (data.tabs ?? []).map((t) => t.label)];
  else if (fills === 'recent') [from, texts] = ['recent', data.recent];
  else if (fills === 'suggestions') [from, texts] = ['suggestion', data.suggestions];
  else if (fills === 'trending') [from, texts] = ['suggestion', data.trending];
  else if (fills === 'typed')
    [from, texts] = [
      'query',
      (state === 'typing' ? data.text.trim() : data.query)
        ? [state === 'typing' ? data.text.trim() : data.query]
        : [],
    ];
  else if (state === 'empty') [from, texts] = ['recent', data.recent];
  else if (state === 'typing') [from, texts] = ['suggestion', data.suggestions];
  else [from, texts] = ['query', data.query ? [data.query] : []];
  // The search bar is one full-width strip. A list of texts (recent, trending, suggestions) follows the row's direction: side by side,
  // each as wide as its parts and wrapping, or one under the other across the lane.
  const across = from === 'bar' || direction === 'vertical';
  return (
    <div
      style={
        across
          ? undefined
          : { display: 'flex', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }
      }
    >
      {texts.map((t, i) => {
        const title = textTitle(t);
        const ctx: PartCtx = {
          title,
          fit: 1,
          cardW: 0,
          aspect: null,
          onAction: (a) => (from === 'tab' ? onTab?.(tabOf(data, t)) : onAction(a, t, from)),
        };
        return (
          <div
            key={`${i}:${t}`}
            // A tap on a recent, trending or suggested text must not take the focus from the box, or the list hides before the tap lands.
            onMouseDown={from === 'bar' ? undefined : (e) => e.preventDefault()}
            role={from === 'tab' ? 'tab' : undefined}
            aria-selected={from === 'tab' ? isOpenTab(data, t) : undefined}
            onClick={from === 'tab' ? () => onTab?.(tabOf(data, t)) : undefined}
            style={{
              ...(from === 'tab' ? { cursor: 'pointer', opacity: isOpenTab(data, t) ? 1 : 0.6 } : {}),
              display: 'flex',
              flexDirection: s?.direction === 'column' ? 'column' : 'row',
              alignItems: ALONG[s?.align ?? ''] ?? 'center',
              justifyContent: ALONG[s?.distribute ?? ''] ?? 'flex-start',
              gap: s?.gap ?? undefined,
              padding: `${s?.paddingY ?? 0}px ${s?.paddingX ?? 0}px`,
              width: across ? '100%' : 'fit-content',
              boxSizing: 'border-box',
              ...(across && from !== 'bar' && i > 0 ? { marginTop: 12 } : {}),
              ...stripFrameCss(block.card),
            }}
          >
            {block.atoms.map((a) => (
              <AtomView key={a.id} atom={a} ctx={ctx} inFrame={false} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function BlockRow({
  block,
  rowKey,
  fills,
  direction,
  data,
  state,
  onAction,
  onPick,
  onTab,
  onOpenResult,
}: {
  block: Block;
  rowKey: string;
  fills?: SearchFills;
  direction: SearchRow['direction'];
  data: SearchData;
  state: SearchState;
  onAction: StripAction;
  onPick?: (s: Suggestion) => void;
  onTab?: (type: string) => void;
  onOpenResult?: (item: SearchItem) => void;
}) {
  if (block.card.display === 'strip')
    return (
      <StripRow
        block={block}
        fills={fills}
        direction={direction}
        data={data}
        state={state}
        onAction={onAction}
        onTab={onTab}
      />
    );
  const w = block.card.width ?? 320;
  const h = block.card.height ?? 80;
  // Results fill a card design once per result found; a tap opens the title, or searches the person.
  // Results fill a card design once per result; a Top pick row once per title the server picked (one, or the best few).
  if (fills === 'results' || fills === 'top')
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: direction === 'vertical' ? 'column' : 'row',
          flexWrap: direction === 'vertical' ? 'nowrap' : 'wrap',
          gap: 12,
        }}
      >
        {(fills === 'top' ? (data.topPicks?.[rowKey] ?? []) : (data.results ?? [])).map((r) => (
          <button key={`${r.kind}-${r.id}`} type="button" style={reset} onClick={() => onOpenResult?.(r)}>
            <CardView block={block} title={suggestionTitle(r)} width={w} height={h} standalone />
          </button>
        ))}
      </div>
    );
  // Suggestions fill a card design once per suggestion, with the title's own poster, name and synopsis; a tap picks it.
  const picks = data.picks ?? [];
  if (state === 'typing' && (fills === undefined || fills === 'suggestions') && picks.length > 0)
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: direction === 'vertical' ? 'column' : 'row',
          flexWrap: direction === 'vertical' ? 'nowrap' : 'wrap',
          gap: 12,
        }}
      >
        {picks.map((p, i) => (
          <button
            key={`${i}:${p.kind}`}
            type="button"
            style={reset}
            // The box keeps the focus, or the list hides before the tap lands.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick?.(p)}
          >
            <CardView block={block} title={suggestionTitle(p)} width={w} height={h} standalone />
          </button>
        ))}
      </div>
    );
  // A design is drawn once, with the first word its state has (a card is not repeated).
  const first = state === 'empty' ? data.trending[0] : state === 'typing' ? data.suggestions[0] : data.query;
  return (
    <div style={{ display: 'flex', flexDirection: direction === 'vertical' ? 'column' : 'row', gap: 12 }}>
      <CardView block={block} title={first ? textTitle(first) : null} width={w} height={h} standalone />
    </div>
  );
}

/** A chip rail of content types (and People): on the search page its chips filter the results. */
const isResultChips = (rail: RailJson): boolean =>
  rail.chips?.type === 'content_type' && (rail.chips.items?.length ?? 0) > 0;

/** The words a chip design fills: the chip's name and, when searched, how many were found. */
function chipTitle(text: string): Title {
  return { ...textTitle(text), type: text } as unknown as Title;
}

/** An atom as it looks while its chip is the open one: the On look drawn over the base look. */
function onLook(atom: Atom): Atom {
  const on = (atom as unknown as { states?: { on?: { box?: Record<string, unknown> } } }).states?.on;
  if (!on?.box) return atom;
  const box: Record<string, unknown> = { ...atom.style.box };
  for (const [k, v] of Object.entries(on.box)) if (v !== null && v !== undefined) box[k] = v;
  return { ...atom, style: { ...atom.style, box: box as unknown as Atom['style']['box'] } };
}

function DesignChips({
  chips,
  design,
  selected,
  onSelect,
  gap,
  below,
}: {
  chips: { key: string; label: string; count?: number | null }[];
  design: Block;
  selected: string;
  onSelect: (key: string) => void;
  gap: number;
  below: number;
}) {
  return (
    <div
      role="tablist"
      aria-label="Filter"
      style={{ display: 'flex', gap, overflowX: 'auto', scrollbarWidth: 'none', marginBottom: below }}
    >
      {chips.map((c) => {
        const on = c.key === selected;
        const text = c.label;
        // The chip design is a button (action: chip): a tap on it opens that type, like a tap on the chip around it.
        const ctx: PartCtx = {
          title: chipTitle(text),
          fit: 1,
          cardW: 0,
          aspect: null,
          onAction: () => onSelect(c.key),
        };
        return (
          <div
            key={c.key}
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onSelect(c.key)}
            style={{ flex: '0 0 auto', cursor: 'pointer' }}
          >
            {design.atoms.map((atom) => (
              <AtomView key={atom.id} atom={on ? onLook(atom) : atom} ctx={ctx} inFrame={false} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The chips of such a rail, each with how many results the search found under it. A chip with none is left out (All stays);
 * with nothing searched yet the chips show without counts. Tapping one opens that result type.
 */
function ResultChips({
  rail,
  blocks,
  data,
  onTab,
}: {
  rail: RailJson;
  blocks: Record<string, Block>;
  data: SearchData;
  onTab?: (type: string) => void;
}) {
  const counts = data.counts;
  // The room the CMS set for the chips: between them, and below them (before the results).
  const spacing = (rail.chips as { spacing?: { gap?: number; below?: number } } | null | undefined)?.spacing;
  const chips = (rail.chips?.items ?? [])
    .map((c) => ({
      ...c,
      count: counts ? (c.key === 'all' ? (counts.all ?? 0) : (counts[c.key] ?? 0)) : null,
    }))
    .filter((c) => c.key === 'all' || c.count === null || c.count > 0);
  const selected = data.activeType ?? 'all';
  // The chips drawn with the design the editor chose (a Chip tab atom), the open one in its On look.
  const key = rail.chips?.blockKey;
  const design = typeof key === 'string' ? blocks[key] : undefined;
  if (design) {
    return (
      <DesignChips
        chips={chips}
        design={design}
        selected={selected}
        onSelect={(k) => onTab?.(k)}
        gap={spacing?.gap ?? 8}
        below={spacing?.below ?? 12}
      />
    );
  }
  return (
    <ChipRow
      chips={chips}
      selected={selected}
      onSelect={(key) => onTab?.(key)}
      paddingLeft={0}
      paddingRight={0}
      marginBottom={spacing?.below ?? 12}
      gap={spacing?.gap ?? 8}
    />
  );
}

/**
 * The rows of the CMS's search page that belong to the current state, in the page's order. The caller
 * has already picked the rows of the state (`rowsFor`); this draws them. A rail row is a normal rail
 * (its cards and its taps come from the same JSON as on a storefront).
 */
/** A row that holds a rail whose titles are "From the search": the server picks them (the row's top picks). */
const isMatchRail = (r: SearchRow): boolean =>
  r.item.level === 'rail' && r.item.rail.source.type === 'search_match';
/** A row that holds a "like the best match" rail ("You may also like"). */
const isSimilarRail = (r: SearchRow): boolean =>
  r.item.level === 'rail' && r.item.rail.source.type === 'search_similar';

/**
 * A rail whose titles the server picked for this search: they are put where a rail's loaded titles are kept, then the rail draws
 * them like any other. It waits until they are there, so it never asks the server for an address it does not have.
 */
function PickedRail({
  rowKey,
  rail,
  titles,
  ...rest
}: {
  rowKey: string;
  rail: RailJson;
  titles: Title[];
} & Omit<React.ComponentProps<typeof Rail>, 'rail'>) {
  const dispatch = useAppDispatch();
  const url = `search-top:${rowKey}`;
  const ids = titles.map((t) => t.id).join(',');
  const [seeded, setSeeded] = useState('');
  useEffect(() => {
    dispatch(itemsSeeded({ url, items: titles }));
    setSeeded(ids);
  }, [dispatch, url, ids]); // eslint-disable-line react-hooks/exhaustive-deps
  if (seeded !== ids) return null;
  return (
    <Rail {...rest} rail={{ ...rail, source: { ...rail.source, contentUrl: url, count: titles.length } }} />
  );
}

/** A plain text row (a heading) is not drawn while the list row under it (trending, recent, suggestions) has nothing to list. */
function withoutEmptyHeadings(rows: readonly SearchRow[], data: SearchData): SearchRow[] {
  const lists: Partial<Record<string, readonly unknown[]>> = {
    trending: data.trending,
    recent: data.recent,
    suggestions: data.suggestions,
  };
  // A Top pick row with nothing picked for this search is not drawn (nor its title).
  const nothingPicked = (r: SearchRow) =>
    ((r.fills === 'top' || isMatchRail(r)) && (data.topPicks?.[r.key] ?? []).length === 0) ||
    (isSimilarRail(r) && (data.similar?.[r.key] ?? []).length === 0);
  // Static text only: no action, nothing bound to the typed text.
  const isHeading = (r: SearchRow) => {
    if (r.fills) return false;
    const atoms =
      r.item.level === 'atom' ? [r.item.atom] : r.item.level === 'block' ? r.item.block.atoms : [];
    return atoms.length > 0 && atoms.every((a) => !a.action && !a.style?.layers?.some((l) => l.bind));
  };
  return rows.filter((r, i) => {
    if (nothingPicked(r)) return false;
    // A row with its own title goes with its list: nothing to list, nothing drawn.
    if (r.heading && r.fills && lists[r.fills] !== undefined && lists[r.fills]!.length === 0) return false;
    const next = rows[i + 1];
    // Suggestions are never listed on the No results screen, so a text set for that screen only is its message, not their heading.
    if (next?.fills === 'suggestions' && r.showIn?.every((s) => s === 'none')) return true;
    const list = next?.fills ? lists[next.fills] : undefined;
    return !(isHeading(r) && list !== undefined && list.length === 0);
  });
}

export function SearchRows({
  rows,
  state,
  data,
  page,
  blocks,
  onSearch,
  onAction,
  onPick,
  onTab,
  onOpenResult,
}: {
  rows: readonly SearchRow[];
  state: SearchState;
  data: SearchData;
  page: Page;
  blocks: Record<string, Block>;
  onSearch: (text: string) => void;
  onAction: StripAction;
  onPick?: (s: Suggestion) => void;
  onTab?: (type: string) => void;
  onOpenResult?: (item: SearchItem) => void;
}) {
  const { open, act, seeAll } = useTitleActions();
  const listFrom = useMemo(
    () => ({ blocks, slug: page.slug, background: page.background, design: page.seeAllPage ?? null }),
    [blocks, page],
  );
  const gap = page.spacing?.railGap ?? 24;
  // A row's own title is drawn in the title style of the page's rails (the Design System's), else a plain default.
  const titleCss: CSSProperties = (() => {
    const own = rows.find((r) => r.item.level === 'rail' && r.item.rail.titleStyle);
    const style = own && own.item.level === 'rail' ? own.item.rail.titleStyle : null;
    return style
      ? textCss({ ...style, shadows: style.shadows ?? [] })
      : { color: '#ffffff', fontSize: 18, fontWeight: 600 };
  })();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap, marginTop: 24 }}>
      {withoutEmptyHeadings(rows, data).map((row) => {
        const { item } = row;
        return (
          <RowGuard key={row.key}>
            <section aria-label={row.key}>
              {row.heading && <h2 style={{ ...titleCss, margin: '0 0 8px' }}>{row.heading}</h2>}
              {item.level === 'atom' ? (
                <AtomRow
                  atom={item.atom}
                  fills={row.fills}
                  direction={row.direction}
                  state={state}
                  data={data}
                  onSearch={onSearch}
                  onTab={onTab}
                />
              ) : item.level === 'block' ? (
                <BlockRow
                  block={item.block}
                  rowKey={row.key}
                  fills={row.fills}
                  direction={row.direction}
                  data={data}
                  state={state}
                  onAction={onAction}
                  onPick={onPick}
                  onTab={onTab}
                  onOpenResult={onOpenResult}
                />
              ) : isResultChips(item.rail) ? (
                <ResultChips rail={item.rail} blocks={blocks} data={data} onTab={onTab} />
              ) : isMatchRail(row) || isSimilarRail(row) ? (
                <PickedRail
                  rowKey={row.key}
                  rail={item.rail}
                  titles={((isSimilarRail(row) ? data.similar : data.topPicks)?.[row.key] ?? []) as Title[]}
                  blocks={blocks}
                  onOpen={(t, r) => open(t, r, listFrom)}
                  onAction={act}
                  onSeeAll={(r) =>
                    seeAll(r, collectionBlock(r, blocks), page.slug, page.background, page.seeAllPage ?? null)
                  }
                />
              ) : (
                <Rail
                  rail={item.rail}
                  blocks={blocks}
                  onOpen={(t, r) => open(t, r, listFrom)}
                  onAction={act}
                  onSeeAll={(r) =>
                    seeAll(r, collectionBlock(r, blocks), page.slug, page.background, page.seeAllPage ?? null)
                  }
                />
              )}
            </section>
          </RowGuard>
        );
      })}
    </div>
  );
}
