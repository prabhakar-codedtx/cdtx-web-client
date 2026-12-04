import { http } from '@/lib/api/client';
import { API_BASE, DETAIL_PAGES, PRODUCT } from '@/lib/config';
import type { PlayerConfig } from '@/lib/api/player';
import type {
  DeliveryContext,
  Envelope,
  LaunchConfig,
  NavBarStyle,
  NavPage,
  Page,
  PlaybackBlock,
  StreamInfo,
  Theme,
  Title,
} from '@/lib/api/types';

/** What the client reads from the launch config: the addresses of the other calls and the flags. */
export interface Launch {
  pagesURL: string;
  /** The tab bar (tabs by id, and how the bar looks); null on an older server (then `pagesURL`). */
  tabsURL: string | null;
  pageURL: string;
  /**
   * Every title's detail screen, whatever its type: `…/detail?contentId={content_id}`. The server
   * picks the page for the title's type. Null on an older server (then `DETAIL_PAGES` names them).
   */
  detailURL: string | null;
  /** The Design System for this device, `?dt=&v=` filled in by the server; null when not sent. */
  designSystemURL: string | null;
  railItemLimit: number;
  forceUpdate: boolean;
  maintenanceEnabled: boolean;
  maintenanceMessage: string | null;
  raw: Record<string, unknown>;
}

/**
 * An address from the API as a path on the API's own origin. The launch config hands out absolute
 * URLs; going through `path` keeps every call on one origin (the dev server proxies it, a build
 * sets `VITE_API_URL`), and the relative URLs of the responses (nav `url`, `contentUrl`) are used
 * as they are.
 */
