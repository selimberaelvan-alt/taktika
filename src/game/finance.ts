import { ForeignRule, LeagueId, Player } from './types';

/** Para birimi: milyon € */

export const SQUAD_MIN = 16;
export const SQUAD_MAX = 28;
export const MIN_GK = 2;

/** Başlangıç lig yabancı kuralları (sezonlar ilerledikçe federasyon tarafından güncellenir) */
export const DEFAULT_FOREIGN_RULES: Record<LeagueId, ForeignRule> = {
  tr: { maxSquad: 12, maxXI: 8 },
  eng: { maxSquad: 17, maxXI: 11 },
  esp: { maxSquad: 14, maxXI: 9 },
  ita: { maxSquad: 15, maxXI: 10 },
  ger: { maxSquad: 16, maxXI: 11 },
  fra: { maxSquad: 16, maxXI: 11 },
  eur: { maxSquad: 17, maxXI: 11 },
};

/** Kulübün haftalık toplam maaş bütçesi (M€) */
export function calcWageBudget(squad: Player[], baseStrength: number, stadiumLevel = 1): number {
  const currentTotal = squad.reduce((s, p) => s + playerWage(p), 0);
  const headroom = 0.08 + Math.max(0, baseStrength - 60) * 0.015 + (stadiumLevel - 1) * 0.06;
  return Math.round((currentTotal + headroom) * 1000) / 1000;
}

/** Oyuncunun mevcut kulübüne olan gerçek haftalık maaş maliyeti (kiralıkta maaş paylaşım yüzdesi uygulanır) */
export function effectiveClubWage(p: Player): number {
  const base = playerWage(p);
  if (p.loanFromTeamId && p.loanWagePct !== undefined) {
    return Math.round(base * (p.loanWagePct / 100) * 10000) / 10000;
  }
  return base;
}

/** Kulübün mevcut haftalık toplam maaş gideri (M€) */
export function squadWeeklyWage(players: Player[], teamId: string): number {
  return Math.round(
    players.filter((p) => p.teamId === teamId).reduce((s, p) => s + effectiveClubWage(p), 0) * 10000,
  ) / 10000;
}

/**
 * Gerçekçi Transfermarkt / FM piyasa değeri (M€):
 * - 90 güçlü 20-23 yaş süperstar FV ≈ €155–180M
 * - 85 güçlü 25 yaş yıldız ≈ €55–65M
 * - 80 güçlü 25 yaş ilk 11 yıldızı ≈ €22–26M
 * - 75 güçlü 24 yaş ilk 11 oyuncusu ≈ €9–11M
 * - 68-70 güçlü 2. Lig oyuncusu ≈ €2–4M
 * - Mevki çarpanı: FV > OS > DEF > KL (kaleciler gerçek futbolda daha düşük bonservislidir).
 * - Yaşlandıkça (28+) değer düzenli düşer; sözleşme son yılında %40 düşer.
 * - Serbest oyuncunun bonservisi €0'dır.
 */
export function playerValue(
  p: Pick<Player, 'rating' | 'age'> & {
    pos?: Player['pos'];
    potential?: number;
    contractYears?: number;
    teamId?: string;
  },
): number {
  if (p.teamId === 'FREE') return 0;

  // Pürüzsüz ve üstlerde gerçekçi kırılan taban eğri (25 yaş, OS, 3+ yıl sözleşme)
  const r = p.rating;
  let base: number;
  if (r <= 70) {
    // 50 -> 0.16M, 60 -> 0.72M, 65 -> 1.55M, 70 -> 3.3M
    base = 0.16 * Math.pow(1.164, Math.max(0, r - 50));
  } else if (r <= 82) {
    // 70 -> 3.3M, 75 -> 8.2M, 78 -> 14.2M, 80 -> 20.5M, 82 -> 29.5M
    base = 3.3 * Math.pow(1.2, r - 70);
  } else if (r <= 88) {
    // 82 -> 29.5M, 85 -> 50M, 88 -> 84M
    base = 29.5 * Math.pow(1.19, r - 82);
  } else {
    // 88 -> 84M, 90 -> 108M, 92 -> 134M, 94 -> 162M
    base = 84 + (r - 88) * 12.5;
  }

  // Mevki çarpanı (gerçek futbol piyasası: hücumcular en pahalı, kaleciler daha uygun)
  const posF =
    p.pos === 'FV' ? 1.12 : p.pos === 'OS' ? 1.04 : p.pos === 'DEF' ? 0.9 : p.pos === 'KL' ? 0.72 : 1.0;

  // Yaş çarpanı (genç & prime zirvede, 28'den sonra gerçekçi düşüş)
  const ageF =
    p.age <= 20
      ? 1.22
      : p.age <= 23
        ? 1.16
        : p.age <= 26
          ? 1.08
          : p.age === 27
            ? 1.0
            : p.age === 28
              ? 0.9
              : p.age === 29
                ? 0.78
                : p.age === 30
                  ? 0.65
                  : p.age === 31
                    ? 0.52
                    : p.age === 32
                      ? 0.4
                      : p.age === 33
                        ? 0.3
                        : p.age === 34
                          ? 0.22
                          : 0.15;

  // Gençlerde potansiyel primi (en fazla +%28)
  const potGap = p.age <= 23 && p.potential ? Math.max(0, p.potential - p.rating) : 0;
  const potF = 1 + Math.min(0.28, potGap * 0.022);

  // Sözleşme son yılı düşüşü + kazanılan ödül primi
  const contractF = p.contractYears === 1 ? 0.6 : 1;
  const awardF = 1 + Math.min(0.24, ((p as Partial<Player>).awardsWon ?? 0) * 0.06);

  const raw = base * posF * ageF * potF * contractF * awardF;
  const val = Math.min(185, raw);
  if (val >= 10) return Math.round(val * 10) / 10;
  return Math.max(0.1, Math.round(val * 100) / 100);
}

