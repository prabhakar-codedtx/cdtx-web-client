import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch } from '@/app/hooks';
import { viewerChanged } from '@/app/pagesSlice';
import {
  getEpisodes,
  getPlayback,
  getTitle,
  path,
  putProgress,
  type PlaybackAnswer,
} from '@/lib/api/endpoints';
import type { NextEpisode, PlaybackBlock, Title } from '@/lib/api/types';
import { REGION } from '@/lib/config';
import { chosenLocale } from '@/lib/language/choice';
import { useDt } from '@/lib/device/useDt';
import { formatOf, streamsOf, type EngineSource, type SubtitleFile } from '@/player/engine';
import type { EngineState } from '@/player/useEngine';
import type { Media, Option } from '@/player/useMedia';

export interface TitlePlayback {
  /** The title as `GET /v1/content/{id}` sends it (with its `playback`); null until it arrives. */
  title: Title | null;
  /** True when the title has a stream, qualities, audio languages or subtitles of its own. */
  ready: boolean;
  /**
   * What the player plays: the title's stream (DASH and HLS from `GET /v1/playback/{id}`), else the
   * address its `playback` gives (a file per quality or language, or a stream address an editor pasted).
   */
  source: EngineSource | null;
  /** True when `source` is a stream (a manifest): its qualities and languages come from the stream itself. */
  isStream: boolean;
  /** The server refused this viewer (sign in, subscribe, region...); null when allowed or not asked. */
  blocked: PlaybackBlock | null;
  facts: { introMarkers: boolean; hasNext: boolean; hasEpisodes: boolean };
  /** The opening credits (seconds): Skip intro is shown while the video is between them. */
  intro: { start: number; end: number } | null;
  /** The episode that follows (`nextEpisode`, else the next in the season list); null for the last. */
  next: NextEpisode | null;
  /** Open the next episode, playing. */
  goNext: () => void;
  /** What the controls offer, merged over the `<video>`'s own state by the screen. */
  extend: (media: Media, engine: EngineState) => Media;
}

const AUTO = 'auto';

/**
 * What the player offers for the title it plays. With a stream (a manifest), its qualities, audio
 * languages and subtitles are the stream's own, read by the engine. Without one, the title's `playback`
 * rows: a file per quality (1080p, 720p) and per audio language, swapped as the viewer picks. Either way
 * the CMS's approved subtitle files are added to the player, and its intro and episodes are used.
 */
