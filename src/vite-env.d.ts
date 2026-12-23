/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_PRODUCT: string;
  readonly VITE_DT: string;
  readonly VITE_DETAIL_PAGES: string;
  readonly VITE_DEFAULT_REGION: string;
  readonly VITE_DEFAULT_LOCALE: string;
  /** Sign-in: `logto` turns it on; anything else leaves the client open (no sign-in). */
  readonly VITE_AUTH_PROVIDER?: string;
  readonly VITE_LOGTO_ENDPOINT?: string;
  readonly VITE_LOGTO_APP_ID?: string;
  readonly VITE_LOGTO_SCOPE?: string;
  /** Where the browser reaches identity (default `/identity`, forwarded by the dev proxy). */
  readonly VITE_IDENTITY_URL?: string;
  readonly VITE_IDENTITY_CLIENT_KEY?: string;
  /** `on`: development builds answer every title's playback with public DASH/HLS test streams. */
  readonly VITE_PLAYBACK_MOCK?: string;
  /** `on`: a development build stands a sample CMS search page in for a product that has none. */
  readonly VITE_SEARCH_SAMPLE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
