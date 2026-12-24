import { LEAGUES } from '../data/teams';
import { compactMatchForSave, createLive, finishLive, LiveMatch, recordUserMatchStats, runToEnd } from './simulate';
import { EuroCupId, EuroCupState, GameState, LeagueId, Match, TableRow, Team } from './types';

let euroSeq = 0;
const euroId = (cup: EuroCupId) => `euro_${cup}_${Date.now().toString(36)}_${(euroSeq++).toString(36)}`;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pairMatches(cupId: EuroCupId, teamIds: string[], roundName: string, week: number): Match[] {
  const mixed = shuffle(teamIds);
  const out: Match[] = [];
  for (let i = 0; i + 1 < mixed.length; i += 2) {
    out.push({
      id: euroId(cupId),
      week,
      homeId: mixed[i],
      awayId: mixed[i + 1],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
      cupId,
      roundName,
    });
  }
  return out;
}

/** Çift ayaklı eleme eşleşmeleri (1. Maç + 2. Maç, toplam skor belirler!) */
function pairTwoLeggedMatches(
  cupId: EuroCupId,
  teamIds: string[],
  roundLabel: string,
  week1: number,
  week2: number,
): Match[] {
  const mixed = shuffle(teamIds);
  const out: Match[] = [];
  for (let i = 0; i + 1 < mixed.length; i += 2) {
    const a = mixed[i];
    const b = mixed[i + 1];
    const tieId = euroId(cupId);
    out.push({
      id: euroId(cupId),
      week: week1,
      homeId: a,
      awayId: b,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
      cupId,
      roundName: `${roundLabel} · 1. Maç`,
      leg: 1,
      tieId,
    });
    out.push({
      id: euroId(cupId),
      week: week2,
      homeId: b,
      awayId: a,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
      cupId,
      roundName: `${roundLabel} · 2. Maç`,
      leg: 2,
      tieId,
    });
  }
  return out;
}

/** Gerçek UEFA 36 takımlı Lig Aşaması: Altın & Gümüş 8 maç, Bronz 6 maç! */
const LEAGUE_PHASE_WEEKS_8 = [6, 9, 12, 15, 18, 20, 22, 24];
const LEAGUE_PHASE_WEEKS_6 = [8, 11, 14, 17, 20, 23];

function buildLeaguePhaseMatches(cupId: EuroCupId, teamIds: string[]): Match[] {
  const list = shuffle(teamIds);
  const n = list.length;
  const weeks = cupId === 'uecl' ? LEAGUE_PHASE_WEEKS_6 : LEAGUE_PHASE_WEEKS_8;
  const shifts = [1, 3, 5, 7, 9, 11, 13, 15];
  const out: Match[] = [];
  for (let r = 0; r < weeks.length; r++) {
    const week = weeks[r];
    const used = new Set<number>();
    const step = shifts[r] % Math.max(1, n - 1);
    for (let i = 0; i < n; i++) {
      if (used.has(i)) continue;
      let j = (i + step) % n;
      while (used.has(j) || j === i) j = (j + 1) % n;
      used.add(i);
      used.add(j);
      const flip = r % 2 === 1;
      out.push({
        id: euroId(cupId),
        week,
        homeId: flip ? list[j] : list[i],
        awayId: flip ? list[i] : list[j],
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        events: [],
        cupId,
        roundName: `Lig Aşaması · ${r + 1}. Maç`,
      });
    }
  }
  return out;
}

export const isLeaguePhaseMatch = (m: Match) => Boolean(m.roundName?.startsWith('Lig Aşaması'));
export const isFirstLegMatch = (m: Match) => m.leg === 1;