export function useTitlePlayback(
  id: string | undefined,
  video: HTMLVideoElement | null,
  say: (text: string) => void,
  /** Carried on from a card's video: where to start (over the viewer's Continue watching point, which
   * `null` keeps), and `keepProgress: false` while it plays the card's trailer, not the title. */
  carry: { startAt: number | null; keepProgress: boolean } = { startAt: null, keepProgress: true },
): TitlePlayback {
  const dt = useDt();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  // What arrived and what was chosen belong to one title: another title starts again from nothing.
  const [loaded, setLoaded] = useState<{
    id: string;
    title: Title | null;
    episodes: Title[];
    answer: PlaybackAnswer;
  } | null>(null);
  const [choice, setChoice] = useState<{ id?: string; quality: string; audioId: string | null }>({
    quality: AUTO,
    audioId: null,
  });
  // Where to carry on after a file changes (a quality or language that is its own file): time and whether it played.
  const resume = useRef<{ time: number; playing: boolean } | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    const ctx = { reg: REGION, locale: chosenLocale(), dt };
    Promise.all([
      getTitle(id, ctx).catch(() => null),
      getEpisodes(id, ctx).catch(() => []),
      getPlayback(id, ctx),
    ]).then(([t, list, answer]) => live && setLoaded({ id, title: t, episodes: list, answer }));
    return () => {
      live = false;
    };
  }, [id, dt]);

  const here = loaded?.id === id ? loaded : null;
  const title = here?.title ?? null;
  const answer = here?.answer ?? null;
  const streamInfo = answer?.kind === 'stream' ? answer.info : null;
  const blocked = answer?.kind === 'blocked' ? answer.reason : null;
  const episodes = useMemo(() => here?.episodes ?? [], [here]);
  const mine = choice.id === id ? choice : { quality: AUTO, audioId: null };
  const { quality, audioId } = mine;
  const choose = (change: Partial<typeof choice>) => setChoice({ ...mine, id, ...change });

  const playback = title?.playback ?? null;
  const renditions = useMemo(() => playback?.renditions ?? [], [playback]);
  const audio = useMemo(() => playback?.audioTracks ?? [], [playback]);
  const intro = playback?.intro ?? null;

  // The CMS's approved subtitle files: the playback answer's, else the title's.
  const subtitleFiles = useMemo<SubtitleFile[]>(() => {
    const list = streamInfo?.subtitles ?? playback?.subtitles ?? [];
    return list
      .filter((s): s is typeof s & { url: string } => Boolean(s.url))
      .map((s) => ({ id: s.id, url: path(s.url), language: s.language, label: s.label, kind: s.kind }));
  }, [streamInfo, playback]);

  // A stream address pasted as a title's quality (an `.mpd` or `.m3u8`) is a stream too.
  const pastedStream = useMemo(() => {
    const found = renditions.find((r) => formatOf(r.url) !== 'mp4');
    return found ? streamsOf(found.url) : null;
  }, [renditions]);
  const streams = streamInfo?.streams ?? pastedStream;
  const isStream = Boolean(streams && (streams.dash || streams.hls));

  // Without a stream: Auto plays the best file the title has (the first, as the editor ordered them).
  const rendition = renditions.find((r) => r.label === quality) ?? renditions[0];
  const track = audio.find((a) => a.id === audioId) ?? audio[0];
  const fileUrl = track?.url ?? rendition?.url ?? title?.previewVideoUrl ?? undefined;

  const source = useMemo<EngineSource | null>(() => {
    if (isStream && streams) return { streams, subtitles: subtitleFiles };
    if (fileUrl) return { streams: streamsOf(fileUrl), subtitles: subtitleFiles };
    return null;
  }, [isStream, streams, fileUrl, subtitleFiles]);
  const sourceKey = source ? JSON.stringify(source.streams) : null;

  // A new file starts where the last one was.
  useEffect(() => {
    if (!video || !resume.current) return;
    const { time, playing } = resume.current;
    const carryOn = () => {
      video.currentTime = time;
      if (playing) void video.play().catch(() => undefined);
      resume.current = null;
    };
    video.addEventListener('loadedmetadata', carryOn, { once: true });
    return () => video.removeEventListener('loadedmetadata', carryOn);
  }, [video, sourceKey]);

  // Where the viewer stopped last time (`resumeSeconds`, from the server): the first load starts there.
  const resumedFor = useRef<string | null>(null);
  const resumeAt = carry.startAt ?? streamInfo?.resumeAt ?? title?.resumeSeconds;
  useEffect(() => {
    const at = resumeAt;
    if (!video || !id || !at || resumedFor.current === id) return;
    const seek = () => {
      if (resumedFor.current === id) return;
      resumedFor.current = id;
      video.currentTime = at;
    };
    // Already loaded: seek once the browser is free (a callback, like a new file's carry-on).
    const soon = video.readyState >= 1 ? window.setTimeout(seek, 0) : undefined;
    video.addEventListener('loadedmetadata', seek, { once: true });
    return () => {
      window.clearTimeout(soon);
      video.removeEventListener('loadedmetadata', seek);
    };
  }, [video, id, resumeAt]);

  // How far the viewer got, for Continue Watching: every 10 s while playing, on pause, and on leaving.
  const keepProgress = carry.keepProgress;
  useEffect(() => {
    if (!video || !id || !keepProgress) return;
    const report = () => {
      if (video.currentTime <= 0) return;
      // Once kept, Continue Watching is asked for again (the next screen shows this title first).
      void putProgress(id, video.currentTime, video.duration).then((kept) => {
        if (kept) dispatch(viewerChanged());
      });
    };
    const every = window.setInterval(() => {
      if (!video.paused) report();
    }, 10_000);
    video.addEventListener('pause', report);
    video.addEventListener('ended', report);
    return () => {
      window.clearInterval(every);
      video.removeEventListener('pause', report);
      video.removeEventListener('ended', report);
      report();
    };
  }, [video, id, dispatch, keepProgress]);

  // The episode that follows: the server's answer (`nextEpisode`), else the next in this season's list.
  const index = episodes.findIndex((e) => e.id === id);
  const listed = index >= 0 ? episodes[index + 1] : undefined;
  const next = useMemo<NextEpisode | null>(() => {
    if (title?.hasNextEpisode !== undefined) return title.nextEpisode ?? null;
    return listed ? { id: listed.id, title: listed.title, episodeLabel: listed.episodeLabel } : null;
  }, [title, listed]);
  // Another title starts playing (`autoplay`): it was asked for from the player, not opened afresh.
  const play = useCallback(
    (eid: string, type?: string | null) =>
      navigate(`/play/${type ?? 'episode'}/${eid}`, {
        replace: true,
        state: { title: episodes.find((x) => x.id === eid) ?? null, autoplay: true },
      }),
    [navigate, episodes],
  );
  const goNext = () => (next ? play(next.id) : say('This is the last episode.'));

  // The video ended: the next episode starts by itself.
  const nextId = next?.id ?? null;
  useEffect(() => {
    if (!video || !nextId) return;
    const ended = () => play(nextId);
    video.addEventListener('ended', ended);
    return () => video.removeEventListener('ended', ended);
  }, [video, nextId, play]);

  const extend = (media: Media, state: EngineState): Media => {
    const { engine, tracks } = state;
    const keep = () => {
      resume.current = { time: video?.currentTime ?? 0, playing: Boolean(video && !video.paused) };
    };
    const options = (
      list: { id: string; label: string; detail?: string | null }[],
      on: string | null,
    ): Option[] =>
      list.map((o) => ({ id: o.id, label: o.label, detail: o.detail ?? null, selected: o.id === on }));
    const label = (list: Option[], oid: string | null) => list.find((o) => o.id === oid)?.label ?? '';

    // Qualities and audio: the stream's own, or the title's files.
    const streamParts: Partial<Media> = {
      audioOptions: tracks.audio,
      renditions: tracks.qualities.length > 0 ? tracks.qualities : undefined,
      pickAudio: (aid) => {
        engine?.pickAudio(aid);
        say(`Audio: ${label(tracks.audio, aid)}`);
      },
      pickRendition: (qid) => {
        engine?.pickQuality(qid);
        say(qid === AUTO ? 'Quality: Auto' : `Quality: ${label(tracks.qualities, qid)}`);
      },
    };
    const fileParts: Partial<Media> = {
      audioOptions: options(audio, track?.id ?? null),
      renditions:
        renditions.length === 0
          ? undefined
          : [
              ...(renditions.length > 1
                ? [{ id: AUTO, label: 'Auto', detail: null, selected: quality === AUTO }]
                : []),
              ...renditions.map((r) => ({
                id: r.label,
                label: r.label,
                detail: null,
                selected: quality !== AUTO && r.label === rendition?.label,
              })),
            ],
      pickAudio: (aid) => {
        keep();
        choose({ audioId: aid });
        say(`Audio: ${audio.find((a) => a.id === aid)?.label ?? ''}`);
      },
      pickRendition: (qlabel) => {
        keep();
        choose({ quality: qlabel });
        say(qlabel === AUTO ? 'Quality: Auto' : `Quality: ${qlabel}`);
      },
    };

    return {
      ...media,
      ...(isStream ? streamParts : fileParts),
      // Subtitles: always the player's (the stream's own, plus the CMS's files it was given).
      subtitleOptions: tracks.subtitles,
      pickSubtitle: (sid) => {
        engine?.pickSubtitle(sid);
        say(sid ? `Subtitles: ${label(tracks.subtitles, sid)}` : 'Subtitles off');
      },
      episodes: episodes.map((e) => ({
        id: e.id,
        label: e.title ?? '',
        detail: e.episodeLabel,
        selected: e.id === id,
      })),
      episodeTitles: episodes,
      pickEpisode: (eid) => {
        const e = episodes.find((x) => x.id === eid);
        if (e && e.id !== id) play(e.id, e.type);
      },
      demo: {
        skipIntro: () => intro && media.seekTo(intro.end),
        nextEpisode: goNext,
      },
    };
  };

  return {
    title,
    ready: isStream || renditions.length + audio.length + subtitleFiles.length > 0,
    source,
    isStream,
    blocked,
    facts: { introMarkers: intro !== null, hasNext: next !== null, hasEpisodes: episodes.length > 1 },
    intro,
    next,
    goNext,
    extend,
  };
}
