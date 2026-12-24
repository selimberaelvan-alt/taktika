import { LEAGUE_REVENUE_MULT } from './finance';
import { computeTable } from './table';
import { Facilities, GameState, SponsorDeal, SponsorSlot, TeamTalk } from './types';

export const MAX_FACILITY_LEVEL = 5;

/** Tesis yükseltme maliyeti (M€): Sv 1->2: 4M, 2->3: 9M, 3->4: 18M, 4->5: 32M */
export function upgradeCost(currentLevel: number): number {
  const costs = [0, 4, 9, 18, 32];
  return costs[currentLevel] ?? 40;
}

/** İnşaat süresi (hafta): Stadyum ~3 ay (12 hf), Akademi ~2 ay (8 hf), Sağlık ~1.5 ay (6 hf) */
export function upgradeWeeks(key: keyof Facilities, currentLevel: number): number {
  const base = key === 'stadium' ? 12 : key === 'academy' ? 8 : 6;
  return base + (currentLevel - 1) * 2;
}

export const FACILITY_META: {
  key: keyof Facilities;
  name: string;
  desc: (lvl: number) => string;
}[] = [
  {
    key: 'stadium',
    name: 'Stadyum',
    desc: (l) => `İç saha gişe geliri +%${(l - 1) * 25}`,
  },
  {
    key: 'academy',
    name: 'Akademi Tesisleri',
    desc: (l) => `Mart çıkışında gençlere +${(l - 1) * 2} güç ve potansiyel`,
  },
  {
    key: 'medical',
    name: 'Sağlık Merkezi',
    desc: (l) => `Sakatlık süresi daha kısa, haftalık +${(l - 1) * 2} ekstra kondisyon`,
  },
];

export const SPONSOR_SLOTS: { key: SponsorSlot; label: string; icon: string }[] = [
  { key: 'chest', label: 'Göğüs', icon: '👕' },
  { key: 'stadium', label: 'Stat', icon: '🏟️' },
  { key: 'shorts', label: 'Şort', icon: '🩳' },
];

/**
 * 30 tamamen kurgusal marka (10 Göğüs, 10 Stadyum İsim, 10 Şort).
 * Gerçek tescilli marka isimleri kullanılmaz; küresel spor sponsorluğu atmosferini yansıtır.
 */