/** Lig Aşaması puan tablosunu hesaplar */
export function computeEuroTable(cup: EuroCupState): TableRow[] {
  const ids = cup.leagueTeams ?? [];
  if (!ids.length) return [];
  const map = new Map<string, TableRow>();
  for (const id of ids) {
    map.set(id, { teamId: id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 });
  }
  for (const m of cup.matches) {
    if (!m.played || !isLeaguePhaseMatch(m)) continue;
    const h = map.get(m.homeId);
    const a = map.get(m.awayId);
    if (!h || !a) continue;
    h.played++;
    a.played++;
    h.gf += m.homeGoals;
    h.ga += m.awayGoals;
    a.gf += m.awayGoals;
    a.ga += m.homeGoals;
    if (m.homeGoals > m.awayGoals) {
      h.won++;
      h.points += 3;
      a.lost++;
    } else if (m.awayGoals > m.homeGoals) {
      a.won++;
      a.points += 3;
      h.lost++;
    } else {
      h.drawn++;
      a.drawn++;
      h.points++;
      a.points++;
    }
  }
  return [...map.values()].sort(
    (x, y) => y.points - x.points || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf,
  );
}

/**
 * 3 Avrupa Kupasını kurar (gerçek 36 takımlı UEFA formatı!):
 * - Avrupa Altın Kupası (ucl): 36 takım · 8 lig maçı + Çift Ayaklı Play-Off / Son 16 / ÇF / YF + Final
 * - Avrupa Gümüş Kupası (uel): 36 takım · 8 lig maçı + Çift Ayaklı Eleme
 * - Avrupa Bronz Kupası (uecl): 36 takım · 6 lig maçı + Çift Ayaklı Eleme
 */
