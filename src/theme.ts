import { ImageStyle, StyleSheet, TextStyle, ViewStyle } from 'react-native';

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export type ThemeMode = 'dark' | 'light';

export const DARK_COLORS = {
  bg: '#0B0D10',
  surface: '#14171C',
  surfaceAlt: '#1B1F26',
  border: '#242932',
  text: '#E8EAED',
  muted: '#8A919C',
  faint: '#5A616B',
  accent: '#3DDC84',
  accentDim: '#1E6B43',
  accentBg: '#13241C',
  yellow: '#F5C518',
  red: '#E5484D',
  blue: '#4C8DFF',
};

export const LIGHT_COLORS: typeof DARK_COLORS = {
  bg: '#E6E3DC',
  surface: '#F1EFEA',
  surfaceAlt: '#DDD9D0',
  border: '#CBC6BC',
  text: '#1F2429',
  muted: '#575E66',
  faint: '#7D848C',
  accent: '#1E824C',
  accentDim: '#7AB893',
  accentBg: '#DCEAE1',
  yellow: '#B87A08',
  red: '#C93B3F',
  blue: '#2B62C6',
};

let currentMode: ThemeMode = 'dark';

export const colors = { ...DARK_COLORS };

export function getThemeMode(): ThemeMode {
  return currentMode;
}

export function applyThemeMode(mode: ThemeMode) {
  currentMode = mode;
  Object.assign(colors, mode === 'light' ? LIGHT_COLORS : DARK_COLORS);
}

/**
 * Tema değiştiğinde tüm ekranların stillerini anında güncelleyen önbellekli StyleSheet sarmalayıcısı.
 */
export function makeStyles<T extends NamedStyles<T> | NamedStyles<any>>(factory: () => T): T {
  let cachedMode: ThemeMode | null = null;
  let cached: T = {} as T;
  const get = () => {
    if (cachedMode !== currentMode) {
      cachedMode = currentMode;
      cached = StyleSheet.create(factory());
    }
    return cached;
  };
  return new Proxy({} as T, {
    get(_target, prop) {
      return get()[prop as keyof T];
    },
    ownKeys() {
      return Reflect.ownKeys(get());
    },
    getOwnPropertyDescriptor(_target, prop) {
      return Object.getOwnPropertyDescriptor(get(), prop);
    },
  });
}

export const radius = { sm: 8, md: 12, lg: 16 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