export const SPONSORS_BY_SLOT: Record<SponsorSlot, SponsorDeal[]> = {
  chest: [
    { id: 'c_miraj', slot: 'chest', name: 'Miraj Hava Yolları', tagline: 'Lüks havacılık · Yüksek sabit gelir + güçlü Avrupa primi', weeklyBonus: 0.42, titleBonus: 10, euroBonus: 10 },
    { id: 'c_turan', slot: 'chest', name: 'Turan Hava Yolları', tagline: 'Ulusal havayolu · Dengeli haftalık + yüksek lig primi', weeklyBonus: 0.34, titleBonus: 14, euroBonus: 8 },
    { id: 'c_kizilboga', slot: 'chest', name: 'Kızıl Boğa Enerji', tagline: 'Enerji içeceği · Düşük sabit, dev şampiyonluk ve Avrupa bonusu', weeklyBonus: 0.14, titleBonus: 26, euroBonus: 16 },
    { id: 'c_nordik', slot: 'chest', name: 'Nordik Finans', tagline: 'Uluslararası banka · En yüksek garantili haftalık gelir', weeklyBonus: 0.52, titleBonus: 5, euroBonus: 3 },
    { id: 'c_veloce', slot: 'chest', name: 'Veloce Otomotiv', tagline: 'Spor otomobil üreticisi · Şampiyonluk odaklı yüksek prim', weeklyBonus: 0.24, titleBonus: 20, euroBonus: 10 },
    { id: 'c_aether', slot: 'chest', name: 'Aether Teknoloji', tagline: 'Küresel teknoloji devi · Dengeli gelir ve güçlü Avrupa primi', weeklyBonus: 0.3, titleBonus: 12, euroBonus: 13 },
    { id: 'c_olimpos', slot: 'chest', name: 'Olimpos Elektronik', tagline: 'Tüketici elektroniği · Güçlü sabit + istikrarlı bonus', weeklyBonus: 0.38, titleBonus: 9, euroBonus: 7 },
    { id: 'c_sonix', slot: 'chest', name: 'Sonix Akış', tagline: 'Dijital müzik & medya · Modern anlaşma, yüksek kupa primi', weeklyBonus: 0.22, titleBonus: 16, euroBonus: 14 },
    { id: 'c_kuzey', slot: 'chest', name: 'Kuzey Yatırım', tagline: 'Yatırım fonu · Risksiz ve istikrarlı nakit akışı', weeklyBonus: 0.46, titleBonus: 6, euroBonus: 4 },
    { id: 'c_altinkum', slot: 'chest', name: 'Altın Kum Turizm', tagline: 'Otelcilik & tatil · Dengeli haftalık ve lig ödülü', weeklyBonus: 0.32, titleBonus: 12, euroBonus: 6 },
  ],
  stadium: [
    { id: 's_allia', slot: 'stadium', name: 'Allia Sigorta Arena', tagline: 'Avrupa sigorta devi · En yüksek garantili stadyum geliri', weeklyBonus: 0.38, titleBonus: 4, euroBonus: 3 },
    { id: 's_safak', slot: 'stadium', name: 'Şafak Havacılık Park', tagline: 'Prestijli isim hakkı · Dengeli gelir + güçlü Avrupa primi', weeklyBonus: 0.28, titleBonus: 8, euroBonus: 9 },
    { id: 's_vaha', slot: 'stadium', name: 'Vaha Enerji Stadyumu', tagline: 'Enerji holdingi · Dev kupa ve şampiyonluk primleri', weeklyBonus: 0.12, titleBonus: 18, euroBonus: 12 },
    { id: 's_kizilhat', slot: 'stadium', name: 'KızılHat Telekom Arena', tagline: 'İletişim operatörü · Yüksek sabit haftalık ödeme', weeklyBonus: 0.34, titleBonus: 6, euroBonus: 4 },
    { id: 's_sarifrekans', slot: 'stadium', name: 'SarıFrekans Arena', tagline: 'Dijital operatör · Dengeli haftalık + lig bonusu', weeklyBonus: 0.26, titleBonus: 10, euroBonus: 6 },
    { id: 's_kayayapi', slot: 'stadium', name: 'Kaya Yapı Park', tagline: 'İnşaat & gayrimenkul · Risksiz sabit gelir', weeklyBonus: 0.35, titleBonus: 5, euroBonus: 2 },
    { id: 's_bozkir', slot: 'stadium', name: 'Bozkır Gıda Stadyumu', tagline: 'Gıda holdingi · İstikrarlı haftalık ve lig primi', weeklyBonus: 0.29, titleBonus: 8, euroBonus: 4 },
    { id: 's_sarikalkan', slot: 'stadium', name: 'SarıKalkan Sigorta Park', tagline: 'Sigorta grubu · Dengeli gelir ve güçlü Avrupa primi', weeklyBonus: 0.22, titleBonus: 12, euroBonus: 10 },
    { id: 's_ritim', slot: 'stadium', name: 'Ritim Dijital Arena', tagline: 'Yayın platformu · Yüksek Avrupa başarısı primi', weeklyBonus: 0.2, titleBonus: 11, euroBonus: 13 },
    { id: 's_yildizmotor', slot: 'stadium', name: 'Yıldız Motor Arena', tagline: 'Lüks otomotiv · Prestijli ve dengeli isim anlaşması', weeklyBonus: 0.31, titleBonus: 9, euroBonus: 7 },
  ],
  shorts: [
    { id: 'h_bozkurt', slot: 'shorts', name: 'Bozkurt Kargo', tagline: 'Hızlı lojistik · Garantili sabit haftalık katkı', weeklyBonus: 0.16, titleBonus: 2, euroBonus: 1 },
    { id: 'h_pera', slot: 'shorts', name: 'Pera Kahve', tagline: 'Kahve zinciri · Dengeli haftalık ve lig primi', weeklyBonus: 0.12, titleBonus: 4, euroBonus: 2 },
    { id: 'h_nova', slot: 'shorts', name: 'Nova Spor Giyim', tagline: 'Performans ekipmanı · Kupa ve şampiyonluk primli', weeklyBonus: 0.08, titleBonus: 7, euroBonus: 5 },
    { id: 'h_vortex', slot: 'shorts', name: 'Vortex Lastik', tagline: 'Otomotiv lastikleri · Dengeli gelir + Avrupa primi', weeklyBonus: 0.11, titleBonus: 4, euroBonus: 4 },
    { id: 'h_atlas', slot: 'shorts', name: 'Atlas Saat', tagline: 'Lüks saat üreticisi · Yüksek şampiyonluk ödülü', weeklyBonus: 0.09, titleBonus: 8, euroBonus: 4 },
    { id: 'h_buzdagi', slot: 'shorts', name: 'BuzDağı İçecek', tagline: 'Soğuk içecek · Risksiz haftalık gelir', weeklyBonus: 0.15, titleBonus: 2, euroBonus: 1 },
    { id: 'h_kriptovadi', slot: 'shorts', name: 'KriptoVadi', tagline: 'Fintek platformu · Düşük sabit, çok yüksek prim!', weeklyBonus: 0.05, titleBonus: 11, euroBonus: 8 },
    { id: 'h_anadolu', slot: 'shorts', name: 'Anadolu Süt', tagline: 'Doğal gıda · Güvenli haftalık nakit akışı', weeklyBonus: 0.14, titleBonus: 3, euroBonus: 1 },
    { id: 'h_mavidalga', slot: 'shorts', name: 'MaviDalga Denizcilik', tagline: 'Deniz taşımacılığı · Dengeli sezon anlaşması', weeklyBonus: 0.13, titleBonus: 4, euroBonus: 3 },
    { id: 'h_zirveoyun', slot: 'shorts', name: 'Zirve Oyun', tagline: 'Oyun & espor · Güçlü Avrupa kupası primi', weeklyBonus: 0.09, titleBonus: 5, euroBonus: 7 },
  ],
};

