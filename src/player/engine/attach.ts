import { createEngine } from '@/player/engine/shakaEngine';
import { formatOf, streamsOf } from '@/player/engine/pickFormat';
import type { Engine, EngineOptions } from '@/player/engine/types';

/**
 * Plays one address in a `<video>` that the caller owns, for previews (a hero's or a card's video) and
 * the carry-over between screens: returns at once what undoes it (stops the player, frees the element).
 * Every address goes through the engine: a stream (`.mpd`, `.m3u8`) as DASH or HLS, a plain file (`.mp4`)
 * in Shaka's own file mode. `onFail` is called once if it cannot play.
 *
 * Only a browser Shaka cannot run in (no Media Source and no native HLS) plays a plain file as the
 * element's own `src`, so a preview still shows; a stream there has nothing to play it, and fails.
 */
export function attachStream(
  video: HTMLVideoElement,
  src: string,
  opts: Omit<EngineOptions, 'device'> & { device?: EngineOptions['device']; onFail?: () => void },
): () => void {
  let engine: Engine | null = null;
  let cancelled = false;
  let native = false;
  void createEngine(video, { device: opts.device ?? 'desktop', ...opts })
    .then(async (e) => {
      if (cancelled) {
        await e.destroy();
        return;
      }
      engine = e;
      e.on('error', (err) => {
        if (err.kind !== 'interrupted') opts.onFail?.();
      });
      await e.load({ streams: streamsOf(src) });
    })
    .catch((err: { kind?: string }) => {
      if (cancelled || err?.kind === 'interrupted') return;
      if (err?.kind === 'unsupported' && formatOf(src) === 'mp4') {
        native = true;
        video.src = src;
        return;
      }
      opts.onFail?.();
    });
  return () => {
    cancelled = true;
    void engine?.destroy();
    engine = null;
    if (native) {
      video.removeAttribute('src');
      video.load();
    }
  };
}