export function createEuroCups(
  teams: Team[],
  activeLeagueId?: LeagueId,
  activeLeagueOrder?: string[],
  domesticCupWinnerId?: string,
  otherTables?: Partial<Record<LeagueId, TableRow[]>>,
): EuroCupState[] {
  const used = new Set<string>();
  const take = (id?: string) => {
    if (!id || used.has(id)) return undefined;
    used.add(id);
    return id;
  };
  const takeMany = (ids: string[], count: number) => {
    const res: string[] = [];
    for (const id of ids) {
      if (res.length >= count) break;
      const t = take(id);
      if (t) res.push(t);
    }
    return res;
  };

  // Her oynanabilir üst ligin sıralaması (önce canlı tablo, ilk sezonda gerçek 2026/27 düzeni)
  const leagueOrders = new Map<LeagueId, string[]>();
  for (const l of LEAGUES) {
    if (l.id === activeLeagueId && activeLeagueOrder && activeLeagueOrder.length > 0) {
      leagueOrders.set(l.id, activeLeagueOrder);
    } else if (otherTables?.[l.id] && (otherTables[l.id]?.length ?? 0) > 0) {
      leagueOrders.set(l.id, otherTables[l.id]!.map((r) => r.teamId));
    } else if (l.id === 'tr') {
      const trIds = ['ski', 'sli', 'sbi', 'tra', 'tli'];
      const rest = teams
        .filter((t) => t.leagueId === 'tr' && (t.division ?? 1) === 1 && !trIds.includes(t.id))
        .sort((a, b) => b.baseStrength - a.baseStrength)
        .map((t) => t.id);
      leagueOrders.set('tr', [...trIds, ...rest]);
    } else {
      const ordered = teams
        .filter((t) => t.leagueId === l.id && (t.division ?? 1) === 1)
        .sort((a, b) => b.baseStrength - a.baseStrength)
        .map((t) => t.id);
      leagueOrders.set(l.id, ordered);
    }
  }

  const trOrder = leagueOrders.get('tr') ?? [];
  const big4: LeagueId[] = ['eng', 'esp', 'ita', 'ger'];
  const fraOrder = leagueOrders.get('fra') ?? [];

  const altinDirect: string[] = [];
  const altinQ3Seeds: string[] = [];
  const altinQpoSeeds: string[] = [];
  const altinQ2: string[] = [];

  const gumusDirect: string[] = [];
  const gumusQ3Seeds: string[] = [];
  const gumusQpoSeeds: string[] = [];
  const gumusQ2: string[] = [];

  const bronzDirect: string[] = [];
  const bronzQpoSeeds: string[] = [];
  const bronzQ2: string[] = [];

  // 1) Türkiye Ligi (5 takım; kupa şampiyonu Altın'a giremediyse Gümüş bileti alır!)
  const tr1 = take(trOrder[0]);
  const tr2 = take(trOrder[1]);
  const tr3 = take(
    activeLeagueId === 'tr' && domesticCupWinnerId && !used.has(domesticCupWinnerId)
      ? domesticCupWinnerId
      : trOrder[2],
  );
  const tr4 = take(trOrder[3]);
  const tr5 = take(trOrder[4]);
  if (tr1) altinDirect.push(tr1);
  if (tr2) altinQ3Seeds.push(tr2);
  if (tr3) gumusQ2.push(tr3);
  if (tr4) bronzQ2.push(tr4);
  if (tr5) bronzQ2.push(tr5);

  // 2) İngiltere, İspanya, İtalya, Almanya (4 Altın direkt, 2 Gümüş direkt [kupa kazananı dahil], 1 Bronz PO)
  for (const lid of big4) {
    const ord = leagueOrders.get(lid) ?? [];
    altinDirect.push(...takeMany(ord, 4));
    if (activeLeagueId === lid && domesticCupWinnerId && !used.has(domesticCupWinnerId)) {
      const cw = take(domesticCupWinnerId);
      if (cw) gumusDirect.push(cw);
      gumusDirect.push(...takeMany(ord, 1));
    } else {
      gumusDirect.push(...takeMany(ord, 2));
    }
    bronzQpoSeeds.push(...takeMany(ord, 1));
  }

  // 3) Fransa Ligi (3 Altın direkt, 4. Altın Q3, 2 Gümüş direkt [kupa kazananı dahil], 7. Bronz PO)
  altinDirect.push(...takeMany(fraOrder, 3));
  altinQ3Seeds.push(...takeMany(fraOrder, 1));
  if (activeLeagueId === 'fra' && domesticCupWinnerId && !used.has(domesticCupWinnerId)) {
    const cw = take(domesticCupWinnerId);
    if (cw) gumusDirect.push(cw);
    gumusDirect.push(...takeMany(fraOrder, 1));
  } else {
    gumusDirect.push(...takeMany(fraOrder, 2));
  }
  bronzQpoSeeds.push(...takeMany(fraOrder, 1));

  // 4) Diğer 88 Avrupa Kulübü (Portekiz, Hollanda, Belçika, İskoçya, Yunanistan, Çekya, vb.)
  const eurPool = teams
    .filter((t) => t.leagueId === 'eur')
    .sort((a, b) => b.baseStrength - a.baseStrength)
    .map((t) => t.id);

  // Altın: 32 direkt + 4 QPO kazananı = 36 takım
  altinDirect.push(...takeMany(eurPool, Math.max(0, 32 - altinDirect.length)));
  altinQpoSeeds.push(...takeMany(eurPool, 4));
  altinQ3Seeds.push(...takeMany(eurPool, Math.max(0, 4 - altinQ3Seeds.length)));
  altinQ2.push(...takeMany(eurPool, 8));

  // Gümüş: 24 direkt + 4 Altın QPO kaybedeni + 8 Gümüş QPO kazananı = 36 takım
  gumusDirect.push(...takeMany(eurPool, Math.max(0, 24 - gumusDirect.length)));
  gumusQpoSeeds.push(...takeMany(eurPool, 6));
  gumusQ3Seeds.push(...takeMany(eurPool, 4));
  gumusQ2.push(...takeMany(eurPool, Math.max(0, 8 - gumusQ2.length)));

  // Bronz: 18 direkt + 8 Gümüş QPO kaybedeni + 10 Bronz QPO kazananı = 36 takım
  bronzDirect.push(...takeMany(eurPool, 18));
  bronzQpoSeeds.push(...takeMany(eurPool, Math.max(0, 10 - bronzQpoSeeds.length)));
  bronzQ2.push(...takeMany(eurPool, Math.max(0, 8 - bronzQ2.length)));

  return [
    {
      id: 'ucl',
      name: 'Avrupa Altın Kupası',
      short: 'ALTIN',
      stage: 'q2',
      waitingSeeds: altinDirect,
      q3Seeds: altinQ3Seeds,
      qpoSeeds: altinQpoSeeds,
      matches: pairMatches('ucl', altinQ2, '2. Ön Eleme', 1),
    },
    {
      id: 'uel',
      name: 'Avrupa Gümüş Kupası',
      short: 'GÜMÜŞ',
      stage: 'q2',
      waitingSeeds: gumusDirect,
      q3Seeds: gumusQ3Seeds,
      qpoSeeds: gumusQpoSeeds,
      matches: pairMatches('uel', gumusQ2, '2. Ön Eleme', 1),
    },
    {
      id: 'uecl',
      name: 'Avrupa Bronz Kupası',
      short: 'BRONZ',
      stage: 'q2',
      waitingSeeds: bronzDirect,
      q3Seeds: [],
      qpoSeeds: bronzQpoSeeds,
      matches: pairMatches('uecl', bronzQ2, '2. Ön Eleme', 1),
    },
  ];
}