export const SPONSORS: SponsorDeal[] = SPONSORS_BY_SLOT.chest;

/** Aktif tüm sponsorlukları (Göğüs + Stat + Şort, eski kayıt uyumlu) döndürür */
export function activeSponsorList(state: Pick<GameState, 'sponsor' | 'sponsors'>): SponsorDeal[] {
  const map: Partial<Record<SponsorSlot, SponsorDeal>> = { ...(state.sponsors ?? {}) };
  if (state.sponsor && !map.chest) map.chest = { ...state.sponsor, slot: 'chest' };
  return (['chest', 'stadium', 'shorts'] as SponsorSlot[])
    .map((k) => map[k])
    .filter((x): x is SponsorDeal => Boolean(x));
}

/**
 * Kulübün itibarına, lig kademesine, puan sırasına, son 5 maç formuna ve stadyum seviyesine göre
 * o slot için kaç markanın teklif gönderdiğini ve teklif tutarlarını dinamik olarak belirler.
 * Kötü giden / düşük itibarlı takımlara daha az marka ve daha düşük tutarlarla teklif gelir!
 */
export function getSponsorOffersForSlot(
  state: GameState,
  slot: SponsorSlot,
): { deals: SponsorDeal[]; appeal: number; tierLabel: string; mult: number } {
  const me = state.teams.find((t) => t.id === state.userTeamId);
  const baseRep = me?.reputation ?? me?.baseStrength ?? 70;
  const divPenalty = (state.division ?? 1) === 2 ? -14 : 0;

  let posDelta = 0;
  if (state.currentWeek >= 4) {
    const tbl = computeTable(state);
    const pos = tbl.findIndex((r) => r.teamId === state.userTeamId) + 1;
    if (pos > 0) {
      if (pos <= 3) posDelta = 7;
      else if (pos >= Math.max(10, tbl.length - 4)) posDelta = -10;
      else if (pos > tbl.length * 0.65) posDelta = -5;
    }
  }

  // Son 5 maç formu
  const recent = [...state.matches]
    .filter((m) => m.played && (m.homeId === state.userTeamId || m.awayId === state.userTeamId))
    .sort((a, b) => b.week - a.week)
    .slice(0, 5);
  let formDelta = 0;
  for (const m of recent) {
    const isH = m.homeId === state.userTeamId;
    const myG = isH ? m.homeGoals : m.awayGoals;
    const opG = isH ? m.awayGoals : m.homeGoals;
    if (myG > opG) formDelta += 1.4;
    else if (myG < opG) formDelta -= 1.8;
  }

  const stadBonus = ((state.facilities?.stadium ?? 1) - 1) * 2.5;
  const t = state.trophies;
  const trophyBonus = Math.min(8, (t.league + t.cup + t.ucl + t.uel + t.uecl) * 2);

  const appeal = Math.max(30, Math.min(98, Math.round(baseRep + divPenalty + posDelta + formDelta + stadBonus + trophyBonus)));

  let count: number;
  let mult: number;
  let tierLabel: string;
  if (appeal >= 82) {
    count = 9;
    mult = 1.18;
    tierLabel = 'Çok Yüksek İlgi (Dev Markalar Sırada)';
  } else if (appeal >= 72) {
    count = 7;
    mult = 0.98;
    tierLabel = 'Yüksek İlgi';
  } else if (appeal >= 62) {
    count = 5;
    mult = 0.76;
    tierLabel = 'Orta İlgi';
  } else if (appeal >= 52) {
    count = 3;
    mult = 0.56;
    tierLabel = 'Düşük İlgi (Form / Lig Etkisi)';
  } else {
    count = 2;
    mult = 0.4;
    tierLabel = 'Çok Düşük İlgi (Kötü Gidişat)';
  }

  // Sezon + slot bazlı deterministik seçim (ekranı açıp kapattıkça teklifler zıplamasın)
  const pool = [...SPONSORS_BY_SLOT[slot]];
  const seedBase = state.season * 31 + (slot === 'chest' ? 7 : slot === 'stadium' ? 13 : 23) + state.userTeamId.length * 5;
  pool.sort((a, b) => {
    const ha = (a.id.charCodeAt(2) * 17 + seedBase) % 97;
    const hb = (b.id.charCodeAt(2) * 17 + seedBase) % 97;
    return ha - hb;
  });

  const leagueRev = LEAGUE_REVENUE_MULT[state.leagueId] ?? 1;
  const divSponMult = (state.division ?? 1) === 2 ? (state.leagueId === 'eng' ? 0.58 : 0.42) : 0.75 + leagueRev * 0.25;
  const effectiveMult = mult * divSponMult;

  const round2 = (v: number) => Math.max(0.02, Math.round(v * 100) / 100);
  const round1 = (v: number) => Math.max(0.3, Math.round(v * 10) / 10);

  const deals = pool.slice(0, count).map((sp) => ({
    ...sp,
    weeklyBonus: round2(sp.weeklyBonus * effectiveMult),
    titleBonus: round1(sp.titleBonus * effectiveMult),
    euroBonus: round1(sp.euroBonus * effectiveMult),
  }));

  return { deals, appeal, tierLabel, mult: Math.round(effectiveMult * 100) / 100 };
}

