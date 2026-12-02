export type Palette = {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentInk: string;
};

export const light: Palette = {
  bg: '#F7F4EE',
  surface: '#FFFFFF',
  ink: '#1C1A17',
  muted: '#7A736A',
  line: '#E7E1D7',
  accent: '#E4572E',
  accentInk: '#FFFFFF',
};

export const dark: Palette = {
  bg: '#121110',
  surface: '#1C1B19',
  ink: '#F2EEE7',
  muted: '#9A938A',
  line: '#2A2825',
  accent: '#FF7A50',
  accentInk: '#121110',
};

export const sepia: Palette = {
  bg: '#F4ECD8',
  surface: '#FBF5E6',
  ink: '#5B4636',
  muted: '#8F7A66',
  line: '#E3D6BA',
  accent: '#E4572E',
  accentInk: '#FFFFFF',
};

export const radius = { card: 14, pill: 999, sm: 8 } as const;

export const spring = { stiffness: 400, damping: 30 } as const;

export const duration = { fast: 150, base: 200, slow: 250 } as const;

export const fonts = {
  display: 'Fraunces_600SemiBold',
  displayItalic: 'Fraunces_400Regular_Italic',
  ui: 'Inter_400Regular',
  uiMedium: 'Inter_500Medium',
  uiBold: 'Inter_600SemiBold',
} as const;

export type ThemePreference = 'system' | 'light' | 'dark';
export type ReaderThemeName = 'system' | 'light' | 'dark' | 'sepia';
