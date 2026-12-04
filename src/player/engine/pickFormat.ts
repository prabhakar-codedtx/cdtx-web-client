import type { DeviceClass, Format, Streams } from '@/player/engine/types';

/**
 * iPhone and iPad, in any browser: on them Safari, Chrome, Firefox and Edge all run Apple's WebKit, which
 * plays HLS itself and DASH only through ManagedMediaSource, which not every iOS version or browser has.
 * An iPad says it is a Mac; its touch screen gives it away.
 */
export function isAppleMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** The browser can be fed a stream by script (Media Source Extensions), which DASH needs. */
export function hasMediaSource(): boolean {
  return typeof window !== 'undefined' && ('MediaSource' in window || 'ManagedMediaSource' in window);
}

/**
 * The formats to try, best first, of the ones the title has:
 *  1. iPhone / iPad: HLS.
 *  2. A browser with Media Source: DASH, then HLS.
 *  3. Otherwise: HLS (the browser plays it itself).
 * A plain file (`mp4`) comes last: a title with a manifest is never played from a file by mistake.
 * Kept in one function so a device that plays one better can be special-cased here.
 */
export function formatOrder(streams: Streams): Format[] {
  const order: Format[] = isAppleMobile() ? ['hls', 'dash'] : hasMediaSource() ? ['dash', 'hls'] : ['hls'];
  const tried = [...order, 'mp4' as const];
  return tried.filter((f) => Boolean(streams[f]));
}

/** What a bare address is, by its path: `.mpd` DASH, `.m3u8` HLS, anything else a file. */
export function formatOf(url: string): Format {
  if (/\.mpd(?:[?#]|$)/i.test(url)) return 'dash';
  if (/\.m3u8(?:[?#]|$)/i.test(url)) return 'hls';
  return 'mp4';
}

/** One address as a source with that one format. */
export function streamsOf(url: string): Streams {
  return { [formatOf(url)]: url };
}

/** The MIME type Shaka is told, so an address without the usual extension still loads. */
export const MIME: Record<Format, string> = {
  dash: 'application/dash+xml',
  hls: 'application/x-mpegurl',
  mp4: 'video/mp4',
};

/** The device class from the client's `dt` (`web`, `mobileweb`, `androidtv`...). */
export function deviceClassOf(dt: string): DeviceClass {
  if (/tv/i.test(dt)) return 'tv';
  if (/mobile/i.test(dt)) return 'mobile';
  return 'desktop';
}