export const TEAM_TALKS: { id: TeamTalk; label: string; desc: string }[] = [
  { id: 'aggressive', label: '🔥 Savaşın!', desc: 'Hücum +%4, kart riski biraz artar' },
  { id: 'calm', label: '🧠 Sakin Olun', desc: 'Gol yeme -%5, daha az kart' },
  { id: 'supportive', label: '💚 Güveniyorum', desc: 'Takım morali +5, kondisyon direnci' },
];

/** Yönetimden ek transfer bütçesi talebi */
export function requestBoardFunds(state: GameState): {
  approved: boolean;
  amount: number;
  message: string;
  state: GameState;
} {
  const nextAllowed = state.budgetRequestNextWeek ?? 1;
  if (state.currentWeek < nextAllowed) {
    return {
      approved: false,
      amount: 0,
      message: `Yönetimden yeniden bütçe istemek için ${nextAllowed}. haftayı beklemelisin.`,
      state,
    };
  }

  const trust = state.boardTrust ?? 70;
  const me = state.teams.find((t) => t.id === state.userTeamId)!;

  if (trust >= 65) {
    const amount = Math.round((2 + Math.max(0, me.baseStrength - 60) * 0.45) * 10) / 10;
    const next: GameState = {
      ...state,
      money: Math.round((state.money + amount) * 1000) / 1000,
      boardTrust: Math.max(40, trust - 6),
      budgetRequestNextWeek: state.currentWeek + 14,
      newsFeed: [
        {
          id: `n_board_${Date.now().toString(36)}`,
          week: state.currentWeek,
          category: 'club' as const,
          text: `💰 Yönetim Kurulu talebini onayladı! Kulüp bütçesine +€${amount}M aktarıldı.`,
        },
        ...(state.newsFeed ?? []),
      ].slice(0, 35),
    };
    return {
      approved: true,
      amount,
      message: `Yönetim performansından memnun! Transfer bütçene +€${amount}M ek kaynak sağlandı.`,
      state: next,
    };
  }

  const next: GameState = {
    ...state,
    budgetRequestNextWeek: state.currentWeek + 8,
  };
  return {
    approved: false,
    amount: 0,
    message: `Yönetim güveni düşük (%${trust}). Ek bütçe talebin reddedildi; önce sahada sonuç almalısın.`,
    state: next,
  };
}
