import type shaka from 'shaka-player';
import type { Option } from '@/player/useMedia';
import { formatOrder, MIME } from '@/player/engine/pickFormat';
import type {
  Engine,
  EngineError,
  EngineErrorKind,
  EngineEvents,
  EngineOptions,
  EngineSource,
  EngineTracks,
  Format,
  SubtitleFile,
} from '@/player/engine/types';

type Shaka = typeof shaka;

/**
 * Shaka is fetched the first time a stream needs it, so a page with no video never downloads it, and its
 * browser fixes (`polyfill`) are installed once.
 */
let library: Promise<Shaka> | null = null;
function loadShaka(): Promise<Shaka> {
  library ??= import('shaka-player')
    .then((m) => {
      const lib = (m.default ?? m) as Shaka;
      lib.polyfill.installAll();
      return lib;
    })
    .catch((e) => {
      // A failed download is tried again next time, not remembered.
      library = null;
      throw e;
    });
  return library;
}

/**
 * Starts fetching Shaka now, for a video that is about to play (a hero waiting out its delay), so the
 * first video does not wait for the library. Nothing happens on a failure: the real load tries again.
 */
export function preloadShaka(): void {
  void loadShaka().catch(() => undefined);
}

// `shaka.util.Error` codes and categories the screen reacts to (numbers, so this file needs no Shaka at load).
const CODE = {
  BAD_HTTP_STATUS: 1001,
  LOAD_INTERRUPTED: 7000,
  CONTENT_UNSUPPORTED_BY_BROWSER: 4032,
  UNABLE_TO_GUESS_MANIFEST_TYPE: 4000,
} as const;
const CATEGORY = { NETWORK: 1, MEDIA: 3, MANIFEST: 4 } as const;

const MESSAGES: Record<EngineErrorKind, string> = {
  network: "The video couldn't be loaded. Check the connection and try again.",
  expired: 'This video link has expired. Try again.',
  unsupported: "This video can't play in this browser.",
  manifest: "This title can't be played right now.",
  media: "The video couldn't be decoded on this device.",
  interrupted: '',
  other: "This video can't be played.",
};

interface ShakaErrorLike {
  code?: number;
  category?: number;
  data?: unknown[];
}

/** A Shaka error as one the screen understands. */
export function toEngineError(e: unknown): EngineError {
  const err = (e ?? {}) as ShakaErrorLike;
  const code = typeof err.code === 'number' ? err.code : 0;
  let kind: EngineErrorKind = 'other';
  if (code === CODE.LOAD_INTERRUPTED) kind = 'interrupted';
  else if (code === CODE.BAD_HTTP_STATUS && err.data?.[1] === 403) kind = 'expired';
  else if (code === CODE.CONTENT_UNSUPPORTED_BY_BROWSER) kind = 'unsupported';
  else if (err.category === CATEGORY.NETWORK) kind = 'network';
  else if (err.category === CATEGORY.MANIFEST) kind = 'manifest';
  else if (err.category === CATEGORY.MEDIA) kind = 'media';
  return { kind, code, message: MESSAGES[kind] };
}

/** The highest quality each device class is allowed to fetch (pixels of height). */
const MAX_HEIGHT: Record<EngineOptions['device'], number> = { tv: 2160, desktop: 1080, mobile: 720 };

const names = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' });
  } catch {
    return null;
  }
})();
/** "ta" → "Tamil"; an unknown code stays as it is. */
function languageName(code: string): string {
  if (!code || code === 'und') return 'Unknown';
  try {
    return names?.of(code) ?? code;
  } catch {
    return code;
  }
}

function channels(count: number | null): string | null {
  if (!count) return null;
  if (count >= 6) return '5.1';
  if (count === 2) return '2.0';
  if (count === 1) return 'Mono';
  return `${count} ch`;
}

