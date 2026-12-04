/**
 * The languages a viewer can pick, kept in the client. `code` is what the API is asked for as `locale`
 * (the first one picked, see `choice.ts`); `native` is how the language writes its own name.
 */
export interface AppLanguage {
  code: string;
  native: string;
  english: string;
}

export const LANGUAGES: readonly AppLanguage[] = [
  { code: 'te', native: 'తెలుగు', english: 'Telugu' },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil' },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi' },
  { code: 'en', native: 'English', english: 'English' },
  { code: 'mr', native: 'मराठी', english: 'Marathi' },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'ml', native: 'മലയാളം', english: 'Malayalam' },
  { code: 'bn', native: 'বাংলা', english: 'Bengali' },
  { code: 'gu', native: 'ગુજરાતી', english: 'Gujarati' },
  { code: 'pa', native: 'ਪੰਜਾਬੀ', english: 'Punjabi' },
];

/** The words for the picked codes, in the order picked ("Telugu, Tamil"); empty when none. */
export function languageNames(codes: readonly string[] | undefined): string {
  return (codes ?? [])
    .map((c) => LANGUAGES.find((l) => l.code === c)?.english)
    .filter(Boolean)
    .join(', ');
}
