import type { Option } from '@/player/useMedia';

/** The kinds of address a title can be played from. */
export type Format = 'dash' | 'hls' | 'mp4';

/**
 * Where a title can be played from. A title packaged once (CMAF chunks) has both manifests over the same
 * chunks: `dash` (`.mpd`) and `hls` (`.m3u8`). A plain video file is `mp4`. The engine picks the one this
 * device plays best (`pickFormat.ts`).
 */
export interface Streams {
  dash?: string | null;
  hls?: string | null;
  mp4?: string | null;
}

/** A subtitle file kept by the CMS (WebVTT), added to whatever the stream itself carries. */
export interface SubtitleFile {
  id: string;
  url: string;
  language: string;
  label: string;
  /** `subtitles`, `captions` (SDH) or `forced`. */
  kind: string;
}

export interface EngineSource {
  streams: Streams;
  /** Seconds to start at; null or absent: the beginning. */
  startAt?: number | null;
  subtitles?: SubtitleFile[];
}

/** What the controls can offer from the stream itself: each list in the shape the panels draw. */
export interface EngineTracks {
  /** "Auto" first, then each height the stream has ("1080p"...). Empty: one quality only. */
  qualities: Option[];
  audio: Option[];
  subtitles: Option[];
}

export const NO_TRACKS: EngineTracks = { qualities: [], audio: [], subtitles: [] };

/** Why playback stopped, in words the screen can act on. */
export type EngineErrorKind =
  | 'network'
  | 'expired' // the CDN refused the address (403): a signed link ran out
  | 'unsupported' // this browser cannot play the stream
  | 'manifest'
  | 'media'
  | 'interrupted' // a new load started before the last one finished: not a real failure
  | 'other';

export interface EngineError {
  kind: EngineErrorKind;
  /** Shaka's error code (`shaka.util.Error.Code`), for the logs; 0 when not from Shaka. */
  code: number;
  /** For the viewer. */
  message: string;
}

export type DeviceClass = 'tv' | 'desktop' | 'mobile';

export interface EngineOptions {
  device: DeviceClass;
  /** A card or hero preview: starts low, keeps little ahead, never sharper than its box. */
  preview?: boolean;
  /** The viewer's languages (ISO 639-1), tried first for audio and subtitles. */
  audioLanguage?: string | null;
  textLanguage?: string | null;
}

export interface EngineEvents {
  /** The lists in `tracks()` may have changed (loaded, switched, quality moved). */
  tracks: undefined;
  buffering: boolean;
  error: EngineError;
}

/** One player on one `<video>`. The only object in the app that knows Shaka exists. */
export interface Engine {
  /** Plays the source: the best format for this device first, the other once if it will not load. */
  load(source: EngineSource): Promise<void>;
  /** The format playing now; null before a load. */
  format(): Format | null;
  tracks(): EngineTracks;
  /** `auto` lets the stream follow the network; a height ("720") holds that quality. */
  pickQuality(id: string): void;
  pickAudio(id: string): void;
  /** Null: subtitles off. */
  pickSubtitle(id: string | null): void;
  /** Carry on fetching after a failure (a network drop, later a refreshed link). */
  retry(): boolean;
  /** Query added to every manifest and chunk request (a signed link's keys). Unused until CDN signing. */
  setAuth(query: string | null): void;
  stats(): { bandwidth: number; height: number | null; droppedFrames: number };
  on<K extends keyof EngineEvents>(event: K, fn: (detail: EngineEvents[K]) => void): () => void;
  destroy(): Promise<void>;
}
