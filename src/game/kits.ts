import { Team } from './types';

export interface KitColors {
  main: string;
  trim: string;
  isAlt: boolean;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Algısal RGB renk mesafesi (0 = aynı renk, ~765 = siyah-beyaz zıtlık) */
export function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db);
}

/** Açık renkli zeminlerde koyu yazı, koyu zeminlerde beyaz yazı döndürür */
export function contrastTextColor(hex: string): string {
  const [r, g, b] = parseHex(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0F172A' : '#FFFFFF';
}

/**
 * İki takımın ana forma renkleri çakışıyorsa deplasman takımına otomatik olarak
 * ikinci rengini (deplasman forması) verir; o da çakışırsa yüksek kontrastlı 3. renk seçer.
 */
export function resolveMatchKits(home: Team, away: Team): { homeKit: KitColors; awayKit: KitColors } {
  const homeKit: KitColors = { main: home.primary, trim: home.secondary, isAlt: false };
  const CLASH_THRESHOLD = 235;

  if (colorDistance(home.primary, away.primary) >= CLASH_THRESHOLD) {
    return { homeKit, awayKit: { main: away.primary, trim: away.secondary, isAlt: false } };
  }

  if (colorDistance(home.primary, away.secondary) >= CLASH_THRESHOLD) {
    return { homeKit, awayKit: { main: away.secondary, trim: away.primary, isAlt: true } };
  }

  // İkinci renk de çakışıyorsa (ör. aynı 2 renkli iki takım) yüksek kontrastlı 3. forma
  const [hr, hg, hb] = parseHex(home.primary);
  const homeLum = (0.299 * hr + 0.587 * hg + 0.114 * hb) / 255;
  return {
    homeKit,
    awayKit:
      homeLum < 0.55
        ? { main: '#F8FAFC', trim: away.primary, isAlt: true }
        : { main: '#111827', trim: away.secondary, isAlt: true },
  };
}

/** Koyu arka planda (ör. siyah forma #111111) istatistik ve baskı barının kaybolmaması için okunaklı bar rengi seçer */
export function visibleBarColor(main: string, trim: string): string {
  const [r, g, b] = parseHex(main);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum >= 0.22) return main;
  const [tr, tg, tb] = parseHex(trim);
  const trimLum = (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255;
  return trimLum >= 0.35 ? trim : '#CBD5E1';
}
