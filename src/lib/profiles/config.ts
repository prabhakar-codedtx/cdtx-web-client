/**
 * What the profile screens are made of, kept in the client (not read from the launch config): the
 * kinds a profile can be, and how "Who's watching?" looks. The `key` of a kind is what the server
 * is told as `profileType` (see `client.ts`), so `adult` and `kids` must stay as they are.
 */

export interface ProfileType {
  key: string;
  name: string;
  kind: string;
  /** Text for the badge on a tile (`KIDS`); null: none. */
  badge: string | null;
  colour: string | null;
  isDefault: boolean;
  kids: boolean;
  /** An own tile size, corners and fill; null: the picker's standard tile. */
  tile: {
    width: number;
    height: number;
    radii: [number, number, number, number];
    background: string | null;
  } | null;
}

export interface AddProfileSettings {
  enabled: boolean;
  label: string;
  maxProfiles: number;
  formTitle: string;
  typeQuestion: string;
}

export interface PickerSettings {
  title: string;
  background: string;
  /** A picture behind the screen; null: the colour only. */
  backgroundImage: string | null;
  titleColor: string;
  titleFont: { fontFamily?: string; fontSize?: number; fontWeight?: number; letterSpacing?: number } | null;
  gap: number;
  columns: number;
  addProfile: AddProfileSettings;
}

export const PROFILE_TYPES: ProfileType[] = [
  { key: 'adult', name: 'Adult', kind: 'adult', badge: null, colour: null, isDefault: true, kids: false, tile: null },
  { key: 'kids', name: 'Kids', kind: 'kids', badge: 'KIDS', colour: '#f5a524', isDefault: false, kids: true, tile: null },
];

export const PICKER: PickerSettings = {
  title: "Who's watching?",
  background: '#0b0d12',
  backgroundImage: null,
  titleColor: '#ffffff',
  titleFont: null,
  gap: 24,
  columns: 0,
  addProfile: {
    enabled: true,
    label: 'Add profile',
    maxProfiles: 5,
    formTitle: 'Add profile',
    typeQuestion: 'Who is this profile for?',
  },
};
