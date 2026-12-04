import { useCallback, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { showToast } from '@/app/uiSlice';
import type { Title } from '@/lib/api/types';
import { useElementWidth, useViewportHeight } from '@/lib/device/useElementWidth';
import { imageFor } from '@/lib/render/fields';
import { PlayerControls, type PlayerFacts } from '@/player/PlayerControls';
import { demoOn, useDemoMedia } from '@/player/demo';
import { deviceClassOf, streamsOf, type EngineError, type EngineSource } from '@/player/engine';
import { useEngine } from '@/player/useEngine';
import { useMedia } from '@/player/useMedia';
import type { PlaybackBlock } from '@/lib/api/types';
import { useDt } from '@/lib/device/useDt';
import { chosenLocale } from '@/lib/language/choice';
import { useAds } from '@/player/useAds';
import { useCarriedIn } from '@/player/useCarriedIn';
import { useTitlePlayback } from '@/player/useTitlePlayback';
import type { PlayerHandoff } from '@/player/handoff';
import { usePlayerConfig } from '@/player/usePlayerConfig';
import { useShowNav } from '@/screens/navVisibility';

/**
 * `/play/:type/:id`: the video player for a title. The controls span the whole window and are the
 * product's published player layout (`GET /v1/player-config/{product}?dt=`); the picture fills the window
 * as `surface.fit` says (`cover`: the whole window, edges cropped; `contain`, or unset: all of it, with
 * bars where the shapes differ). With no published layout the browser's own player is shown.
 *
 * The stream is the title's own (`GET /v1/playback/{id}`: DASH and HLS over the same chunks, played by
 * Shaka, DASH where the browser can and HLS on iPhone/iPad), else its `playback` addresses (a file per
 * quality or audio language), else its `previewVideoUrl`; without any the title's picture stands in and
 * the controls drive an empty player. Every address goes through the engine (`player/engine`).
 */
/** What the viewer is told when the server will not let them play the title. */
const BLOCK_MESSAGES: Record<PlaybackBlock, string> = {
  signin: 'Sign in to watch this title.',
  subscribe: 'Subscribe to watch this title.',
  rent: 'Rent this title to watch it.',
  rental_expired: 'Your rental of this title has ended.',
  region: "This title isn't available in your region.",
  too_many_screens: 'Too many screens are playing on this account. Stop one and try again.',
};
/** Next episode is offered in the last this-many seconds; when the video ends the next one starts. */
const UP_NEXT_SECONDS = 20;

export function PlayerScreen() {
  const { id } = useParams<{ type: string; id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  // The player fills the screen: never the tab bar over it.
  useShowNav(false);
  const arrived = location.state as {
    title?: Title | null;
    autoplay?: boolean;
    handoff?: PlayerHandoff;
  } | null;
  // Opened from a card's playing video: where it carries on, with its sound; a trailer plays the card's own address.
  const handoff = arrived?.handoff ?? null;
  const fromState = arrived?.title ?? null;
  // Opened from a link or a reload: the title, if a rail has already brought it.
  const fromStore = useAppSelector((s) => {
    for (const e of Object.values(s.pages.items)) {
      const t = e.data?.find((x) => x.id === id);
      if (t) return t;
    }
    return null;
  });
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const toast = useAppSelector((s) => s.ui.toast);
  const say = useCallback((text: string) => dispatch(showToast(text)), [dispatch]);
  // What the title offers (its qualities, audio languages, subtitles, intro, season episodes): the API's.
  const carry = useMemo(
    () => ({ startAt: handoff?.at ?? null, keepProgress: !handoff?.src }),
    [handoff?.at, handoff?.src],
  );
  const offer = useTitlePlayback(id, video, say, carry);
  const title = offer.title ?? fromState ?? fromStore;
  const { status, config } = usePlayerConfig();
  const [wrapRef, available] = useElementWidth<HTMLDivElement>();
  const viewportH = useViewportHeight();
  const surfaceRef = useRef<HTMLDivElement>(null);
  const own = useMedia(video, title?.durationSeconds ?? null);

  // Development only (`npm run dev`): `?video=<address>` plays that file or stream (`.mp4`, `.mpd`, `.m3u8`)
  // for a title with no stream of its own, so the player and its ads can be tried. A production build has no
  // such override.
  const trial = import.meta.env.DEV ? new URLSearchParams(location.search).get('video') : null;
  const override = trial ?? handoff?.src ?? null;
  const previewUrl = title?.previewVideoUrl ?? null;
  const { ready: offerReady, source: offerSource } = offer;
  const source = useMemo<EngineSource | null>(() => {
    if (override) return { streams: streamsOf(override) };
    if (offerReady) return offerSource;
    return previewUrl ? { streams: streamsOf(previewUrl) } : null;
  }, [override, offerReady, offerSource, previewUrl]);
  // The stream into the `<video>`: the engine picks DASH or HLS for this device and loads it. A new quality
  // or language that is its own file swaps it; where it was carries on (`useTitlePlayback`).
  const dt = useDt();
  const onEngineError = useCallback((e: EngineError) => say(e.message), [say]);
  const engine = useEngine(
    offer.blocked ? null : video,
    offer.blocked ? null : source,
    { device: deviceClassOf(dt), audioLanguage: chosenLocale().slice(0, 2) },
    onEngineError,
  );
  // demo only (`demo.ts`): Paper Kingdoms without playback data of its own is shown with sample data.
  const demo = demoOn(id) && !offer.ready;
  const sample = useDemoMedia(own, demo, say);
  const media = useMemo(
    () => (offer.ready ? offer.extend(own, engine) : sample),
    [offer, own, sample, engine],
  );
  const failed = own.failed ?? engine.error?.message ?? null;
  const [adVideo, setAdVideo] = useState<HTMLVideoElement | null>(null);
  const adMedia = useMedia(adVideo, null);

  // The controls span the whole window (their positions are fractions of it); the video keeps its own
  // shape inside (`object-fit: contain`), so a window wider than 16:9 letterboxes the picture only.
  const W = available;
  const H = viewportH;

  // Skip intro: only while the video is inside the intro (pressed, it jumps to its end and goes).
  // Next episode: only in the last UP_NEXT_SECONDS, by the video's own length (not the title's
  // `durationSeconds`, which may not be the stream's).
  const { intro, next } = offer;
  const inIntro = intro !== null && own.time >= intro.start && own.time < intro.end;
  const length = video && Number.isFinite(video.duration) ? video.duration : 0;
  const upNext = next !== null && length > 0 && length - own.time <= UP_NEXT_SECONDS;
  const facts = useMemo<PlayerFacts>(
    () => ({
      introMarkers: offer.ready ? inIntro : demo,
      hasNext: offer.ready ? upNext : demo,
      hasEpisodes: offer.ready ? offer.facts.hasEpisodes : demo,
      hasAudioTracks: media.audioOptions.length > 1,
      hasSubtitles: media.subtitleOptions.length > 0,
    }),
    [
      demo,
      offer.ready,
      inIntro,
      upNext,
      offer.facts,
      media.audioOptions.length,
      media.subtitleOptions.length,
    ],
  );
  const unavailable = useCallback(
    (what: string) => dispatch(showToast(`"${what}" is not available yet.`)),
    [dispatch],
  );

  const poster = imageFor(title, '0-16x9') ?? undefined;
  // The title's ad breaks (pre-roll, mid-rolls, post-roll): an ad plays in its own video over this one.
  // Carried on from a card's video: no pre-roll first, and breaks before where it carries on count as played.
  // Unless the CMS says the pre-roll plays first ("Ad before the player").
  const skipAds = handoff !== null && handoff.preroll !== 'play';
  const ads = useAds(
    id,
    video,
    Boolean(source) && !offer.blocked,
    skipAds ? { carryFrom: handoff?.at ?? 0 } : undefined,
  );
  // The card's playing video itself, over the player until the stream underneath takes over (`useCarriedIn`).
  const [attachCarried, carriedOn] = useCarriedIn(id, video, handoff);
  const ad = ads.ad;

  return (
    <main
      ref={wrapRef}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10,
        overflow: 'hidden',
        background: '#000',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {status === 'loading' ? (
        <div style={{ color: '#fff' }}>Loading…</div>
      ) : (
        <>
          {toast && (
            <div
              role="status"
              style={{
                position: 'absolute',
                bottom: 24,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 30,
                padding: '10px 16px',
                borderRadius: 8,
                background: '#1e2330',
                color: '#ffffff',
                fontSize: 14,
              }}
            >
              {toast.text}
            </div>
          )}
          <div ref={surfaceRef} style={{ position: 'relative', width: W, height: H }}>
            <video
              // A new element for every title: the next episode starts from its own beginning (and
              // `autoPlay` applies) even when it has the same stream address as the one that ended.
              key={id}
              ref={setVideo}
              poster={poster}
              // Opened from a card's playing video: its sound carries over (the tap lets a browser start it with sound).
              // Silent while the carried video still plays over it (it has the sound until this takes over).
              muted={carriedOn || handoff?.muted}
              // Opened by Next episode (pressed, or the last one ended), or carrying on from a card's
              // video: it plays straight away.
              autoPlay={Boolean(arrived?.autoplay || handoff)}
              playsInline
              // No published layout: the browser's own controls.
              controls={!config}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                // The product's choice (`surface.fit`); unset: all of the picture.
                objectFit: config?.surface.fit ?? 'contain',
                background: '#000',
              }}
            />
            {/* The server will not let this viewer play the title: why, over the poster. */}
            {offer.blocked && (
              <div
                role="alert"
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 26,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 24,
                  background: 'rgba(0, 0, 0, 0.6)',
                  color: '#ffffff',
                  fontSize: 18,
                  textAlign: 'center',
                }}
              >
                {BLOCK_MESSAGES[offer.blocked]}
              </div>
            )}
            {/* The card's video, carried on: over the stream until it takes over. Drawn before the
                controls, so they stay on top. */}
            {handoff && (
              <div
                ref={attachCarried}
                aria-hidden
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  display: carriedOn ? 'block' : 'none',
                }}
              />
            )}
            {/* Waiting for the video's data: a ring round the centre, so a pressed Play is never a
                frozen 0:00 with no sign of life. Under the controls: the Play button stays on top. */}
            {own.buffering && !carriedOn && (
              <div
                role="status"
                aria-label="Loading video"
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    width: 132,
                    height: 132,
                    borderRadius: '50%',
                    border: '4px solid rgba(255, 255, 255, 0.2)',
                    borderTopColor: '#ffffff',
                    animation: 'cdtx-spin 0.9s linear infinite',
                  }}
                />
                <style>{'@keyframes cdtx-spin { to { transform: rotate(360deg); } }'}</style>
              </div>
            )}
            {failed && (
              <div
                role="alert"
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '62%',
                  transform: 'translateX(-50%)',
                  zIndex: 25,
                  maxWidth: '80%',
                  padding: '10px 16px',
                  borderRadius: 8,
                  background: 'rgba(0, 0, 0, 0.75)',
                  color: '#ffffff',
                  fontSize: 14,
                  textAlign: 'center',
                }}
              >
                {failed}
              </div>
            )}
            {ad && (
              <video
                // One element per ad: it starts from its own beginning.
                key={ad.src}
                ref={(el) => {
                  setAdVideo(el);
                  // The title's volume carries over; a browser that will not start it with sound starts it muted.
                  if (el && video && el.dataset.started !== '1') {
                    el.dataset.started = '1';
                    el.volume = video.volume;
                    el.muted = video.muted;
                    void el.play().catch(() => {
                      el.muted = true;
                      void el.play().catch(() => ads.finish('error'));
                    });
                  }
                }}
                src={ad.src}
                playsInline
                onTimeUpdate={(e) => ad.onTime(e.currentTarget.currentTime, e.currentTarget.duration)}
                onVolumeChange={(e) => ad.onMute(e.currentTarget.muted)}
                onEnded={() => ads.finish('complete')}
                onError={() => ads.finish('error')}
                onClick={ad.clickThrough ? ad.onClick : undefined}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  background: '#000',
                  cursor: ad.clickThrough ? 'pointer' : undefined,
                }}
              />
            )}
            {ad && ad.skipAfter !== null && (
              <button
                type="button"
                disabled={adMedia.time < ad.skipAfter}
                onClick={() => ads.finish('skip')}
                style={{
                  position: 'absolute',
                  right: 32,
                  bottom: 120,
                  zIndex: 25,
                  padding: '10px 18px',
                  borderRadius: 6,
                  border: '1px solid rgba(255,255,255,0.6)',
                  background: 'rgba(0,0,0,0.7)',
                  color: '#fff',
                  fontSize: 14,
                  cursor: adMedia.time < ad.skipAfter ? 'default' : 'pointer',
                }}
              >
                {adMedia.time < ad.skipAfter
                  ? `Skip ad in ${Math.ceil(ad.skipAfter - adMedia.time)}s`
                  : 'Skip ad'}
              </button>
            )}
            {config && W > 0 && (
              <PlayerControls
                config={config}
                ad={Boolean(ad)}
                adBreaks={ads.breaks}
                media={ad ? adMedia : media}
                facts={facts}
                title={title}
                width={W}
                height={H}
                surfaceRef={surfaceRef}
                stageRef={wrapRef}
                video={ad ? adVideo : video}
                onBack={() => navigate(-1)}
                onUnavailable={unavailable}
              />
            )}
          </div>
        </>
      )}
    </main>
  );
}
