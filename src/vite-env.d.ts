/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_PRODUCT: string;
  readonly VITE_DT: string;
  readonly VITE_DETAIL_PAGES: string;
  readonly VITE_DEFAULT_REGION: string;
  readonly VITE_DEFAULT_LOCALE: string;
  /** `on`: development builds answer every title's playback with public DASH/HLS test streams. */
  readonly VITE_PLAYBACK_MOCK?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