export function resolvePenaltyShootout(m: Match): Match {
  if (m.homeGoals !== m.awayGoals || m.penaltyWinnerId || isLeaguePhaseMatch(m) || isFirstLegMatch(m)) return m;
  const homeWins = Math.random() < 0.5;
  const loser = Math.floor(Math.random() * 3) + 3; // 3..5
  const winner = loser + 1;
  return {
    ...m,
    penaltyWinnerId: homeWins ? m.homeId : m.awayId,
    penaltyScore: homeWins ? `${winner}-${loser}` : `${loser}-${winner}`,
  };
}

/** Çift ayaklı eşleşmenin 2. maçında toplam skora göre gerekiyorsa penaltı çözer */
function resolveTwoLeggedSecondLeg(leg2: Match, leg1?: Match): Match {
  if (!leg1 || leg2.leg !== 2) return resolvePenaltyShootout(leg2);
  // leg1: A vs B, leg2: B vs A
  const bTotal = leg2.homeGoals + leg1.awayGoals;
  const aTotal = leg2.awayGoals + leg1.homeGoals;
  if (bTotal !== aTotal || leg2.penaltyWinnerId) return leg2;
  const homeWins = Math.random() < 0.5;
  const loser = Math.floor(Math.random() * 3) + 3;
  const winner = loser + 1;
  return {
    ...leg2,
    penaltyWinnerId: homeWins ? leg2.homeId : leg2.awayId,
    penaltyScore: homeWins ? `${winner}-${loser}` : `${loser}-${winner}`,
  };
}

export function matchWinnerId(m: Match): string {
  if (m.homeGoals > m.awayGoals) return m.homeId;
  if (m.awayGoals > m.homeGoals) return m.awayId;
  return m.penaltyWinnerId ?? m.homeId;
}

export function matchLoserId(m: Match): string {
  const w = matchWinnerId(m);
  return w === m.homeId ? m.awayId : m.homeId;
}

/** Çift ayaklı eşleşmede toplam skora göre tur atlayan takımı döndürür */
export function tieWinnerId(leg1: Match, leg2: Match): string {
  const aTotal = leg1.homeGoals + leg2.awayGoals;
  const bTotal = leg1.awayGoals + leg2.homeGoals;
  if (aTotal > bTotal) return leg1.homeId;
  if (bTotal > aTotal) return leg1.awayId;
  return leg2.penaltyWinnerId ?? leg2.homeId;
}

function collectTwoLegWinners(matches: Match[], prefix: string): string[] {
  const leg1s = matches.filter((m) => m.roundName === `${prefix} · 1. Maç` && m.played);
  const leg2Map = new Map(
    matches.filter((m) => m.roundName === `${prefix} · 2. Maç` && m.played && m.tieId).map((m) => [m.tieId!, m]),
  );
  const winners: string[] = [];
  for (const l1 of leg1s) {
    const l2 = l1.tieId ? leg2Map.get(l1.tieId) : undefined;
    winners.push(l2 ? tieWinnerId(l1, l2) : matchWinnerId(l1));
  }
  return winners;
}