/** Gerçekçi sakatlık adı üretir */
export function pickInjuryType(weeks: number): string {
  if (weeks <= 1) {
    return Math.random() < 0.5 ? 'Ayak Bileği Burkulması' : 'Hafif Kas Gerilmesi';
  }
  if (weeks === 2) {
    return Math.random() < 0.5 ? 'Adale Çekmesi' : 'Baldır Zorlanması';
  }
  if (weeks <= 4) {
    return Math.random() < 0.5 ? 'Arka Adale Yırtığı' : 'Kasık Sakatlığı';
  }
  return Math.random() < 0.5 ? 'Menisküs Zedelenmesi' : 'Diz Bağ Sakatlığı';
}

/** Haftalık maaş (M€) — gerçek futbolda gençler yüksek bonservisli ama daha düşük maaşlı, 26-33 yaş tecrübeliler daha yüksek maaşlı olur */
export function playerWage(
  p: Pick<Player, 'rating' | 'age'> & { pos?: Player['pos']; wage?: number; contractYears?: number; potential?: number },
): number {
  if (p.wage !== undefined) return p.wage;
  const primeVal = playerValue({ rating: p.rating, age: 26, pos: p.pos, contractYears: 3 });
  const wageAgeF =
    p.age <= 20
      ? 0.55
      : p.age <= 22
        ? 0.72
        : p.age <= 25
          ? 0.9
          : p.age <= 31
            ? 1.05
            : p.age <= 33
              ? 0.92
              : 0.74;
  return Math.round((0.004 + primeVal * 0.0024 * wageAgeF) * 10000) / 10000;
}

/** Sözleşme yenileme veya serbest oyuncu imza haftalık maaş beklentisi (M€) */
export function renewalWageDemand(p: Pick<Player, 'rating' | 'age' | 'wage'>): number {
  const cur = playerWage(p);
  const bump = p.age <= 27 ? 1.12 : p.age <= 31 ? 1.04 : 0.88;
  return Math.max(0.004, Math.round(cur * bump * 10000) / 10000);
}

/** Başka kulüpten satın alma bedeli */
export const askingPrice = (p: Player) => Math.round(playerValue(p) * 1.2 * 100) / 100;

/** Kulüp başlangıç transfer bütçesi (M€) */
export function startingBudget(baseStrength: number) {
  return Math.round((4 + Math.pow(Math.max(0, baseStrength - 58), 2) * 0.15) * 10) / 10;
}

/** İç saha maç geliri (M€) */
export const gateIncome = (baseStrength: number) =>
  Math.round((0.25 + Math.max(0, baseStrength - 58) * 0.055) * 100) / 100;

/** Lig bazlı yayın/gelir çarpanı (gerçek futboldaki lig geliri farkı) */
export const LEAGUE_REVENUE_MULT: Record<LeagueId, number> = {
  eng: 2.35,
  esp: 1.65,
  ger: 1.45,
  ita: 1.4,
  fra: 1.2,
  tr: 1.0,
  eur: 1.0,
};

/** Haftalık yayın geliri (M€) */
export const TV_INCOME = 0.35;

/** Sezon sonu sıralama ödülü (M€) */
export const seasonPrize = (position: number, teamCount: number) => (teamCount - position + 1) * 1.6;

export const WEEKS_PER_YEAR = 52;

export function formatMoney(m: number): string {
  const sign = m < 0 ? '-' : '';
  const a = Math.abs(m);
  if (a >= 1) return `${sign}€${a.toFixed(a >= 10 ? 1 : 2)}M`;
  return `${sign}€${Math.round(a * 1000)}K`;
}

/** Haftalık tutarı yıllık maaş formatına çevirir (ör. €2.45M/yıl) */
export function formatAnnualWage(weeklyM: number): string {
  return `${formatMoney(weeklyM * WEEKS_PER_YEAR)}/yıl`;
}

/** Oyuncunun güç, yaş, potansiyel ve mevkisine göre karakter/yetenek rozetlerini döndürür */
export function playerTraits(p: Pick<Player, 'pos' | 'rating' | 'age' | 'potential'>): string[] {
  const out: string[] = [];
  if (p.age <= 21 && (p.potential ?? p.rating) >= 83) out.push('💎 Harika Çocuk');
  if (p.pos === 'FV' && p.rating >= 77) out.push('🎯 Bitirici');
  if (p.pos === 'OS' && p.rating >= 78) out.push('🧠 Oyun Kurucu');
  if ((p.pos === 'DEF' || p.pos === 'KL') && p.rating >= 77) out.push('🧱 Kaya');
  if (p.age >= 29 && p.rating >= 75) out.push('👑 Lider');
  if (p.age <= 26 && (p.pos === 'FV' || p.pos === 'OS') && p.rating >= 74 && out.length < 2) out.push('⚡ Süratli');
  return out.slice(0, 3);
}