/**
 * What a track is called in the menu: its language's name ("Tamil"). Packagers' own labels are often
 * internal names ("stream_5", "audio_eng_128k"), so they are used only for a track with no language.
 */
function trackName(language: string, label: string | null, fallback: string): string {
  if (language && language !== 'und') return languageName(language);
  return label || fallback;
}

const audioKey = (t: shaka.extern.AudioTrack) => `${t.language}|${t.channelsCount ?? ''}`;

/**
 * A Shaka player on `video`. Every Shaka call in the app goes through here; the rest of the app sees the
 * `Engine` interface only (`types.ts`).
 */
export async function createEngine(video: HTMLVideoElement, opts: EngineOptions): Promise<Engine> {
  const lib = await loadShaka();
  if (!lib.Player.isBrowserSupported()) {
    throw { kind: 'unsupported', code: 0, message: MESSAGES.unsupported } satisfies EngineError;
  }
  const player = new lib.Player();
  await player.attach(video);

  const preview = Boolean(opts.preview);
  player.configure({
    streaming: preview
      ? { bufferingGoal: 10, rebufferingGoal: 1, bufferBehind: 10 }
      : {
          bufferingGoal: 30,
          rebufferingGoal: 2,
          bufferBehind: 30,
          // Short drops recover by themselves before the viewer sees an error.
          retryParameters: {
            maxAttempts: 4,
            baseDelay: 1000,
            backoffFactor: 2,
            fuzzFactor: 0.5,
            timeout: 30000,
          },
        },
    abr: {
      // A preview starts cheap; the player starts from a fair guess and measures from there.
      defaultBandwidthEstimate: preview ? 500_000 : 2_000_000,
      restrictToElementSize: preview,
      restrictions: { maxHeight: MAX_HEIGHT[opts.device] },
    },
    preferredAudio: opts.audioLanguage ? [{ language: opts.audioLanguage }] : [],
    preferredText: opts.textLanguage ? [{ language: opts.textLanguage }] : [],
  });

  // The signed link's keys, once the CDN signs links: added to every request on the stream's own host.
  let auth: string | null = null;
  player.getNetworkingEngine()?.registerRequestFilter((_type, request) => {
    if (!auth) return;
    request.uris = request.uris.map((u) => {
      try {
        const url = new URL(u);
        const keys = new URLSearchParams(auth!);
        keys.forEach((value, key) => url.searchParams.set(key, value));
        return url.toString();
      } catch {
        return u;
      }
    });
  });

  let current: Format | null = null;

  const tracks = (): EngineTracks => {
    // Quality: one row per height ("1080p"), plus Auto when there is more than one.
    const videos = player.getVideoTracks();
    const heights = [...new Set(videos.map((v) => v.height).filter((h): h is number => Boolean(h)))].sort(
      (a, b) => b - a,
    );
    const abr = player.getConfiguration().abr.enabled;
    const playing = videos.find((v) => v.active)?.height ?? null;
    const qualities: Option[] =
      heights.length > 1
        ? [
            { id: 'auto', label: 'Auto', detail: abr && playing ? `${playing}p` : null, selected: abr },
            ...heights.map((h) => ({
              id: String(h),
              label: `${h}p`,
              detail: null,
              selected: !abr && playing === h,
            })),
          ]
        : [];

    // Audio: one row per language and channel layout. A stream may carry the same one twice (two
    // bitrates, two codecs): one row, ticked when either is the one playing.
    const byKey = new Map<string, Option>();
    for (const t of player.getAudioTracks()) {
      const id = audioKey(t);
      const row = byKey.get(id);
      if (row) {
        row.selected ||= t.active;
        continue;
      }
      byKey.set(id, {
        id,
        label: trackName(t.language, t.label, 'Audio'),
        detail: channels(t.channelsCount),
        selected: t.active,
      });
    }
    const audio = [...byKey.values()];

    const subtitles: Option[] = player
      .getTextTracks()
      .filter((t) => !t.forced)
      .map((t) => ({
        id: String(t.id),
        label: trackName(t.language, t.label, 'Subtitles'),
        detail: t.kind === 'caption' || t.roles.includes('caption') ? 'SDH' : null,
        selected: t.active,
      }));
    return { qualities, audio, subtitles };
  };

  /** CMS subtitle files the stream does not already carry (same language and kind). */
  const addSubtitles = async (files: SubtitleFile[]) => {
    const kindOf = (k: string) => (k === 'captions' ? 'caption' : 'subtitle');
    for (const f of files) {
      const have = player
        .getTextTracks()
        .some((t) => t.language === f.language && (t.kind ?? 'subtitle') === kindOf(f.kind));
      if (have) continue;
      try {
        await player.addTextTrackAsync(f.url, f.language, kindOf(f.kind), 'text/vtt', undefined, f.label);
      } catch {
        // A broken file must not stop the video: that language is simply not offered.
      }
    }
  };

  const engine: Engine = {
    async load(source: EngineSource) {
      const order = formatOrder(source.streams);
      if (order.length === 0)
        throw { kind: 'manifest', code: 0, message: MESSAGES.manifest } satisfies EngineError;
      let last: EngineError | null = null;
      for (const format of order) {
        try {
          await player.load(source.streams[format]!, source.startAt ?? null, MIME[format]);
          current = format;
          if (source.subtitles?.length) await addSubtitles(source.subtitles);
          return;
        } catch (e) {
          last = toEngineError(e);
          // A newer load took over, the link ran out, or the device is offline: another format will not
          // help. Anything else (that format's manifest missing or broken, the browser refusing it): try
          // the next one.
          const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
          if (last.kind === 'interrupted' || last.kind === 'expired' || offline) throw last;
        }
      }
      throw last ?? { kind: 'other', code: 0, message: MESSAGES.other };
    },
    format: () => current,
    tracks,
    pickQuality(id) {
      if (id === 'auto') {
        player.configure({ abr: { enabled: true } });
        return;
      }
      const height = Number(id);
      const best = player
        .getVideoTracks()
        .filter((v) => v.height === height)
        .sort((a, b) => b.bandwidth - a.bandwidth)[0];
      if (!best) return;
      player.configure({ abr: { enabled: false } });
      // Keep a little of what is buffered so the switch does not stall.
      player.selectVideoTrack(best, true, 2);
    },
    pickAudio(id) {
      const t = player.getAudioTracks().find((a) => audioKey(a) === id);
      if (t) player.selectAudioTrack(t, 2);
    },
    pickSubtitle(id) {
      if (id === null) {
        player.selectTextTrack(null);
        return;
      }
      const t = player.getTextTracks().find((x) => String(x.id) === id);
      if (t) player.selectTextTrack(t);
    },
    retry: () => player.retryStreaming(),
    setAuth(query) {
      auth = query;
    },
    stats() {
      const s = player.getStats();
      return { bandwidth: s.estimatedBandwidth, height: s.height || null, droppedFrames: s.droppedFrames };
    },
    on(event, fn) {
      const bind = (name: string, map: (e: Event) => unknown) => {
        const handler = (e: Event) => (fn as (d: unknown) => void)(map(e));
        player.addEventListener(name, handler);
        return () => player.removeEventListener(name, handler);
      };
      if (event === 'tracks') {
        const offs = [
          'trackschanged',
          'variantchanged',
          'audiotrackschanged',
          'textchanged',
          'adaptation',
          'abrstatuschanged',
        ].map((n) => bind(n, () => undefined));
        return () => offs.forEach((off) => off());
      }
      if (event === 'buffering') {
        return bind('buffering', (e) => Boolean((e as Event & { buffering?: boolean }).buffering));
      }
      return bind('error', (e) => toEngineError((e as Event & { detail?: unknown }).detail));
    },
    destroy: () => player.destroy(),
  };
  return engine;
}

export type { EngineEvents };