/** Kullanıcının bu haftada oynaması gereken Avrupa maçı var mı? */
export function getPendingUserEuroMatch(state: GameState): Match | null {
  for (const cup of state.euroCups ?? []) {
    const m = cup.matches.find(
      (x) => !x.played && x.week <= state.currentWeek && (x.homeId === state.userTeamId || x.awayId === state.userTeamId),
    );
    if (m) return m;
  }
  return null;
}

/** Bu haftada oynanmamış herhangi bir Avrupa maçı var mı? */
export function hasPendingEuroMatches(state: GameState): boolean {
  return (state.euroCups ?? []).some((cup) => cup.matches.some((m) => !m.played && m.week <= state.currentWeek));
}

export function prepareEuroRound(state: GameState): { userLive: LiveMatch | null; others: Match[] } {
  let userLive: LiveMatch | null = null;
  const others: Match[] = [];
  const allMatches = (state.euroCups ?? []).flatMap((c) => c.matches);
  const leg1ByTie = new Map(allMatches.filter((m) => m.leg === 1 && m.tieId).map((m) => [m.tieId!, m]));

  for (const cup of state.euroCups ?? []) {
    for (const m of cup.matches) {
      if (m.played || m.week > state.currentWeek) continue;
      if (m.homeId === state.userTeamId || m.awayId === state.userTeamId) {
        userLive = createLive(state, m, true);
      } else {
        const live = createLive(state, m, false);
        runToEnd(live);
        const fin = finishLive(live);
        others.push(fin.leg === 2 && fin.tieId ? resolveTwoLeggedSecondLeg(fin, leg1ByTie.get(fin.tieId)) : resolvePenaltyShootout(fin));
      }
    }
  }
  return { userLive, others };
}

// Gerçekçi UEFA ödül havuzu (M€)
const EURO_LEAGUE_ENTRY_PRIZE: Record<EuroCupId, number> = {
  ucl: 18.6,
  uel: 4.3,
  uecl: 3.2,
};
const EURO_MATCH_WIN_PRIZE: Record<EuroCupId, number> = {
  ucl: 2.1,
  uel: 0.45,
  uecl: 0.4,
};
const EURO_MATCH_DRAW_PRIZE: Record<EuroCupId, number> = {
  ucl: 0.7,
  uel: 0.15,
  uecl: 0.13,
};
const EURO_STAGE_PRIZE: Record<string, Record<EuroCupId, number>> = {
  ko_po: { ucl: 1.0, uel: 0.3, uecl: 0.2 },
  r16: { ucl: 11.0, uel: 1.75, uecl: 0.8 },
  qf: { ucl: 12.5, uel: 2.5, uecl: 1.3 },
  sf: { ucl: 15.0, uel: 4.2, uecl: 2.5 },
  final: { ucl: 25.0, uel: 13.0, uecl: 7.0 },
};

/**
 * Avrupa turu sonuçlarını işler:
 * - Ön elemelerde (q2 -> q3 -> qpo) üst kupadan elenenleri alt kupaya düşürür
 * - Play-Off sonrası 36 takımlı Lig Aşamasını başlatır (Altın/Gümüş 8 maç, Bronz 6 maç)
 * - Lig Aşaması bitince İlk 8 direkt Son 16'ya, 9–24 arası Çift Ayaklı Eleme Play-Off'a gider
 * - Son 16, Çeyrek Final, Yarı Final ÇİFT AYAKLI oynanır; Final tek maçtır
 * - Avrupa kartları & cezaları ligden tamamen ayrı tutulur; gerçekçi UEFA primleri ödenir
 */
