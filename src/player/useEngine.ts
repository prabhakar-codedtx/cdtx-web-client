import { useEffect, useRef, useState } from 'react';
import {
  createEngine,
  NO_TRACKS,
  type Engine,
  type EngineError,
  type EngineOptions,
  type EngineSource,
  type EngineTracks,
  type Format,
} from '@/player/engine';

export interface EngineState {
  /** The player on the element; null while it is being made (or there is no element). */
  engine: Engine | null;
  /** The format playing (`dash`, `hls`, `mp4`); null before the first load. */
  format: Format | null;
  /** What the stream itself offers: qualities, audio languages, subtitles. */
  tracks: EngineTracks;
  /** Why the video stopped; null while it plays. */
  error: EngineError | null;
}

/**
 * The player screen's engine: one Shaka player per `<video>` element, made when the element arrives and
 * destroyed when it goes, loading `source` whenever its addresses change. The element stays the source of
 * truth for time, volume and pause (`useMedia`); this adds what only the stream knows.
 *
 * React's StrictMode runs effects twice in development: the first player is destroyed before the second
 * is used, and a player made after its element went is destroyed at once.
 */
export function useEngine(
  video: HTMLVideoElement | null,
  source: EngineSource | null,
  opts: EngineOptions,
  onError?: (e: EngineError) => void,
): EngineState {
  const [engine, setEngine] = useState<Engine | null>(null);
  const [format, setFormat] = useState<Format | null>(null);
  const [tracks, setTracks] = useState<EngineTracks>(NO_TRACKS);
  const [error, setError] = useState<EngineError | null>(null);
  const report = useRef(onError);
  useEffect(() => {
    report.current = onError;
  }, [onError]);

  // The options are read when the player is made: a change of device class needs a new element anyway.
  const options = useRef(opts);

  // One player per element.
  useEffect(() => {
    if (!video) return;
    let cancelled = false;
    let made: Engine | null = null;
    const offs: (() => void)[] = [];
    void createEngine(video, options.current)
      .then((e) => {
        if (cancelled) {
          void e.destroy();
          return;
        }
        made = e;
        offs.push(e.on('tracks', () => setTracks(e.tracks())));
        offs.push(
          e.on('error', (err) => {
            if (err.kind === 'interrupted') return;
            setError(err);
            report.current?.(err);
          }),
        );
        setEngine(e);
      })
      .catch((err: EngineError) => {
        if (cancelled) return;
        setError(err);
        report.current?.(err);
      });
    return () => {
      cancelled = true;
      offs.forEach((off) => off());
      setEngine(null);
      setFormat(null);
      setTracks(NO_TRACKS);
      void made?.destroy();
    };
  }, [video]);

  // A new address (another title, a quality or language that is its own file) is loaded on the same player.
  const key = source ? JSON.stringify([source.streams, source.subtitles?.map((s) => s.url) ?? []]) : null;
  const latest = useRef(source);
  // Kept current before the load below runs (effects run in order).
  useEffect(() => {
    latest.current = source;
  });
  useEffect(() => {
    const src = latest.current;
    if (!engine || !src) return;
    let current = true;
    setError(null);
    engine
      .load(src)
      .then(() => {
        if (!current) return;
        setFormat(engine.format());
        setTracks(engine.tracks());
      })
      .catch((err: EngineError) => {
        if (!current || err.kind === 'interrupted') return;
        setError(err);
        report.current?.(err);
      });
    return () => {
      current = false;
    };
  }, [engine, key]);

  return { engine, format, tracks, error };
}
