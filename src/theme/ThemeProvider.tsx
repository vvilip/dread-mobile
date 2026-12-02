import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { readJson, writeJson } from '../lib/storage/kv';
import {
  dark,
  light,
  sepia,
  type Palette,
  type ReaderThemeName,
  type ThemePreference,
} from './tokens';

type ThemeContextValue = {
  palette: Palette;
  scheme: 'light' | 'dark';
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
  readerTheme: ReaderThemeName;
  readerPalette: Palette;
  setReaderTheme: (t: ReaderThemeName) => void;
  epubFontSize: number;
  setEpubFontSize: (size: number) => void;
};

const PREFS_KEY = 'dread.prefs';

type Prefs = { preference: ThemePreference; readerTheme: ReaderThemeName; epubFontSize: number };

const DEFAULT_PREFS: Prefs = { preference: 'system', readerTheme: 'system', epubFontSize: 100 };

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  useEffect(() => {
    void readJson<Prefs>(PREFS_KEY, DEFAULT_PREFS).then((p) =>
      setPrefs({ ...DEFAULT_PREFS, ...p }),
    );
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const update = (patch: Partial<Prefs>) =>
      setPrefs((current) => {
        const next = { ...current, ...patch };
        void writeJson(PREFS_KEY, next);
        return next;
      });
    const scheme =
      prefs.preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : prefs.preference;
    const palette = scheme === 'dark' ? dark : light;
    const readerPalette =
      prefs.readerTheme === 'system' ? palette : { light, dark, sepia }[prefs.readerTheme];
    return {
      palette,
      scheme,
      preference: prefs.preference,
      setPreference: (preference) => update({ preference }),
      readerTheme: prefs.readerTheme,
      readerPalette,
      setReaderTheme: (readerTheme) => update({ readerTheme }),
      epubFontSize: prefs.epubFontSize,
      setEpubFontSize: (epubFontSize) =>
        update({ epubFontSize: Math.max(70, Math.min(200, epubFontSize)) }),
    };
  }, [prefs, system]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
