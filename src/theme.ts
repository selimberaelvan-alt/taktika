import { ImageStyle, Platform, StyleSheet, TextStyle, ViewStyle } from 'react-native';

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export type ThemeMode = 'dark' | 'light';

export const DARK_COLORS = {
  bg: '#080C12',
  surface: '#101620',
  surfaceAlt: '#17202E',
  border: '#1F2A3A',
  text: '#F1F5F9',
  muted: '#94A3B8',
  faint: '#64748B',
  accent: '#22C55E',
  accentDim: '#166534',
  accentBg: '#0E2419',
  onAccent: '#04140A',
  yellow: '#F5B82E',
  warningBg: '#251C0B',
  red: '#EF4444',
  dangerBg: '#261115',
  blue: '#3B82F6',
  infoBg: '#0F1E36',
  overlay: 'rgba(4, 8, 15, 0.80)',
};

export const LIGHT_COLORS: typeof DARK_COLORS = {
  bg: '#F2F5F8',
  surface: '#FFFFFF',
  surfaceAlt: '#E9EEF4',
  border: '#D8E0EA',
  text: '#0F172A',
  muted: '#475569',
  faint: '#64748B',
  accent: '#15803D',
  accentDim: '#86EFAC',
  accentBg: '#E6F6EC',
  onAccent: '#FFFFFF',
  yellow: '#B45309',
  warningBg: '#FEF3C7',
  red: '#DC2626',
  dangerBg: '#FEE2E2',
  blue: '#2563EB',
  infoBg: '#DBEAFE',
  overlay: 'rgba(15, 23, 42, 0.48)',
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

/** Kartlar için hafif, doğal derinlik (aydınlık modda temiz yükselme, koyu modda sade kenarlık) */
export function cardShadow(): ViewStyle {
  if (currentMode === 'light') {
    return Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 2 },
      default: {},
    }) ?? {};
  }
  return {};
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

export const radius = { sm: 8, md: 12, lg: 14 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
