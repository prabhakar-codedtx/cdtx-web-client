import axios, { AxiosError } from 'axios';
import { profileId } from '@/lib/api/profile';
import { activeProfile } from '@/lib/profiles/profiles';
import { createLogger } from '@/lib/logger/logger';
import type { Envelope } from '@/lib/api/types';
import { isLogtoOn } from '@/lib/auth/config';
import { accessToken, refresh } from '@/lib/auth/identity';
import { signInRequired } from '@/lib/auth/required';

const log = createLogger('api');

/**
 * The one axios instance every API call goes through. `baseURL` is empty by
 * default so requests stay same-origin and hit the dev server's own `/v1`
 * proxy (see vite.config.ts) — set VITE_API_URL for a build that talks to a
 * different host directly.
 */
export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  // Generous on purpose: the shared Neon instance this backend points at has
  // a documented cold-path cost of several seconds per delivery call (see
  // CLAUDE.md, "Never let delivery ship the whole snapshot per request") —
  // a tight timeout here would misreport that latency as a client bug.
  timeout: 20_000,
});

/** A delivery-API failure, normalized to whatever the envelope actually said
 * rather than axios's generic "Request failed with status code 404". */
export class ApiError extends Error {
  readonly status: number | undefined;
  readonly trackingId: string | undefined;

  constructor(message: string, status: number | undefined, trackingId: string | undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.trackingId = trackingId;
  }
}

http.interceptors.request.use(async (config) => {
  // Signed in (Logto + identity): the access token goes on the call, renewed first when it is about
  // to run out. Signed out: no header, and the server treats the viewer as a guest.
  if (isLogtoOn) {
    const token = await accessToken();
    if (token) config.headers.set('Authorization', `Bearer ${token}`);
  }
  const start = performance.now();
  // Stashed on the config so the response interceptor can compute duration
  // without a second map keyed by request — axios passes this object through.
  (config as { _startedAt?: number })._startedAt = start;
  // The viewer (Continue Watching): a header, never in the URL.
  const viewer = profileId();
  if (viewer) config.headers.set('X-Profile-Id', viewer);
  // The kind of profile watching (Adult, Kids): the server serves only what it may see. Addresses the
  // server handed out already carry it, and the launch config is the same for every profile.
  const kind = activeProfile()?.type;
  const url = config.url ?? '';
  if (kind && !url.includes('/v1/launch/') && !/[?&]profileType=/.test(url) && !config.params?.profileType)
    config.params = { ...config.params, profileType: kind };
  log.debug(`→ ${config.method?.toUpperCase()} ${config.url}`);
  return config;
});

http.interceptors.response.use(
  (response) => {
    const startedAt = (response.config as { _startedAt?: number })._startedAt;
    const ms = startedAt ? Math.round(performance.now() - startedAt) : undefined;
    const envelope = response.data as Envelope<unknown> | undefined;
    log.debug(`← ${response.status} ${response.config.url} (${ms}ms)`, {
      trackingId: envelope?.header?.tracking_id,
    });
    return response;
  },
  async (error: AxiosError<Envelope<unknown>>) => {
    // A 401 on a call that carried a token: renew once and send the call again. If identity won't
    // renew, the session is forgotten and the viewer carries on as a guest.
    const original = error.config as (typeof error.config & { _retried?: boolean }) | undefined;
    if (
      isLogtoOn &&
      error.response?.status === 401 &&
      original &&
      !original._retried &&
      original.headers?.Authorization
    ) {
      original._retried = true;
      if (await refresh()) return http(original);
    }
    // Still refused: the server wants a signed-in viewer (none, or the session ended). Send them to sign in.
    if (isLogtoOn && error.response?.status === 401)
      signInRequired(Boolean(original?.headers?.Authorization));
    const envelope = error.response?.data;
    const message = envelope?.header?.message ?? error.message;
    log.error(`✕ ${error.config?.url}`, { status: error.response?.status, message });
    return Promise.reject(new ApiError(message, error.response?.status, envelope?.header?.tracking_id));
  },
);
