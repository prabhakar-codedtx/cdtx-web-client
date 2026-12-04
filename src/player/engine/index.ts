/**
 * The streaming engine: Shaka Player behind one small interface. Nothing outside this folder imports
 * Shaka, so a version change or a different engine stays a change here.
 *
 * - `createEngine(video, opts)`: a full player (the player screen), with tracks and events.
 * - `attachStream(video, src, opts)`: play one address and get its undo at once (previews, carry-over).
 * - `formatOrder` / `formatOf`: which of DASH, HLS and a plain file this device plays first.
 */
export { createEngine, preloadShaka, toEngineError } from '@/player/engine/shakaEngine';
export { attachStream } from '@/player/engine/attach';
export { deviceClassOf, formatOf, formatOrder, isAppleMobile, streamsOf } from '@/player/engine/pickFormat';
export { NO_TRACKS } from '@/player/engine/types';
export type {
  DeviceClass,
  Engine,
  EngineError,
  EngineOptions,
  EngineSource,
  EngineTracks,
  Format,
  Streams,
  SubtitleFile,
} from '@/player/engine/types';