export function path(url: string): string {
  if (!/^https?:\/\//i.test(url)) return url.startsWith('/') ? `${API_BASE}${url}` : url;
  const u = new URL(url);
  return `${API_BASE}${u.pathname}${u.search}`;
}

/** The origin the API's own addresses start with (read from the launch config). */
let apiOrigin: string | null = null;
/** Where the player reports progress (`progressURL`, `…/progress/{content_id}`). */
let progressUrl = '/v1/progress/{content_id}';
/** Where the viewer's watchlist is changed (`watchlistURL`, `…/watchlist/{content_id}`): PUT adds, DELETE removes. */
let watchlistUrl = '/v1/watchlist/{content_id}';

/**
 * A file the API hands out (an icon): drawn through the same origin as the API's calls, so a
 * browser allows it as a mask. Anything from another host (an icon on a public CDN) is left alone.
 */
export function assetUrl(url: string): string {
  if (!apiOrigin || !/^https?:\/\//i.test(url)) return url;
  return new URL(url).origin === apiOrigin ? path(url) : url;
}

const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? encodeURIComponent(values[name]!) : whole,
  );

/** Call 1: the only address the client knows. Everything below is read from its answer. */
export async function getLaunch(ctx: DeliveryContext): Promise<Launch> {
  const { data } = await http.get<LaunchConfig>('/v1/launch/config', {
    params: { reg: ctx.reg, device: ctx.dt, product_id: PRODUCT },
  });
  const byKey = Object.fromEntries(data.config.map((s) => [s.key, s.value]));
  if (typeof byKey.pagesURL === 'string' && /^https?:\/\//i.test(byKey.pagesURL))
    apiOrigin = new URL(byKey.pagesURL).origin;
  if (typeof byKey.progressURL === 'string') progressUrl = byKey.progressURL;
  if (typeof byKey.watchlistURL === 'string') watchlistUrl = byKey.watchlistURL;
  const text = (key: string): string => {
    const v = byKey[key];
    if (typeof v !== 'string') throw new Error(`The launch config has no ${key}`);
    // A product the server did not fill in (it was not known) is filled in here.
    return fill(v, { product_id: PRODUCT });
  };
  return {
    pagesURL: text('pagesURL'),
    tabsURL: typeof byKey.tabsURL === 'string' ? text('tabsURL') : null,
    pageURL: text('pageURL'),
    detailURL: typeof byKey.detailURL === 'string' ? text('detailURL') : null,
    designSystemURL: typeof byKey.designSystemURL === 'string' ? text('designSystemURL') : null,
    railItemLimit: typeof byKey.railItemLimit === 'number' ? byKey.railItemLimit : 10,
    forceUpdate: byKey.forceUpdate === true,
    maintenanceEnabled: byKey.maintenanceEnabled === true,
    maintenanceMessage: typeof byKey.maintenanceMessage === 'string' ? byKey.maintenanceMessage : null,
    raw: byKey,
  };
}

const THEME_KEY = 'cdtx.designSystem';

/**
 * Call 1b: the Design System (fonts, the default font) for this device. Kept by its address, which
 * carries the version `v`: a new `v` is a changed Design System and is asked for again.
 */
export async function getDesignSystem(launch: Launch, ctx: DeliveryContext): Promise<Theme | null> {
  if (!launch.designSystemURL) return null;
  const u = new URL(launch.designSystemURL, 'http://x');
  // An address without the device in it (no product was known): ask for this device.
  if (!u.searchParams.has('dt')) u.searchParams.set('dt', ctx.dt);
  const url = /^https?:\/\//i.test(launch.designSystemURL) ? u.toString() : `${u.pathname}${u.search}`;
  try {
    const kept = JSON.parse(localStorage.getItem(THEME_KEY) ?? 'null') as {
      url: string;
      theme: Theme;
    } | null;
    if (kept && kept.url === url && u.searchParams.has('v')) return kept.theme;
  } catch {
    // nothing kept, or unreadable: ask
  }
  const { data } = await http.get<Envelope<Theme>>(path(url));
  const theme = data.data[0] ?? null;
  if (theme) {
    try {
      localStorage.setItem(THEME_KEY, JSON.stringify({ url, theme }));
    } catch {
      // storage full or blocked: it is asked for again next time
    }
  }
  return theme;
}

/** Call 2: the tabs, in order. */
export async function getTabs(
  launch: Launch,
  ctx: DeliveryContext,
): Promise<{ tabs: NavPage[]; style: NavBarStyle | null }> {
  // The tab bar: each tab by its id, opening the storefront it opens now, and the bar's design.
  if (launch.tabsURL) {
    const { data } = await http.get<Envelope<TabBar>>(path(launch.tabsURL), { params: ctx });
    const bar = data.data[0];
    return {
      style: bar?.style ?? null,
      tabs: (bar?.tabs ?? []).map((t) => ({
        slug: t.key,
        title: t.title,
        icon: t.icon,
        position: t.position,
        isDefault: t.isDefault,
        version: null,
        versionLabel: null,
        publishedAt: null,
        url: t.url,
        tabId: t.tabId,
      })),
    };
  }
  // An older server: its pages are the tabs.
  const { data } = await http.get<Envelope<NavPage>>(path(launch.pagesURL), { params: ctx });
  return { tabs: data.data, style: null };
}

/** `GET {tabsURL}`: one object, the bar's design for this device and its tabs. */
interface TabBar {
  style: NavBarStyle | null;
  tabs: {
    tabId: string;
    key: string;
    title: string;
    icon: string | null;
    position: number;
    isDefault: boolean;
    url: string;
  }[];
}

/**
 * Call 3 for a tab: the storefront the tab opens now (`tab.url`). `start`: the next rows;
 * `storefrontId`: the one being drawn, so a tab swapped meanwhile answers its new one from the top.
 */
export async function getTabPage(
  url: string,
  opts: { start?: number; storefrontId?: string } = {},
): Promise<Page> {
  await progressSaved();
  const { data } = await http.get<Envelope<Page>>(path(url), { params: opts });
  const page = data.data[0];
  if (!page) throw new Error('Page not found');
  return page;
}

/** Call 3: one screen. `contentId` is the title a detail screen is opened for; `start` the next rows. */
export async function getPage(
  launch: Launch,
  slug: string,
  ctx: DeliveryContext,
  opts: { contentId?: string; start?: number } = {},
): Promise<Page> {
  await progressSaved();
  const { data } = await http.get<Envelope<Page>>(path(fill(launch.pageURL, { slug })), {
    params: { ...ctx, ...opts },
  });
  const page = data.data[0];
  if (!page) throw new Error('Page not found');
  return page;
}

/** The screen key of a title's detail screen (its page is picked by the server, not named here). */
export const DETAIL_SCREEN = 'detail';

/**
 * Call 3 for a detail screen: the title's detail page, by the title alone (`detailURL`). The server
 * picks the page for the title's type and marks each rail `visible` for it. An older server without
 * `detailURL`: the page named for the type in `DETAIL_PAGES`. Null: no detail page for this type.
 */
export async function getDetailPage(
  launch: Launch,
  contentId: string,
  type: string | undefined,
  ctx: DeliveryContext,
  opts: { start?: number } = {},
): Promise<Page | null> {
  if (!launch.detailURL) {
    const slug = type ? DETAIL_PAGES[type] : undefined;
    return slug ? getPage(launch, slug, ctx, { contentId, ...opts }) : null;
  }
  // A detail page carries where Play resumes: read after the last position was kept.
  await progressSaved();
  const { data } = await http.get<Envelope<Page>>(path(fill(launch.detailURL, { content_id: contentId })), {
    params: { ...ctx, ...opts },
  });
  const page = data.data[0];
  if (!page) throw new Error('Page not found');
  return page;
}

/** Whether a title of this type has a detail screen (every type does when the server sends `detailURL`). */
export const hasDetailPage = (launch: Launch | null, type: string | null | undefined): boolean =>
  !!launch?.detailURL || !!(type && DETAIL_PAGES[type]);

const PLAYER_KEY = 'cdtx.playerConfig';

/**
 * The player's address for this device: `{API host}/v1/player-config/{product}?dt={device type}`,
 * e.g. `https://3-109-241-147.sslip.io/v1/player-config/sunnxt?dt=web`. The API host is the one the
 * launch config's addresses use. A `playerConfigURL` in the launch config, when it sends one, wins.
 */
export function playerConfigUrl(launch: Launch, dt: string): string {
  const given = launch.raw.playerConfigURL;
  const base =
    typeof given === 'string'
      ? fill(given, { product_id: PRODUCT })
      : `${apiOrigin ?? ''}/v1/player-config/${encodeURIComponent(PRODUCT)}`;
  const u = new URL(base, 'http://x');
  u.searchParams.set('dt', dt);
  return /^https?:\/\//i.test(base) ? u.toString() : `${u.pathname}${u.search}`;
}

export interface PlayerConfigAnswer {
  config: PlayerConfig | null;
  /** The address asked (as `playerConfigUrl` gives it). */
  url: string;
  /** 200, 304 (the kept copy), 404 (none published), or 0 (no answer: the kept copy, if any). */
  status: number;
  trackingId: string | null;
}

/**
 * The player's layout for this device (`GET {playerConfigUrl}`). The last good copy is kept with its
 * `ETag`: it is sent back in `If-None-Match` (304: unchanged) and used when the call fails. A 404 is
 * a product with no published player: `config` null, so the app keeps its built-in player.
 */
export async function getPlayerConfig(launch: Launch, dt: string): Promise<PlayerConfigAnswer> {
  const url = playerConfigUrl(launch, dt);
  let kept: { dt: string; etag: string | null; doc: PlayerConfig } | null;
  try {
    kept = JSON.parse(localStorage.getItem(PLAYER_KEY) ?? 'null');
  } catch {
    kept = null;
  }
  if (kept && kept.dt !== dt) kept = null;
  try {
    // Through `path`: the same address on the API's own origin (the dev server proxies it).
    const res = await http.get<Envelope<PlayerConfig>>(path(url), {
      headers: kept?.etag ? { 'If-None-Match': kept.etag } : undefined,
      // 304 (unchanged) and 404 (none published) are answers, not failures.
      validateStatus: (s) => (s >= 200 && s < 300) || s === 304 || s === 404,
    });
    const trackingId = res.data?.header?.tracking_id ?? null;
    if (res.status === 304 && kept) return { config: kept.doc, url, status: 304, trackingId };
    if (res.status === 404) {
      localStorage.removeItem(PLAYER_KEY);
      return { config: null, url, status: 404, trackingId };
    }
    const doc = res.data.data[0] ?? null;
    if (doc) {
      const etag = (res.headers.etag as string | undefined) ?? null;
      try {
        localStorage.setItem(PLAYER_KEY, JSON.stringify({ dt, etag, doc }));
      } catch {
        // storage full or blocked: asked for in full next time
      }
    }
    return { config: doc, url, status: res.status, trackingId };
  } catch {
    // Any other failure: the last good copy, if there is one.
    return { config: kept?.doc ?? null, url, status: 0, trackingId: null };
  }
}

/** Call 4: a rail's titles. `contentUrl` is the rail's own `source.contentUrl`, called as sent. */
export async function getRailItems(contentUrl: string): Promise<Title[]> {
  return (await getRailWindow(contentUrl)).items;
}

/** One window of a rail's titles, and how many the rail holds (`header.count`; null: an older server). */
export async function getRailWindow(contentUrl: string): Promise<{ items: Title[]; count: number | null }> {
  await progressSaved();
  const { data } = await http.get<Envelope<Title>>(path(contentUrl));
  return { items: data.data, count: typeof data.header?.count === 'number' ? data.header.count : null };
}

/** A rail's `contentUrl` asking for `limit` titles from `offset` (the server pages by offset). */
export function railWindowUrl(contentUrl: string, offset: number, limit: number): string {
  const absolute = /^https?:\/\//i.test(contentUrl);
  const u = new URL(contentUrl, 'http://api.invalid');
  u.searchParams.set('limit', String(limit));
  u.searchParams.set('offset', String(offset));
  return absolute ? u.toString() : `${u.pathname}${u.search}`;
}

/** One title with what the player offers for it (qualities, audio languages, subtitles, intro). */
export async function getTitle(id: string, ctx: DeliveryContext): Promise<Title | null> {
  // Its `resumeSeconds` must count a report still on its way (the same title played again at once).
  await progressSaved();
  const { data } = await http.get<Envelope<Title>>(`/v1/content/${encodeURIComponent(id)}`, { params: ctx });
  return data.data[0] ?? null;
}

/** What `getPlayback` found: the stream, a refusal with its reason, or nothing (no such endpoint yet). */
export type PlaybackAnswer =
  { kind: 'stream'; info: StreamInfo } | { kind: 'blocked'; reason: PlaybackBlock } | { kind: 'none' };

/** Public test streams (one title packaged as DASH and HLS over the same chunks), for `VITE_PLAYBACK_MOCK`. */
const MOCK_STREAM: StreamInfo = {
  streams: {
    dash: 'https://storage.googleapis.com/shaka-demo-assets/angel-one/dash.mpd',
    hls: 'https://storage.googleapis.com/shaka-demo-assets/angel-one-hls/hls.m3u8',
  },
  expiresAt: null,
};

const BLOCKS: Record<number, PlaybackBlock> = { 401: 'signin', 451: 'region', 429: 'too_many_screens' };

/**
 * Where the viewer can play a title from (`GET /v1/playback/{id}`), once the server has checked they may:
 * the title is published and available here, and for a paid title the profile holds a plan or rental.
 * A server without the endpoint yet (404 with no envelope) answers `none`: the player falls back to the
 * title's own `playback` addresses. `VITE_PLAYBACK_MOCK=on` (development builds only) answers every title
 * with the public test streams, so the player can be built before the server has streams.
 */
export async function getPlayback(id: string, ctx: DeliveryContext): Promise<PlaybackAnswer> {
  if (import.meta.env.DEV && import.meta.env.VITE_PLAYBACK_MOCK === 'on')
    return { kind: 'stream', info: MOCK_STREAM };
  try {
    const { data } = await http.get<Envelope<StreamInfo>>(`/v1/playback/${encodeURIComponent(id)}`, {
      params: ctx,
    });
    const info = data.data[0];
    return info?.streams ? { kind: 'stream', info } : { kind: 'none' };
  } catch (e) {
    const res = (
      e as { response?: { status?: number; data?: { reason?: string; data?: { reason?: string }[] } } }
    ).response;
    const status = res?.status;
    if (status === 403) {
      const reason = res?.data?.reason ?? res?.data?.data?.[0]?.reason;
      const known: PlaybackBlock[] = ['subscribe', 'rent', 'rental_expired'];
      return {
        kind: 'blocked',
        reason: known.includes(reason as PlaybackBlock) ? (reason as PlaybackBlock) : 'subscribe',
      };
    }
    if (status && BLOCKS[status]) return { kind: 'blocked', reason: BLOCKS[status] };
    return { kind: 'none' };
  }
}

/**
 * Where the viewer is in a title (the player, as it plays). The server keeps it by the viewer's
 * profile (`X-Profile-Id`, added by `client.ts`); near the end the title counts as finished and
 * leaves Continue Watching. A failure is dropped: the next report carries the position anyway.
 */
export async function putProgress(
  id: string,
  positionSeconds: number,
  durationSeconds?: number,
): Promise<boolean> {
  const position = Math.max(0, Math.floor(positionSeconds));
  const duration =
    durationSeconds && Number.isFinite(durationSeconds) ? Math.floor(durationSeconds) : undefined;
  // Whether it was kept (a failed report is dropped: the next one, 10 s later, carries the same).
  const call = http
    .put(path(fill(progressUrl, { content_id: id })), {
      positionSeconds: position,
      ...(duration && duration > 0 ? { durationSeconds: duration } : {}),
    })
    .then(() => true)
    .catch(() => false);
  savesInFlight.add(call);
  void call.finally(() => savesInFlight.delete(call));
  return call;
}

/** Progress reports sent and not answered yet (the player's last one is sent as it closes). */
const savesInFlight = new Set<Promise<boolean>>();
/** The longest a screen waits for them: a slow or lost report must not hold the screen back. */
const SAVE_WAIT_MS = 2000;

/**
 * Wait for the progress reports still on their way (at most `SAVE_WAIT_MS`), so what is asked next
 * already counts them: back from the player, Home's page (Continue Watching's `count`) and the rail's
 * titles are read after the last position was kept, not at the same moment (the old list). Nothing in
 * flight: no wait at all.
 */
async function progressSaved(): Promise<void> {
  if (savesInFlight.size === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all([...savesInFlight]),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, SAVE_WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
}

/**
 * Put the title in the viewer's list (`saved`), or take it out. The server keeps the list by the
 * viewer's profile (`X-Profile-Id`, added by `client.ts`). Throws when the call fails, so the caller
 * can undo what it showed.
 */
export async function setWatchlist(id: string, saved: boolean): Promise<void> {
  const url = path(fill(watchlistUrl, { content_id: id }));
  if (saved) await http.put(url);
  else await http.delete(url);
}

/**
 * The link the Share button sends: the one the server finished for this title (`shareUrl`, built from the
 * product's setting in the CMS). Null when the product set none: there is nothing to share.
 */
export function shareLink(title: Title): string | null {
  return typeof title.shareUrl === 'string' && title.shareUrl ? title.shareUrl : null;
}

/** The episodes of the season (or series) the title belongs to, in order; an episode gets its season's. */
export async function getEpisodes(id: string, ctx: DeliveryContext): Promise<Title[]> {
  const { data } = await http.get<Envelope<Title>>(`/v1/content/${encodeURIComponent(id)}/episodes`, {
    params: { ...ctx, limit: 100 },
  });
  return data.data;
}