export function finalizeEuroRound(state: GameState, rawResults: Match[]): GameState {
  const prevAll = (state.euroCups ?? []).flatMap((c) => c.matches);
  const leg1ByTie = new Map(prevAll.filter((m) => m.leg === 1 && m.tieId).map((m) => [m.tieId!, m]));

  const results = rawResults.map((m) =>
    m.leg === 2 && m.tieId ? resolveTwoLeggedSecondLeg(m, leg1ByTie.get(m.tieId)) : resolvePenaltyShootout(m),
  );
  const resMap = new Map(results.map((m) => [m.id, m]));
  let bonusMoney = 0;

  const cups: EuroCupState[] = (state.euroCups ?? []).map((cup) => ({
    ...cup,
    matches: cup.matches.map((m) => {
      const res = resMap.get(m.id);
      return res ? compactMatchForSave(res, state.userTeamId) : m;
    }),
  }));

  // Maç başı UEFA galibiyet / beraberlik primleri
  for (const m of results) {
    if (!m.cupId || m.cupId === 'domestic' || m.cupId === 'superCup' || m.cupId === 'friendly') continue;
    const isUser = m.homeId === state.userTeamId || m.awayId === state.userTeamId;
    if (!isUser) continue;
    if (isLeaguePhaseMatch(m)) {
      const mine = m.homeId === state.userTeamId ? m.homeGoals : m.awayGoals;
      const theirs = m.homeId === state.userTeamId ? m.awayGoals : m.homeGoals;
      if (mine > theirs) bonusMoney += EURO_MATCH_WIN_PRIZE[m.cupId];
      else if (mine === theirs) bonusMoney += EURO_MATCH_DRAW_PRIZE[m.cupId];
    } else if (!m.leg && matchWinnerId(m) === state.userTeamId) {
      bonusMoney += EURO_MATCH_WIN_PRIZE[m.cupId] * 0.5;
    }
  }

  const ucl = cups.find((c) => c.id === 'ucl');
  const uel = cups.find((c) => c.id === 'uel');
  const uecl = cups.find((c) => c.id === 'uecl');

  const allFinished = (stage: string) =>
    cups.every((c) => c.stage === stage && !c.matches.some((m) => !m.played));

  if (ucl && uel && uecl && allFinished('q2')) {
    const uclQ2 = ucl.matches.filter((m) => m.roundName === '2. Ön Eleme');
    const uelQ2 = uel.matches.filter((m) => m.roundName === '2. Ön Eleme');
    const ueclQ2 = uecl.matches.filter((m) => m.roundName === '2. Ön Eleme');

    const uclQ3Pool = [...(ucl.q3Seeds ?? []), ...uclQ2.map(matchWinnerId)];
    const uelQ3Pool = [...(uel.q3Seeds ?? []), ...uelQ2.map(matchWinnerId), ...uclQ2.map(matchLoserId)];
    const ueclQ3Pool = [...ueclQ2.map(matchWinnerId), ...uelQ2.map(matchLoserId)];

    ucl.stage = 'q3';
    ucl.q3Seeds = [];
    ucl.matches = [...ucl.matches, ...pairMatches('ucl', uclQ3Pool, '3. Ön Eleme', 3)];

    uel.stage = 'q3';
    uel.q3Seeds = [];
    uel.matches = [...uel.matches, ...pairMatches('uel', uelQ3Pool, '3. Ön Eleme', 3)];

    uecl.stage = 'q3';
    uecl.q3Seeds = [];
    uecl.matches = [...uecl.matches, ...pairMatches('uecl', ueclQ3Pool, '3. Ön Eleme', 3)];
  } else if (ucl && uel && uecl && allFinished('q3')) {
    const uclQ3 = ucl.matches.filter((m) => m.roundName === '3. Ön Eleme');
    const uelQ3 = uel.matches.filter((m) => m.roundName === '3. Ön Eleme');
    const ueclQ3 = uecl.matches.filter((m) => m.roundName === '3. Ön Eleme');

    const uclPoPool = [...(ucl.qpoSeeds ?? []), ...uclQ3.map(matchWinnerId)];
    const uelPoPool = [...(uel.qpoSeeds ?? []), ...uelQ3.map(matchWinnerId), ...uclQ3.map(matchLoserId)];
    const ueclPoPool = [...(uecl.qpoSeeds ?? []), ...ueclQ3.map(matchWinnerId), ...uelQ3.map(matchLoserId)];

    ucl.stage = 'qpo';
    ucl.qpoSeeds = [];
    ucl.matches = [...ucl.matches, ...pairMatches('ucl', uclPoPool, 'Play-Off', 5)];

    uel.stage = 'qpo';
    uel.qpoSeeds = [];
    uel.matches = [...uel.matches, ...pairMatches('uel', uelPoPool, 'Play-Off', 5)];

    uecl.stage = 'qpo';
    uecl.qpoSeeds = [];
    uecl.matches = [...uecl.matches, ...pairMatches('uecl', ueclPoPool, 'Play-Off', 5)];
  } else if (ucl && uel && uecl && allFinished('qpo')) {
    const uclPo = ucl.matches.filter((m) => m.roundName === 'Play-Off');
    const uelPo = uel.matches.filter((m) => m.roundName === 'Play-Off');
    const ueclPo = uecl.matches.filter((m) => m.roundName === 'Play-Off');

    const uclLeague = [...ucl.waitingSeeds, ...uclPo.map(matchWinnerId)];
    const uelLeague = [...uel.waitingSeeds, ...uclPo.map(matchLoserId), ...uelPo.map(matchWinnerId)];
    const ueclLeague = [...uecl.waitingSeeds, ...uelPo.map(matchLoserId), ...ueclPo.map(matchWinnerId)];

    // Lig Aşaması katılım primi!
    if (uclLeague.includes(state.userTeamId)) bonusMoney += EURO_LEAGUE_ENTRY_PRIZE.ucl;
    else if (uelLeague.includes(state.userTeamId)) bonusMoney += EURO_LEAGUE_ENTRY_PRIZE.uel;
    else if (ueclLeague.includes(state.userTeamId)) bonusMoney += EURO_LEAGUE_ENTRY_PRIZE.uecl;

    ucl.stage = 'league';
    ucl.leagueTeams = uclLeague;
    ucl.waitingSeeds = [];
    ucl.matches = [...ucl.matches, ...buildLeaguePhaseMatches('ucl', uclLeague)];

    uel.stage = 'league';
    uel.leagueTeams = uelLeague;
    uel.waitingSeeds = [];
    uel.matches = [...uel.matches, ...buildLeaguePhaseMatches('uel', uelLeague)];

    uecl.stage = 'league';
    uecl.leagueTeams = ueclLeague;
    uecl.waitingSeeds = [];
    uecl.matches = [...uecl.matches, ...buildLeaguePhaseMatches('uecl', ueclLeague)];
  } else {
    // --- LİG AŞAMASI SONRASI & ÇİFT AYAKLI ELEME TURLARI ---
    for (const cup of cups) {
      if (cup.winnerId || cup.matches.some((m) => !m.played)) continue;

      if (cup.stage === 'league') {
        const table = computeEuroTable(cup);
        const top8 = table.slice(0, 8).map((r) => r.teamId);
        const mid16 = table.slice(8, 24).map((r) => r.teamId);
        if (top8.includes(state.userTeamId)) bonusMoney += EURO_STAGE_PRIZE.r16[cup.id];
        else if (mid16.includes(state.userTeamId)) bonusMoney += EURO_STAGE_PRIZE.ko_po[cup.id];
        cup.stage = 'ko_po';
        cup.waitingSeeds = top8;
        cup.matches = [...cup.matches, ...pairTwoLeggedMatches(cup.id, mid16, 'Eleme Play-Off', 25, 26)];
      } else if (cup.stage === 'ko_po') {
        const koWinners = collectTwoLegWinners(cup.matches, 'Eleme Play-Off');
        const pool = [...cup.waitingSeeds, ...koWinners];
        if (koWinners.includes(state.userTeamId)) bonusMoney += EURO_STAGE_PRIZE.r16[cup.id];
        cup.stage = 'r16';
        cup.waitingSeeds = [];
        cup.matches = [...cup.matches, ...pairTwoLeggedMatches(cup.id, pool, 'Son 16', 27, 28)];
      } else if (cup.stage === 'r16') {
        const qfTeams = collectTwoLegWinners(cup.matches, 'Son 16');
        if (qfTeams.includes(state.userTeamId)) bonusMoney += EURO_STAGE_PRIZE.qf[cup.id];
        cup.stage = 'qf';
        cup.matches = [...cup.matches, ...pairTwoLeggedMatches(cup.id, qfTeams, 'Çeyrek Final', 29, 30)];
      } else if (cup.stage === 'qf') {
        const sfTeams = collectTwoLegWinners(cup.matches, 'Çeyrek Final');
        if (sfTeams.includes(state.userTeamId)) bonusMoney += EURO_STAGE_PRIZE.sf[cup.id];
        cup.stage = 'sf';
        cup.matches = [...cup.matches, ...pairTwoLeggedMatches(cup.id, sfTeams, 'Yarı Final', 31, 32)];
      } else if (cup.stage === 'sf') {
        const finalists = collectTwoLegWinners(cup.matches, 'Yarı Final');
        cup.stage = 'final';
        cup.matches = [...cup.matches, ...pairMatches(cup.id, finalists, 'Final', 33)];
      } else if (cup.stage === 'final') {
        const fin = cup.matches.find((m) => m.roundName === 'Final');
        if (fin) {
          const champ = matchWinnerId(fin);
          cup.stage = 'done';
          cup.winnerId = champ;
          if (champ === state.userTeamId) bonusMoney += EURO_STAGE_PRIZE.final[cup.id];
        }
      }
    }
  }

  // Avrupa maçlarındaki sakatlıkları, yorgunluğu ve AYRI Avrupa kart cezalarını işle!
  const playedTeams = new Set(results.flatMap((m) => [m.homeId, m.awayId]));
  const allEvents = results.flatMap((m) => m.events);
  const subbedIn = new Set(allEvents.filter((e) => e.type === 'sub').map((e) => e.playerId));
  const subbedOut = new Set(allEvents.filter((e) => e.type === 'sub' && e.outPlayerId).map((e) => e.outPlayerId!));
  const userPlayedEuro = results.some((m) => m.homeId === state.userTeamId || m.awayId === state.userTeamId);
  const userXI = new Set(state.lineup);

  const players = state.players.map((p) => {
    let injured = p.injured;
    let euroYellows = p.euroYellows ?? 0;
    let euroSuspended = playedTeams.has(p.teamId) ? Math.max(0, (p.euroSuspended ?? 0) - 1) : (p.euroSuspended ?? 0);

    for (const e of allEvents) {
      if (e.playerId !== p.id) continue;
      if (e.type === 'injury') injured = Math.max(injured, e.weeks ?? 1);
      if (e.type === 'yellow') {
        euroYellows++;
        if (euroYellows % 3 === 0) euroSuspended = Math.max(euroSuspended, 1);
      }
      if (e.type === 'secondYellow' || e.type === 'red') {
        euroSuspended = Math.max(euroSuspended, 1);
      }
    }

    let stamina = p.stamina ?? 100;
    if (userPlayedEuro && p.teamId === state.userTeamId) {
      const fullDrop = p.pos === 'KL' ? 4 : 13;
      const partDrop = p.pos === 'KL' ? 2 : 7;
      if (userXI.has(p.id) && !subbedOut.has(p.id)) stamina = Math.max(30, stamina - fullDrop);
      else if (subbedIn.has(p.id) || subbedOut.has(p.id)) stamina = Math.max(40, stamina - partDrop);
      else stamina = Math.min(100, stamina + 11);
    }

    return injured !== p.injured ||
      stamina !== p.stamina ||
      euroYellows !== (p.euroYellows ?? 0) ||
      euroSuspended !== (p.euroSuspended ?? 0)
      ? { ...p, injured, stamina, euroYellows, euroSuspended }
      : p;
  });

  const userEuroMatch = results.find((m) => m.homeId === state.userTeamId || m.awayId === state.userTeamId);
  const { managerStats, h2h } = recordUserMatchStats(state, userEuroMatch);

  return {
    ...state,
    players,
    euroCups: cups,
    managerStats,
    h2h,
    money: Math.round((state.money + bonusMoney) * 1000) / 1000,
  };
}
